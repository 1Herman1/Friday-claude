import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {readFileSync,writeFileSync,statSync,realpathSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
const out=process.env.MOTION_OUT,tmp=process.env.TMPDIR;
if(!out||realpathSync(out)!==out||!out.startsWith(join(process.env.HOME,'.hermes/cache/scratch')+'/'))throw Error('private canonical existing evidence directory required');
if(!tmp||realpathSync(tmp)!==tmp||process.env.TEMP!==tmp||process.env.TMP!==tmp)throw Error('private launch temp required');
const receipt=JSON.parse(readFileSync(join(out,'render-receipt.json'),'utf8'));if(receipt.status!=='PASS')throw Error('real render receipt required');
const requireDeps=createRequire(join(process.env.MOTION_DEPS,'package.json'));const {chromium}=requireDeps('playwright-core');
const video=readFileSync(join(out,'evaluation.mp4'));const html=Buffer.from('<!doctype html><html lang="ru"><meta charset="utf-8"><title>Private evaluation playback</title><body style="margin:0;background:#242824"><video id="v" controls playsinline style="width:1280px;height:720px" src="/evaluation.mp4"></video></body></html>');
const server=createServer((req,res)=>{const body=req.url==='/'?html:req.url==='/evaluation.mp4'?video:null;if(!body){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':req.url==='/'?'text/html; charset=utf-8':'video/mp4','Content-Length':body.length,'Cache-Control':'no-store'});res.end(body);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let context;
try{
 const origin=`http://127.0.0.1:${server.address().port}`;
 const profile=join(tmp,'playback-profile');
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.MOTION_BROWSER,headless:true,viewport:{width:1280,height:720},args:['--autoplay-policy=no-user-gesture-required']});
 const lines=execFileSync('/bin/ps',['-axo','pid=,command='],{encoding:'utf8'}).split('\n').filter(l=>l.includes('--user-data-dir='+profile));if(lines.length!==1||!lines[0].includes('--headless'))throw Error('hidden private playback profile not proven');
 const page=await context.newPage();const errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();external.push(route.request().url());return route.abort();});
 await page.goto(origin);const result=await page.evaluate(async()=>{const v=document.querySelector('video');const support=v.canPlayType('video/mp4; codecs="avc1.64001f"');let callbacks=0,firstTime=null,lastTime=null;const sample=(_now,m)=>{callbacks++;firstTime??=m.mediaTime;lastTime=m.mediaTime;if(!v.ended)v.requestVideoFrameCallback(sample);};v.requestVideoFrameCallback(sample);
 const ended=new Promise((resolve,reject)=>{v.onended=()=>resolve(true);v.onerror=()=>reject(Error('video decode '+v.error?.code));setTimeout(()=>reject(Error('playback timeout')),20000);});await v.play();await ended;return {support,ended:v.ended,currentTime:v.currentTime,duration:v.duration,width:v.videoWidth,height:v.videoHeight,callbacks,firstTime,lastTime,quality:v.getVideoPlaybackQuality().toJSON?.()??{totalVideoFrames:v.getVideoPlaybackQuality().totalVideoFrames,droppedVideoFrames:v.getVideoPlaybackQuality().droppedVideoFrames}};});
 if(!result.ended||result.currentTime!==6||result.duration!==6||result.width!==1280||result.height!==720||result.callbacks<2||errors.length||external.length)throw Error('playback acceptance failed '+JSON.stringify({result,errors,external}));
 await page.screenshot({path:join(out,'playback-tail.png')});writeFileSync(join(out,'playback.json'),JSON.stringify({status:'PASS',browser:await context.browser().version(),lines,result,errors,external},null,2)+'\n');console.log('PLAYBACK_VERIFIED',JSON.stringify(result));
}finally{if(context)await context.close();await new Promise(r=>server.close(r));}
