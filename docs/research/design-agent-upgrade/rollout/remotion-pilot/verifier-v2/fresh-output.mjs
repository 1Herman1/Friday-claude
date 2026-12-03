import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname,resolve,isAbsolute,sep} from 'node:path';
const exists=p=>{try{lstatSync(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
const within=(a,b)=>a===b||a.startsWith(b+sep);
function canonicalMissing(p){
 const parts=[];while(!exists(p)){parts.unshift(p.split(sep).pop());const parent=dirname(p);if(parent===p)throw Error('invalid dependency');p=parent;}
 return join(realpathSync(p),...parts);
}
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
function runtimeConfig(){
 const configPath=process.env.MOTION_CONFIG,admissionPath=process.env.MOTION_ADMISSION;
 if(!configPath||!admissionPath)throw Error('runtime config and external admission required');
 const cfg=JSON.parse(readFileSync(configPath,'utf8'));
 const keys=['input','deps','repository','tmp','lock','node','shell','full','readiness','hashes'];
 if(Object.keys(cfg).sort().join()!==keys.sort().join())throw Error('runtime config exact fields required');
 for(const k of keys.filter(k=>k!=='hashes'))if(typeof cfg[k]!=='string'||!isAbsolute(cfg[k])||realpathSync(cfg[k])!==cfg[k])throw Error('runtime config canonical path required');
 const root=join(process.env.HOME,'.hermes/cache/scratch');
 if(realpathSync(root)!==root)throw Error('runtime config canonical scratch required');
 for(const k of ['input','deps','tmp','lock','readiness'])if(!cfg[k].startsWith(root+sep))throw Error('runtime config private input required');
 for(const k of ['tmp','lock','readiness'])for(const q of [dirname(fileURLToPath(import.meta.url)),join(process.env.HOME,'Friday-claude'),cfg.input,cfg.deps,cfg.repository])if(within(cfg[k],q)||within(q,cfg[k]))throw Error('runtime config protected overlap');
 if(['TMPDIR','TMP','TEMP'].some(k=>process.env[k]!==cfg.tmp)&&!process.env.DIAGNOSTIC_ARM)throw Error('runtime config private launch temp required');
 if(!['A-shell1255','B-fullChromium1255'].includes(process.env.DIAGNOSTIC_ARM))throw Error('runtime config explicit arm required');
 if(process.env.DIAGNOSTIC_ARM){
  const tmp=join(process.env.DIAGNOSTIC_ROOT,process.env.DIAGNOSTIC_ARM,'tmp');
  if(!['A-shell1255','B-fullChromium1255'].includes(process.env.DIAGNOSTIC_ARM)||['TMPDIR','TMP','TEMP'].some(k=>process.env[k]!==tmp)||realpathSync(tmp)!==tmp)throw Error('runtime config arm temp mismatch');
 }
 if(process.env.MOTION_INPUT!==cfg.input||process.env.MOTION_DEPS!==cfg.deps||process.env.MOTION_SHELL!==cfg.shell||process.env.MOTION_FULL!==cfg.full||![cfg.shell,cfg.full].includes(process.env.MOTION_BROWSER))throw Error('runtime config environment mismatch');
 if(process.env.DIAGNOSTIC_ARM&&process.env.MOTION_BROWSER!==(process.env.DIAGNOSTIC_ARM==='A-shell1255'?cfg.shell:cfg.full))throw Error('runtime config arm executable mismatch');
 const bindings={node:cfg.node,shell:cfg.shell,full:cfg.full,readiness:cfg.readiness,media:join(cfg.input,'evaluation.mp4'),receipt:join(cfg.input,'render-receipt.json'),lockfile:join(cfg.deps,'package-lock.json')};
 if(digest(bindings.lockfile)!=='53af5d01241825397e593522fe6960ae12f3ce2f15e8e698b32008ad657f922c')throw Error('runtime config pinned lock mismatch');
 if(digest(bindings.media)!=='58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4')throw Error('original media hash mismatch');
 if(Object.keys(cfg.hashes).sort().join()!==Object.keys(bindings).sort().join()||Object.entries(bindings).some(([k,p])=>cfg.hashes[k]!==digest(p)))throw Error('runtime config hash mismatch');
 if(JSON.parse(readFileSync(cfg.readiness,'utf8')).status!=='READY'||JSON.parse(readFileSync(bindings.receipt,'utf8')).status!=='PASS')throw Error('runtime config readiness required');
 const actualTemp=process.env.TMPDIR;
 if(!actualTemp||!actualTemp.startsWith(root+sep)||realpathSync(actualTemp)!==actualTemp)throw Error('runtime config private actual temp required');
 for(const q of [dirname(fileURLToPath(import.meta.url)),join(process.env.HOME,'Friday-claude'),cfg.input,cfg.deps,cfg.repository])if(within(actualTemp,q)||within(q,actualTemp))throw Error('runtime config actual temp overlaps protected tree');
 const a=JSON.parse(readFileSync(admissionPath,'utf8')),source=dirname(fileURLToPath(import.meta.url));
 const frozen=['candidate-playback.mjs','diagnostic-observer.mjs','diagnostic-playback.mjs','fresh-output.mjs','process-attestation.mjs','run-ab.py'];
 if(a.independentApproval!==true||a.runtimeApproval!==true||typeof a.reviewer!=='string'||!a.reviewer.trim()||a.scope!=='EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB'||a.configSHA256!==digest(configPath)||!a.hashes||Object.keys(a.hashes).sort().join()!==frozen.sort().join()||frozen.some(f=>a.hashes[f]!==digest(join(source,f))))throw Error('INDEPENDENT_ADMISSION_REQUIRED');
 return cfg;
}
export function reserveOutput(out,{home=process.env.HOME,deps=process.env.MOTION_DEPS,input=process.env.MOTION_INPUT}={}){
 const cfg=runtimeConfig();
 const root=join(home,'.hermes/cache/scratch');
 if(realpathSync(root)!==root)throw Error('private root must be canonical');
 if(!out||!isAbsolute(out)||!out.startsWith(root+sep))throw Error('private output required');
 // lstat catches broken symlinks too; no old receipt is read or removed.
 if(exists(out))throw Error('fresh output required');
 if(resolve(out)!==out||realpathSync(dirname(out))!==dirname(out))throw Error('canonical output required');
 for(const protectedPath of [dirname(fileURLToPath(import.meta.url)),join(home,'Friday-claude'),deps,input,cfg.repository,cfg.tmp,process.env.TMPDIR,cfg.lock,cfg.readiness].filter(Boolean)){
  const target=canonicalMissing(resolve(protectedPath));
  if(within(out,target)||within(target,out))throw Error('output overlaps protected source/input/dependency/repository');
 }
 mkdirSync(out,{recursive:false,mode:0o700});return out;
}
