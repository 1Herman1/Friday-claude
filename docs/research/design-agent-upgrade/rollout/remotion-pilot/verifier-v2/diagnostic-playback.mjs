import {observeImmediatePlay,attachCDP,armPlan} from './diagnostic-observer.mjs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {readFileSync,writeFileSync,statSync,realpathSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {reserveOutput} from './fresh-output.mjs';
import {attestPrivateRoot} from './process-attestation.mjs';
const out=reserveOutput(process.env.MOTION_OUT),tmp=process.env.TMPDIR;
const input=process.env.MOTION_INPUT;
if(!tmp||realpathSync(tmp)!==tmp||process.env.TEMP!==tmp||process.env.TMP!==tmp)throw Error('private launch temp required');
const receipt=JSON.parse(readFileSync(join(input,'render-receipt.json'),'utf8'));if(receipt.status!=='PASS')throw Error('real render receipt required');
const requireDeps=createRequire(join(process.env.MOTION_DEPS,'package.json'));const {chromium}=requireDeps('playwright-core');
const video=readFileSync(join(input,'evaluation.mp4'));const html=Buffer.from('<!doctype html><html lang="ru"><meta charset="utf-8"><title>Private evaluation playback</title><body style="margin:0;background:#242824"><video id="v" controls playsinline style="width:1280px;height:720px" src="/evaluation.mp4"></video></body></html>');
const server=createServer((req,res)=>{const body=req.url==='/'?html:req.url==='/evaluation.mp4'?video:null;if(!body){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':req.url==='/'?'text/html; charset=utf-8':'video/mp4','Content-Length':body.length,'Cache-Control':'no-store'});res.end(body);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let context,browser,result,lines,browserVersion,cdp;const consoleErrors=[],network=[];const errors=[],external=[],failures=[];
try{
 const origin=`http://127.0.0.1:${server.address().port}`;
 const profile=join(tmp,'playback-profile');
 const arm=armPlan(process.env.DIAGNOSTIC_ROOT).find(a=>a.id===process.env.DIAGNOSTIC_ARM);if(!arm||arm.profile!==profile)throw Error('diagnostic arm/profile mismatch');
 context=await chromium.launchPersistentContext(profile,arm.options);
 browser=context.browser();
 lines=execFileSync('/bin/ps',['-axo','pid=,command='],{encoding:'utf8'}).split('\n').filter(l=>l.includes('--user-data-dir='+profile));attestPrivateRoot(lines,{executable:arm.options.executablePath,profile});
 browserVersion=await browser.version();
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();external.push(route.request().url());return route.abort();});
 page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 page.on('requestfailed',r=>network.push({url:r.url(),failure:r.failure()}));
 page.on('response',r=>{if(r.status()>=400)network.push({url:r.url(),status:r.status()});});
 cdp=await attachCDP(context,page);
 await page.goto(origin);result=await page.evaluate(observeImmediatePlay);
 if(!result.ended||result.currentTime!==6||result.duration!==6||result.width!==1280||result.height!==720||result.callbacks<2||errors.length||external.length)throw Error('playback acceptance failed '+JSON.stringify({result,errors,external}));
 // Drain only after playback; never warm up, buffer, replay or change thresholds.
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0))));
 await page.screenshot({path:join(out,'playback-tail.png')});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0))));
}catch(e){failures.push(e);}
finally{
 // Every cleanup is attempted; a cleanup error cannot replace the primary failure.
 if(context)try{await context.close();}catch(e){failures.push(e);}
 if(browser)try{await browser.close();}catch(e){failures.push(e);}
 try{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}catch(e){failures.push(e);}
 await new Promise(resolve=>setImmediate(resolve));
}
if(consoleErrors.length||network.length)failures.push(Error('diagnostic console/network inventory '+JSON.stringify({consoleErrors,network})));
if(errors.length||external.length)failures.push(Error('late playback inventory '+JSON.stringify({errors,external})));
const status=failures.length?'FAIL':'PASS';
const finalReceipt={status,diagnosticOnly:true,smoothPresentationCertified:false,arm:process.env.DIAGNOSTIC_ARM,cdp,consoleErrors,network,browser:browserVersion,lines,result,errors,external,failures:failures.map(e=>({name:e.name,message:e.message,stack:e.stack})),finalizedAfterCleanup:true};
try{writeFileSync(join(out,'playback.json'),JSON.stringify(finalReceipt,null,2)+'\n',{flag:'wx'});}catch(e){failures.push(e);}
if(failures.length)throw new AggregateError(failures,'playback verification failed after finalization');
console.log('PLAYBACK_VERIFIED',JSON.stringify(result));
