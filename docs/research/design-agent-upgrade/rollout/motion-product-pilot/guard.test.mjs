import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,mkdirSync,copyFileSync,existsSync,readFileSync,writeFileSync,readdirSync,lstatSync,readlinkSync,symlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';

// Every old-source probe runs in a disposable repository and HOME, never live ROOT.
const scratch=resolve(process.env.HOME,'.hermes/cache/scratch');
const suite=mkdtempSync(join(scratch,'motion-guard-tests-'));
const source=process.env.MOTION_GUARD_SOURCE||import.meta.dirname;
function fixture(){
 const base=mkdtempSync(join(suite,'case-')), home=join(base,'home'), root=join(base,'repo');
 const privateScratch=join(home,'.hermes/cache/scratch'), here=join(root,'docs/research/design-agent-upgrade/rollout/motion-product-pilot');
 mkdirSync(privateScratch,{recursive:true});mkdirSync(here,{recursive:true});
 for(const file of ['verify.mjs','output-guard.mjs'])if(existsSync(join(source,file)))copyFileSync(join(source,file),join(here,file));
 const deps=join(privateScratch,'deps');mkdirSync(deps);
 const canary=join(base,'canary');writeFileSync(canary,'unchanged canary');
 return {base,home,root,privateScratch,here,deps};
}
function tree(path){
 const result={};
 function walk(p){for(const n of readdirSync(p).sort()){const f=join(p,n),s=lstatSync(f);result[f]=s.isSymbolicLink()?['link',readlinkSync(f)]:s.isDirectory()?['dir']:['file',createHash('sha256').update(readFileSync(f)).digest('hex')];if(s.isDirectory())walk(f)}}
 walk(path);return result;
}
const cases={
 'missing output':f=>undefined,
 'relative output':f=>'relative-run',
 'scratch root':f=>f.privateScratch,
 'repository root':f=>f.root,
 'repository descendant':f=>join(f.root,'new-run'),
 'outside private scratch':f=>join(f.base,'outside'),
 'dotdot escape':f=>f.privateScratch+'/../../escaped-run',
 'dotdot even if contained':f=>f.privateScratch+'/deps/../new-run',
 'missing parent':f=>join(f.privateScratch,'absent','run'),
 'existing output with fixture receipt':f=>{const p=join(f.privateScratch,'old');mkdirSync(p);writeFileSync(join(p,'receipt.json'),'TEST FIXTURE ONLY — not browser evidence');return p},
 'existing file':f=>{const p=join(f.privateScratch,'file');writeFileSync(p,'untouched');return p},
 'output symlink':f=>{const p=join(f.privateScratch,'link');symlinkSync(f.root,p);return p},
 'broken output symlink':f=>{const p=join(f.privateScratch,'broken');symlinkSync(join(f.base,'absent'),p);return p},
 'escaping symlink parent':f=>{const p=join(f.privateScratch,'parent');symlinkSync(f.root,p);return join(p,'run')},
 'contained symlink parent':f=>{const p=join(f.privateScratch,'parent');symlinkSync(f.deps,p);return join(p,'run')},
 'dependency descendant':f=>join(f.deps,'run'),
 'unknown phase':f=>join(f.privateScratch,'fresh'),
 'empty phase':f=>join(f.privateScratch,'fresh')
};
for(const [name,destination] of Object.entries(cases))test('CLI rejects '+name+' before any write/dependency/reference/browser work',()=>{
 const f=fixture(),out=destination(f),before=tree(f.base);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')&&!['PYTHONPATH','NODEPATH','NODE_PATH'].includes(k)));
 Object.assign(env,{HOME:f.home,TMPDIR:f.privateScratch,MOTION_DEPS:name==='dependency descendant'?f.deps:join(f.base,'invalid-dummy-deps'),MOTION_PHASE:name==='unknown phase'?'al':name==='empty phase'?'':'all'});
 delete env.MOTION_OUT;if(out!==undefined)env.MOTION_OUT=out;
 const p=spawnSync(process.execPath,[join(f.here,'verify.mjs')],{env,cwd:f.base,encoding:'utf8',timeout:5000});
 assert.equal(p.error,undefined);assert.notEqual(p.status,0);assert.deepEqual(tree(f.base),before,'invalid launch changed disposable tree');
 assert.match(p.stderr,/MOTION_GUARD:/,'must reject at guard, not missing reference/dependency');
});
console.log('Disposable offline fixtures retained:',suite);

