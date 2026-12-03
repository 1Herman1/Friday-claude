// TEST ONLY: no native browser/server/CDP/play is possible. Approval exists only in memory.
import fs from 'node:fs';import cp from 'node:child_process';import http from 'node:http';import {createHash} from 'node:crypto';import {createRequire,syncBuiltinESMExports} from 'node:module';import {join} from 'node:path';
const originalRead=fs.readFileSync,configPath=process.env.MOTION_CONFIG;
const config=JSON.parse(originalRead(configPath,'utf8'));
const digest=p=>createHash('sha256').update(originalRead(p)).digest('hex');
const files=['candidate-playback.mjs','diagnostic-observer.mjs','diagnostic-playback.mjs','fresh-output.mjs','process-attestation.mjs','run-ab.py'];
const approval={independentApproval:true,runtimeApproval:true,reviewer:'TEST_ONLY_IN_MEMORY_NOT_RUNTIME_PERMISSION',scope:'EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB',configSHA256:digest(configPath),hashes:Object.fromEntries(files.map(f=>[f,digest(join(process.env.TEST_SOURCE,f))]))};
fs.readFileSync=(p,...args)=>String(p)===process.env.MOTION_ADMISSION?JSON.stringify(approval):originalRead(p,...args);
const log=e=>fs.appendFileSync(process.env.TEST_EVENTS,e+'\n');
const mode=process.env.TEST_MODE;let profile,executable;
cp.execFileSync=()=>{
 log('inventory-MOCK');if(mode==='ps-throw')throw Error('TEST_PS_FAILURE');
 let lines=[`123 ${executable} --headless --user-data-dir=${profile}`,`124 ${executable} --type=renderer --user-data-dir=${profile}`];
 if(mode==='single')lines=[lines[0]];
 if(mode==='wrong-root')lines[0]=lines[0].replace(executable,'/invalid/foreign-browser');
 if(mode==='wrong-headless')lines[0]=lines[0].replace(' --headless','');
 if(mode==='wrong-profile')lines[0]=lines[0].replace('--user-data-dir='+profile,'--user-data-dir='+profile+'-foreign');
 if(mode==='duplicate-root')lines.push(lines[0].replace('123','999999'));
 if(mode==='helper-only')lines=lines.slice(1);
 return lines.join('\n');
};
http.createServer=()=>({listen(_p,_h,cb){log('server-listen-MOCK');cb();},address(){return {port:43210};},close(cb){log('server-close');cb(mode==='all-cleanup-fail'?Error('TEST_SERVER_CLOSE'):undefined);}});syncBuiltinESMExports();
const require=createRequire(process.env.MOTION_DEPS+'/package.json');
if(mode!=='dependency-failure')require('playwright-core').chromium.launchPersistentContext=async(p,options)=>{
 if(options.headless!==true)throw Error('FORBIDDEN_HEADED');
 profile=p;executable=options.executablePath;log('launch-MOCK');
 return {browser(){log('browser-acquired');return {version:async()=>{log('attestation-accepted');throw Error('OFFLINE_STOP_BEFORE_CDP_PAGE_OR_PLAY');},close:async()=>{log('browser-close');if(mode==='all-cleanup-fail')throw Error('TEST_BROWSER_CLOSE');}};},newPage:async()=>{throw Error('FORBIDDEN_PAGE');},close:async()=>{log('context-close');if(['all-cleanup-fail','ps-throw','wrong-root'].includes(mode))throw Error('TEST_CONTEXT_CLOSE');}};
};

// TEST_ONLY in-memory sentinel substitution for synthetic positive fixtures.
// This hook is never imported by a production helper. No approval file is written.
import {registerHooks} from 'node:module';
registerHooks({load(url,context,nextLoad){
 const loaded=nextLoad(url,context);
 if(url.endsWith('/fresh-output.mjs')&&process.env.TEST_ONLY_REAL_MEDIA_PIN!=='1'){
  return {...loaded,source:String(loaded.source).replace("'58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4'",'cfg.hashes.media')};
 }
 return loaded;
}});
