// Private observer: no warmup, no readiness wait, one immediate play, unchanged 20s ceiling.
export async function observeImmediatePlay(){
 const v=document.querySelector('video');
 const support=v.canPlayType('video/mp4; codecs="avc1.64001f"');
 const quality=()=>{const q=v.getVideoPlaybackQuality();return {totalVideoFrames:q.totalVideoFrames,droppedVideoFrames:q.droppedVideoFrames,corruptedVideoFrames:q.corruptedVideoFrames??null,creationTime:q.creationTime??null};};
 const state=()=>({now:performance.now(),readyState:v.readyState,networkState:v.networkState,buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)]),currentTime:v.currentTime,playbackRate:v.playbackRate,visibility:document.visibilityState});
 const diagnostics={events:[],raf:[],rvfc:[],longTasks:[],wall:{timeOrigin:performance.timeOrigin},readinessBeforePlay:state(),qualityStart:quality()};
 for(const type of ['loadstart','loadedmetadata','loadeddata','canplay','canplaythrough','play','playing','waiting','stalled','suspend','progress','pause','seeking','seeked','ratechange','error','ended'])v.addEventListener(type,()=>{diagnostics.events.push({type,...state()});if(type==='playing')diagnostics.wall.playing??=performance.now();if(type==='ended')diagnostics.wall.ended=performance.now();});
 let observer;try{observer=new PerformanceObserver(list=>diagnostics.longTasks.push(...list.getEntries().map(e=>({name:e.name,startTime:e.startTime,duration:e.duration}))));observer.observe({type:'longtask',buffered:false});}catch(e){diagnostics.longTaskSupport='UNKNOWN: '+String(e);}
 let running=true,rafId;const frame=t=>{diagnostics.raf.push({now:performance.now(),timestamp:t});if(running)rafId=requestAnimationFrame(frame);};rafId=requestAnimationFrame(frame);
 let callbacks=0,firstTime=null,lastTime=null;
 const sample=(now,m)=>{callbacks++;firstTime??=m.mediaTime;lastTime=m.mediaTime;const entry={now,observedAt:performance.now()};for(const key of new Set([...Object.keys(m),'mediaTime','presentationTime','expectedDisplayTime','presentedFrames','processingDuration','width','height','captureTime','receiveTime','rtpTimestamp']))entry[key]=m[key]??null;diagnostics.rvfc.push(entry);if(!v.ended)v.requestVideoFrameCallback(sample);};v.requestVideoFrameCallback(sample);
 let timer;const ended=new Promise((resolve,reject)=>{v.onended=()=>resolve(true);v.onerror=()=>reject(Error('video decode '+v.error?.code));timer=setTimeout(()=>reject(Error('playback timeout')),20000);});
 try{diagnostics.wall.beforePlay=performance.now();await v.play();diagnostics.wall.playResolved=performance.now();await ended;diagnostics.wall.afterEnded=performance.now();}
 finally{clearTimeout(timer);running=false;cancelAnimationFrame(rafId);observer?.disconnect();}
 diagnostics.readinessAfterEnded=state();diagnostics.qualityEnd=quality();
 diagnostics.qualityDelta={totalVideoFrames:diagnostics.qualityEnd.totalVideoFrames-diagnostics.qualityStart.totalVideoFrames,droppedVideoFrames:diagnostics.qualityEnd.droppedVideoFrames-diagnostics.qualityStart.droppedVideoFrames};
 return {support,ended:v.ended,currentTime:v.currentTime,duration:v.duration,width:v.videoWidth,height:v.videoHeight,callbacks,firstTime,lastTime,quality:quality(),diagnostics};
}
export async function attachCDP(context,page){
 const data={backend:'UNKNOWN',systemInfo:{status:'UNKNOWN'},browserVersion:{status:'UNKNOWN'},commandLine:{status:'UNKNOWN'},media:[],unsupported:[]};
 try{const session=await context.browser().newBrowserCDPSession();
  for(const [key,method] of [['systemInfo','SystemInfo.getInfo'],['browserVersion','Browser.getVersion'],['commandLine','Browser.getBrowserCommandLine']])try{data[key]={status:'OBSERVED',value:await session.send(method)};}catch(e){data[key]={status:'UNKNOWN',error:String(e)};}
 }catch(e){data.unsupported.push({boundary:'browser-CDP',error:String(e)});}
 try{const session=await context.newCDPSession(page);
  for(const event of ['playersCreated','playerPropertiesChanged','playerEventsAdded','playerMessagesLogged','playerErrorsRaised'])session.on('Media.'+event,payload=>data.media.push({event:'Media.'+event,wall:Date.now(),monotonic:performance.now(),payload}));
  await session.send('Media.enable');
 }catch(e){data.unsupported.push({boundary:'Media.enable',error:String(e)});}
 return data;
}
export function armPlan(output,_argv=[],executables=[process.env.MOTION_SHELL,process.env.MOTION_FULL]){
 if(executables.length!==2||executables.some(p=>typeof p!=='string'||!p.startsWith('/')))throw Error('explicit cached browser executables required');
 return ['A-shell1255','B-fullChromium1255'].map((id,i)=>({id,profile:output+'/'+id+'/tmp/playback-profile',options:{executablePath:executables[i],headless:true,viewport:{width:1280,height:720},args:['--autoplay-policy=no-user-gesture-required']}}));
}