const {validateRun,reserveRun}=await import(pathToFileURL(join(import.meta.dirname,'output-guard.mjs')));
for(const phase of [undefined,'keyboard','cancel','all'])test('read-only validation accepts phase '+String(phase),()=>{
 const f=fixture(),out=join(f.privateScratch,'fresh'),before=tree(f.base);
 const e={HOME:f.home,MOTION_OUT:out,MOTION_DEPS:f.deps};if(phase!==undefined)e.MOTION_PHASE=phase;
 assert.deepEqual(validateRun(e,f.root),{out,phase:phase??'all',parent:f.privateScratch});assert.deepEqual(tree(f.base),before);
});
test('exclusive reservation creates one private fresh leaf; stale validated path cannot reuse it',()=>{
 const f=fixture(),out=join(f.privateScratch,'fresh'),e={HOME:f.home,MOTION_OUT:out,MOTION_DEPS:f.deps};
 validateRun(e,f.root);reserveRun(e,f.root);assert.equal(lstatSync(out).mode&0o777,0o700);
 writeFileSync(join(out,'receipt.json'),'FIXTURE ONLY: preserved, not a real PASS');const before=tree(f.base);
 assert.throws(()=>reserveRun(e,f.root),/MOTION_GUARD:/);assert.deepEqual(tree(f.base),before);
});
test('scratch root symlink may not redefine the private boundary',()=>{
 const f=fixture(),aliasHome=join(f.base,'alias-home');mkdirSync(join(aliasHome,'.hermes/cache'),{recursive:true});symlinkSync(f.privateScratch,join(aliasHome,'.hermes/cache/scratch'));
 const before=tree(f.base);
 assert.throws(()=>validateRun({HOME:aliasHome,MOTION_OUT:join(f.privateScratch,'fresh'),MOTION_DEPS:f.deps},f.root),/MOTION_GUARD:/);
 assert.deepEqual(tree(f.base),before);
});
for(const [key,value] of [['HOME','relative-home'],['MOTION_DEPS','relative-deps'],['MOTION_DEPS',undefined]])test('rejects invalid '+key+' '+String(value)+' without writes',()=>{
 const f=fixture(),e={HOME:f.home,MOTION_OUT:join(f.privateScratch,'fresh'),MOTION_DEPS:f.deps,[key]:value},before=tree(f.base);
 assert.throws(()=>validateRun(e,f.root),/MOTION_GUARD:/);assert.deepEqual(tree(f.base),before);
});
test('early dependency failure creates no PASS receipt; later launch refuses the reserved output',()=>{
 const f=fixture(),out=join(f.privateScratch,'fresh');writeFileSync(join(f.here,'reference.ts'),'// disposable prerequisite only');
 const e={...process.env,HOME:f.home,TMPDIR:f.privateScratch,MOTION_OUT:out,MOTION_DEPS:join(f.base,'invalid-dummy-deps'),MOTION_PHASE:'all'};
 for(const k of Object.keys(e))if(k.startsWith('GIT_')||['PYTHONPATH','NODEPATH','NODE_PATH'].includes(k))delete e[k];
 const first=spawnSync(process.execPath,[join(f.here,'verify.mjs')],{env:e,cwd:f.base,encoding:'utf8',timeout:5000});
 assert.notEqual(first.status,0);assert.match(first.stderr,/Cannot find module/);assert.equal(existsSync(join(out,'receipt.json')),false);
 const before=tree(f.base),second=spawnSync(process.execPath,[join(f.here,'verify.mjs')],{env:e,cwd:f.base,encoding:'utf8',timeout:5000});
 assert.notEqual(second.status,0);assert.match(second.stderr,/MOTION_GUARD:/);assert.deepEqual(tree(f.base),before);
});
