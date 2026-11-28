import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,lstatSync,symlinkSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const runner=resolve(import.meta.dirname,'render.mjs');
function fixture(){const base=mkdtempSync(join(process.env.TMPDIR,'r7-guard-'));const home=join(base,'home'),root=join(base,'ROOT'),deps=join(base,'deps');for(const p of [home,root,deps,join(home,'.hermes/cache/scratch')])mkdirSync(p,{recursive:true});writeFileSync(join(root,'canary'),'unchanged');return {base,home,root,deps,scratch:join(home,'.hermes/cache/scratch')};}
function tree(p){return readdirSync(p).sort().flatMap(n=>{const path=join(p,n),s=lstatSync(path);return [path,s.isSymbolicLink()?'symlink':s.isDirectory()?tree(path):createHash('sha256').update(readFileSync(path)).digest('hex')];});}
function run(f,out){const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')&&!['PYTHONPATH','NODE_PATH','NODEPATH'].includes(k)));return spawnSync(process.execPath,[runner],{env:{...env,HOME:f.home,MOTION_ROOT:f.root,MOTION_DEPS:f.deps,MOTION_OUT:out,MOTION_BROWSER:join(f.base,'missing-browser')},encoding:'utf8'});}
test('unsafe output rejection precedes SDK/dependency/browser and writes only disposable trees',()=>{
 const f=fixture();const alias=join(f.scratch,'alias');symlinkSync(f.root,alias);const existing=join(f.scratch,'existing');mkdirSync(existing);const broken=join(f.scratch,'broken');symlinkSync(join(f.base,'absent'),broken);
 for(const out of [f.root,f.deps,existing,broken,join(alias,'escape'),join(f.base,'outside'),'relative',join(f.scratch,'absent-parent/leaf')]){const before=tree(f.base);const p=run(f,out);assert.notEqual(p.status,0);assert.match(p.stderr,/MOTION_GUARD/);assert.doesNotMatch(p.stderr,/Cannot find package/);assert.deepEqual(tree(f.base),before);}
});
test('canonical scratch, alias roots, phase and bidirectional dependency overlap are rejected before side effects',()=>{
 const f=fixture();
 for(const patch of [{MOTION_OUT:f.scratch+'/x/../leaf'},{MOTION_PHASE:''},{MOTION_PHASE:'unknown'},{HOME:''},{MOTION_DEPS:join(f.scratch,'leaf/absent-deps')},{MOTION_DEPS:f.scratch},{MOTION_ROOT:f.scratch}]){
  const before=tree(f.base);const env={...process.env,HOME:f.home,MOTION_ROOT:f.root,MOTION_DEPS:f.deps,MOTION_OUT:join(f.scratch,'leaf'),...patch};for(const k of Object.keys(env))if(k.startsWith('GIT_')||['PYTHONPATH','NODE_PATH','NODEPATH'].includes(k))delete env[k];
  const p=spawnSync(process.execPath,[runner],{env,encoding:'utf8'});assert.notEqual(p.status,0);assert.match(p.stderr,/MOTION_GUARD/);assert.deepEqual(tree(f.base),before);
 }
 const aliasHome=fixture(),moved=join(aliasHome.base,'moved-scratch');renameSync(aliasHome.scratch,moved);symlinkSync(moved,aliasHome.scratch);const aliasBefore=tree(aliasHome.base);const aliasResult=run(aliasHome,join(aliasHome.scratch,'escape'));assert.notEqual(aliasResult.status,0);assert.match(aliasResult.stderr,/MOTION_GUARD/);assert.deepEqual(tree(aliasHome.base),aliasBefore);
 const fake=fixture(),real=join(fake.base,'real-scratch');mkdirSync(real);symlinkSync(real,join(fake.scratch,'linked-parent'));let before=tree(fake.base);let p=run(fake,join(fake.scratch,'linked-parent/escape'));assert.notEqual(p.status,0);assert.match(p.stderr,/MOTION_GUARD/);assert.deepEqual(tree(fake.base),before);
});
test('dependency failure consumes fresh leaf but cannot create success receipt or reuse leaf',()=>{
 const f=fixture(),out=join(f.scratch,'fresh');let p=run(f,out);assert.notEqual(p.status,0);assert.match(p.stderr,/MODULE_NOT_FOUND|Cannot find module|Cannot find package/);assert.deepEqual(readdirSync(out),[]);p=run(f,out);assert.notEqual(p.status,0);assert.match(p.stderr,/already exists/);assert.equal(readFileSync(join(f.root,'canary'),'utf8'),'unchanged');
});
