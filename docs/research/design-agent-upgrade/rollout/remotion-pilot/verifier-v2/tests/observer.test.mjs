process.env.MOTION_SHELL='/TEST_ONLY/shell';process.env.MOTION_FULL='/TEST_ONLY/full';
import test from 'node:test';import assert from 'node:assert/strict';
test('immediate first play observes full callbacks without readiness wait or replay',async()=>{
 const {observeImmediatePlay}=await import('../diagnostic-observer.mjs');
 assert.equal(typeof observeImmediatePlay,'function');
 const log=[],listeners={};let callback,rafId=0;
 const video={readyState:0,networkState:2,buffered:{length:0},currentTime:0,duration:6,videoWidth:1280,videoHeight:720,ended:false,playbackRate:1,
 canPlayType:()=> 'probably',addEventListener:(n,f)=>listeners[n]=f,requestVideoFrameCallback:f=>{callback=f;},getVideoPlaybackQuality:()=>({totalVideoFrames:180,droppedVideoFrames:57}),
 play:async()=>{log.push('play');assert.equal(video.readyState,0);setImmediate(()=>{listeners.playing?.({type:'playing'});callback(10,{mediaTime:0.1,presentationTime:9,expectedDisplayTime:11,presentedFrames:3,processingDuration:0.002,width:1280,height:720,rtpTimestamp:7});video.ended=true;video.currentTime=6;listeners.ended?.({type:'ended'});video.onended?.();});}};
 const saved={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
 globalThis.document={querySelector:()=>video,visibilityState:'visible'};globalThis.requestAnimationFrame=f=>{rafId=setImmediate(()=>f(performance.now()));return rafId;};globalThis.cancelAnimationFrame=id=>clearImmediate(id);
 globalThis.setTimeout=(f,ms)=>ms===20000?0:saved.setTimeout(f,ms);globalThis.clearTimeout=id=>{if(id)saved.clearTimeout(id);};
 try{const r=await observeImmediatePlay();assert.deepEqual(log,['play']);assert.equal(r.diagnostics.readinessBeforePlay.readyState,0);assert.equal(r.diagnostics.rvfc[0].rtpTimestamp,7);assert.equal(r.diagnostics.rvfc[0].processingDuration,0.002);assert.equal(r.quality.droppedVideoFrames,57);assert(r.diagnostics.events.some(e=>e.type==='ended'));assert(r.diagnostics.wall.ended>=r.diagnostics.wall.beforePlay);assert(Array.isArray(r.diagnostics.raf));}finally{Object.assign(globalThis,saved);}
});
test('unsupported CDP backend remains UNKNOWN while raw Media events are retained',async()=>{
 const {attachCDP}=await import('../diagnostic-observer.mjs');assert.equal(typeof attachCDP,'function');
 const handlers={};const session={on:(n,f)=>handlers[n]=f,send:async()=>{throw Error('unsupported');}};
 const data=await attachCDP({newCDPSession:async()=>session,browser:()=>({newBrowserCDPSession:async()=>session})},{});
 assert.equal(data.backend,'UNKNOWN');assert.equal(data.systemInfo.status,'UNKNOWN');
 handlers['Media.playerPropertiesChanged']({playerId:'p',properties:[{name:'kVideoDecoderName',value:'test-decoder'}]});
 assert.equal(data.media.length,1);assert.equal(data.media[0].payload.playerId,'p');assert.equal(data.backend,'UNKNOWN');
});
const root='/Users/germanbryzgalov/.hermes/cache/scratch/remotion-r123-correction-_drdacan';
test('two sequential cached arms stay headless under default and alternate args',async()=>{
 const {armPlan}=await import('../diagnostic-observer.mjs');
 for(const argv of [[],['--headed'],['--headless=false','--bring-to-front']]){
  const arms=armPlan(root+'/future-output',argv);
  assert.deepEqual(arms.map(a=>a.id),['A-shell1255','B-fullChromium1255']);
  assert.equal(arms.length,2);
  for(const a of arms){assert.equal(a.options.headless,true);assert.deepEqual(a.options.args,['--autoplay-policy=no-user-gesture-required']);assert.deepEqual(a.options.viewport,{width:1280,height:720});assert(a.profile.startsWith(root+'/future-output/'));assert(!JSON.stringify(a).includes('bringToFront'));}
 }
});
