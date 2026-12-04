// TEST_ONLY: synthetic external boundaries. No server, browser, page or playback.
// Approval is only a read mock; disk admission remains denied.
import fs from 'node:fs';
import cp from 'node:child_process';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createRequire,syncBuiltinESMExports} from 'node:module';
import {join} from 'node:path';
const read=fs.readFileSync;
const digest=p=>createHash('sha256').update(read(p)).digest('hex');
const cfg=JSON.parse(read(process.env.MOTION_CONFIG,'utf8'));
const names=['candidate-playback.mjs','diagnostic-observer.mjs','diagnostic-playback.mjs','fresh-output.mjs','process-attestation.mjs','run-ab.py'];
const admission={independentApproval:true,runtimeApproval:true,reviewer:'TEST_ONLY_READ_MOCK',scope:'EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB',configSHA256:digest(process.env.MOTION_CONFIG),hashes:Object.fromEntries(names.map(n=>[n,digest(join(process.env.TEST_SOURCE,n))]))};
Object.assign(admission,JSON.parse(process.env.TEST_ADMISSION_MUTATION||'{}'));
fs.readFileSync=(p,...args)=>String(p)===process.env.MOTION_ADMISSION?JSON.stringify(admission):read(p,...args);
const mode=process.env.TEST_MODE||'ok';
const event=(name,data={})=>fs.appendFileSync(process.env.TEST_EVENTS,JSON.stringify({name,...data})+'\n');
let profile,executable;
http.createServer=()=>({listen(_p,_h,cb){event('server-listen');cb();},address(){return {port:49123};},close(cb){event('server-close');cb(mode==='cleanup-all'?Error('TEST_SERVER_CLOSE'):undefined);}});
cp.execFileSync=()=>{event('attestation');if(mode==='proof-and-context-fail')throw Error('TEST_PROOF');return `990001 ${executable} --headless --user-data-dir=${profile}\n990002 ${executable} --type=renderer --user-data-dir=${profile}`;};
syncBuiltinESMExports();
const require=createRequire(cfg.deps+'/package.json');
require('playwright-core').chromium.launchPersistentContext=async(p,options)=>{
 profile=p;executable=options.executablePath;
 event('launch',{profile,options});
 if(options.headless!==true)throw Error('TEST_FORBIDDEN_HEADED');
 if(mode==='launch-fail')throw Error('TEST_LAUNCH');
 const handlers={};
 const browser={version:async()=>{event('version');return 'TEST_ONLY_NOT_NATIVE';},close:async()=>{event('browser-close');if(mode==='cleanup-all')throw Error('TEST_BROWSER_CLOSE');},newBrowserCDPSession:async()=>{throw Error('TEST_NO_CDP');}};
 const page={on:(n,f)=>{handlers[n]=f;},route:async()=>{},goto:async()=>{event('goto');if(mode==='goto-fail')throw Error('TEST_GOTO');},evaluate:async()=>{event('evaluate');if(mode==='evaluate-fail')throw Error('TEST_EVALUATE');return {ended:true,currentTime:6,duration:6,width:1280,height:720,callbacks:180};},screenshot:async()=>{event('screenshot');if(mode==='screenshot-fail')throw Error('TEST_SCREENSHOT');}};
 return {browser(){event('browser-acquired');return browser;},newCDPSession:async()=>{throw Error('TEST_NO_MEDIA_CDP');},newPage:async()=>{event('newPage');if(mode==='newPage-fail')throw Error('TEST_PAGE');return page;},close:async()=>{event('context-close');if(mode==='late-pageerror')handlers.pageerror?.(Error('TEST_LATE_PAGE'));if(['cleanup-all','proof-and-context-fail'].includes(mode))throw Error('TEST_CONTEXT_CLOSE');}};
};

// TEST_ONLY in-memory sentinel substitution for synthetic positive fixtures.
// This hook is never imported by a production helper. No approval file is written.
import {registerHooks} from 'node:module';
registerHooks({load(url,context,nextLoad){
 const loaded=nextLoad(url,context);
 if(url.endsWith('/fresh-output.mjs')&&process.env.TEST_ONLY_SYNTHETIC_MEDIA==='1'&&process.env.TEST_ONLY_REAL_MEDIA_PIN!=='1'){
  return {...loaded,source:String(loaded.source).replace("'58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4'",'cfg.hashes.media')};
 }
 return loaded;
}});
