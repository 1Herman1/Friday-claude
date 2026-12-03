import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import {reserveRun} from './output-guard.mjs';
const HERE=import.meta.dirname, ROOT=resolve(HERE,'../../../../..');
const {out:OUT,phase}=reserveRun(process.env,ROOT), DEPS=process.env.MOTION_DEPS;
assert(existsSync(HERE+'/reference.ts'),'Missing application reference: native keyboard operation has no implementation');
const require=createRequire(DEPS+'/package.json'),{build}=require('esbuild'),{chromium,webkit}=require('playwright-core');
const {verifyNativeHidden}=await import('./native-hidden.mjs');
const sdkVersion=require('playwright-core/package.json').version;
// Isolated text export; no root dependency lookup, source modification or installation.
const exp=OUT+'/export';mkdirSync(exp,{recursive:true});
cpSync(HERE,exp+'/docs/research/design-agent-upgrade/rollout/motion-product-pilot',{recursive:true});
mkdirSync(exp+'/docs/core/templates',{recursive:true});cpSync(ROOT+'/docs/core/templates/motion.ts',exp+'/docs/core/templates/motion.ts');
const entry=exp+'/docs/research/design-agent-upgrade/rollout/motion-product-pilot/reference.ts';
const bundle=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'browser',nodePaths:[DEPS+'/node_modules']});
writeFileSync(OUT+'/reference.js',bundle.outputFiles[0].contents);
const server=createServer((q,s)=>{s.setHeader('Content-Type',q.url==='/reference.js'?'text/javascript':'text/html');s.end(q.url==='/reference.js'?bundle.outputFiles[0].contents:readFileSync(HERE+'/reference.html'))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
const receipt={phase,engines:[],checks:[]};
function check(engine,name,ok,data){receipt.checks.push({engine,name,status:ok?'PASS':'FAIL',data});console.log(engine,ok?'PASS':'FAIL',name,JSON.stringify(data));writeFileSync(OUT+'/receipt.json',JSON.stringify(receipt,null,2));}
for(const [name,type,exe] of [['chromium',chromium,process.env.MOTION_BROWSER],['webkit-cached-2336',webkit,process.env.MOTION_WEBKIT]]){
 let browser,context,tracing=false;const errors=[];
 try{
  assert(exe,'Explicit browser paths required');browser=await type.launch({headless:true,executablePath:exe});receipt.engines.push({name,exe,version:browser.version()});
  context=await browser.newContext({viewport:{width:1100,height:750}});await context.tracing.start({screenshots:true,snapshots:true});tracing=true;let page=await context.newPage();await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const load=async(reduced='no-preference')=>{await page.close();page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));await page.emulateMedia({reducedMotion:reduced});await page.goto(url);await page.waitForFunction(()=>window.reference);await page.waitForTimeout(80)};
  const snap=()=>page.evaluate(()=>window.reference.snapshot());
  const drag=async(release=false)=>{const b=await page.locator('#tile').boundingBox();await page.mouse.move(b.x+22,b.y+22);await page.mouse.down();for(let i=1;i<=5;i++){if(release&&i===5){await Promise.all([page.mouse.move(b.x+22+i*20,b.y+22),page.mouse.up()]);return}await page.mouse.move(b.x+22+i*20,b.y+22);await page.waitForTimeout(18)}};
  const releaseWithInertia=async(label)=>{const attempts=[];for(let i=0;i<3;i++){await load();await drag(true);const release=await snap();try{await page.waitForFunction(x=>{const s=window.reference.snapshot();return !s.inertiaPaused&&s.x>x+1},release.x,{timeout:800})}catch{}const mid=await snap();attempts.push({release,mid});if(!mid.inertiaPaused&&mid.x>release.x+1){(receipt.inertiaPreparations??=[]).push({name,label,attempts});return {release,mid}}}throw new Error('Native flick did not establish live inertia: '+JSON.stringify({label,attempts}))};
  await load();await page.keyboard.press(name.startsWith('webkit')?'Alt+Tab':'Tab');const focus=await page.evaluate(()=>({id:document.activeElement.id,outline:getComputedStyle(document.activeElement).outlineStyle}));await page.keyboard.press('ArrowRight');let s=await snap();check(name,'native range ArrowRight instant position',s.x===1&&s.value===1&&focus.id==='position'&&focus.outline!=='none',{focus,s});await page.keyboard.press('End');s=await snap();check(name,'native range End bounded',s.x===400&&s.value===400,s);await page.keyboard.press('Home');await page.locator('#right').focus();await page.keyboard.press('Enter');s=await snap();check(name,'native button keyboard immediate',s.x===20&&s.value===20,s);
  if(phase==='cancel'||phase==='all'){
   await load();await drag();const held=await snap();await page.keyboard.press('Escape');s=await snap();check(name,'Escape rolls back active grab without commit',held.grabbed&&held.x>50&&!s.grabbed&&Math.abs(s.x)<1&&s.cancels===1&&s.commits===0&&s.focus==='position',{held,s});await page.mouse.move(500,300);await page.mouse.up();await page.waitForTimeout(100);s=await snap();check(name,'post-cancel mouseup does not commit or move',s.commits===0&&Math.abs(s.x)<1,s);
   await drag();await page.mouse.up();await page.waitForTimeout(30);s=await snap();check(name,'repeat native gesture commits once',!s.grabbed&&s.commits===1&&s.x>50,s);
   await load();await drag();await page.dispatchEvent('#tile','pointercancel',{pointerId:1,pointerType:'mouse',bubbles:true});s=await snap();check(name,'DOM pointercancel signal rollback (not OS hardware)',!s.grabbed&&Math.abs(s.x)<1&&s.cancels===1&&s.commits===0,s);await page.mouse.up();
  }
  if(phase==='all'){
   const normal=await releaseWithInertia('normal');check(name,'real normal release inertia',normal.mid.x>normal.release.x+1&&normal.mid.commits===1,normal);
   await load('reduce');await drag();const reducedHeld=await snap();await page.mouse.up();const xs=[];for(let i=0;i<15;i++){xs.push((await snap()).x);await page.waitForTimeout(20)}check(name,'reduced startup follows pointer and release <1px',reducedHeld.grabbed&&reducedHeld.x>50&&Math.max(...xs)-Math.min(...xs)<1,{reducedHeld,xs});
   await releaseWithInertia('dynamic-reduced');await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(60);const a=await snap();await page.waitForTimeout(120);s=await snap();check(name,'dynamic reduced freezes inertia <1px',Math.abs(a.x-s.x)<1,{a,s});await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(100);const b=await snap();check(name,'preference return does not replay',Math.abs(b.x-s.x)<1,{s,b});
   await load();await drag();await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(50);const live=await snap();await page.mouse.move(300,live.top+22);await page.waitForTimeout(40);s=await snap();check(name,'dynamic reduce preserves live following',live.grabbed&&s.grabbed&&Math.abs(s.x-live.x)>1,{live,s});await page.mouse.up();
   await releaseWithInertia('offscreen');const offPrerequisite=await snap();await page.evaluate(()=>scrollTo(0,1600));await page.waitForFunction(()=>window.reference.snapshot().offscreen);const off=await snap();await page.waitForTimeout(160);s=await snap();check(name,'actual scroll observer freezes finite inertia <1px',off.offscreen&&off.inertiaPaused&&Math.abs(off.x-s.x)<1,{offPrerequisite,off,s});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(160);const back=await snap();check(name,'offscreen return no replay',!back.offscreen&&Math.abs(back.x-s.x)<1,{s,back});
   await load();await drag();await page.evaluate(()=>document.querySelector('#preview').style.marginTop='1800px');await page.waitForFunction(()=>window.reference.snapshot().offscreen);s=await snap();check(name,'offscreen active gesture cancels rollback',!s.grabbed&&s.cancels===1&&s.commits===0&&Math.abs(s.x)<1,s);await page.mouse.up();
   await releaseWithInertia('regrab');await page.evaluate(()=>{const tile=document.querySelector('#tile');tile.addEventListener('mousedown',()=>{window.regrabObservation={before:window.reference.snapshot()}},{capture:true,once:true});tile.addEventListener('mousedown',()=>{window.regrabObservation.after=window.reference.snapshot()},{once:true})});const box=await page.locator('#tile').boundingBox();await Promise.all([page.mouse.move(box.x+22,box.y+22),page.mouse.down()]);const observation=await page.evaluate(()=>window.regrabObservation);check(name,'live regrab same-event interruption <1px',observation&&!observation.before.inertiaPaused&&observation.after.grabbed&&Math.abs(observation.before.x-observation.after.x)<1,observation);await page.keyboard.press('Escape');await page.mouse.up();
   await load();await drag();await page.keyboard.press('Escape');await page.mouse.up();await page.screenshot({path:OUT+'/'+name+'-reference.png'});
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));const before=await snap();check(name,'visibility event wiring control (not native hidden)',before.visibilityEvents===1,before);await page.evaluate(()=>{window.reference.destroy();window.reference.destroy();document.dispatchEvent(new Event('visibilitychange'))});await page.locator('#right').click();await page.keyboard.press('ArrowRight');await page.dispatchEvent('#tile','pointercancel');await page.evaluate(()=>scrollTo(0,1600));await page.waitForTimeout(100);s=await snap();check(name,'idempotent unmount removes application listeners and observer',s.destroyed&&s.commits===before.commits&&s.cancels===before.cancels&&s.observerEvents===before.observerEvents&&s.visibilityEvents===before.visibilityEvents,{before,s});
   await load();await drag();const activeBefore=await snap();await page.evaluate(()=>window.reference.destroy());await page.mouse.up();s=await snap();check(name,'active unmount has no semantic release',activeBefore.grabbed&&s.destroyed&&!s.grabbed&&s.commits===0&&s.cancels===0&&s.inertiaPaused,{activeBefore,s});
   if(name==='chromium')receipt.checks.push({engine:name,name:'native hidden-page lifecycle',status:'NOT COVERED',data:{reason:'No supported Chromium native hidden control established; known unsupported command is not reissued',historicalSource:'r5-motion-guard-repair/one-comprehensive/receipt.json',historicalReceiptSHA256:'267f3f095c58141d03f64043787e749d6d45c8d0eefe3f4c20a4303de142bc79',historicalError:"Error: cdpSession.send: Protocol error (Emulation.setPageVisibilityState): 'Emulation.setPageVisibilityState' wasn't found"}});
   else {receipt.nativeHidden={commands:[],preparations:[]};const result=await verifyNativeHidden({engine:name,context,url,version:sdkVersion,errors,evidence:receipt.nativeHidden});receipt.checks.push({engine:name,name:'native hidden-page lifecycle',...result});}
  }
 }catch(e){check(name,'runner completed',false,String(e.stack))}finally{
  for(const [step,close] of [['trace',async()=>{if(tracing)await context.tracing.stop({path:OUT+'/'+name+'-trace.zip'})}],['context',()=>context?.close()],['browser',()=>browser?.close()]]){
   try{await close();(receipt.cleanup??=[]).push({engine:name,step,status:'PASS'})}catch(error){check(name,'cleanup '+step,false,String(error));}
  }
  check(name,'uncaught page errors',errors.length===0,errors);
 }
}
await new Promise(r=>server.close(r));receipt.counts=receipt.checks.reduce((a,c)=>(a[c.status]=(a[c.status]||0)+1,a),{});writeFileSync(OUT+'/receipt.json',JSON.stringify(receipt,null,2));console.log('COUNTS',receipt.counts);if(receipt.checks.some(c=>c.status==='FAIL'))process.exitCode=1;
