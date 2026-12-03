import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
test('pinned actual SDK Page reaches exact native proxy offline; no blind underscore',async()=>{
 const {nativeProxy}=await import('./native-hidden.mjs');
 const require=createRequire(process.env.SDK+'/package.json');
 assert.equal(require(process.env.SDK+'/package.json').version,'1.65.1');
 const {Page}=require(process.env.SDK+'/lib/coreBundle.js').server;
 const calls=[],proxy={send:async(...args)=>calls.push(args)};
 const delegate={_pageProxySession:proxy,rawKeyboard:{},rawMouse:{},rawTouchscreen:{}};
 const impl=new Page(delegate,{attribution:{},instrumentation:{addListener(){}},_options:{},isCreatingStorageStatePage:()=>false});
 const page={_connection:{toImpl:()=>impl}};
 assert.throws(()=>impl._delegate._pageProxySession,TypeError);
 assert.equal(nativeProxy(page,'1.65.1'),proxy);
 await nativeProxy(page,'1.65.1').send('Emulation.setActiveAndFocused',{active:false});
 assert.deepEqual(calls,[['Emulation.setActiveAndFocused',{active:false}]]);
 assert.equal(nativeProxy(page,'unverified'),null);
 assert.equal(nativeProxy({_connection:{toImpl:()=>({_delegate:delegate})}},'1.65.1'),null);
});
function evidence(){
 const s=(x,more={})=>({x,grabbed:false,commits:1,cancels:0,focus:'',hidden:false,offscreen:false,inertiaPaused:true,destroyed:false,visibilityEvents:0,...more});
 const frame=(time,state,s,events=[])=>({time,state,hidden:state==='hidden',s,events,getters:true,inputs:[{type:'mouseup',time:19,trusted:true}]});
 const held=frame(10,'visible',s(100,{grabbed:true,commits:0}));
 const transition=(before,state,afterS,eventS)=>{const event={time:before.time+1,state,hidden:state==='hidden',trusted:true,s:eventS};return {before,after:frame(before.time+2,state,afterS,[...before.events,event])}};
 const heldHidden=transition(held,'hidden',s(0,{commits:0,cancels:1,hidden:true}),held.s);
 const heldVisible=transition(heldHidden.after,'visible',s(0,{commits:0,cancels:1}),heldHidden.after.s);
 const release=frame(20,'visible',s(80,{inertiaPaused:false})),live=frame(22,'visible',s(90,{inertiaPaused:false}));
 const inertiaHidden=transition(live,'hidden',s(92,{hidden:true}),live.s);
 const later=frame(210,'hidden',inertiaHidden.after.s,inertiaHidden.after.events);
 const inertiaVisible=transition(later,'visible',s(92),later.s);
 const back=frame(400,'visible',s(92),inertiaVisible.after.events);
 const destroyed={s:s(null,{destroyed:true,visibilityEvents:2}),added:1,removed:1};
 const d=frame(401,'visible',destroyed.s,back.events);
 const destroyHidden=transition(d,'hidden',destroyed.s,destroyed.s),destroyVisible=transition(destroyHidden.after,'visible',destroyed.s,destroyed.s);
 return {held,heldHidden,heldVisible,returned:heldVisible.after,release,live,inertiaHidden,later,inertiaVisible,back,destroyed,destroyHidden,destroyVisible,afterDestroy:destroyVisible.after};
}
test('aggregate requires behavioral evidence, never protocol-success alone',async()=>{
 const {validateNativeEvidence}=await import('./native-hidden.mjs');
 assert.throws(()=>validateNativeEvidence({commands:[{result:{}}]}));
 assert.equal(validateNativeEvidence(evidence()),true);
});
test('native evidence rejects spoofed, stale, nonlive and malformed acquisitions',async()=>{
 const {validateNativeEvidence}=await import('./native-hidden.mjs');
 const mutations={
  untrusted:e=>{e.heldHidden.after.events.at(-1).trusted=false},
  stringTrust:e=>{e.inertiaHidden.after.events.at(-1).trusted='true'},
  wrongState:e=>{e.inertiaHidden.after.state='visible'},
  stalePhase:e=>{e.inertiaHidden.after.events.at(-1).time=0},
  missingEvent:e=>{e.heldVisible.after.events=[]},
  getterSpoof:e=>{e.heldHidden.after.getters=false},
  beforeCommandSettled:e=>{e.inertiaHidden.before.s.inertiaPaused=true},
  beforeHandlerSettled:e=>{e.inertiaHidden.after.events.at(-1).s.inertiaPaused=true},
  missingSnapshot:e=>{delete e.live},
  nullPosition:e=>{e.release.s.x=null},
  exactlyOnePixelProgress:e=>{e.live.s.x=e.release.s.x+1},
  exactlyOnePixelFreeze:e=>{e.later.s.x=e.inertiaHidden.after.s.x+1},
  exactlyOnePixelReplay:e=>{e.back.s.x=e.later.s.x+1},
  missingCleanup:e=>{e.destroyed.removed=0},
  destroyedReplay:e=>{e.afterDestroy.s={...e.afterDestroy.s,commits:e.afterDestroy.s.commits+1}},
  heldCommit:e=>{e.heldHidden.after.s.commits=1},
  focusHijack:e=>{e.returned.s.focus='right'},
  truncatedEvents:e=>{e.destroyVisible.after.events.pop()},
 };
 for(const [name,mutate] of Object.entries(mutations)){const e=structuredClone(evidence());mutate(e);assert.throws(()=>validateNativeEvidence(e),undefined,name);}
});
test('native transition NC only before acquisition; acquired transport/assertion failure rejects',async()=>{
 const {nativeTransition,NativeUnavailable}=await import('./native-hidden.mjs');
 let now=evidence().held;const calls=[];let fail=false;
 const proxy={send:async(method,params)=>{calls.push([method,params]);if(fail)throw Error('transport-after-acquisition');now=evidence().heldHidden.after;}};
 const transition=nativeTransition(proxy,async()=>now,async()=>{},[]);
 await transition(false);fail=true;
 await assert.rejects(()=>transition(true),/transport-after-acquisition/);
 const unavailable=nativeTransition({send:async()=>{throw Error('unsupported')}},async()=>evidence().held,async()=>{},[]);
 await assert.rejects(()=>unavailable(false),NativeUnavailable);
 const wrong=nativeTransition({send:async()=>{}},async()=>evidence().held,async()=>{},[]);
 await assert.rejects(()=>wrong(false));
 assert.equal(calls[0][0],'Emulation.setActiveAndFocused');
});
test('unsupported engine never acquires or promotes protocol success',async()=>{
 const {verifyNativeHidden}=await import('./native-hidden.mjs');
 const result=await verifyNativeHidden({engine:'chromium',version:'1.65.1',context:{newPage(){throw Error('unsupported engine acquired')}},errors:[]});
 assert.equal(result.status,'NOT COVERED');
});
test('trusted native release is mandatory, not just live-looking position',async()=>{
 const {validateNativeEvidence}=await import('./native-hidden.mjs');
 const e=structuredClone(evidence());e.release.inputs=[];
 assert.throws(()=>validateNativeEvidence(e));
});
const source=readFileSync(new URL('./verify.mjs',import.meta.url),'utf8');
test('failure still flushes trace and closes context/browser; late errors cannot pass',async()=>{
 const start=source.indexOf(' }catch(e){check'),end=source.indexOf('\n}\nawait new Promise',start);
 const tail=source.slice(start,end),calls=[],rows=[];
 const context={tracing:{stop:async()=>calls.push('trace')},close:async()=>{calls.push('context');errors.push('late error')}};
 const errors=[],browser={close:async()=>calls.push('browser')};
 const run=Object.getPrototypeOf(async function(){}).constructor;
 await new run('browser','context','tracing','errors','check','OUT','name','receipt','try{throw Error("acquired assertion");'+tail)(browser,context,true,errors,(...x)=>rows.push(x),'/private','webkit',{checks:[]});
 assert.deepEqual(calls,['trace','context','browser']);
 assert(rows.some(r=>r[1]==='uncaught page errors'&&r[2]===false));
});
test('default and alternate argv launch options are always headless',async()=>{
 const expression=source.match(/type\.launch\((\{headless:true,executablePath:exe\})\)/)[1],calls=[];
 for(const flags of [[],['--headed'],['--headless=false'],['--performance']]){const old=process.argv;try{process.argv=['node','verify.mjs',...flags];await Function('type','exe','return type.launch('+expression+')')({launch:async x=>calls.push(x)},'/cached')}finally{process.argv=old;}}
 assert.equal(calls.length,4);assert(calls.every(x=>x.headless===true&&x.executablePath==='/cached'));
});
test('canonical WebKit branch invokes supported native boundary (old canonical RED)',async()=>{
 const calls=[];
 const legacy=source.split('\n').find(l=>l.includes("let visibilityProbe="));
 if(legacy){const run=Object.getPrototypeOf(async function(){}).constructor;await new run('name','context','page','receipt',legacy)('webkit-cached-2336',{}, {},{checks:[]});}
 else {const lines=source.split('\n'),i=lines.findIndex(l=>l.includes("if(name==='chromium')receipt.checks.push"));const run=Object.getPrototypeOf(async function(){}).constructor;const receipt={checks:[]};await new run('name','context','url','sdkVersion','errors','receipt','verifyNativeHidden',lines.slice(i,i+2).join('\n'))('webkit-cached-2336',{},'loopback','1.65.1',[],receipt,async options=>{assert.equal(options.version,'1.65.1');calls.push('supported');return {status:'PASS',data:'BOUNDARY MOCK ONLY'}});assert.equal(receipt.checks[0].status,'PASS');}
 assert.deepEqual(calls,['supported'],'canonical WebKit branch never invokes the admitted supported route');
});
