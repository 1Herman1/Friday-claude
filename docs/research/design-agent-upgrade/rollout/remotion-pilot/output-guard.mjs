import {lstatSync,realpathSync,statSync,mkdirSync} from 'node:fs';
import {isAbsolute,resolve,relative,dirname,join,sep} from 'node:path';

const fail=message=>{throw new Error('MOTION_GUARD: '+message)};
const within=(parent,path)=>{const r=relative(parent,path);return r!==''&&r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r)};
const overlaps=(a,b)=>a===b||within(a,b)||within(b,a);
function canonical(path){
 try{return realpathSync(path)}catch(error){if(error.code!=='ENOENT')throw error;const parent=dirname(path);if(parent===path)throw error;return join(canonical(parent),path.slice(parent.length+1))}
}

// Read-only validation: no output, dependency import, export or browser work.
export function validateRun(env,root){
 const phase=env.MOTION_PHASE===undefined?'all':env.MOTION_PHASE;
 if(!['keyboard','cancel','all'].includes(phase))fail('MOTION_PHASE must be keyboard, cancel or all (default all)');
 const out=env.MOTION_OUT,home=env.HOME,deps=env.MOTION_DEPS;
 if(!home||!isAbsolute(home)||!out||!isAbsolute(out)||!deps||!isAbsolute(deps))fail('absolute HOME, MOTION_OUT and MOTION_DEPS required');
 if(out.split(sep).some(p=>p==='.'||p==='..')||resolve(out)!==out)fail('MOTION_OUT must be a canonical fresh leaf');
 const scratchPath=resolve(home,'.hermes/cache/scratch'),scratch=realpathSync(scratchPath);
 if(scratch!==scratchPath)fail('private HOME scratch must not be a symlink/alias');
 if(!statSync(scratch).isDirectory())fail('private scratch must exist');
 const parent=dirname(out);
 let realParent;
 try{realParent=realpathSync(parent)}catch{fail('output parent must already exist')}
 if(realParent!==parent||!statSync(realParent).isDirectory())fail('symlink/alias output parent not allowed');
 if(!within(scratch,out)||!(parent===scratch||within(scratch,parent)))fail('output must be strictly inside private HOME scratch');
 const realRoot=realpathSync(root),realDeps=canonical(resolve(deps));
 if(overlaps(out,realRoot)||overlaps(out,realDeps))fail('output must not overlap repository or dependencies');
 try{lstatSync(out);fail('output already exists (including symlinks)')}catch(error){if(error.code!=='ENOENT')throw error}
 return {out,phase,parent:realParent};
}

export function reserveRun(env,root){
 const run=validateRun(env,root);
 // Exclusive, nonrecursive creation also rejects an output created after validation.
 try{mkdirSync(run.out,{mode:0o700})}catch(error){fail('cannot reserve fresh output: '+error.code)}
 return run;
}
