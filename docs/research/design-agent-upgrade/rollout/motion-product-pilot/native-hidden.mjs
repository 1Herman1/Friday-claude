import assert from 'node:assert/strict';
export function validateNativeEvidence(e){
 const frame=(f,finite=true)=>{
  assert(f&&Number.isFinite(f.time)&&f.getters===true&&Array.isArray(f.events));
  assert(['visible','hidden'].includes(f.state)&&f.hidden===(f.state==='hidden'));
  assert(f.s&&typeof f.s.grabbed==='boolean'&&typeof f.s.inertiaPaused==='boolean');
  if(finite)assert(Number.isFinite(f.s.x));
 };
 for(const key of ['held','release','live','returned','later','back'])frame(e[key]);
 frame(e.afterDestroy,false);
 for(const [key,state] of [['heldHidden','hidden'],['heldVisible','visible'],['inertiaHidden','hidden'],['inertiaVisible','visible'],['destroyHidden','hidden'],['destroyVisible','visible']]){
  const t=e[key];assert(t);frame(t.before,!key.startsWith('destroy'));frame(t.after,!key.startsWith('destroy'));
  assert.equal(t.after.state,state);assert.notEqual(t.before.state,state);
  assert.equal(t.after.events.length,t.before.events.length+1,'one fresh native event per phase');
  const event=t.after.events.at(-1);assert(event&&event.trusted===true&&event.state===state&&event.hidden===(state==='hidden'));
  assert(Number.isFinite(event.time)&&event.time>=t.before.time&&event.time<=t.after.time,'stale native phase');
  assert(event.s);
 }
 const pre=e.inertiaHidden.after.events.at(-1).s;
 assert(pre.inertiaPaused===false&&pre.grabbed===false&&Number.isFinite(pre.x),'live BEFORE reference handler');
 assert(e.inertiaHidden.before.s.inertiaPaused===false&&e.inertiaHidden.before.s.grabbed===false,'live BEFORE command');
 const {held,heldHidden,returned,release,live,inertiaHidden,later,back,destroyed,afterDestroy}=e;
 assert(Array.isArray(release.inputs)&&release.inputs.length===1&&release.inputs[0].type==='mouseup'&&release.inputs[0].trusted===true&&Number.isFinite(release.inputs[0].time)&&release.inputs[0].time<=release.time,'trusted native release');
 assert(held.s.grabbed&&held.s.x>50&&!held.hidden&&!held.s.offscreen);
 const h=heldHidden.after.s;
 assert(h.hidden&&!h.grabbed&&h.cancels===1&&h.commits===0&&Math.abs(h.x)<1&&h.focus===held.s.focus);
 assert(!returned.s.hidden&&returned.s.commits===0&&returned.s.cancels===1&&Math.abs(returned.s.x)<1&&returned.s.focus===held.s.focus);
 assert(!live.s.grabbed&&!live.hidden&&!live.s.offscreen&&live.s.commits===1&&!live.s.inertiaPaused&&live.s.x>release.s.x+1);
 const f=inertiaHidden.after.s;
 assert(f.hidden&&f.inertiaPaused&&Math.abs(f.x-later.s.x)<1&&later.s.commits===1);
 assert(!back.s.hidden&&back.s.inertiaPaused&&Math.abs(back.s.x-later.s.x)<1&&back.s.commits===1);
 assert(destroyed.s.destroyed&&destroyed.added===1&&destroyed.removed===1);
 for(const key of ['visibilityEvents','commits','cancels'])assert.equal(afterDestroy.s[key],destroyed.s[key]);
 return true;
}
export async function verifyNativeHidden({engine,context,url,version,errors,evidence:e={commands:[],preparations:[]}}){
 if(engine!=='webkit-cached-2336')return {status:'NOT COVERED',data:{reason:'Native route is scoped to cached WebKit 2336',engine}};
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error)));
 try{
  const proxy=nativeProxy(page,version);
  if(!proxy)return {status:'NOT COVERED',data:{reason:'Unverified SDK version or unavailable inspected delegate._pageProxySession',version}};
  await page.addInitScript(()=>{
   const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
   window.nativeAudit={events:[],inputs:[],listeners:[],hidden:Object.getOwnPropertyDescriptor(Document.prototype,'hidden').get,state:Object.getOwnPropertyDescriptor(Document.prototype,'visibilityState').get};
   EventTarget.prototype.addEventListener=function(type,fn,options){if(this===document&&type==='visibilitychange')window.nativeAudit.listeners.push({op:'add',fn});return add.call(this,type,fn,options)};
   EventTarget.prototype.removeEventListener=function(type,fn,options){if(this===document&&type==='visibilitychange')window.nativeAudit.listeners.push({op:'remove',fn});return remove.call(this,type,fn,options)};
   add.call(document,'mouseup',event=>window.nativeAudit.inputs.push({type:event.type,time:performance.now(),trusted:event.isTrusted}));
   add.call(document,'visibilitychange',event=>window.nativeAudit.events.push({time:performance.now(),trusted:event.isTrusted,state:document.visibilityState,hidden:document.hidden,s:window.reference?.snapshot()}));
  });
  const snapshot=()=>page.evaluate(()=>({time:performance.now(),s:window.reference.snapshot(),state:document.visibilityState,hidden:document.hidden,events:window.nativeAudit.events,inputs:window.nativeAudit.inputs,getters:Object.getOwnPropertyDescriptor(Document.prototype,'hidden').get===window.nativeAudit.hidden&&Object.getOwnPropertyDescriptor(Document.prototype,'visibilityState').get===window.nativeAudit.state&&!Object.hasOwn(document,'hidden')&&!Object.hasOwn(document,'visibilityState')}));
  const load=async()=>{await page.goto(url);await page.waitForFunction(()=>window.reference&&!window.reference.snapshot().offscreen,{},{timeout:3000});await page.waitForTimeout(80)};
  const drag=async(release=false)=>{const b=await page.locator('#tile').boundingBox();await page.mouse.move(b.x+22,b.y+22);await page.mouse.down();for(let i=1;i<=5;i++){if(release&&i===5){await Promise.all([page.mouse.move(b.x+22+i*20,b.y+22),page.mouse.up()]);return}await page.mouse.move(b.x+22+i*20,b.y+22);await page.waitForTimeout(18)}};
  const transition=nativeTransition(proxy,snapshot,(state,count)=>page.waitForFunction(({state,count})=>document.visibilityState===state&&document.hidden===(state==='hidden')&&window.nativeAudit.events.length>count,{state,count},{timeout:3000,polling:50}),e.commands);
  await load();await drag();e.held=await snapshot();
  assert(e.held.s.grabbed&&e.held.s.x>50&&!e.held.hidden&&!e.held.s.offscreen,'real held prerequisite');
  e.heldHidden=await transition(false);
  // Once acquired, all semantic assertions and all later transport failures are fatal.
  const held=e.heldHidden.after.s;
  assert(held.hidden&&!held.grabbed&&held.cancels===1&&held.commits===0&&Math.abs(held.x)<1&&held.focus===e.held.s.focus,'held rollback / no commit / bounded focus');
  e.heldVisible=await transition(true);await page.mouse.up();await page.waitForTimeout(160);e.returned=await snapshot();
  assert(!e.returned.s.hidden&&e.returned.s.commits===0&&e.returned.s.cancels===1&&Math.abs(e.returned.s.x)<1&&e.returned.s.focus===e.held.s.focus,'held return / late up');
  // Same three-attempt preparation bound and real native gesture as the canonical verifier.
  for(let i=0;i<3;i++){
   await load();await drag(true);const release=await snapshot();let error;
   try{await page.waitForFunction(x=>{const s=window.reference.snapshot();return !s.inertiaPaused&&s.x>x+1},release.s.x,{timeout:800})}catch(err){error=String(err)}
   const live=await snapshot();e.preparations.push({release,live,error});
   if(!live.s.inertiaPaused&&live.s.x>release.s.x+1){e.release=release;e.live=live;break;}
  }
  assert(e.live,'Native flick did not establish live inertia within original bounded preparation');
  e.inertiaHidden=await transition(false);
  assert(e.inertiaHidden.before.s.inertiaPaused===false&&!e.inertiaHidden.before.s.grabbed,'inertia live before native command');
  const event=e.inertiaHidden.after.events.at(-1);
  assert(event.s.inertiaPaused===false&&!event.s.grabbed,'inertia live before reference handler');
  await page.waitForTimeout(180);e.later=await snapshot();e.inertiaVisible=await transition(true);await page.waitForTimeout(180);e.back=await snapshot();
  e.destroyed=await page.evaluate(()=>{const a=window.nativeAudit.listeners.filter(e=>e.op==='add'&&e.fn?.name==='onVisibility');window.reference.destroy();return {s:window.reference.snapshot(),added:a.length,removed:a.filter(e=>window.nativeAudit.listeners.some(r=>r.op==='remove'&&r.fn===e.fn)).length}});
  e.destroyHidden=await transition(false);e.destroyVisible=await transition(true);e.afterDestroy=await snapshot();
  validateNativeEvidence(e);return {status:'PASS',data:e};
 }catch(error){
  if(error instanceof NativeUnavailable)return {status:'NOT COVERED',data:{reason:String(error),evidence:e}};
  throw error;
 }finally{await page.close();}
}
export class NativeUnavailable extends Error{}
export function nativeTransition(proxy,snapshot,wait,commands){
 let acquired=false;
 return async active=>{
  const before=await snapshot(),state=active?'visible':'hidden';
  const command={method:'Emulation.setActiveAndFocused',params:{active},before};commands.push(command);
  try{command.result=await proxy.send(command.method,command.params);await wait(state,before.events.length)}
  catch(error){command.error=String(error);if(!acquired)throw new NativeUnavailable(String(error));throw error;}
  const after=await snapshot();command.after=after;
  // Success of send/wait is NOT evidence. These failures never become NC.
  assert(after.getters===true&&after.state===state&&after.hidden===(state==='hidden'));
  assert.equal(after.events.length,before.events.length+1);
  const event=after.events.at(-1);
  assert(event?.trusted===true&&event.state===state&&event.hidden===(state==='hidden'));
  assert(event.time>=before.time&&event.time<=after.time);
  acquired=true;return {before,after};
 };
}
// Private in-process API: admitted only for this explicitly inspected SDK version.
export function nativeProxy(page,version){
 if(version!=='1.65.1'||typeof page?._connection?.toImpl!=='function')return null;
 const impl=page._connection.toImpl(page);
 if(!Object.hasOwn(impl,'delegate'))return null;
 const proxy=impl.delegate?._pageProxySession;
 return typeof proxy?.send==='function'?proxy:null;
}
