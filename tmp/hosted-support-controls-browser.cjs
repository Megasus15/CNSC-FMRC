const fs=require('node:fs'),path=require('node:path');
const {browserFixture,root}=require('../backend/tests/Frontend/helpers/website-browser.cjs');
(async()=>{
 const cleanup=[],h=await browserFixture({after:f=>cleanup.push(f)});
 const report={guest:true,mutations_performed:false};
 try{
  await h.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await h.send('Page.navigate',{url:'https://ucn-fabmanlab.com/home-page/'});
  for(let n=0;n<60;n++){if(await h.run(`window.FMRCSupport?.version==='2026.1117.3'`))break;await h.pause(500);}
  report.version=await h.run(`window.FMRCSupport?.version`);
  if(report.version!=='2026.1117.3')throw Error('Hosted widget is not ready.');
  await h.pause(500);report.launcher=await h.run(`(()=>{const n=document.querySelector('.fmrc-support__launcher'),r=n.getBoundingClientRect();return{width:r.width,height:r.height,label:n.getAttribute('aria-label')}})()`);
  await h.run(`document.querySelector('.fmrc-support__launcher').click()`);await h.until(`document.querySelector('[data-support-topic]')`);
  await h.run(`const n=document.getElementById('supportInput');n.value='hi';n.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('supportComposer').requestSubmit()`);
  await h.until(`document.querySelector('#supportHelpLog article')`);report.greeting=await h.run(`document.getElementById('supportHelpLog').textContent.includes('Hello! Welcome to FMRC.')`);
  await h.run('document.fonts.ready');await h.shot('hosted-support-controls-desktop');
  await h.run(`document.getElementById('announcementBell').click()`);await h.until(`document.querySelector('.fmrc-support').hidden`);
  report.hidden_during_notifications=await h.run(`document.querySelector('.fmrc-support').getClientRects().length===0`);
  await h.run(`document.querySelector('#announcementModal .fmrc-announcement__close').click()`);await h.until(`!document.querySelector('.fmrc-support').hidden`);
  await h.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await h.pause(500);
  report.mobile_fits=await h.run(`(()=>{const r=document.getElementById('fmrcSupportPanel').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`);
  await h.shot('hosted-support-controls-mobile');
  const dst=path.join(root,'tmp/customer-support-controls');for(const name of ['hosted-support-controls-desktop','hosted-support-controls-mobile'])fs.copyFileSync(path.join(h.artifacts,name+'.png'),path.join(dst,name+'.png'));
  if(!report.greeting||!report.hidden_during_notifications||!report.mobile_fits)throw Error(JSON.stringify(report));
  const p=path.join(root,'tmp/support-controls-hosted-verification.json'),saved=JSON.parse(fs.readFileSync(p,'utf8'));saved.browser=report;fs.writeFileSync(p,JSON.stringify(saved,null,2));
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
 }finally{for(const fn of cleanup)await fn();}
})().catch(e=>{console.error(e);process.exitCode=1});
