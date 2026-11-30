"use strict";

/**
 * Website Management -> Email Templates.
 *
 * One editor for every Gmail notification the system sends. The registry, the
 * compiled-in default wording and the rendered preview all come from the
 * backend (App\Support\EmailTemplate), so this file holds no copy of its own --
 * a template added in PHP shows up here without a front-end change.
 *
 * Only six parts per notification are editable: the header title, subtitle and
 * colour, the message heading and body, and the closing note. Order details,
 * OTP codes, buttons and the copyright line are code-owned and arrive through
 * the preview endpoint as read-only sample content.
 *
 * Saving reuses the untouched PUT /admin/site-settings, writing one JSON blob
 * per template under "email_tpl_{slug}". Restoring a default writes an empty
 * value, which the backend reads as "no override".
 */

const resolveApiBaseUrl = () => {
  const configured =
    window.APP_API_BASE_URL ||
    document
      .querySelector('meta[name="api-base-url"]')
      ?.getAttribute("content") ||
    "";

  if (configured.trim()) {
    return configured.replace(/\/+$/, "");
  }

  const protocol = String(window.location.protocol || "").toLowerCase();
  const hostname = String(window.location.hostname || "").toLowerCase();
  const origin = String(window.location.origin || "");
  const port = String(window.location.port || "");

  if (!/^https?:$/.test(protocol) || !hostname) {
    return "http://127.0.0.1:8000/api";
  }

  const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1";
  const isPort8000 = port === "8000";
  const isStandardWebPort = port === "" || port === "80" || port === "443";

  if (isPort8000 || (!isLocalHost && isStandardWebPort)) {
    return `${origin.replace(/\/+$/, "")}/api`;
  }

  if (isLocalHost) {
    return `${protocol}//${hostname}:8000/api`;
  }

  return `${origin.replace(/\/+$/, "")}/api`;
};

const API = resolveApiBaseUrl();

// Same channel reports.js uses for the letterhead. Saves still notify live
// consumers, while this editor only announces incoming changes until Refresh.
const SITE_SETTINGS_REALTIME_CHANNEL = "fmrc-site-settings-realtime";

const DEFAULT_KEY_PREFIX = "email_tpl_";
const DEFAULT_EDITABLE_PARTS = [
  "header_title",
  "header_subtitle",
  "header_color",
  "body_heading",
  "body_text",
  "footer_note",
];
const DEFAULT_CLEARABLE_PARTS = ["header_subtitle", "footer_note"];
const FALLBACK_COLOR = "#800000";
const RECEIPT_SLUG = "payment_confirmed";
const RECEIPT_LOGO = "../images/FMRC Logo.png";
const receiptSectionLabels = { details: "Payment details", items: "Order items", totals: "Payment totals" };

/** part name -> the input that holds it. */
const FIELD_IDS = {
  header_title: "emailTplHeaderTitle",
  header_subtitle: "emailTplHeaderSubtitle",
  header_color: "emailTplHeaderColorText",
  body_heading: "emailTplBodyHeading",
  body_text: "emailTplBodyText",
  footer_note: "emailTplFooterNote",
  receipt_subject: "receiptSubject",
};

/** Fields a token chip may be inserted into. */
const TOKEN_TARGETS = [
  "header_title",
  "header_subtitle",
  "body_heading",
  "body_text",
  "footer_note",
  "receipt_subject",
];

const token = () =>
  (window.AdminSession && window.AdminSession.getToken()) ||
  localStorage.getItem("auth_token");

const state = {
  keyPrefix: DEFAULT_KEY_PREFIX,
  groups: [],
  editableParts: DEFAULT_EDITABLE_PARTS.slice(),
  clearableParts: DEFAULT_CLEARABLE_PARTS.slice(),
  rows: [],
  bySlug: new Map(),
  activeSlug: "",
  search: "",
  saving: false, loaded: false, drafts: new Map(), resets: new Set(),
  previewTimer: 0,
  previewSeq: 0,
  previewAbort: null,
  previewPdfUrl: "",
  previewFormat: "email",
  receiptLogo: "",
  receiptUploadId: 0,
  receiptUploading: false,
  lastTokenTarget: "body_text",
};

