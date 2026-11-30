// Real canonical portal scripts and dialogs with an isolated persistent API fixture.
// Pricing, authorization and database persistence are verified in ShippingQuotesTest.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../../..');
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function connect(url){
  const socket=new WebSocket(url),pending=new Map();let id=0;
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=({data})=>{const reply=JSON.parse(data),job=pending.get(reply.id);if(!job)return;pending.delete(reply.id);reply.error?job.reject(Error(JSON.stringify(reply.error))):job.resolve(reply.result);};
  return {send(method,params={}){return new Promise((resolve,reject)=>{const key=++id,timer=setTimeout(()=>{pending.delete(key);reject(Error(method));},15000);pending.set(key,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});socket.send(JSON.stringify({id:key,method,params}));});},close(){socket.close();}};
}
test('optional appointment products preserve drafts and share the existing modal design',{skip:!fs.existsSync(chrome),timeout:420000},async()=>{
  const artifacts=fs.mkdtempSync(path.join(os.tmpdir(),'fmrc-appointment-products-'));
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const nextDay=(date,count)=>{const day=new Date(date+'T12:00:00+08:00');day.setUTCDate(day.getUTCDate()+count);while([0,6].includes(day.getUTCDay()))day.setUTCDate(day.getUTCDate()+1);return day.toISOString().slice(0,10);};
  const bookedDate=nextDay(today,8),newDate=nextDay(bookedDate,1),slots=[{id:1,label:'9:00 - 10:00 AM',type:'AM',sort_order:1,is_active:true},{id:2,label:'10:00 - 11:00 AM',type:'AM',sort_order:2,is_active:true}];
  const profile={id:33,role:'customer',name:'Maria Santos',first_name:'Maria',last_name:'Santos',email:'maria@gmail.com',phone_number:'09171234567'};
  let appointment=null,meetingWrites=0,reschedules=0,downloads=0,booking=null,failCalendar=false,emptyList=false,extraAppointments=[];
  let draftWrites=0,failDraft=true;
  const brief={service_id:2,name:'Personal desk sign',description:'Maroon personalized sign',quantity:5,dimensions:'20 x 8 cm',material:'PLA',colors:'Maroon',finish:'Matte',instructions:'',needs_advice:false};
  let job={id:71,online_payment_available:false,appointment_id:51,service_id:2,service_name:'3D Printing',request_key:'fixture-key',state:'awaiting_consultation',stage:'Awaiting consultation',revision:0,requirements:brief,booking:{},files:[],messages:[],quotations:[],orders:[],follow_ups:[],activity:[],next_action:'Attend your consultation.'};
  let quoteWrites=0,cashWrites=0,cacheProgress=false,rejectOutcome=false,provinceFailures=0,slowCity=false,failQuotation=false,failedQuoteKey=null;
  let messageFailure='',messagePosts=0,messageDelay=0,failChatReads=false,fixtureTheme='light';
  const agreementFixture={specifications:brief,service:'3D Printing',design_notes:'Approved desk sign layout',proof_file_ids:[],unit_price:200,product_subtotal:1000,shipping_fee:0,total:1000,lead_time:'Five working days',fulfillment_type:'pickup',delivery:{}};
  const customOrder={id:81,order_no:'ORD-000081',customer_name:'Maria Santos',customer_contact:'09171234567',product_name:brief.name,quantity:5,total_amount:1000,total_label:'PHP 1,000.00',subtotal_amount:1000,shipping_fee:0,payment_method:'Cash at FMRC',payment_status:'pending',lifecycle_status:'incoming',customer_stage:'to_pay',fulfillment_type:'pickup',order_type:'custom',items:[{product_name:brief.name,quantity:5,unit_price:200,line_total:1000}],tracking_events:[],created_at:new Date().toISOString(),custom_product:{job_id:71,appointment_id:51,appointment_reference:'AP-00051',service:'3D Printing',quotation_version:1,stage:'Awaiting payment',revision:0,cash_entries:[],available_actions:{record_cash:true},agreement:agreementFixture}};
  const server=http.createServer(async(req,res)=>{
    const route=decodeURIComponent(new URL(req.url,'http://localhost').pathname),role=String(req.headers.authorization||'').includes('staff')?'staff':String(req.headers.authorization||'').includes('customer')?'customer':'admin';
    const json=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':cacheProgress&&req.method==='GET'&&(route==='/api/appointments'||route.endsWith('/appointment-products/71'))?'public, max-age=60':'no-store'});res.end(JSON.stringify(data));};
    if(route.startsWith('/api/')){
      if(route==='/api/psgc/regions')return json([{code:'0500000000',name:'Region V (Bicol Region)'},{code:'1300000000',name:'National Capital Region (NCR)'}]);
      if(route==='/api/psgc/provinces'){await pause(140);if(provinceFailures-- > 0)return json({message:'Province lookup unavailable.'},502);return json([{code:'0501600000',name:'Camarines Norte'},{code:'0500500000',name:'Albay'}]);}
      if(route==='/api/psgc/provinces/0501600000/cities-municipalities'){await pause(slowCity?650:90);return json([{code:'0501603000',name:'Daet'},{code:'0501604000',name:'Mercedes'}]);}
      if(route==='/api/psgc/provinces/0500500000/cities-municipalities')return json([{code:'0500506000',name:'City of Legazpi'}]);
      if(route==='/api/psgc/regions/1300000000/cities-municipalities')return json([{code:'1380100000',name:'City of Manila'}]);
      if(route==='/api/psgc/cities-municipalities/0501603000/barangays')return json([{code:'0501603001',name:'Alawihao'},{code:'0501603002',name:'Bagasbas'}]);
      if(route==='/api/psgc/cities-municipalities/0500506000/barangays')return json([{code:'0500506001',name:'Bogtong'}]);
      if(route==='/api/psgc/cities-municipalities/1380100000/barangays')return json([{code:'1380101001',name:'Barangay 1'}]);
      if(route==='/api/appointment-products/availability')return json({data:{enabled:true,schema_ready:true,services:[{id:2,title:'3D Printing'},{id:3,title:'3D Scanning'},{id:4,title:'Heatpress'}]}});
      if(route==='/api/customer/appointment-products/drafts'&&req.method==='POST'){draftWrites++;if(failDraft){failDraft=false;return json({message:'The connection was interrupted. Your entries are still here.'},503);}return json({message:'Draft saved. No time is reserved.',data:{...job,state:'draft',revision:0}});}
      if(route==='/api/customer/appointment-products/drafts')return json({data:[]});
      if(route.endsWith('/appointment-products/71'))return failChatReads?json({message:'Connection interrupted.'},503):json({data:job});
      if(route.endsWith('/appointment-products/71/messages')){
        messagePosts++;const chunks=[];for await(const chunk of req)chunks.push(chunk);
        const form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:Buffer.concat(chunks)}).formData();
        const key=form.get('request_key'),existing=job.messages.find(m=>m.client_request_key===key),files=form.getAll('attachments[]');
        if(messageFailure==='before'){messageFailure='';return json({message:'Connection interrupted.'},503);}
        let saved=existing;
        if(!saved){saved={id:Math.max(0,...job.messages.map(m=>m.id))+1,sender_id:role==='customer'?33:role==='admin'?11:12,sender_name:role==='customer'?'Maria Santos':role==='admin'?'Alex Reyes':'Jamie Cruz',sender_role:role,body:form.get('body'),client_request_key:key,created_at:new Date().toISOString()};job.messages.push(saved);for(const f of files)job.files.push({id:Math.max(0,...job.files.map(f=>f.id))+1,name:f.name,size:f.size,message_id:saved.id});}
        if(messageFailure==='after'){messageFailure='';return json({message:'Response lost after storage.'},503);}
        await pause(messageDelay);return json({message:'Message sent.',message_id:saved.id,data:job});
      }
      if(/\/appointment-products\/71\/files\/\d+$/.test(route)){downloads++;res.writeHead(200,{'Content-Type':'application/octet-stream'});res.end('ISO-10303-21;');return;}
      const read=async()=>{let body='';for await(const chunk of req)body+=chunk;return JSON.parse(body||'{}');};
      const copy=()=>JSON.parse(JSON.stringify(job));
      if(route==='/api/commerce/policy'){await pause(180);return json({data:{version:'fixture-policy',terms_text:'Production begins after full payment.',refund_text:'Contact FMRC for assistance.'}});}
      if(route==='/api/admin/appointment-products/71/outcome'){const input=await read();if(rejectOutcome)return json({message:'Complete an attended consultation before confirming the product discussion.'},422);assert(input.discussion_confirmed);assert.equal(input.complete_consultation,true);assert.equal(input.expected_schedule_version,appointment.schedule_version||0);appointment.status='Completed';job.discussed_at=new Date().toISOString();job.state='ready_for_quote';job.stage='Preparing quotation';job.revision++;return json({message:'Consultation outcome saved.',data:copy(),appointment:{...appointment,custom_product:copy()}});}
      if(route==='/api/admin/appointment-products/71/quotations'){
        const input=await read();assert.equal(Number(input.expected_revision),job.revision);assert.equal('finish' in input.specifications,false);assert.equal('personalization' in input.specifications,false);assert.equal(input.specifications.customer_notes_version,1);
        if(failQuotation){failQuotation=false;failedQuoteKey=input.request_key;return json({message:'The quotation could not be sent. Your entries are still here.'},503);}
        if(failedQuoteKey)assert.equal(input.request_key,failedQuoteKey,'Retry reuses the same quotation idempotency key');
        assert.equal(input.delivery.delivery_province,'Camarines Norte');assert.equal(input.delivery.delivery_city,'Daet');assert.equal(input.delivery.delivery_barangay,'Alawihao');assert.equal(input.delivery.delivery_postal_code,'0460');assert.equal(Number(input.shipping_fee),100.25);
        quoteWrites++;job.revision++;job.state='quoted';job.stage='Quotation ready';job.quotations=[{id:91,version:1,state:'sent',agreement:{...agreementFixture,specifications:input.specifications,unit_price:Number(input.unit_price),shipping_fee:Number(input.shipping_fee),fulfillment_type:input.fulfillment_type,delivery:input.delivery},sent_at:new Date().toISOString(),expires_at:new Date(Date.now()+604800000).toISOString()}];return json({message:'Quotation sent.',data:copy()});
      }
      if(route==='/api/customer/appointment-products/71/quotations/91/accept'){const input=await read();assert(input.policy_accepted&&input.specifications_accepted);job.revision++;job.quotations[0].state='accepted';job.orders=[{id:81,order_no:'ORD-000081',lifecycle_status:'incoming',payment_status:'pending',payment_method:'Cash at FMRC',total:1000}];return json({message:'Quotation approved.',order_id:81,data:copy()});}
      if(route==='/api/admin/orders/81/custom-product'){const input=await read(),c=customOrder.custom_product;assert.equal(Number(input.expected_revision),c.revision);c.revision++;
        if(input.action==='cash_receipt'){cashWrites++;assert(input.confirmed_received);customOrder.payment_status='paid';c.stage='Paid — Awaiting Production';c.available_actions={start_production:true};c.cash_entries=[{kind:'receipt',amount_centavos:100000,receipt_reference:input.receipt_reference,confirmed_at:new Date().toISOString()}];}
        if(input.action==='start'){customOrder.lifecycle_status='pending';customOrder.customer_stage='to_ship';c.stage='In production';c.available_actions={mark_ready:true};}
        if(input.action==='ready'){customOrder.customer_stage='to_receive';c.stage='Ready for pickup';c.available_actions={collect:true};}return json({data:customOrder});}
      if(route==='/api/admin/orders')return json({data:[customOrder],incoming:[customOrder],directory:[],payments:[]});
      if(route==='/api/admin/orders/81')return json({data:customOrder});
      if(route==='/api/user')return json(role==='customer'?profile:{id:11,role,email:role+'@gmail.com',name:role+' Fixture'});
      if(route==='/api/admin/preferences'){if(req.method==='PUT'){let body='';for await(const chunk of req)body+=chunk;fixtureTheme=JSON.parse(body).theme||'light';}return json({user_id:11,preferences:{theme:fixtureTheme,compact:false,reducedMotion:false}});}
      if(route==='/api/admin/session')return json({server_time:new Date().toISOString(),idle_warning_at:new Date(Date.now()+3600000).toISOString(),idle_expires_at:new Date(Date.now()+3780000).toISOString(),absolute_expires_at:new Date(Date.now()+21600000).toISOString()});
      if(route==='/api/maintenance')return json({installed:true,data:{},site_page_installed:true,site_page:{}});
      if(route==='/api/services')return json({data:[{id:2,title:'3D Printing',category:'Prototyping',description:'Custom prototypes and personalized products.',modal_description:'Discuss a personalized product and its final specifications with FMRC.',modal_features:['Personalized designs'],modal_materials:['PLA'],modal_best_for:['Models'],image_data:'/images/FMRC%20Brand%20Logo.png',appointment_products_available:true},{id:3,title:'3D Scanning',category:'Design',description:'Digital recreation of physical objects.',image_data:'/images/FMRC%20Brand%20Logo.png',appointment_products_available:false},{id:4,title:'Heatpress',category:'Manufacturing',description:'Heat transfer printing for custom materials.',image_data:'/images/FMRC%20Brand%20Logo.png',appointment_products_available:false}]});
      if(route==='/api/site-settings')return json({data:{}});
      if(route==='/api/customer/profile')return json({data:profile});
      if(route==='/api/appointments/calendar'&&failCalendar){failCalendar=false;return json({message:'Fixture availability refresh unavailable.'},503);}
      if(route==='/api/appointments/calendar')return json({today,timezone:'Asia/Manila',time_slots:slots,day_settings:[],booked_slots:appointment?{[appointment.appointment_date]:[appointment.appointment_time]}:{}});
      if(route==='/api/appointments'&&req.method==='POST'){
        const chunks=[];for await(const chunk of req)chunks.push(chunk);const form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:Buffer.concat(chunks)}).formData();booking=Object.fromEntries(form);const files=form.getAll('attachments[]');
        assert.equal(form.get('appointment_method'),'online');assert.equal(files.length,0);assert.equal(form.get('product_requested'),'1');assert.equal(Number(form.get('product_revision')),0);job.state='awaiting_consultation';job.stage='Awaiting consultation';job.requirements=JSON.parse(form.get('product_data'));
        appointment={...booking,id:51,user_id:33,reference_no:'AP-00051',client_name:'Maria Santos',status:'Scheduled',method_label:'Online',meeting_url:null,meeting_platform:null,meeting_status:'Meeting link pending',schedule_version:0,schedule_history:[],can_reschedule:true,attachments:files.map((file,i)=>({id:i+1,name:file.name,size:file.size})),qr_payload:'/appointments/verify/AP-00051',created_at:new Date().toISOString(),custom_product:job,custom_products_available:true};await pause(250);return json({data:appointment},201);
      }
      if(route==='/api/customer/appointments')return json({data:emptyList?[]:appointment?[appointment,...extraAppointments]:[]});
      if(route==='/api/appointments')return json({data:appointment?[appointment]:[]});
      if(route==='/api/customer/appointments/51')return json({data:{...appointment,custom_product:copy()}});
      if(route==='/api/customer/appointments/51/reschedule'){
        let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);assert.equal(input.expected_version,appointment.schedule_version);reschedules++;
        const previous={previous_date:appointment.appointment_date,previous_time:appointment.appointment_time,appointment_date:input.appointment_date,appointment_time:input.appointment_time};
        Object.assign(appointment,{appointment_date:input.appointment_date,appointment_time:input.appointment_time,meeting_url:null,meeting_platform:null,meeting_status:'Meeting link pending',schedule_version:appointment.schedule_version+1,schedule_history:[...appointment.schedule_history,previous]});await pause(250);return json({data:appointment});
      }
      if(route==='/api/admin/appointments/51/meeting'){
        assert(['admin','staff'].includes(role));let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);assert.equal(input.expected_version,appointment.schedule_version);meetingWrites++;Object.assign(appointment,{meeting_platform:input.platform,meeting_url:input.meeting_url,meeting_status:'Meeting link available',schedule_version:appointment.schedule_version+1});await pause(250);return json({data:appointment});
      }
      if(route.startsWith('/api/customer/appointments/51/attachments/')){downloads++;res.writeHead(200,{'Content-Type':'application/octet-stream'});res.end('ISO-10303-21;');return;}
      return json({data:[]});
    }
    const sourceRoute=route.replace(/^\/apps\/customer(?=\/(?:home-page|services-page)\/)/,'').replace(/^\/home-page\/$/,'/home-page/main.html');
    const file=path.resolve(root,'.'+sourceRoute);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[ext]||'application/octet-stream');let content=fs.readFileSync(file);
    if(ext==='.html')content=content.toString().replace('<head>',`<head><script>window.APP_API_BASE_URL=location.origin+'/api';window.fixtureErrors=[];addEventListener('error',event=>{if(event.message)fixtureErrors.push(event.message)});addEventListener('unhandledrejection',event=>fixtureErrors.push(String(event.reason)));for(const role of ['admin','staff']){localStorage.setItem(role+'_auth_token','fixture-'+role);localStorage.setItem(role+'_user_info',JSON.stringify({id:11,role,email:role+'@gmail.com'}));}localStorage.setItem('customer_token','fixture-customer');localStorage.setItem('customer_info',${JSON.stringify(JSON.stringify(profile))});</script>`);res.end(content);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=spawn(chrome,['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+path.join(artifacts,'profile'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let cdp;
  try{
    const endpoint=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('Chrome startup')),15000);browser.stderr.on('data',chunk=>{output+=chunk;const match=output.match(/DevTools listening on (ws:\/\/\S+)/);if(match){clearTimeout(timer);resolve(match[1]);}});browser.once('error',reject);});
    const tabs=await(await fetch('http://127.0.0.1:'+new URL(endpoint).port+'/json/list')).json();cdp=await connect(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
    await cdp.send('Page.enable');await cdp.send('Network.enable');await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});await cdp.send('Network.setBlockedURLs',{urls:['https://*']});
    const run=async expression=>{const result=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
    const until=async expression=>{for(let i=0;i<180;i++){try{if(await run(expression))return;}catch(error){if(!/context|navigated/i.test(error.message))throw error;}await pause(45);}throw Error('Timeout: '+expression+'; '+JSON.stringify(await run('({url:location.href,errors:fixtureErrors,popup:document.getElementById("customerSystemPopupMessage")?.textContent,adminPopup:document.getElementById("adminSystemPopupMessage")?.textContent,shipping:document.getElementById("checkoutShippingMessage")?.textContent,hover:Array.from(document.querySelectorAll("button:hover"),b=>({text:b.textContent,bg:getComputedStyle(b).backgroundColor,connected:b.isConnected})),theme:document.documentElement.dataset.theme})')));};
    const navigate=async route=>{await cdp.send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+route});await until(`location.pathname===${JSON.stringify(new URL(route,'http://fixture').pathname.replace(/^(\/(?:apps\/customer\/)?home-page)(?:\/main(?:\.html)?)?\/?$/,'$1/'))}&&document.readyState==='complete'`);};
    const input=async(id,value)=>run(`(()=>{const input=document.getElementById(${JSON.stringify(id)});input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const key=async(value,modifiers=0)=>{await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:value,modifiers,windowsVirtualKeyCode:({Tab:9,Escape:27})[value]});await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:value});};
    const confirm=async title=>{await until(`document.querySelector('#adminSystemPopup.show #adminSystemPopupTitle')?.textContent===${JSON.stringify(title)}`);await run(`document.getElementById('adminSystemPopupOk').click()`);};
    const alignChat=`(()=>{const chat=document.querySelector('[data-ap-chat]'),host=chat.closest('.modal-body-scroll,.appointment-content');host.scrollTop+=chat.getBoundingClientRect().top-host.getBoundingClientRect().top-12;})()`;
    const shot=async name=>{await until(`!document.querySelector('.fmrc-load-veil.is-on')&&!document.querySelector('.fmrc-load-boot')`);await run(`${name.includes('conversation')?alignChat:`document.querySelector('[data-ap-job]')?.scrollIntoView({block:'start',behavior:'instant'})`};new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);const image=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,name+'.png'),Buffer.from(image.data,'base64'));};
    const centered=async()=>{
      const layout=await run(`(()=>{const card=document.querySelector('#customerAppointmentsModal .appointment-modal'),r=card.getBoundingClientRect();return {x:Math.abs(r.left+r.width/2-innerWidth/2),y:Math.abs(r.top+r.height/2-innerHeight/2),fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,overflow:card.scrollWidth>card.clientWidth+1,bodyOverflow:document.querySelector('[data-appointment-content]').scrollWidth>document.querySelector('[data-appointment-content]').clientWidth+1};})()`);
      assert(layout.x<2&&layout.y<2,'Customer appointment dialog stays centered: '+JSON.stringify(layout));assert(layout.fits);assert.equal(layout.overflow,false);assert.equal(layout.bodyOverflow,false);
    };
    const customerFonts=async selector=>{
      const mismatches=await run(`Array.from(document.querySelector(${JSON.stringify(selector)}).querySelectorAll('h1,h2,h3,h4,p,span,label,dt,dd,button,input,select,textarea,small,strong,summary')).filter(node=>node.getClientRects().length&&!node.closest('svg')&&!getComputedStyle(node).fontFamily.startsWith('Montserrat')).map(node=>({tag:node.tagName,class:node.className,font:getComputedStyle(node).fontFamily}))`);
      assert.deepEqual(mismatches,[],'Visible appointment text uses the global Customer Montserrat family');
    };
    const stepPreview=async(step,suffix='')=>{
      for(const width of [320,390,768,1024,1440,1920]){
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
        await run(`document.getElementById('appointmentFlow').scrollTop=0;window.scrollTo(0,0);new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
        await run(`Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))`);
        const type=await run(`(()=>{const root=document.getElementById('aptStep'+${step}),h=root.querySelector('h3'),p=root.querySelector('.apt-step-heading p');return {font:getComputedStyle(h).fontFamily,size:parseFloat(getComputedStyle(h).fontSize),body:p?getComputedStyle(p).fontSize:null,overflow:document.documentElement.scrollWidth>innerWidth+1};})()`);
        await customerFonts('#aptStep'+step);
        assert.match(type.font,/Montserrat/);assert(type.size>=18&&type.size<=21);if(step>1)assert.equal(type.body,'14px');assert.equal(type.overflow,false);
        const receipt=await run(`(()=>{const root=document.getElementById('aptStep'+${step}),body=root.querySelector('.ticket-body'),custom=body.querySelector('[data-ap-booking-review]'),details=body.querySelector('.ticket-grid'),qr=body.querySelector('.ticket-qr'),box=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};return {body:box(body),custom:box(custom),details:details&&box(details),qr:qr&&box(qr),padding:parseFloat(getComputedStyle(body).paddingLeft),fields:[...root.querySelectorAll('.t-value')].filter(node=>node.getClientRects().length).map(node=>({width:node.getBoundingClientRect().width,overflow:node.scrollWidth>node.clientWidth+1}))};})()`);
        const contentWidth=receipt.body.width-2*receipt.padding;
        assert(Math.abs(receipt.custom.width-contentWidth)<3,'Custom brief spans the receipt: '+JSON.stringify(receipt));
        assert(receipt.fields.every(field=>field.width>=Math.min(150,contentWidth-2)&&!field.overflow),'Receipt fields stay readable: '+JSON.stringify(receipt));
        if(step===5){assert(receipt.custom.top>=Math.max(receipt.details.bottom,receipt.qr.bottom)+15,'Custom brief follows the details and QR');if(width>760)assert(receipt.qr.left>=receipt.details.right+15);else assert(receipt.qr.top>=receipt.details.bottom+10);}
        await shot('customer-booking-step-'+step+suffix+'-'+width);
        if(width===1440){const selector=step===5?'#officialReceiptCard':'#aptStep4 .ticket-container';const bounds=`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};})()`;const before=await run(bounds);await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:Math.ceil(before.y+before.height+40),deviceScaleFactor:1,mobile:false});await run(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);const rect=await run(bounds);const capture=await cdp.send('Page.captureScreenshot',{format:'png',clip:rect});fs.writeFileSync(path.join(artifacts,'customer-receipt-'+step+'.png'),Buffer.from(capture.data,'base64'));}
      }
    };
    const editorStaysOpen=async role=>{
      await run(`(()=>{const root=document.querySelector('[data-ap-appointment]'),form=root.querySelector('[data-ap-form="requirements"]');form.closest('details').open=true;const field=form.elements.name;field.scrollIntoView({block:'center',behavior:'instant'});field.focus({preventScroll:true});field.setSelectionRange(1,4);window.editorState={root,field,scroll:document.getElementById('apptViewBody').scrollTop};})()`);
      const note='Appointment refreshed while '+role+' reads the custom brief';appointment.additional_notes=note;
      await until(`document.querySelector('.appt-view-notes')?.textContent===${JSON.stringify(note)}`);
      assert.equal(await run(`(()=>{const {root,field,scroll}=editorState;return root===document.querySelector('[data-ap-appointment]')&&field.isConnected&&field.closest('details').open&&document.activeElement===field&&field.selectionStart===1&&field.selectionEnd===4&&Math.abs(document.getElementById('apptViewBody').scrollTop-scroll)<3;})()`),true,role+' keeps an open editor, focus, selection and scroll through the real five-second poll');
      await run(`(()=>{const f=document.querySelector('[data-ap-form="requirements"]');f.elements.name.value='Unsaved '+${JSON.stringify(role)}+' requirements';f.elements.name.dispatchEvent(new Event('input',{bubbles:true}));const transfer=new DataTransfer();transfer.items.add(new File(['design'],'unsent-proof.stl',{type:'application/octet-stream'}));const upload=document.querySelector('[data-ap-form="messages"] [name="attachments"]');upload.files=transfer.files;upload.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      job.revision++;job.messages.push({id:Math.max(0,...job.messages.map(m=>m.id))+1,sender_name:'Customer',sender_role:'customer',body:'An incoming clarification',created_at:new Date().toISOString()});
      await until(`document.querySelector('[data-ap-update]')?.hidden===false`);
      assert.equal(await run(`document.querySelector('[data-ap-form="requirements"] [name="name"]').value`),'Unsaved '+role+' requirements');assert.equal(await run(`document.querySelector('[data-ap-form="requirements"]').closest('details').open`),true);assert.equal(await run(`document.querySelector('[data-ap-form="messages"] [name="attachments"]').files[0].name`),'unsent-proof.stl');
      await run(`(()=>{document.querySelector('[data-ap-form="requirements"] [name="name"]').value=${JSON.stringify(brief.name)};document.querySelectorAll('[data-chat-remove]').forEach(b=>b.click());document.querySelectorAll('[data-ap-form]').forEach(f=>f.dataset.dirty='false');document.querySelector('[data-ap-latest]').click();})()`);
      await until(`document.querySelector('[data-ap-update]')?.hidden===true`);
    };
    const conversation=async role=>{
      await run(`document.querySelector('[data-ap-tab="2"]').click()`);
      const baseline=job.messages.length;
      // Replies are rendered while both a text draft and selected file remain mounted.
      await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]');f.elements.body.value='My unsent draft';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));f.elements.body.focus({preventScroll:true});f.elements.body.setSelectionRange(3,7);const d=new DataTransfer();d.items.add(new File(['draft'],'private-design.step'));f.elements.attachments.files=d.files;f.elements.attachments.dispatchEvent(new Event('change',{bubbles:true}));window.chatNodes={form:f,input:f.elements.body};})()`);
      const id=Math.max(0,...job.messages.map(m=>m.id))+1;
      job.messages.push({id,sender_id:role==='customer'?11:33,sender_role:role==='customer'?'admin':'customer',sender_name:role==='customer'?'Alex Reyes':'Maria Santos',body:'Your design is clear. We can discuss the lettering.',created_at:new Date().toISOString()});
      await until(`!!document.querySelector('[data-chat-message="${id}"]')`);
      assert.deepEqual(await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]');return {form:f===chatNodes.form,input:f.elements.body===chatNodes.input,text:f.elements.body.value,focused:document.activeElement===f.elements.body,selection:[f.elements.body.selectionStart,f.elements.body.selectionEnd],file:f.elements.attachments.files[0]?.name};})()`),{form:true,input:true,text:'My unsent draft',focused:true,selection:[3,7],file:'private-design.step'},role+' receives replies without replacing the composer');
      assert.equal(await run(`document.querySelector('[data-ap-chat-log]').getAttribute('role')`),'log');
      assert.equal(await run(`document.querySelector('[data-chat-message="${id}"]').classList.contains('is-customer')`),role!=='customer');
      // File-only sending and attachment removal use the same private endpoint.
      await run(`document.querySelector('[data-chat-remove="0"]').click();document.querySelector('[name="body"]').value='';document.querySelector('[name="body"]').dispatchEvent(new Event('input',{bubbles:true}))`);
      assert.equal(await run(`document.querySelector('[data-ap-form="messages"] [type="submit"]').disabled`),true);
      await run(`(()=>{const f=chatNodes.form,d=new DataTransfer();d.items.add(new File(['model'],'only-a-design.step'));f.elements.attachments.files=d.files;f.elements.attachments.dispatchEvent(new Event('change',{bubbles:true}));f.requestSubmit();})()`);
      await until(`document.querySelector('[data-ap-form="messages"] [name="attachments"]').files.length===0`);
      assert.equal(job.messages.length,baseline+2);assert.equal(job.messages.at(-1).body,'');
      assert.equal(await run(`!!document.querySelector('[data-chat-message="${job.messages.at(-1).id}"] [data-ap-file]')`),true);
      assert.equal(await run(`!!document.querySelector('#adminSystemPopup.show,#customerSystemPopup.show')`),false,'Sending does not open a success dialog');
      // A failed response after commit is recovered through readback without a second POST.
      messageFailure='after';const posts=messagePosts;
      await run(`(()=>{const f=chatNodes.form;f.elements.body.value='Please check the lettering';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit();})()`);
      await until(`document.querySelector('[data-ap-chat-feedback]').textContent.includes('Retry')`);
      assert.equal(await run(`chatNodes.form.elements.body.value`),'Please check the lettering');
      await run(`chatNodes.form.requestSubmit()`);await until(`chatNodes.form.elements.body.value===''`);
      assert.equal(messagePosts,posts+1,'A persisted message is not reposted on retry');
      // An unsuccessful request keeps the same key and payload, even if a new draft is typed.
      messageFailure='before';
      await run(`(()=>{const f=chatNodes.form;f.elements.body.value='Original failed message';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit();})()`);
      await until(`document.querySelector('[data-ap-chat-feedback]').textContent.includes('Retry')`);
      messageDelay=220;
      await run(`(()=>{const f=chatNodes.form;f.elements.body.value='A newer draft stays here';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit();})()`);
      await until(`document.querySelector('.ap-chat-send span').textContent==='Send'`);
      messageDelay=0;assert.equal(job.messages.at(-1).body,'Original failed message');assert.equal(await run(`chatNodes.form.elements.body.value`),'A newer draft stays here');
      await run(`chatNodes.form.elements.body.value='';chatNodes.form.elements.body.dispatchEvent(new Event('input',{bubbles:true}))`);
      const desktopPosts=messagePosts;
      await run(`(()=>{const f=chatNodes.form;f.elements.body.value='Keyboard send';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));window.shiftResult=f.elements.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true}));window.composeResult=f.elements.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}));})()`);
      assert.equal(await run(`shiftResult&&composeResult`),true);assert.equal(messagePosts,desktopPosts);
      await run(`chatNodes.form.elements.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))`);await until(`chatNodes.form.elements.body.value===''`);
      assert.equal(messagePosts,desktopPosts+1,'Desktop Enter sends once');
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
      await run(`(()=>{const f=chatNodes.form;f.elements.body.value='Phone draft';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));window.phoneResult=f.elements.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));})()`);
      assert.equal(await run(`phoneResult`),true,'Phone Enter keeps native newline behavior');assert.equal(messagePosts,desktopPosts+1);
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await run(`chatNodes.form.elements.body.value='';chatNodes.form.elements.body.dispatchEvent(new Event('input',{bubbles:true}))`);
      // A bounded history preserves the reader's anchor and offers a new-message action.
      for(let i=0;i<22;i++){
        const customer=i%2===1;
        const body=i===4?'Drawing reference: '+'LongDesignReference'.repeat(30):customer?'I’ve added a note about the lettering on the draft.':'Thanks, we’ll review the layout and confirm the dimensions.';
        job.messages.push({id:Math.max(...job.messages.map(m=>m.id))+1,sender_id:customer?33:11,sender_role:customer?'customer':'admin',sender_name:customer?'Maria Santos':'Alex Reyes',body,created_at:new Date().toISOString()});
      }
      await until(`document.querySelectorAll('[data-chat-message]').length===${job.messages.length}`);
      await run(`(()=>{const l=document.querySelector('[data-ap-chat-log]');l.scrollTop=40;window.chatScroll=l.scrollTop;})()`);
      job.messages.push({id:Math.max(...job.messages.map(m=>m.id))+1,sender_id:11,sender_role:'admin',sender_name:'Alex Reyes',body:'We can review the lettering and share the next proof here.',created_at:new Date().toISOString()});
      await until(`!document.querySelector('[data-ap-chat-latest]').hidden`);
      assert.equal(await run(`Math.abs(document.querySelector('[data-ap-chat-log]').scrollTop-chatScroll)<3`),true);
      await run(`document.querySelector('[data-ap-chat-latest]').click()`);
      await until(`(()=>{const l=document.querySelector('[data-ap-chat-log]');return l.scrollHeight-l.scrollTop-l.clientHeight<3})()`);
      for(const width of [320,390,412,440,768,1440])for(const theme of role==='customer'?['light']:['light','dark']){
        fixtureTheme=theme;
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:width===1440?1100:900,deviceScaleFactor:1,mobile:false});
        await run(`if(window.setAdminTheme)window.setAdminTheme(${JSON.stringify(theme)});else document.documentElement.dataset.theme=${JSON.stringify(theme)};document.body.classList.toggle('dark-mode',${theme==='dark'});${alignChat}`);
        await run(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
        assert.equal(await run(`getComputedStyle(document.querySelector('[data-ap-form="messages"] [type="file"]')).display`),'none','Only the consistent Attach files control is visible');
        assert.equal(await run(`(()=>{const c=document.querySelector('[data-ap-chat]'),l=c.querySelector('[data-ap-chat-log]'),f=c.querySelector('form');return c.scrollWidth<=c.clientWidth+1&&l.scrollWidth<=l.clientWidth+1&&f.scrollWidth<=f.clientWidth+1})()`),true,role+' chat fits '+width);
        const composer=await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]'),h=f.closest('.modal-body-scroll,.appointment-content'),r=f.getBoundingClientRect(),c=f.closest('[data-ap-chat]');return {visible:r.bottom<=h.getBoundingClientRect().bottom+2,bottom:r.bottom,hostBottom:h.getBoundingClientRect().bottom,hostHeight:h.clientHeight,chatHeight:c.getBoundingClientRect().height,logHeight:c.querySelector('[data-ap-chat-log]').clientHeight};})()`);
        assert.equal(composer.visible,true,'The composer stays inside the visible modal body: '+JSON.stringify({role,width,theme,...composer}));
        assert(composer.logHeight<=(width<=640?481:561),'History respects its responsive cap');
        if(width===1440)assert(composer.logHeight>430,'Roomy desktop dialogs show more than the old 430px transcript cap');
        const sides=await run(`(()=>{
          const customer=[...document.querySelectorAll('.ap-chat-message.is-customer')].at(-1),team=[...document.querySelectorAll('.ap-chat-message:not(.is-customer)')].at(-1);
          const align=row=>[...row.querySelectorAll('.ap-chat-sender,.ap-chat-text,time')].map(n=>getComputedStyle(n).textAlign);
          const bubble=row=>row.querySelector('.ap-chat-bubble').getBoundingClientRect();
          return {customer:align(customer),team:align(team),rightGap:customer.getBoundingClientRect().right-bubble(customer).right,leftGap:bubble(team).left-team.getBoundingClientRect().left,logo:team.querySelector('img').src.includes('FMRC%20Logo.png')};
        })()`);
        assert.deepEqual(sides.customer,['right','right','right'],role+' shows customer details on the right');
        assert.deepEqual(sides.team,['left','left','left'],role+' shows team details on the left');
        assert(sides.rightGap>=29&&sides.rightGap<=39&&sides.leftGap>=29&&sides.leftGap<=39&&sides.logo,JSON.stringify({role,width,theme,sides}));
        if([390,1440].includes(width)){await run(`document.querySelector('[data-ap-chat-log]').scrollTop=document.querySelector('[data-ap-chat-log]').scrollHeight`);await shot(role+'-conversation-'+theme+'-'+width);}
      }
      if(role==='customer'){
        await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
        await cdp.send('Emulation.setDeviceMetricsOverride',{width:956,height:440,deviceScaleFactor:1,mobile:true});
        await until(`getComputedStyle(document.querySelector('[data-ap-chat-log]')).getPropertyValue('--ap-chat-history-limit').trim()==='480px'`);
        await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await run(`(()=>{
          const f=document.querySelector('[data-ap-form="messages"]');
          const files=new DataTransfer();files.items.add(new File(['fixture'],'design-notes.pdf'));
          f.elements.attachments.files=files.files;f.elements.attachments.dispatchEvent(new Event('change',{bubbles:true}));
          f.elements.body.focus();
          Object.defineProperties(visualViewport,{height:{value:380,configurable:true},offsetTop:{value:30,configurable:true}});
          visualViewport.dispatchEvent(new Event('resize'));
        })()`);
        const keyboard=await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]'),b=f.querySelector('[type=submit]').getBoundingClientRect(),l=document.querySelector('[data-ap-chat-log]');return {bottom:b.bottom,fit:b.bottom<=visualViewport.height+visualViewport.offsetTop+2,focused:document.activeElement===f.elements.body,file:f.elements.attachments.files[0]?.name,history:l.clientHeight};})()`);
        assert(keyboard.fit&&keyboard.focused&&keyboard.file==='design-notes.pdf'&&keyboard.history>=80,JSON.stringify(keyboard));
        await run(`delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));document.querySelector('[data-chat-remove]').click();`);
        await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
      }
      fixtureTheme='light';await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await run(`if(window.setAdminTheme)window.setAdminTheme('light');else document.documentElement.dataset.theme='light';document.body.classList.remove('dark-mode')`);
    };
    const operatorButtons=async()=>{
      await run(`document.querySelector('[data-ap-tab="0"]').click();document.querySelector('[data-ap-form="requirements"]').closest('details').open=true`);
      const move=async selector=>{await run(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'});new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);const point=await run(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await pause(230);if(!await run(`document.querySelector(${JSON.stringify(selector)}).matches(':hover')`)){const picture=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,'blocked-hover.png'),Buffer.from(picture.data,'base64'));throw Error('Hover blocked: '+JSON.stringify(await run(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {target:n.outerHTML,rect:{x:r.x,y:r.y,height:r.height},hit:hit?.outerHTML.slice(0,300)}})()`))+'; '+artifacts);}return point;};
      const save='[data-ap-form="requirements"] [type="submit"]';await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(230);
      const solid=await run(`(()=>{const p=document.createElement('span');p.style.backgroundColor='var(--ap-solid)';document.querySelector('.ap-panel').append(p);const value=getComputedStyle(p).backgroundColor;p.remove();return value;})()`);await until(`getComputedStyle(document.querySelector('[data-ap-tab="0"]')).backgroundColor===${JSON.stringify(solid)}`);assert.notEqual(await run(`getComputedStyle(document.querySelector(${JSON.stringify(save)})).backgroundColor`),solid,'Save Details starts with the outlined surface');await move(save);await until(`document.querySelector(${JSON.stringify(save)}).matches(':hover')&&getComputedStyle(document.querySelector(${JSON.stringify(save)})).backgroundColor===${JSON.stringify(solid)}`);
      for(const name of ['outcome','cancel']){
        await run(`document.querySelector('[data-ap-form="${name}"]').closest('details').open=true`);
        const selector='[data-ap-form="'+name+'"] [type="submit"]';await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(230);
        assert.notEqual(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor`),solid,name+' starts outlined');await move(selector);await until(`document.querySelector(${JSON.stringify(selector)}).matches(':hover')&&getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor===${JSON.stringify(solid)}`);
      }
      for(const selector of ['[data-ap-form="messages"] [type="submit"]','[data-ap-form="quotation"] [type="submit"]']){
        await run(`document.querySelector('[data-ap-tab="${selector.includes('messages')?2:1}"]').click();document.querySelector(${JSON.stringify(selector)})?.closest('details')?.setAttribute('open','')`);await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(230);
        if(selector.includes('messages'))await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]');f.elements.body.value='A draft to check the Send button';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));})()`);
        assert.equal(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor`),solid,'Filled action starts maroon');await move(selector);
        const expected=await run(`getComputedStyle(document.getElementById('modalViewAppointment')).getPropertyValue('--appointment-hover').trim()`);
        await until(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),probe=document.createElement('span');probe.style.color=${JSON.stringify(expected)};document.body.append(probe);const expected=getComputedStyle(probe).color;probe.remove();return n.matches(':hover')&&getComputedStyle(n).backgroundColor===expected&&getComputedStyle(n).color==='rgb(255, 255, 255)';})()`);
      }
      for(const tab of [0,1,2]){const selector='[data-ap-tab="'+tab+'"]';await run(`document.querySelector(${JSON.stringify(selector)}).click()`);const point=await move(selector);assert.equal(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor`),solid,'Selected tab stays maroon on hover');await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});assert.equal(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor`),solid,'Selected tab stays maroon while pressed');await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});await run(`document.querySelector(${JSON.stringify(selector)}).focus()`);assert.equal(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundColor`),solid);}
      await run(`(()=>{const f=document.querySelector('[data-ap-form="messages"]');f.elements.body.value='';f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    };

    const quotationControls=async({failure=false}={})=>{
      await run(`document.querySelector('[data-ap-tab="1"]').click();document.querySelector('[data-ap-form="quotation"]').closest('details').open=true`);
      const numeric=await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');return ['spec_quantity','unit_price','shipping_fee'].map(name=>{const n=f.elements[name];return [n.type,n.min,n.max,n.step,n.inputMode]});})()`);
      assert.deepEqual(numeric,[['number','1','100000','1','numeric'],['number','0.01','100000','0.01','decimal'],['number','0','100000','0.01','decimal']]);
      for(const [name,bad]of [['spec_quantity','1.5'],['unit_price','-1'],['unit_price','100001'],['unit_price','20.123']])assert.equal(await run(`(()=>{const n=document.querySelector('[data-ap-form="quotation"]').elements[${JSON.stringify(name)}];n.value=${JSON.stringify(bad)};n.dispatchEvent(new Event('input',{bubbles:true}));return n.checkValidity()})()`),false,name+' rejects '+bad);
      await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');f.elements.spec_quantity.value='5';f.elements.spec_quantity.dispatchEvent(new Event('input',{bubbles:true}));f.elements.unit_price.value='';f.elements.unit_price.focus();f.elements.unit_price.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await cdp.send('Input.insertText',{text:'200.50'});await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:'e',text:'e',windowsVirtualKeyCode:69});await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:'e',windowsVirtualKeyCode:69});
      assert.equal(await run(`document.querySelector('[data-ap-form="quotation"]').elements.unit_price.value`),'200.50','Exponent input cannot change the amount');
      assert.equal(await run(`(()=>{const n=document.querySelector('[name="unit_price"]'),d=new DataTransfer();d.setData('text/plain','abc');return !n.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))&&n.value==='200.50'})()`),true,'Invalid paste is rejected without replacing a valid amount');
      provinceFailures=failure?1:0;
      await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');f.elements.unit_price.value='200';f.elements.unit_price.dispatchEvent(new Event('input',{bubbles:true}));f.elements.fulfillment_type.value='delivery';f.elements.fulfillment_type.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      if(failure){await until(`!document.querySelector('[data-ap-place-retry="province"]').hidden`);assert.equal(await run(`document.querySelector('[name="unit_price"]').value`),'200');await run(`document.querySelector('[data-ap-place-retry="province"]').click()`);}
      await until(`!document.querySelector('[data-ap-place-search="province"]').disabled`);
      const pick=async(level,query,expected)=>{
        await until(`!document.querySelector('[data-ap-place-search="${level}"]').disabled`);
        await run(`(()=>{const n=document.querySelector('[data-ap-place-search="${level}"]');n.scrollIntoView({block:'center',behavior:'instant'});n.focus();n.value=${JSON.stringify(query)};n.dispatchEvent(new Event('input',{bubbles:true}));})()`);
        await key('ArrowDown');await key('Enter');await until(`document.querySelector('[name="delivery_${level}"]').value===${JSON.stringify(expected)}`);
        assert.equal(await run(`document.querySelector('[data-ap-place-search="${level}"]').getAttribute('aria-expanded')`),'false');
      };
      // A slow response for the old province must not replace the newly selected city's options.
      slowCity=true;await pick('province','Camarines','Camarines Norte');await pick('province','Albay','Albay');
      await until(`!document.querySelector('[data-ap-place-search="city"]').disabled`);await pause(750);slowCity=false;
      await pick('city','Legazpi','City of Legazpi');await pick('barangay','Bogtong','Bogtong');
      await pick('province','Metro','Metro Manila (NCR)');
      assert.equal(await run(`document.querySelector('[name="delivery_city"]').value+document.querySelector('[name="delivery_barangay"]').value`),'','Changing province clears both dependent selections');
      await pick('city','Manila','City of Manila');await pick('barangay','Barangay 1','Barangay 1');
      await pick('province','Camarines','Camarines Norte');await pick('city','Daet','Daet');await pick('barangay','Alawi','Alawihao');
      await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');for(const [name,value]of Object.entries({delivery_recipient_name:'Maria Santos',delivery_contact_no:'09171234567',delivery_street:'12 Example Street',delivery_postal_code:'0460',shipping_fee:'100.25'})){f.elements[name].value=value;f.elements[name].dispatchEvent(new Event('input',{bubbles:true}));}f.elements.delivery_eligible.checked=true;})()`);
      assert.equal(await run(`document.querySelector('[name="delivery_postal_code"]').value`),'0460','Postal codes keep their leading zero');
      const values=await run(`Object.fromEntries(new FormData(document.querySelector('[data-ap-form="quotation"]')))`);assert.equal(values.delivery_province,'Camarines Norte');assert.equal(values.delivery_city,'Daet');assert.equal(values.delivery_barangay,'Alawihao');assert.equal(values.shipping_fee,'100.25');assert.equal(Object.keys(values).some(name=>/search/.test(name)),false,'Search text is not part of the agreement');
      await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');f.elements.fulfillment_type.value='pickup';f.elements.fulfillment_type.dispatchEvent(new Event('change',{bubbles:true}));})()`);assert.equal(await run(`document.querySelector('[name="shipping_fee"]').value`),'0');
      await run(`(()=>{const f=document.querySelector('[data-ap-form="quotation"]');f.elements.fulfillment_type.value='delivery';f.elements.fulfillment_type.dispatchEvent(new Event('change',{bubbles:true}));})()`);assert.equal(await run(`document.querySelector('[name="shipping_fee"]').value`),'100.25','Pickup/delivery switching retains the entered delivery fee');
      await run(`document.querySelector('[data-ap-place-search="province"]').focus()`);await key('Escape');assert.equal(await run(`document.querySelector('[data-ap-place-search="province"]').getAttribute('aria-expanded')`),'false');
    };

    const serviceActions=async()=>{
      for(const route of ['/services-page/service.html','/home-page/','/apps/customer/services-page/service.html']){
        await navigate(route);await until(`!!document.querySelector('.service-card .ap-consult-link')`);
        const eligible='.service-card:has(.ap-consult-link)';
        assert.equal(await run(`document.querySelector('${eligible} .service-card-footer').firstElementChild.textContent.trim()`),'Book a Consultation');
        const href=await run(`document.querySelector('${eligible} .ap-consult-link').href`),target=new URL(href);
        assert.equal(target.pathname,route.startsWith('/apps/')?'/apps/customer/home-page/':'/home-page/');assert.equal(target.searchParams.get('custom_service'),'2');
        for(const width of [320,375,390,393,414,430,480,481,768,1440]){
          await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
          await until(`document.querySelector('${eligible} .ap-consult-link .service-booking-label')?.textContent===${JSON.stringify(width<=480?'Book Now':'Book a Consultation')}`);
          await run(`document.querySelector('${eligible}').scrollIntoView({block:'center',behavior:'instant'})`);
          const layout=await run(`(()=>{const card=document.querySelector('${eligible}'),buttons=[card.querySelector('.ap-consult-link'),card.querySelector('.open-modal-btn')];const rects=buttons.map(b=>b.getBoundingClientRect());return {overflow:document.documentElement.scrollWidth>innerWidth+1,inside:rects.every(r=>r.left>=card.getBoundingClientRect().left&&r.right<=card.getBoundingClientRect().right),style:buttons.map(b=>{const s=getComputedStyle(b);return [s.fontSize,s.fontWeight,s.padding,s.borderWidth,s.borderRadius,s.height,s.textDecorationLine]})};})()`);
          assert.equal(layout.overflow,false,route+' fits '+width);assert(layout.inside);assert.equal(layout.style[0][3],'1px');assert.equal(layout.style[1][3],'0px','Learn more retains its arrow-link style');
          if(width<=480){
            const mobile=await run(`(()=>{const f=document.querySelector('${eligible} .service-card-footer'),book=f.querySelector('.ap-consult-link'),label=book.querySelector('.service-booking-label'),b=book.getBoundingClientRect(),l=f.querySelector('.open-modal-btn').getBoundingClientRect(),s=getComputedStyle(label);return {below:b.top>=l.bottom+5,order:f.firstElementChild.matches('.open-modal-btn')&&f.lastElementChild===book,oneLine:label.getClientRects().length===1&&label.getBoundingClientRect().height<=parseFloat(s.lineHeight)+1,fits:book.scrollWidth<=book.clientWidth+1,tap:b.height>=44};})()`);
            assert(mobile.below&&mobile.order&&mobile.oneLine&&mobile.fits&&mobile.tap,'Learn more precedes the single-line Book Now action: '+JSON.stringify(mobile));
            await run(`document.querySelector('${eligible} .open-modal-btn').focus()`);await key('Tab');
            assert.equal(await run(`document.activeElement===document.querySelector('${eligible} .ap-consult-link')`),true,'keyboard order matches the phone layout');
          }else{
            assert.equal(await run(`(()=>{const f=document.querySelector('${eligible} .service-card-footer'),b=f.querySelector('.ap-consult-link').getBoundingClientRect(),l=f.querySelector('.open-modal-btn').getBoundingClientRect(),r=f.getBoundingClientRect();return Math.abs(b.left-r.left)<2&&Math.abs(l.right-r.right)<2;})()`),true,'Wide-screen placement stays unchanged');
          }
          assert.match(await run(`getComputedStyle(document.querySelector('${eligible} .ap-consult-link')).fontFamily`),/Montserrat/);
          if(width===1440)assert.equal(await run(`(()=>{const cards=[...document.querySelectorAll('.service-card')].slice(0,3);return Math.max(...cards.map(c=>c.querySelector('.service-image-trigger').getBoundingClientRect().top))-Math.min(...cards.map(c=>c.querySelector('.service-image-trigger').getBoundingClientRect().top))<2;})()`),true,'Eligible and ordinary images align');
          await shot((route.startsWith('/apps/')?'pwa-':route.includes('services-page')?'services-':'home-')+'service-actions-'+width);
        }
        // Booking fills maroon; Learn more retains the familiar underlined hover.
        for(const selector of [eligible+' .ap-consult-link',eligible+' .open-modal-btn']){
          const point=await run(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});b.scrollIntoView({block:'center',behavior:'instant'});const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
          await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await pause(230);
          if(selector.endsWith('.ap-consult-link'))await until(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).color==='rgb(255, 255, 255)'`);else assert.equal(await run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}+' .details-btn-label')).textDecorationLine`),'underline');
        }
        await run(`document.querySelector('${eligible} .open-modal-btn').click()`);await until(`document.querySelector('#serviceModal.show-modal .service-details-actions a')?.getAttribute('href')`);
        assert.equal(await run(`document.querySelector('#serviceModal .service-details-actions a').href`),href);
        for(const width of [390,768,1440]){
          await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
          const footer=await run(`(()=>{const card=document.querySelector('#serviceModal .modal-box').getBoundingClientRect(),body=document.querySelector('#serviceModal .modal-scroll-area'),foot=document.querySelector('#serviceModal .service-details-actions').getBoundingClientRect();body.scrollTop=body.scrollHeight;return {fits:card.left>=0&&card.right<=innerWidth&&card.top>=0&&card.bottom<=innerHeight,footerOutside:foot.top>=body.getBoundingClientRect().bottom-1,footerVisible:foot.bottom<=innerHeight,overflow:body.scrollWidth>body.clientWidth+1};})()`);
          assert(footer.fits&&footer.footerOutside&&footer.footerVisible);assert.equal(footer.overflow,false);await pause(350);await shot('service-details-booking-'+width);
        }
        await run(`document.querySelector('#serviceModal .service-modal-image-trigger').click()`);await until(`document.getElementById('serviceImageLightboxModal').classList.contains('show-modal')`);await key('Escape');await until(`!document.getElementById('serviceImageLightboxModal').classList.contains('show-modal')`);assert.equal(await run(`document.getElementById('serviceModal').classList.contains('show-modal')`),true);
        await run(`document.getElementById('closeModalBtn').click()`);await until(`!document.getElementById('serviceModal').classList.contains('show-modal')`);
        assert.equal(await run(`document.activeElement===document.querySelector('${eligible} .open-modal-btn')`),true,'Closing returns focus to Learn more');
        await run(`document.querySelector('.service-card:not(:has(.ap-consult-link)) .open-modal-btn').click()`);await until(`document.getElementById('serviceModal').classList.contains('show-modal')`);
        assert.equal(await run(`document.querySelector('#serviceModal .service-details-actions').hidden`),true,'Ineligible details cannot inherit a booking action');
        await run(`document.getElementById('closeModalBtn').click()`);
        await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.equal(await run(`getComputedStyle(document.querySelector('${eligible} .service-action')).transitionDuration`),'0s');await cdp.send('Emulation.setEmulatedMedia',{features:[]});
        assert.deepEqual(await run('fixtureErrors'),[]);
      }
      // A legacy, service-prefilled booking still opens, then returns to clean Home.
      await cdp.send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/home-page/main.html?appointment=1&custom_service=2'});
      await until(`location.pathname==='/home-page/'&&document.getElementById('aptCustomProduct')?.checked`);
      assert.equal(await run(`document.querySelector('#aptCustomFields [name="service_id"]').value`),'2');
      await run(`document.getElementById('closeAppointmentBtn').click()`);
      if(await run(`document.getElementById('aptLeaveConfirmModal')?.classList.contains('show-modal')`))await run(`document.getElementById('acceptLeaveAptBtn').click()`);
      await until(`!document.getElementById('appointmentFlow').classList.contains('show-modal')`);
      assert.equal(await run('location.pathname+location.search'),'/home-page/');
    };
    const audienceCopy=async admin=>{
      const cases=[
        ['awaiting_consultation','Scheduled',admin?/customer.*brief.*consultation/i:/Attend your consultation/],
        ['awaiting_consultation','Completed',admin?/Record the consultation outcome/:/agreed specifications/],
        ['needs_information','Completed',admin?/customer.*reply/:/Send the requested details/],
        ['follow_up','Completed',admin?/with the customer/:/Book a follow-up/],
        ['ready_for_quote','Completed',admin?/prepare the customer/:/FMRC team is preparing/],
        ['quoted','Completed',admin?/Await customer approval/:/approve your quotation/],
        ['expired','Completed',admin?/sending a new version/:/Ask the FMRC team/],
        ['in_production','Completed',admin?/Manage production in Orders/:/FMRC team is making/],
        ['in_transit','Completed',admin?/automatic.*delivery updates/:/automatic delivery updates/],
        ['completed','Completed',admin?/This custom order is complete/:/Your custom order is complete/],
      ];
      for(const [state,status,expected]of cases){
        const sample={...job,state:state==='expired'?'quoted':state,progress:state,quotations:['quoted','expired'].includes(state)?[{id:91,version:1,state:'sent',agreement:agreementFixture,sent_at:new Date().toISOString(),expires_at:new Date(Date.now()+(state==='expired'?-10000:600000)).toISOString()}]:[],orders:['in_production','in_transit','completed'].includes(state)?[{id:81,order_no:'ORD-000081',lifecycle_status:state==='completed'?'completed':'pending',payment_status:'paid',fulfillment_type:'delivery'}]:[]};
        const text=await run(`(async()=>{const host=document.createElement('div');host.hidden=true;document.body.append(host);const appointment={...${JSON.stringify(appointment)},status:${JSON.stringify(status)},custom_product:${JSON.stringify(sample)}};${admin?'FMRCAppointmentProducts.mountAdmin(host,appointment);':'await FMRCAppointmentProducts.mountCustomer(host,appointment);'}const text=host.querySelector('.ap-head p').textContent;host.remove();return text;})()`);
        assert.match(text,expected,(admin?'Operator':'Customer')+' guidance for '+state);
      }
    };
    await serviceActions();
    if(process.env.FMRC_SERVICE_ACTIONS_ONLY==='1'){
      console.log('Home, Services and customer-app service actions checked; screenshots: '+artifacts);
      return;
    }
    await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:artifacts});

    await navigate('/home-page/main.html');await until(`!!document.getElementById('aptCustomProduct')`);
    await run(`document.querySelector('.btn-appointment').click();document.getElementById('btnGoToPrivacy').click();document.getElementById('acceptPrivacyBtn').click()`);
    assert.equal(await run(`document.getElementById('aptCustomProduct').checked`),false,'Ordinary booking is the default');
    for(const [id,value]of Object.entries({aptLName:'Santos',aptFName:'Maria',aptPhone:'09171234567',aptEmail:'maria@gmail.com',aptMethod:'online',aptPurpose:'3D Printing',aptRole:'Student',aptCountry:'Outside Philippines',aptIntlAddress:'123 Example Avenue, Singapore'})){await input(id,value);await run(`document.getElementById(${JSON.stringify(id)}).dispatchEvent(new Event('change',{bubbles:true}))`);}

    await run(`document.getElementById('aptCustomProduct').click();(()=>{const f=document.getElementById('aptCustomFields');for(const [k,v]of Object.entries(${JSON.stringify(brief)})){if(f.elements[k])f.elements[k].value=v;}})()`);
    assert.equal(await run(`document.getElementById('aptPurpose').disabled&&getComputedStyle(document.getElementById('aptPurposeField')).display==='none'`),true,'Custom booking has one service selector');
    assert.equal(await run(`document.querySelector('#aptCustomFields [name="finish"],#aptCustomFields [name="instructions"]')`),null,'Initial brief omits Finish and duplicate instructions');
    assert.equal(await run(`getComputedStyle(document.getElementById('aptFile').closest('.apt-input-group')).display!=='none'`),true,'Design files stay available independently');
    await run(`document.querySelector('#aptCustomFields [name="service_id"]').value='4';document.getElementById('aptCustomProduct').click()`);
    assert.equal(await run(`!document.getElementById('aptPurpose').disabled&&document.getElementById('aptPurpose').value==='3D Printing'`),true,'Ordinary purpose is restored unchanged');
    await run(`document.getElementById('aptCustomProduct').click()`);
    assert.equal(await run(`window.FMRCAppointmentProducts.bookingPurpose()`),'Heatpress','A service absent from the ordinary purpose list is supported');
    await run(`document.querySelector('#aptCustomFields [name="service_id"]').value='2';document.getElementById('aptDesc').value='Keep the lettering legible.';document.getElementById('aptDesc').dispatchEvent(new Event('input',{bubbles:true}))`);
    const measurements = await run(`(() => {
      const form = document.getElementById('aptCustomFields');
      const size = form.querySelector('[data-ap-measurements]');
      size.apMeasurements.validate();
      const axis = size.querySelector('[data-size-value="length"]');
      const original = axis.value;
      const set = (input, value) => { input.value = value; input.dispatchEvent(new Event('input', {bubbles:true})); };
      set(axis, '1234567890123');
      const oversized = axis.validationMessage;
      set(axis, '0');
      const nonpositive = axis.validationMessage;
      set(axis, original);
      const budget = form.elements.budget;
      set(budget, '500.005');
      const precision = budget.validationMessage;
      set(budget, '500.5');
      budget.dispatchEvent(new Event('blur'));
      return {length:axis.maxLength, oversized, nonpositive, precision, budget:budget.value, valid:size.apMeasurements.validate()};
    })()`);
    assert.equal(measurements.length,12);
    assert.match(measurements.oversized,/12 characters/);
    assert.match(measurements.nonpositive,/greater than zero/);
    assert.match(measurements.precision,/two decimal places/);
    assert.equal(measurements.budget,'500.50');
    assert.equal(measurements.valid,true);
    await run(`document.getElementById('aptSaveCustomDraft').click();document.getElementById('aptSaveCustomDraft').click()`);
    await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Draft not saved'`);assert.equal(draftWrites,1);
    assert.equal(await run(`document.getElementById('aptCustomFields').elements.name.value`),brief.name);
    await run(`document.getElementById('customerSystemPopupOk').click()`);
    await until(`!document.getElementById('aptSaveCustomDraft').disabled`);await run(`document.getElementById('aptSaveCustomDraft').click()`);await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Draft saved'`);assert.equal(draftWrites,2);assert.equal(appointment,null);
    await run(`document.getElementById('customerSystemPopupOk').click()`);
    for(const width of [390,768,1440]){await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await customerFonts('#aptStep2');assert.equal(await run(`document.documentElement.scrollWidth>innerWidth+1`),false);await run(`document.getElementById('aptCustomProduct').scrollIntoView({block:'start',behavior:'instant'})`);await shot('custom-booking-'+width);}

    await run(`document.getElementById('btnGoToStep3').click()`);await until(`document.getElementById('aptStep3').classList.contains('active')`);
    const targetMonth=new Date(bookedDate+'T12:00:00+08:00').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'Asia/Manila'});
    for(let i=0;i<13&&await run(`document.getElementById('calMonthYear').textContent`)!==targetMonth;i++)await run(`document.getElementById('calNextBtn').click()`);
    const spoken=new Date(bookedDate+'T12:00:00+08:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'});
    await run(`document.querySelector('[aria-label="'+${JSON.stringify(spoken)}+', available"]').click();document.querySelector('.time-slot-btn:not(:disabled)').click();document.getElementById('btnGoToConfirm').click();document.getElementById('acceptConfirmBtn').click()`);
    assert.match(await run(`document.querySelector('[data-ap-booking-review]').textContent`),/Personal desk sign/);await stepPreview(4);await run(`document.getElementById('btnGoToStep5').click()`);await until(`document.getElementById('aptStep5').classList.contains('active')`);assert(booking);
    assert.equal(JSON.parse(booking.product_data).instructions,booking.additional_notes);assert.equal(booking.additional_notes,'Keep the lettering legible.');assert.equal(booking.purpose,'3D Printing');assert.equal(JSON.parse(booking.product_data).budget,500.5);await stepPreview(5);
    await run(`document.getElementById('btnFinishStep5').click();document.getElementById('btnSuccessHome').click()`);
    appointment.status='Completed';appointment.can_reschedule=false;await audienceCopy(false);
    await navigate('/about-page/about.html');await until(`!!window.FMRCAppointments`);await run(`window.FMRCAppointments.open(51)`);await until(`!!document.querySelector('[data-ap-job]')`);
    for(const width of [390,768,1440]){await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await centered();await customerFonts('#customerAppointmentsModal');await shot('customer-custom-details-'+width);}
    await conversation('customer');
    await run(`document.querySelector('[data-ap-tab="2"]').click();document.querySelector('[data-ap-form="messages"] textarea').value='Please review my changes';document.querySelector('[data-ap-form="messages"] textarea').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-appointments-close]').click()`);
    await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Unsaved changes'`);await run(`document.getElementById('customerSystemPopupCancel').click()`);assert.equal(await run(`document.getElementById('customerAppointmentsModal').classList.contains('show')`),true);
    await run(`document.querySelector('[data-appointments-refresh]').click()`);await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Unsaved changes'`);await run(`document.getElementById('customerSystemPopupCancel').click()`);assert.equal(await run(`document.querySelector('[data-ap-form="messages"] textarea').value`),'Please review my changes','Cancelled refresh keeps the message draft');
    await run(`document.querySelector('[data-ap-form="messages"]').dataset.dirty='false';document.querySelector('[data-ap-form="messages"]').closest('[data-ap-job]').querySelector('details').open=true;document.querySelector('[data-appointment-content]').scrollTop=160;window.beforeDetailRefresh=document.querySelector('[data-appointment-content]').scrollTop;document.querySelector('[data-appointments-refresh]').click()`);
    await until(`!document.querySelector('[data-appointments-refresh]').disabled`);
    assert.equal(await run(`document.getElementById('customerAppointmentsTitle').textContent`),'Appointment details');assert.equal(await run(`document.querySelector('[data-ap-tab][aria-selected="true"]').dataset.apTab`),'2','Detail refresh retains the selected custom-product tab');const refreshScroll=await run(`({before:beforeDetailRefresh,after:document.querySelector('[data-appointment-content]').scrollTop})`);assert(Math.abs(refreshScroll.after-refreshScroll.before)<3,'Detail refresh retains scroll '+JSON.stringify(refreshScroll));
    cacheProgress=true;
    await navigate('/admin-page/appointments.html');await until(`!!document.querySelector('[data-view-id]')`);await run(`document.querySelector('[data-view-id]').click()`);await until(`!!document.querySelector('[data-ap-form="outcome"]')`);await audienceCopy(true);
    await run(`fetch(location.origin+'/api/admin/appointment-products/71',{headers:{Authorization:'Bearer fixture-admin'}}).then(r=>r.json())`);
    rejectOutcome=true;
    await run(`(()=>{const f=document.querySelector('[data-ap-form="outcome"]');f.elements.note.value='Design discussed in the completed meeting';f.elements.discussion_confirmed.checked=true;f.requestSubmit();})()`);
    await until(`document.querySelector('#adminSystemPopup.show #adminSystemPopupTitle')?.textContent==='Action not completed'`);
    assert.equal(await run(`!!document.querySelector('.admin-success-notification')`),false,'an attended-consultation error must never show Success');
    assert.equal(await run(`document.querySelector('[data-ap-form="outcome"]').elements.note.value`),'Design discussed in the completed meeting');
    await run(`document.getElementById('adminSystemPopupOk').click()`);rejectOutcome=false;
    await run(`(()=>{const f=document.querySelector('[data-ap-form="outcome"]');f.elements.note.value='Design discussed in the completed meeting';f.elements.discussion_confirmed.checked=true;f.requestSubmit();})()`);
    await until(`!!document.querySelector('[data-ap-form="quotation"]')`);await run(`document.getElementById('adminSystemPopupOk')?.click()`);await pause(6500);
    assert.equal(await run(`document.querySelector('[data-ap-tab="1"]').getAttribute('aria-selected')`),'true','successful readiness opens Quotation');
    assert.equal(await run(`!!document.querySelector('[data-ap-form="quotation"]')`),true,'a successful outcome must not be replaced by cached appointment progress');
    assert.equal(await run(`document.querySelector('.ap-head .ap-badge').textContent`),'Preparing quotation');
    assert.match(await run(`document.querySelector('[data-ap-pane="1"]').textContent`),/Prepare the quotation below/);
    await until(`document.querySelector('[data-ap-form="requirements"] [name="service_id"]').options.length===3`);
    assert.equal(await run(`document.querySelector('[data-ap-form="requirements"] [name="service_id"]').value`),'2');
    const stale=JSON.parse(JSON.stringify(job));stale.state='awaiting_consultation';stale.stage='Awaiting consultation';stale.discussed_at=null;stale.revision--;
    await run(`window.FMRCAppointmentProducts.mountAdmin(document.getElementById('modalViewAppointment').querySelector('.modal-body-scroll'),${JSON.stringify({...appointment,custom_product:stale})})`);
    assert.equal(await run(`!!document.querySelector('[data-ap-form="quotation"]')`),true,'a lower-revision feed cannot undo an outcome');
    cacheProgress=false;
    await quotationControls({failure:true});
    assert.equal(await run(`!!document.querySelector('[name="spec_finish"],[name="spec_personalization"]')`),false,'Quotation uses the same unified request fields');
    assert.equal(await run(`document.querySelectorAll('.ap-workflow li').length`),7,'All seven custom-product steps stay visible');
    const sendQuotation=()=>run(`document.getElementById('adminSystemPopupOk')?.click();document.querySelector('[data-ap-tab="1"]').click();(()=>{const f=document.querySelector('[data-ap-form="quotation"]');f.closest('details').open=true;f.elements.design_notes.value='Final desk sign layout';f.elements.unit_price.value='200';f.elements.lead_time.value='Five working days';f.requestSubmit();})()`);
    failQuotation=true;await sendQuotation();await confirm('Confirm action');await until(`document.querySelector('#adminSystemPopup.show #adminSystemPopupTitle')?.textContent==='Action not completed'`);
    assert.equal(quoteWrites,0);assert.equal(await run(`document.querySelector('[name="delivery_barangay"]').value`),'Alawihao');assert.equal(await run(`document.querySelector('[name="shipping_fee"]').value`),'100.25');
    await sendQuotation();await confirm('Confirm action');await until(`!!document.querySelector('.ap-message h4')`);assert.equal(quoteWrites,1);await run(`document.getElementById('adminSystemPopupOk')?.click()`);
    await until(`!document.querySelector('[data-ap-place-search="barangay"]').disabled&&!document.querySelector('[data-ap-place][aria-busy="true"]')`);
    assert.equal(await run(`document.querySelector('[data-ap-form="quotation"]').elements.fulfillment_type.value`),'delivery','A revised quotation keeps its saved delivery choice');
    assert.deepEqual(await run(`['province','city','barangay'].map(key=>document.querySelector('[data-ap-place-search="'+key+'"]').value)`),['Camarines Norte','Daet','Alawihao'],'Saved destinations hydrate without changing the agreed names');
    const agreement={specifications:brief,service:'3D Printing',design_notes:'Approved desk sign layout',proof_file_ids:[],unit_price:200,product_subtotal:1000,shipping_fee:0,total:1000,lead_time:'Five working days after full payment',fulfillment_type:'pickup',delivery:{}};
    job.discussed_at=new Date().toISOString();job.state='quoted';job.stage='Quotation ready';job.quotations=[{id:91,version:1,state:'sent',agreement,sent_at:new Date().toISOString(),expires_at:new Date(Date.now()+604800000).toISOString()}];job.files=[{id:201,name:'Approved-design-with-a-long-descriptive-filename-for-production-proof.png',size:2048},{id:202,name:'Production drawing.pdf',size:4096}];
    for(const role of ['admin','staff']){await navigate('/'+role+'-page/appointments.html');await until(`!!document.querySelector('[data-view-id]')`);await run(`document.querySelector('[data-view-id]').click()`);await until(`!!document.querySelector('[data-ap-job]')`);
      await until(`document.querySelector('[data-ap-form="requirements"] [name="service_id"]').options.length===3`);
      assert.equal(await run(`document.querySelector('[data-ap-form="quotation"] [name="spec_service_id"]').disabled`),true,'quotation service follows the reviewed brief');
      await editorStaysOpen(role);
      await conversation(role);
      await quotationControls();
      await run(`document.querySelector('[data-ap-tab="1"]').click()`);
      for(const theme of ['light','dark']){
        fixtureTheme=theme;await run(`window.setAdminTheme(${JSON.stringify(theme)});document.body.classList.toggle('dark-mode',${theme==='dark'});document.body.dataset.theme=${JSON.stringify(theme)}`);await operatorButtons();await run(`document.querySelector('[data-ap-tab="1"]').click();document.querySelector('[data-ap-form="quotation"]').closest('details').open=true`);
        for(const width of [320,390,768,1440]){
          await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});assert.equal(await run(`document.documentElement.scrollWidth>innerWidth+1`),false);await shot(role+'-quotation-'+theme+'-'+width);
          await run(`(()=>{const form=document.querySelector('[data-ap-form="quotation"]');form.elements.fulfillment_type.value='delivery';form.elements.fulfillment_type.dispatchEvent(new Event('change',{bubbles:true}));form.querySelector('[data-ap-delivery]').scrollIntoView({block:'start',behavior:'instant'});})()`);
          const layout=await run(`(()=>{const form=document.querySelector('[data-ap-form="quotation"]'),body=document.getElementById('apptViewBody'),box=form.getBoundingClientRect();return {overflow:body.scrollWidth>body.clientWidth+1,sections:[...form.querySelectorAll('fieldset')].map(node=>{const s=getComputedStyle(node),r=node.getBoundingClientRect();return {inside:r.left>=box.left-1&&r.right<=box.right+1,border:s.borderTopWidth,radius:parseFloat(s.borderRadius),padding:parseFloat(s.paddingLeft),legend:parseFloat(getComputedStyle(node.querySelector('legend')).fontSize)}}),checks:[...form.querySelectorAll('[name="proof_file_ids"]')].map(node=>{const row=node.closest('label'),s=getComputedStyle(row);return {height:row.getBoundingClientRect().height,padding:parseFloat(s.paddingLeft),font:parseFloat(s.fontSize),fits:row.scrollWidth<=row.clientWidth+1}})}})()`);
          assert.equal(layout.overflow,false);assert(layout.sections.every(s=>s.inside&&s.border==='1px'&&s.radius===8&&s.padding>=14&&s.legend===13),'Delivery and design proofs use the shared fieldset layout');assert(layout.checks.length===job.files.length&&layout.checks.every(c=>c.height>=44&&c.padding>=10&&c.font===13&&c.fits),'Proof choices, including shared chat files, have readable, padded rows');
          await run(`(()=>{const n=document.querySelector('[data-ap-place-search="province"]');n.scrollIntoView({block:'center',behavior:'instant'});n.focus();})()`);
          await pause(240);
          const picker=await run(`(()=>{const wrap=document.querySelector('[data-ap-place="province"]'),n=wrap.querySelector('[role=combobox]'),s=getComputedStyle(n),r=n.getBoundingClientRect(),icon=wrap.querySelector('.ap-place-search-icon').getBoundingClientRect(),arrow=wrap.querySelector('.combobox-caret').getBoundingClientRect(),list=wrap.querySelector('[role=listbox]').getBoundingClientRect(),body=document.getElementById('apptViewBody').getBoundingClientRect(),option=wrap.querySelector('[role=option]'),o=option.getBoundingClientRect();return {padding:parseFloat(s.paddingLeft),border:s.borderTopWidth,iconBeforeText:icon.right<r.left+parseFloat(s.paddingLeft),arrowCentered:Math.abs(arrow.top+arrow.height/2-r.top-r.height/2)<2,listFits:list.left>=r.left-1&&list.right<=r.right+1&&list.top>=body.top&&list.bottom<=body.bottom,clickable:option.contains(document.elementFromPoint(o.left+o.width/2,o.top+o.height/2)),font:s.fontFamily};})()`);
          assert(picker.padding>=36&&picker.iconBeforeText&&picker.arrowCentered&&picker.listFits&&picker.clickable,'Search icon, text, chevron and results fit the field: '+JSON.stringify(picker));assert.equal(picker.border,'1px');assert.equal(picker.font,await run(`getComputedStyle(document.querySelector('[name="unit_price"]')).fontFamily`),'Search fields inherit the same portal font as the other quotation fields');
          if([390,1440].includes(width)){const picture=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,role+'-places-'+theme+'-'+width+'.png'),Buffer.from(picture.data,'base64'));}
          await key('Escape');
          if([390,1440].includes(width)){const picture=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,role+'-delivery-'+theme+'-'+width+'.png'),Buffer.from(picture.data,'base64'));}
          await run(`document.querySelector('.ap-proof-options').scrollIntoView({block:'center',behavior:'instant'})`);
          if([390,1440].includes(width)){const picture=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,role+'-proofs-'+theme+'-'+width+'.png'),Buffer.from(picture.data,'base64'));}
          await run(`(()=>{const form=document.querySelector('[data-ap-form="quotation"]');form.elements.fulfillment_type.value='pickup';form.elements.fulfillment_type.dispatchEvent(new Event('change',{bubbles:true}));form.dataset.dirty='false';})()`);
        }
      }
      assert.deepEqual(await run('fixtureErrors'),[]);
    }
    await navigate('/home-page/main.html');await until(`!!window.FMRCAppointments`);await run(`window.FMRCAppointments.open(51)`);await until(`!!document.querySelector('[data-ap-form="accept"] button:not(:disabled)')`);
    assert.equal(await run(`document.querySelector('[data-ap-form="accept"]').elements.payment_method.querySelector('[value="online"]').disabled`),true);
    assert.equal(await run(`document.querySelector('[data-ap-form="accept"]').elements.payment_method.value`),'cash');
    await run(`document.querySelector('[data-ap-policy] details').open=true;new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
    await run(`document.querySelector('[data-appointment-content]').scrollTop=400;window.quotedRefreshScroll=document.querySelector('[data-appointment-content]').scrollTop;document.querySelector('[data-appointments-refresh]').click()`);await until(`!document.querySelector('[data-appointments-refresh]').disabled&&!!document.querySelector('[data-ap-form="accept"] button:not(:disabled)')`);
    assert.equal(await run(`document.querySelector('[data-ap-tab][aria-selected="true"]').dataset.apTab`),'1');assert.equal(await run(`document.querySelector('[data-ap-policy] details').open`),true,'Refresh preserves expanded transaction terms');
    const refreshPosition=await run(`(()=>{const b=document.querySelector('[data-appointment-content]');return {before:quotedRefreshScroll,after:b.scrollTop,height:b.scrollHeight,client:b.clientHeight,active:document.activeElement?.outerHTML.slice(0,160)}})()`);assert(Math.abs(refreshPosition.after-refreshPosition.before)<3,'Late-loading terms do not undo the retained scroll position: '+JSON.stringify(refreshPosition));
    await run(`(()=>{const f=document.querySelector('[data-ap-form="accept"]');f.elements.policy_accepted.checked=true;f.elements.specifications_accepted.checked=true;f.elements.payment_method.value='cash';f.requestSubmit();})()`);await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Confirm action'`);await run(`document.getElementById('customerSystemPopupOk').click()`);await until(`document.querySelector('#customerSystemPopup.show #customerSystemPopupTitle')?.textContent==='Saved'`);await run(`document.getElementById('customerSystemPopupOk').click()`);await until(`location.search.includes('order_id=81')`);
    await navigate('/staff-page/orders.html');await until(`!!window.FMRCAppointmentProducts`);await run(`window.FMRCAppointmentProducts.mountOrder(document.getElementById('modalOrderDetails').querySelector('.modal-body-scroll'),${JSON.stringify(customOrder)},true);document.getElementById('modalOrderDetails').classList.add('show')`);
    await run(`(()=>{const f=document.querySelector('[data-ap-order-form="cash_receipt"]');f.elements.receipt_reference.value='CASH-001';f.elements.confirmed_received.checked=true;f.requestSubmit();})()`);await confirm('Confirm action');await until(`!!document.querySelector('[data-ap-production="start"]')`);assert.equal(cashWrites,1);await run(`document.getElementById('adminSystemPopupOk')?.click();document.querySelector('[data-ap-production="start"]').click()`);await confirm('Confirm action');await until(`!!document.querySelector('[data-ap-production="ready"]')`);await run(`document.getElementById('adminSystemPopupOk')?.click();document.querySelector('[data-ap-production="ready"]').click()`);await confirm('Confirm action');await until(`!!document.querySelector('[data-ap-order-form="collect"]')`);await run(`document.getElementById('adminSystemPopupOk')?.click()`);await shot('staff-order-ready');assert.equal(customOrder.custom_product.stage,'Ready for pickup');
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.equal(await run(`getComputedStyle(document.querySelector('.ap-btn')).transitionDuration`),'0s');
    await navigate('/home-page/main.html');await until(`!!document.getElementById('aptCustomFields')`);
    await run(`sessionStorage.setItem('fmrc-appointment-product-resume',JSON.stringify({booking:{aptDesc:'Existing appointment note.',aptPurpose:'Inquiries'},custom:{...${JSON.stringify(brief)},instructions:'Existing fabrication instruction.'},key:'legacy-resume'}))`);
    await navigate('/home-page/main.html');await until(`document.getElementById('aptCustomProduct')?.checked`);
    assert.equal(await run(`document.getElementById('aptDesc').value`),'Existing appointment note.\n\nExisting fabrication instruction.');
    assert.equal(await run(`(()=>{const fd=new FormData();window.FMRCAppointmentProducts.append(fd);return JSON.parse(fd.get('product_data')).finish})()`),'Matte','Resuming preserves the hidden legacy finish');
    await run(`document.getElementById('aptDesc').value='A'.repeat(2001)`);
    assert.equal(await run(`window.FMRCAppointmentProducts.validate()`),false,'Combined notes are never silently truncated');
    await run(`window.FMRCAppointmentProducts.reset()`);
    assert.equal(await run(`!document.getElementById('aptPurpose').disabled&&!document.getElementById('aptPurposeField').hidden`),true,'Reset restores ordinary booking');
    console.log('Optional appointment product UI checked with API fixtures; screenshots: '+artifacts);
  }finally{cdp?.close();browser.kill();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
