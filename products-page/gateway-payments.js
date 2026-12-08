(() => {
  'use strict';
  const base = () => (window.APP_API_BASE_URL || ((['localhost','127.0.0.1'].includes(location.hostname) && location.port !== '8000') ? location.protocol + '//' + location.hostname + ':8000/api' : location.origin + '/api')).replace(/\/$/, '');
  let dialog, orderId, timer, busy = false, delay = 3000, lastStatus, generation = 0, continuing = false, shouldPoll = true, failures = 0, checkoutError = '';
  const request = async (path, method = 'GET') => {
    const token = localStorage.getItem('customer_token');
    if (!token) throw new Error('Sign in to view this payment in My Orders.');
    const controller = new AbortController(); let deadline;
    const timeout = new Promise((_, reject) => { deadline = setTimeout(() => {
      controller.abort(); reject(new Error('The payment check took too long. Please try again.'));
    }, 20000); });
    try { return await Promise.race([timeout, (async () => {
    const response = await fetch(base() + path, { method, cache: 'no-store', signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      ...(method === 'POST' ? {body: JSON.stringify({app_context: window.FMRCApp?.inApp ? 'customer' : ''})} : {}) });
    const data = await response.json();
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view this payment in My Orders.' : (data.message || 'Payment information is unavailable. Please try again.'));
    return data;
    })()]); } finally { clearTimeout(deadline); }
  };
  const redirect = url => {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'checkout.paymongo.com') throw new Error('Secure checkout is unavailable. Please try again.');
    location.assign(parsed.href);
  };
  const ensure = () => {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'fmrc-gateway-dialog fmrc-payment-modal';
    dialog.setAttribute('aria-labelledby', 'gatewayPaymentTitle');
    dialog.setAttribute('aria-describedby', 'gatewayPaymentMessage');
    dialog.innerHTML = `<header class="payment-modal-head">
      <span class="payment-modal-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/></svg></span>
      <div><p class="payment-modal-eyebrow">Secure payment</p><h2 id="gatewayPaymentTitle" data-gateway-title>Payment details</h2></div>
      <button type="button" class="payment-modal-close" data-gateway-close aria-label="Close payment details"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8"/></svg></button>
    </header><div class="payment-modal-body" tabindex="-1" autofocus>
      <p class="payment-modal-label">Payment status</p>
      <span class="payment-modal-status" data-gateway-status role="status">Checking payment</span>
      <p id="gatewayPaymentMessage" data-gateway-message aria-live="polite">Checking your payment status\u2026</p>
      <p class="payment-modal-help" data-gateway-instructions hidden></p>
      <p class="payment-modal-help" data-gateway-refunds hidden></p>
      <div class="payment-refund-claims" data-gateway-claims hidden></div>
      <p class="payment-modal-error" data-gateway-error role="alert" hidden></p>
      <p data-gateway-checked role="status" hidden></p>
    </div><footer class="payment-modal-footer">
      <button type="button" data-gateway-done>Done</button>
      <button type="button" data-gateway-refresh>Check payment</button>
      <button type="button" class="payment-modal-primary" data-gateway-continue hidden>Continue to payment</button>
    </footer>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      // Native close events are queued; an immediate reopen already owns a new request.
      if (dialog.open) return;
      clearTimeout(timer); orderId = null; generation++; busy = false; continuing = false; checkoutError = '';
    });
    dialog.querySelector('[data-gateway-close]').onclick = () => dialog.close();
    dialog.querySelector('[data-gateway-done]').onclick = () => dialog.close();
    dialog.querySelector('[data-gateway-refresh]').onclick = () => poll({interactive: true});
    dialog.querySelector('[data-gateway-continue]').onclick = async () => {
      if (continuing || !orderId) return;
      clearTimeout(timer); generation++; busy = false; checkoutError = '';
      const current = generation;
      continuing = true; setBusy(true);
      try {
        const data = await request('/customer/orders/' + orderId + '/payment-checkout', 'POST');
        if (current !== generation || !dialog.open) return;
        if (data.checkout_url) { redirect(data.checkout_url); return; }
        checkoutError = data.checkout_error
          || (data.attempt_status === 'failed'
            ? 'Online checkout could not be started with PayMongo. Please try again or contact FMRC.'
            : (data.status === 'pending' && !data.payment_blocked_reason && !data.exception && data.retry_allowed)
              ? 'Online checkout could not be opened right now. Please try again in a moment.'
              : '');
        render(data);
      } catch (e) {
        if (current === generation && dialog.open) {
          checkoutError = e.message || 'Unable to start online checkout.';
          showError(checkoutError);
        }
      }
      finally {
        if (current === generation) {
          continuing = false; setBusy(false);
          if (checkoutError) {
            clearTimeout(timer);
            if (dialog.open && orderId) timer = setTimeout(poll, delay);
          } else {
            void poll();
          }
        }
      }
    };
  };
  const setBusy = value => {
    dialog.querySelector('[data-gateway-refresh]').disabled = value;
    dialog.querySelector('[data-gateway-refresh]').textContent = value ? 'Checking\u2026' : 'Check payment';
    dialog.querySelector('[data-gateway-continue]').disabled = continuing;
  };
  const showError = message => {
    const error = dialog.querySelector('[data-gateway-error]');
    error.textContent = message; error.hidden = false;
  };
  const render = data => {
    const qrph = data.checkout_method === 'qrph';
    const refunds = data.refunds || [];
    const refundRequested = refunds.some(r => r.status === 'requested');
    const refundProcessing = refunds.some(r => ['submitting','pending','unknown'].includes(r.status));
    const claimable = refunds.filter(r => {
      if (!['pending','unknown'].includes(r.status) || !r.transfer_link) return false;
      if(r.claim_expires_at && Date.parse(r.claim_expires_at)<=Date.now()) return false;
      try { const u=new URL(r.transfer_link);return u.protocol==='https:' && !u.username && !u.password && !u.port && (u.hostname==='transfer.paymongo.com' || (r.livemode===false && u.hostname==='transfer.paymongo-stg.com')); } catch {return false;}
    });
    const expiredClaim=refunds.some(r=>['pending','unknown'].includes(r.status) && r.claim_expires_at && Date.parse(r.claim_expires_at)<=Date.now());
    const closedPaid = data.status === 'paid' && ['cancelled','rejected'].includes(data.order_status);
    const refundLabels = {requested:'Awaiting FMRC approval',submitting:'Processing',pending:'Processing',unknown:'Awaiting confirmation',succeeded:'Confirmed',failed:'Needs FMRC review',rejected:'Request declined — contact FMRC'};
    const canContinue = !data.payment_blocked_reason && data.status !== 'paid' && data.status !== 'refunded' && !data.exception && Boolean(data.checkout_url || data.retry_allowed);
    if (data.status === 'paid' || data.status === 'refunded' || data.checkout_url || data.payment_blocked_reason || data.exception) checkoutError = '';
    const errorEl = dialog.querySelector('[data-gateway-error]');
    errorEl.hidden = !checkoutError;
    if (checkoutError) errorEl.textContent = checkoutError;
    const status = dialog.querySelector('[data-gateway-status]');
    status.dataset.state = refundRequested || refundProcessing || closedPaid || data.payment_blocked_reason ? 'review' : data.exception ? 'review' : data.status;
    const statusText = claimable.length ? 'Claim your refund' : expiredClaim ? 'Refund claim needs review' : refundProcessing ? 'Refund processing' : refundRequested ? 'Refund requested' : data.status === 'refunded' ? 'Refunded' : closedPaid ? 'Refund needs review' : data.exception ? 'Needs review' : data.status === 'paid' ? 'Payment confirmed' : data.payment_blocked_reason ? (data.review?.label || 'Payment unavailable') : data.attempt_status === 'expired' ? 'Checkout expired' : 'Awaiting payment';
    if (status.textContent !== statusText) status.textContent = statusText;
    dialog.querySelector('[data-gateway-title]').textContent = (data.method_label || (qrph ? 'QR Ph' : 'GCash')) + ' payment';
    dialog.querySelector('[data-gateway-continue]').textContent = qrph ? 'Continue to payment QR' : 'Continue to GCash';
    const instructions = dialog.querySelector('[data-gateway-instructions]');
    instructions.hidden = !qrph || !canContinue;
    instructions.textContent = qrph ? 'Scan the checkout QR code with a banking or e-wallet app that supports QR Ph. Payment confirmation updates automatically.' : '';
    const message = claimable.length ? 'Your refund is ready to claim through PayMongo. Open the secure form below and select your receiving bank or e-wallet, such as GCash. Complete it within 3 days of issue. No additional payment is needed.'
      : expiredClaim ? 'The claim link has expired. FMRC is checking its final status with PayMongo. Contact FMRC for help; do not pay again.'
      : refundProcessing ? 'FMRC has approved your refund. We are waiting for confirmation from the payment provider. QR Ph refunds may require a claim form; any available claim link appears here. Do not pay again.'
      : refundRequested ? 'Your refund request is awaiting FMRC approval. No money has been returned yet. Its progress will update here.'
      : data.status === 'refunded' ? 'The payment provider has confirmed your refund. Check your receiving wallet or bank transaction history.'
      : closedPaid ? 'This order is closed and your payment needs to be returned. FMRC must review the refund. Contact FMRC for assistance; do not pay again.'
      : refunds.some(r => r.status === 'succeeded') ? 'The confirmed refund amount is listed below. Any remaining payment stays on your order.'
      : refunds.some(r => ['failed','rejected'].includes(r.status)) ? 'Your payment was received, but the refund request needs FMRC review. Contact FMRC for assistance.'
      : data.status === 'paid' ? (data.exception ? 'Payment received. The team is reviewing this transaction.' : data.review?.status === 'approved' ? 'Payment confirmed. Your order is ready for preparation.' : 'Payment confirmed. Your order is awaiting team approval or preparation.')
      : data.payment_blocked_reason ? data.payment_blocked_reason
      : data.exception ? 'Your payment needs review. Please contact FMRC before attempting another payment.'
      : data.attempt_status === 'expired' ? 'This checkout has expired. You can start a new secure payment.'
      : data.attempt_status === 'failed' ? (canContinue ? 'Online checkout could not be started. Continue to try again, or contact FMRC if this continues.' : 'Online checkout could not be started for this order. Contact FMRC for assistance.')
      : ['creating','unknown'].includes(data.attempt_status) ? (canContinue ? 'The previous checkout request did not open. Continue safely to retry the payment QR.' : 'We are checking your payment request. Please wait; do not pay again.')
      : !canContinue ? 'Online payment is temporarily unavailable. Check payment if you have already paid, or contact FMRC for assistance.'
      : qrph ? 'Payment has not been confirmed. Continue to the payment QR, or check again if you have already paid.'
      : 'Payment has not been confirmed. Continue to GCash to authorize it, or check again if you have already paid.';
    const messageEl = dialog.querySelector('[data-gateway-message]');
    if (messageEl.textContent !== message) messageEl.textContent = message;
    dialog.querySelector('[data-gateway-continue]').hidden = !canContinue;
    dialog.querySelector('[data-gateway-refunds]').textContent = refunds.map(r => 'Refund ₱' + (r.amount_centavos / 100).toFixed(2) + ': ' + (data.status === 'refunded' && ['failed','rejected'].includes(r.status) ? 'Earlier unsuccessful attempt; refund now confirmed' : refundLabels[r.status] || 'Checking status')).join(' · ');
    dialog.querySelector('[data-gateway-refunds]').hidden = !(data.refunds || []).length;
    const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const claims=dialog.querySelector('[data-gateway-claims]'); claims.hidden=!claimable.length;
    claims.innerHTML=claimable.map(r=>'<a href="'+escape(r.transfer_link)+'" target="_blank" rel="noopener noreferrer">Claim refund '+escape((Number(r.amount_centavos)/100).toLocaleString('en-PH',{style:'currency',currency:'PHP'}))+'</a>').join('');
    const currentStatus = JSON.stringify([data.status, data.order_status, refunds]);
    if (lastStatus !== currentStatus) window.dispatchEvent(new CustomEvent('fmrc:orders-updated', { detail: {type: 'payment', orderId} }));
    lastStatus = currentStatus;
    shouldPoll = refundRequested || refundProcessing || closedPaid || (!data.exception && data.status === 'pending');
  };
  const poll = async ({interactive = false} = {}) => {
    clearTimeout(timer);
    if (!dialog?.open || !orderId || document.hidden || continuing) return;
    if (busy) { if (interactive) setBusy(true); return; }
    busy = true; const current = generation, requestedOrder = orderId;
    if (interactive) { checkoutError = ''; setBusy(true); }
    try {
      const data = await request('/customer/orders/' + requestedOrder + '/payment-status');
      if (current !== generation || !dialog.open) return;
      render(data); delay = 3000; failures = 0;
      const checked = dialog.querySelector('[data-gateway-checked]');
      checked.hidden = false;
      checked.textContent = 'Last checked at ' + new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}) + '. ' + dialog.querySelector('[data-gateway-status]').textContent + '.';
    } catch (e) {
      if (current !== generation || !dialog.open) return;
      failures++;
      dialog.querySelector('[data-gateway-checked]').hidden = true;
      showError(e.name === 'TimeoutError' || e.name === 'TypeError' ? 'We could not check your payment. Please try again.' : e.message);
      if (lastStatus === null) {
        dialog.querySelector('[data-gateway-status]').textContent = 'Status unavailable';
        dialog.querySelector('[data-gateway-message]').textContent = 'Your payment status could not be loaded. Use Check payment to try again.';
      }
      delay = Math.min(delay * 2, 30000);
    } finally {
      if (current === generation) {
        busy = false; setBusy(false);
        if (dialog.open && shouldPoll && failures < 3) timer = setTimeout(poll, delay);
      }
    }
  };
  const open = id => {
    ensure(); clearTimeout(timer); generation++; busy = false; continuing = false; checkoutError = '';
    orderId = String(id); lastStatus = null; delay = 3000; shouldPoll = true; failures = 0;
    dialog.querySelector('[data-gateway-title]').textContent = 'Payment details';
    dialog.querySelector('[data-gateway-message]').textContent = 'Checking your payment status\u2026';
    const status = dialog.querySelector('[data-gateway-status]');
    status.textContent = 'Checking payment'; status.dataset.state = 'loading';
    ['continue','instructions','refunds','claims','error','checked'].forEach(name => { dialog.querySelector('[data-gateway-' + name + ']').hidden = true; });
    setBusy(false);
    if (!dialog.open) dialog.showModal();
    void poll({interactive: true});
  };
  document.addEventListener('click', e => { const button = e.target.closest('[data-gateway-order]'); if (button) open(button.dataset.gatewayOrder); });
  ['focus','online'].forEach(type => window.addEventListener(type, poll));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  window.FMRCGatewayPayments = {open, redirect};
})();