const el = (id) => document.getElementById(id);
const footerFields = ['facebook_url', 'website_url', 'phone'];
const currentFooter = () => Object.fromEntries(footerFields.map(key => [key, String(el('emailContact_'+key)?.value || '').trim()]));
const footerDirty = () => Boolean(state.footer) && (state.footerReset ? Boolean(state.footer.saved) : JSON.stringify(currentFooter()) !== JSON.stringify(state.footer.effective));
const fillFooter = values => footerFields.forEach(key => { if (el('emailContact_'+key)) el('emailContact_'+key).value = values[key] || ''; });

const escHtml = (value) => {
  const holder = document.createElement("div");
  holder.textContent = value === undefined || value === null ? "" : value;
  return holder.innerHTML;
};

/** Mirrors the backend colour guard: anything else falls back to maroon. */
const safeColor = (value, fallback = FALLBACK_COLOR) => {
  const raw = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fallback;
};

const setStatus = (message, isError = false) => {
  const node = el("emailTemplateStatus");
  if (!node) return;
  node.textContent = message;
  node.classList.toggle("is-error", Boolean(isError));
};

const setPreviewState = (message) => {
  const node = el("emailTemplatePreviewState");
  if (node) node.textContent = message;
};

const setButtonPending = (button, pending, label) => {
  if (!button) return;
  if (pending) {
    if (!button.dataset.idleHtml) button.dataset.idleHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${escHtml(label)}`;
    return;
  }
  button.disabled = false;
  if (button.dataset.idleHtml) {
    button.innerHTML = button.dataset.idleHtml;
    delete button.dataset.idleHtml;
  }
};

/**
 * The saved override merged over the defaults, using the same rule the backend
 * merge() applies: a blank saved value only wins for the two optional lines, so
 * a cleared heading or body can never ship an empty email.
 */
const partsOf = (row) => {
  const defaults = row?.defaults || {};
  const saved = row?.saved || {};
  const out = {};

  state.editableParts.forEach((part) => {
    const has = typeof saved[part] === "string";
    const value = has ? saved[part] : "";
    const blankAllowed = state.clearableParts.includes(part);
    out[part] =
      has && (value.trim() !== "" || blankAllowed)
        ? value
        : String(defaults[part] ?? "");
  });

  out.header_color = safeColor(
    out.header_color,
    safeColor(defaults.header_color),
  );
  if (defaults.receipt_design) {
    out.receipt_design = {
      ...defaults.receipt_design,
      ...saved.receipt_design,
      labels: { ...defaults.receipt_design.labels, ...saved.receipt_design?.labels },
    };
  }
  return out;
};

const showReceiptLogo = message => {
  el("receiptLogoPreview").src = state.receiptLogo || RECEIPT_LOGO;
  el("restoreReceiptLogo").disabled = !state.receiptLogo;
  el("receiptLogoStatus").textContent = message || (state.receiptLogo ? "Custom receipt logo" : "FMRC logo in use. Choose a PNG or JPEG to replace it.");
};

const fillReceiptFields = (row, design) => {
  if (!el("receiptDesignFields")) return;
  const enabled = Boolean(design);
  el("receiptDesignFields").hidden = !enabled;
  el("receiptPreviewToolbar").hidden = !enabled;
  el("emailTplBodyHeadingLabel").textContent = enabled ? "Receipt title" : "Message heading";
  el("emailTplHeaderColorLabel").textContent = enabled ? "Header and accent color" : "Header color";
  el("emailTemplateEditableNote").textContent = enabled
    ? "One design is used in the email and attached PDF. Payment details and totals come from the confirmed order. Saved designs apply to newly confirmed payments."
    : "Edit the header, message and closing note. Order details, codes and buttons are filled in automatically.";
  state.receiptUploadId++;
  state.receiptUploading = false;
  el("receiptLogoFile").value = "";
  if (!enabled) return;

  el("receiptSubject").value = design.subject;
  el("receiptButtonLabel").value = design.button_label;
  el("receiptSurfaceColor").value = design.surface_color;
  state.receiptLogo = design.logo;
  showReceiptLogo();
  const positions = design.section_order.map((section, index) => `
    <div class="field-stack">
      <label for="receiptPosition${index}">Position ${index + 1}</label>
      <select class="wm-input" id="receiptPosition${index}" data-receipt-position="${section}">
        ${Object.entries(receiptSectionLabels).map(([key, label]) => `<option value="${key}"${key === section ? " selected" : ""}>${label}</option>`).join("")}
      </select>
    </div>`);
  el("receiptSectionOrder").innerHTML = positions.join("");
  el("receiptLabelFields").innerHTML = Object.entries(row.defaults.receipt_design.labels).map(([key, label]) => `
    <div class="field-stack">
      <label for="receiptLabel_${escHtml(key)}">${escHtml(label)} label</label>
      <input class="wm-input" type="text" id="receiptLabel_${escHtml(key)}" data-receipt-label="${escHtml(key)}" value="${escHtml(design.labels[key])}" maxlength="48" required />
    </div>`).join("");
};

const changeReceiptLogo = async input => {
  const file = input.files?.[0];
  if (!file) return;
  const uploadId = ++state.receiptUploadId;
  state.receiptUploading = true;
  syncDirty();
  el("receiptLogoStatus").textContent = "Preparing logo…";
  const source = URL.createObjectURL(file);
  try {
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      throw new Error("Choose a PNG or JPEG image up to 5 MB.");
    }
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let logo = "";
    for (const limit of [256, 192, 120]) {
      const scale = Math.min(1, limit / image.naturalWidth, limit / image.naturalHeight);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      logo = canvas.toDataURL("image/png");
      if (logo.length <= 87406) break;
    }
    if (logo.length > 87406) throw new Error("This logo is too detailed. Choose a smaller image.");
    if (uploadId !== state.receiptUploadId) return;
    state.receiptLogo = logo;
    showReceiptLogo("Logo ready. Save All Changes to use it on new receipts.");
    requestPreview();
  } catch (error) {
    if (uploadId === state.receiptUploadId) showReceiptLogo(error.message || "The logo could not be read.");
  } finally {
    URL.revokeObjectURL(source);
    if (uploadId === state.receiptUploadId) {
      input.value = "";
      state.receiptUploading = false;
      syncDirty();
    }
  }
};

const previewIsPdf = () => Boolean(el("receiptPdfPreview") && state.bySlug.get(state.activeSlug)?.defaults?.receipt_design) && state.previewFormat === "pdf";

const clearReceiptPdf = () => {
  if (state.previewPdfUrl) URL.revokeObjectURL(state.previewPdfUrl);
  state.previewPdfUrl = "";
  el("receiptPdfPreview").removeAttribute("src");
  el("openReceiptPreviewPdf").removeAttribute("href");
  el("openReceiptPreviewPdf").hidden = true;
};

const syncPreviewFormat = () => {
  if (!el("receiptPreviewToolbar")) return;
  const pdf = previewIsPdf();
  el("emailTemplatePreview").hidden = pdf;
  el("receiptPdfPreview").hidden = !pdf;
  el("receiptPreviewSubject").hidden = true;
  clearReceiptPdf();
  el("receiptPreviewToolbar").querySelectorAll("[data-receipt-format]").forEach(button => {
    const selected = button.dataset.receiptFormat === state.previewFormat;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("btn-secondary", !selected);
  });
};

const hasOverride = (row) =>
  Boolean(row?.saved && Object.keys(row.saved).length > 0);

const groupOrder = () =>
  state.groups.length
    ? state.groups
    : Array.from(new Set(state.rows.map((row) => row.group)));

const matchesSearch = (row) =>
  !state.search ||
  `${row.label} ${row.group} ${row.slug}`.toLowerCase().includes(state.search);

const renderList = () => {
  const list = el("emailTemplateList");
  if (!list) return;

  const visible = state.rows.filter(matchesSearch);
  const count = el("emailTemplateCount");
  if (count) {
    count.textContent = state.rows.length
      ? `${visible.length}/${state.rows.length}`
      : "";
  }

  if (!visible.length) {
    list.innerHTML = `<p class="et-hint">No templates match your search.</p>`;
    return;
  }

  const html = [];
  groupOrder().forEach((group) => {
    const rows = visible.filter((row) => row.group === group);
    if (!rows.length) return;
    html.push(`<span class="et-group-label">${escHtml(group)}</span>`);
    rows.forEach((row) => {
      const active = row.slug === state.activeSlug ? " active" : "";
      const edited = hasOverride(row) ? " edited" : "";
      const hint = hasOverride(row) ? "Edited" : "Original wording";
      html.push(
        `<button type="button" class="et-item${active}${edited}" data-slug="${escHtml(row.slug)}" aria-pressed="${row.slug === state.activeSlug}" title="${hint}">` +
          `<span class="et-dot"></span><span>${escHtml(row.label)}</span></button>`,
      );
    });
  });

  list.innerHTML = html.join("");
};

const renderTokens = (row) => {
  const holder = el("emailTemplateTokens");
  if (!holder) return;
  const tokens = Array.isArray(row?.tokens) ? row.tokens : [];
  holder.innerHTML = tokens.length
    ? tokens
        .map(
          (name) =>
            `<button type="button" class="et-token" data-token="${escHtml(name)}">{${escHtml(name)}}</button>`,
        )
        .join("")
    : `<span class="et-hint">This notification has no insertable details.</span>`;
};

const currentParts = () => {
  const row = state.bySlug.get(state.activeSlug);
  const out = {};
  state.editableParts.forEach((part) => {
    out[part] = String(el(FIELD_IDS[part])?.value ?? "");
  });
  out.header_color = safeColor(
    out.header_color,
    safeColor(row?.defaults?.header_color),
  );
  if (row?.defaults?.receipt_design) {
    for (const part of state.editableParts) out[part] = out[part].trim();
    if (!el("receiptDesignFields")) {
      out.receipt_design = partsOf(state.resets.has(row.slug) ? { ...row, saved: {} } : row).receipt_design;
      return out;
    }
    out.receipt_design = {
      subject: el("receiptSubject").value.trim(),
      surface_color: el("receiptSurfaceColor").value,
      button_label: el("receiptButtonLabel").value.trim(),
      logo: state.receiptLogo,
      section_order: [...el("receiptSectionOrder").querySelectorAll("select")].map(input => input.value),
      labels: Object.fromEntries([...el("receiptLabelFields").querySelectorAll("input")].map(input => [input.dataset.receiptLabel, input.value.trim()])),
    };
  }
  return out;
};

const sameParts = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const rememberActive = () => {
  const row = state.bySlug.get(state.activeSlug);
  if (!row) return;
  const now = currentParts();
  if (state.resets.has(row.slug)) {
    const defaults = partsOf({ ...row, saved: {} });
    if (sameParts(defaults, now)) return;
    state.resets.delete(row.slug);
  }
  if (!sameParts(partsOf(row), now)) state.drafts.set(row.slug, now);
  else state.drafts.delete(row.slug);
};
const isDirty = () => state.drafts.size > 0 || state.resets.size > 0 || footerDirty();

/** What the status line reads while the form matches what is stored. */
const savedStatusMessage = (row) =>
  hasOverride(row)
    ? "Showing your saved template."
    : "Showing the original template.";

/**
 * Keep the status line honest about unsaved work. The preview updates as you
 * type, so without this an admin can read an edited preview and believe it is
 * already live.
 */
const syncDirty = () => {
  rememberActive();
  const save = el("emailTemplateSaveBtn");
  if (save) save.disabled = state.saving || state.receiptUploading || !state.loaded || !isDirty();
  const row = state.bySlug.get(state.activeSlug);
  if (!row) return;
  el("emailTemplateResetBtn").disabled = state.saving || state.resets.has(row.slug) || (!hasOverride(row) && !state.drafts.has(row.slug));
  setStatus(
    isDirty()
      ? "Unsaved changes. Choose Save All Changes to apply all edited templates."
      : savedStatusMessage(row),
  );
};

const selectTemplate = (slug) => {
  const row = state.bySlug.get(slug);
  if (!row) return;

  state.activeSlug = slug;
  const parts = state.drafts.get(slug) || partsOf(state.resets.has(slug) ? { ...row, saved: {} } : row);
  const edited = hasOverride(row);

  const title = el("emailTemplateTitle");
  if (title) title.textContent = row.label;

  const chip = el("emailTemplateGroup");
  if (chip) {
    chip.textContent = row.group || "";
    chip.style.display = row.group ? "" : "none";
  }

  const hint = el("emailTemplateHint");
  if (hint) {
    hint.textContent = edited
      ? "This template uses your saved settings."
      : "This template uses FMRC’s default settings.";
  }

  const form = el("emailTemplateForm");
  if (form) form.style.display = "";

  state.editableParts.forEach((part) => {
    const input = el(FIELD_IDS[part]);
    if (input) input.value = parts[part] ?? "";
  });
  const picker = el("emailTplHeaderColor");
  if (picker) picker.value = safeColor(parts.header_color);
  fillReceiptFields(row, parts.receipt_design);
  syncPreviewFormat();

  renderTokens(row);
  state.lastTokenTarget = "body_text";

  const saveBtn = el("emailTemplateSaveBtn");
  if (saveBtn) saveBtn.disabled = true;
  const resetBtn = el("emailTemplateResetBtn");
  if (resetBtn) resetBtn.disabled = !edited && !state.drafts.has(slug);

  setStatus(savedStatusMessage(row));
  renderList();
  requestPreview(true);
};

const insertToken = (name) => {
  const part = TOKEN_TARGETS.includes(state.lastTokenTarget)
    ? state.lastTokenTarget
    : "body_text";
  const input = el(FIELD_IDS[part]);
  if (!input) return;

  const chunk = `{${name}}`;
  const start = Number.isInteger(input.selectionStart)
    ? input.selectionStart
    : input.value.length;
  const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : start;

  input.value = `${input.value.slice(0, start)}${chunk}${input.value.slice(end)}`;
  const caret = start + chunk.length;
  input.focus();
  try {
    input.setSelectionRange(caret, caret);
  } catch {
    /* type="color" and friends have no selection range */
  }
  requestPreview();
};

/**
 * Render through the real backend renderer so the iframe shows exactly what a
 * recipient gets -- including the code-owned blocks this page cannot edit.
 */
const renderPreview = (...args) => window.AdminWebsiteLoading
  ? window.AdminWebsiteLoading.during(() => renderPreviewData(...args), el("emailTemplatePreview")?.closest(".wm-section"))
  : renderPreviewData(...args);

const renderPreviewData = async () => {
  const slug = state.activeSlug;
  if (!slug) return;

  const authToken = token();
  if (!authToken) {
    setPreviewState("Preview unavailable");
    return;
  }

  const seq = ++state.previewSeq;
  const abort = new AbortController();
  state.previewAbort = abort;
  const parts = currentParts();
  const format = previewIsPdf() ? "pdf" : "email";
  const example = el("receiptPreviewExample")?.value || "catalog";
  setPreviewState("Updating...");

  try {
    const response = await fetch(`${API}/admin/email-templates/preview`, {
      method: "POST",
      signal: abort.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: format === "pdf" ? "application/json, application/pdf" : "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ slug, parts, ...(parts.receipt_design ? { format, example } : {}), ...(state.footer ? {contact_footer:currentFooter()} : {}) }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(
        body?.message ||
          (response.status === 403
            ? "Admin access is required to preview email templates."
            : "The preview could not be rendered."),
      );
    }
    if (format === "pdf") {
      const pdf = await response.blob();
      if (pdf.type !== "application/pdf" || await pdf.slice(0, 5).text() !== "%PDF-") throw new Error("The PDF preview could not be opened.");
      if (abort.signal.aborted || seq !== state.previewSeq || slug !== state.activeSlug) return;
      clearReceiptPdf();
      state.previewPdfUrl = URL.createObjectURL(pdf);
      el("receiptPdfPreview").src = state.previewPdfUrl;
      el("openReceiptPreviewPdf").href = state.previewPdfUrl;
      el("openReceiptPreviewPdf").hidden = false;
    } else {
      const preview = (await response.json())?.data;
      if (abort.signal.aborted || seq !== state.previewSeq || slug !== state.activeSlug) return;
      el("emailTemplatePreview").srcdoc = String(preview?.html || "");
      const subject = el("receiptPreviewSubject");
      if (subject) {
        subject.hidden = !preview?.subject;
        subject.textContent = preview?.subject || "";
      }
    }
    setPreviewState("Sample content");
  } catch (error) {
    if (abort.signal.aborted || seq !== state.previewSeq) return;
    setPreviewState("Preview unavailable");
    setStatus(error?.message || "The preview could not be rendered.", true);
  }
};

const requestPreview = (immediate = false) => {
  syncDirty();
  state.previewAbort?.abort();
  window.clearTimeout(state.previewTimer);
  state.previewTimer = window.setTimeout(renderPreview, immediate ? 0 : previewIsPdf() ? 700 : 450);
};

const broadcastUpdate = () => {
  if (typeof window.BroadcastChannel !== "function") return;
  try {
    const channel = new window.BroadcastChannel(SITE_SETTINGS_REALTIME_CHANNEL);
    channel.postMessage({ type: "updated" });
    channel.close();
  } catch {
    /* best effort only */
  }
};

/**
 * Save (or restore) one template through the untouched PUT /admin/site-settings.
 * Restoring writes an empty value, which the backend reads as "no override" and
 * falls back to the compiled-in default wording.
 */
const persist = async (isReset) => {
  if (state.saving || state.receiptUploading || !state.loaded) return;
  rememberActive();
  const row = state.bySlug.get(state.activeSlug);
  if (!row) return;
  if (isReset) {
    state.drafts.delete(row.slug);
    if (hasOverride(row)) state.resets.add(row.slug); else state.resets.delete(row.slug);
    selectTemplate(row.slug); return;
  }
  if (!isDirty()) return;
  const submitted = new Map(state.drafts), resets = new Set(state.resets);
  const changedReceipt = submitted.has(RECEIPT_SLUG) || resets.has(RECEIPT_SLUG);
  const changedFooter = footerDirty(), footerDraft = currentFooter(), resetFooter = state.footerReset;
  if (changedFooter && !resetFooter && footerFields.some(key => !el('emailContact_'+key).reportValidity())) return;
  const payload = Object.fromEntries([...submitted].map(([slug, parts]) => [state.keyPrefix + slug, JSON.stringify(parts)]));
  if (changedFooter) payload[state.footer.key] = resetFooter ? '' : JSON.stringify(footerDraft);
  resets.forEach(slug => { payload[state.keyPrefix + slug] = ''; });
  state.saving = true;
  el('emailTemplateForm').inert = true;
  if (el('emailContactsCard')) el('emailContactsCard').inert = true;
  setButtonPending(el('emailTemplateSaveBtn'), true, 'Saving...');
  try {
    const response = await fetch(`${API}/admin/site-settings`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(payload),
    });
    if (!response.ok) { const error = await response.json().catch(()=>({})); throw new Error(response.status === 401 || response.status === 403 ? 'Sign in with an authorized Admin account before saving.' : error.message || 'Your template changes could not be saved. Please try again.'); }
    if (changedFooter || changedReceipt) {
      const check = await fetch(`${API}/admin/email-templates`, {headers:{Accept:'application/json',Authorization:'Bearer '+token()},cache:'no-store'});
      const verified = check.ok ? (await check.json())?.data : null;
      const contacts = verified?.contact_footer;
      const receipt = verified?.templates?.find(template => template.slug === RECEIPT_SLUG);
      const verifiedReceipt = !changedReceipt || (receipt && (resets.has(RECEIPT_SLUG) ? !hasOverride(receipt) : sameParts(partsOf(receipt), submitted.get(RECEIPT_SLUG))));
      const verifiedFooter = !changedFooter || (contacts && (resetFooter ? !contacts.saved : sameParts(contacts.effective, footerDraft)));
      if (!verifiedReceipt || !verifiedFooter) throw new Error('The save could not be confirmed. Your edits are kept here.');
      if (changedFooter) {
        state.footer = contacts;
        state.footerReset = false;
        fillFooter(contacts.effective);
      }
    }
    submitted.forEach((parts, slug) => { state.bySlug.get(slug).saved = { ...parts }; });
    resets.forEach(slug => { state.bySlug.get(slug).saved = {}; });
    state.drafts.clear(); state.resets.clear();
    state.saving = false; selectTemplate(state.activeSlug);
    broadcastUpdate(); window.showAdminPopup?.('All email template changes saved.', { title: 'Saved!', type: 'success' });
  } catch (error) {
    setStatus('Template changes could not be saved. Your edits are kept here. Please try again.', true);
    window.showAdminPopup?.(error.message || 'Please try saving again.', { title: 'Changes Not Saved', type: 'error' });
  } finally {
    state.saving = false; el('emailTemplateForm').inert = false;
    if (el('emailContactsCard')) el('emailContactsCard').inert = false;
    setButtonPending(el('emailTemplateSaveBtn'), false);
    el('emailTemplateSaveBtn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save All Changes'; syncDirty();
  }
};

const loadTemplates = (...args) => {
  const work = () => window.AdminWebsiteLoading ? window.AdminWebsiteLoading.during(() => loadTemplatesData(...args)) : loadTemplatesData(...args);
  return window.AdminWebsiteDraft ? window.AdminWebsiteDraft.confirmDiscard(work) : work();
};

const loadTemplatesData = async ({ keepActive = true } = {}) => {
  const list = el("emailTemplateList");
  const authToken = token();

  if (!authToken) {
    if (list) {
      list.innerHTML = `<p class="et-hint">Sign in with an Admin account to edit email templates.</p>`;
    }
    setStatus(
      "Your session expired. Sign in again to edit the email templates.",
      true,
    );
    return;
  }

  try {
    const response = await fetch(`${API}/admin/email-templates`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(
        body?.message ||
          (response.status === 403
            ? "Admin access is required to edit email templates."
            : "The email templates could not be loaded."),
      );
    }

    const data = (await response.json())?.data;
    if (!data || !Array.isArray(data.templates)) throw new Error('Template content unavailable.');
    state.loaded = true; state.drafts.clear(); state.resets.clear();
    state.footer = data.contact_footer || null; state.footerReset = false;
    if (state.footer) fillFooter(state.footer.effective);
    if (el('emailContactsFields')) el('emailContactsFields').disabled = !state.footer;
    state.keyPrefix =
      typeof data.key_prefix === "string" && data.key_prefix
        ? data.key_prefix
        : DEFAULT_KEY_PREFIX;
    state.groups = Array.isArray(data.groups) ? data.groups : [];
    state.editableParts = Array.isArray(data.editable_parts)
      ? data.editable_parts.filter((part) => FIELD_IDS[part])
      : DEFAULT_EDITABLE_PARTS.slice();
    if (!state.editableParts.length) {
      state.editableParts = DEFAULT_EDITABLE_PARTS.slice();
    }
    state.clearableParts = Array.isArray(data.clearable_parts)
      ? data.clearable_parts
      : DEFAULT_CLEARABLE_PARTS.slice();
    state.rows = Array.isArray(data.templates) ? data.templates : [];
    window.AdminPageNotice.clear("emails");
    state.bySlug = new Map(state.rows.map((row) => [row.slug, row]));

    const wanted =
      keepActive && state.bySlug.has(state.activeSlug)
        ? state.activeSlug
        : state.rows[0]?.slug || "";
    state.activeSlug = "";
    renderList();
    if (wanted) {
      selectTemplate(wanted);
    } else {
      setStatus("No notifications are registered.", true);
    }
  } catch (error) {
    const message =
      error?.message || "The email templates could not be loaded.";
    window.AdminPageNotice.show(error, { key: "emails", retry: () => { void loadTemplates(); } });
    if (list) list.innerHTML = `<p class="et-hint">Notifications unavailable.</p>`;
    setStatus("Notifications unavailable.", true);
  }
};

const requestSelect = slug => {
  if (state.saving || slug === state.activeSlug) return;
  rememberActive(); selectTemplate(slug);
};

document.addEventListener("DOMContentLoaded", () => {
  for (const id of ["receiptButtonLabel", "receiptSurfaceColor", "receiptLabelFields"]) {
    el(id)?.addEventListener("input", () => requestPreview());
  }
  el("receiptSectionOrder")?.addEventListener("change", event => {
    const moved = event.target.closest("[data-receipt-position]");
    if (!moved) return;
    const fields = [...el("receiptSectionOrder").querySelectorAll("select")];
    const other = fields.find(input => input !== moved && input.value === moved.value);
    if (other) other.value = moved.dataset.receiptPosition;
    fields.forEach(input => { input.dataset.receiptPosition = input.value; });
    requestPreview(true);
  });
  el("receiptLogoFile")?.addEventListener("change", event => void changeReceiptLogo(event.target));
  el("restoreReceiptLogo")?.addEventListener("click", () => {
    state.receiptUploadId++;
    state.receiptUploading = false;
    state.receiptLogo = "";
    el("receiptLogoFile").value = "";
    showReceiptLogo();
    requestPreview();
  });
  el("receiptPreviewExample")?.addEventListener("change", () => requestPreview(true));
  el("receiptPreviewToolbar")?.addEventListener("click", event => {
    const button = event.target.closest("[data-receipt-format]");
    if (!button || state.previewFormat === button.dataset.receiptFormat) return;
    state.previewFormat = button.dataset.receiptFormat;
    syncPreviewFormat();
    requestPreview(true);
  });
  footerFields.forEach(key => el('emailContact_'+key)?.addEventListener('input',()=>{state.footerReset=false;requestPreview();}));
  el('emailContactsRestore')?.addEventListener('click',()=>{
    if (!state.footer || state.saving) return;
    window.showAdminConfirmPopup?.('Use the published website contacts in the shared email footer? Apply with Save All Changes.', {title:'Restore Contact Defaults',confirmText:'Restore',onConfirm:()=>{state.footerReset=true;fillFooter(state.footer.defaults);requestPreview();}});
  });
  el('emailTplColorSwatches')?.querySelectorAll('[data-color]').forEach(button => button.setAttribute('aria-label','Use header color '+button.dataset.color));
  window.AdminWebsiteDraft?.register({ isDirty, busy: () => state.saving });
  const search = el("emailTemplateSearch");
  search?.addEventListener("input", () => {
    state.search = String(search.value || "")
      .trim()
      .toLowerCase();
    renderList();
  });

  el("emailTemplateList")?.addEventListener("click", (event) => {
    const button = event.target.closest?.(".et-item[data-slug]");
    if (button) requestSelect(button.dataset.slug || "");
  });

  el("emailTemplateTokens")?.addEventListener("click", (event) => {
    const chip = event.target.closest?.(".et-token[data-token]");
    if (chip) insertToken(chip.dataset.token || "");
  });

  TOKEN_TARGETS.forEach((part) => {
    const input = el(FIELD_IDS[part]);
    if (!input) return;
    input.addEventListener("focus", () => {
      state.lastTokenTarget = part;
    });
    input.addEventListener("input", () => requestPreview());
  });

  const picker = el("emailTplHeaderColor");
  const colorText = el("emailTplHeaderColorText");

  picker?.addEventListener("input", () => {
    if (colorText) colorText.value = safeColor(picker.value);
    requestPreview();
  });

  colorText?.addEventListener("input", () => {
    const raw = String(colorText.value || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw) && picker) picker.value = raw.toLowerCase();
    requestPreview();
  });

  colorText?.addEventListener("blur", () => {
    // Anything unparseable snaps back to the colour actually being previewed,
    // so the field can never disagree with the email.
    const fixed = safeColor(colorText.value, safeColor(picker?.value));
    colorText.value = fixed;
    if (picker) picker.value = fixed;
  });

  el("emailTplColorSwatches")?.addEventListener("click", (event) => {
    const swatch = event.target.closest?.(".et-swatch[data-color]");
    if (!swatch) return;
    const color = safeColor(swatch.dataset.color);
    if (colorText) colorText.value = color;
    if (picker) picker.value = color;
    requestPreview();
  });

  el("emailTemplateSaveBtn")?.addEventListener("click", () => {
    const row = state.bySlug.get(state.activeSlug);
    if (!row) return;
    window.showAdminConfirmPopup?.(
      'Save all edited email templates and receipt settings?',
      {
        title: "Save All Changes",
        confirmText: "Save",
        onConfirm: () => void persist(false),
      },
    );
  });

  el("emailTemplateResetBtn")?.addEventListener("click", () => {
    const row = state.bySlug.get(state.activeSlug);
    if (!row) return;
    window.showAdminConfirmPopup?.(
      `Restore the default settings for "${row.label}" in this draft? Apply them with Save All Changes.`,
      {
        title: "Restore Default",
        confirmText: "Restore",
        onConfirm: () => void persist(true),
      },
    );
  });

  // Incoming saves announce updates without fetching or replacing the current
  // editor. Initial load, manual Refresh, and template actions own all reads.
  if (typeof window.BroadcastChannel === "function") {
    try {
      const channel = new window.BroadcastChannel(
        SITE_SETTINGS_REALTIME_CHANNEL,
      );
      channel.addEventListener("message", (event) => {
        if (event?.data?.type !== "updated") return;
        setStatus(
          "Website settings changed in another tab. Use Refresh to load the latest templates. Your current wording is kept here.",
        );
      });
    } catch {
      /* best effort only */
    }
  }

  void loadTemplates({ keepActive: false });
});
