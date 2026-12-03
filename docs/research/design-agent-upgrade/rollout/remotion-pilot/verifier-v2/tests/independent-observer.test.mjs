process.env.MOTION_SHELL='/TEST_ONLY/shell';process.env.MOTION_FULL='/TEST_ONLY/full';
import test from 'node:test';import assert from 'node:assert/strict';import {observeImmediatePlay,attachCDP,armPlan} from '../diagnostic-observer.mjs';
test('independent counter/metadata control preserves dropped startup and presented-frame gaps without changing video rate',async()=>{
 const saved={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let cb,n=0;const order=[],listeners={};
 const v={readyState:0,networkState:2,buffered:{length:0},currentTime:0,playbackRate:0.5,duration:6,videoWidth:1280,videoHeight:720,ended:false,
 canPlayType:()=>'',getVideoPlaybackQuality:()=>({totalVideoFrames:n?180:2,droppedVideoFrames:n?57:1}),
 addEventListener:(t,f)=>listeners[t]=f,requestVideoFrameCallback:f=>{order.push('rvfc-register');cb=f;},
 play:async()=>{order.push('play');assert.equal(v.readyState,0);setImmediate(()=>{n=1;listeners.playing();cb(20,{mediaTime:0.1,presentedFrames:3,processingDuration:0,width:1280,height:720,extraField:0});cb(220,{mediaTime:0.3,presentedFrames:9,processingDuration:0.2,width:1280,height:720});v.currentTime=6;v.ended=true;listeners.ended();v.onended();});}};
 globalThis.document={querySelector:()=>v,visibilityState:'hidden'};globalThis.requestAnimationFrame=f=>setImmediate(()=>f(performance.now()));globalThis.cancelAnimationFrame=id=>clearImmediate(id);
 try{const r=await observeImmediatePlay();assert.deepEqual(order.slice(0,2),['rvfc-register','play']);assert.equal(order.filter(x=>x==='play').length,1);assert.equal(v.playbackRate,0.5);assert.equal(r.diagnostics.readinessBeforePlay.playbackRate,0.5);assert.equal(r.diagnostics.readinessBeforePlay.visibility,'hidden');assert.deepEqual(r.diagnostics.qualityDelta,{totalVideoFrames:178,droppedVideoFrames:56});assert.equal(r.quality.droppedVideoFrames,57);assert.deepEqual(r.diagnostics.rvfc.map(x=>x.presentedFrames),[3,9]);assert.equal(r.diagnostics.rvfc[0].extraField,0);assert.equal(r.diagnostics.rvfc[0].processingDuration,0);assert.equal(r.diagnostics.rvfc[0].captureTime,null);}finally{Object.assign(globalThis,saved);}
});
test('independent complete CDP session acquisition failure is explicitly UNKNOWN not synthetic backend evidence',async()=>{
 const result=await attachCDP({browser:()=>null,newCDPSession:async()=>{throw Error('INDEPENDENT_NO_MEDIA_CDP');}},{});assert.equal(result.backend,'UNKNOWN');assert.equal(result.systemInfo.status,'UNKNOWN');assert.equal(result.commandLine.status,'UNKNOWN');assert.equal(result.unsupported.length,2);assert.deepEqual(result.media,[]);
});
test('independent A/B plans differ only by executable and mechanically derived per-arm profile',()=>{
 const [a,b]=armPlan('/private/mock');const {executablePath:ea,...oa}=a.options;const {executablePath:eb,...ob}=b.options;assert.deepEqual(oa,ob);assert.notEqual(ea,eb);assert.equal(a.profile,'/private/mock/A-shell1255/tmp/playback-profile');assert.equal(b.profile,'/private/mock/B-fullChromium1255/tmp/playback-profile');
});
