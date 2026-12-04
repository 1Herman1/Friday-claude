"""TEST_ONLY offline boundary probes of exact sources; no runtime approval emitted."""
import os
for k in list(os.environ):
    if k.startswith('GIT_') or k in ('PYTHONPATH','NODE_PATH','NODEPATH'):
        os.environ.pop(k,None)
from pathlib import Path
import sys,json,hashlib,shutil,subprocess,runpy,unittest,tempfile
from unittest.mock import patch
V=Path(__file__).resolve().parents[1]
NODE=Path(shutil.which('node') or '').resolve()
if not NODE.is_file():raise RuntimeError('node required on PATH')
HOOK=Path(__file__).resolve().with_name('regression-hook.mjs')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def fp(root):return {str(p.relative_to(root)):('L',str(p.readlink())) if p.is_symlink() else ('F',sha(p)) if p.is_file() else ('D',) for p in root.rglob('*')}
rows=[]
class Independent(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(dir=os.environ['TMPDIR'],prefix='qa-c1-');self.root=Path(self.t.name).resolve();self.home=self.root/'home';self.scratch=self.home/'.hermes/cache/scratch';self.scratch.mkdir(parents=True)
        self.src=self.scratch/'source';shutil.copytree(V,self.src)
        cfg={}
        for k in ['input','deps','repository','tmp']:
            p=self.scratch/k;p.mkdir();cfg[k]=str(p)
        for k in ['lock','shell','full','readiness']:
            p=self.scratch/k;p.write_text('TEST_ONLY_NOT_EXECUTABLE_CONTENT');p.chmod(0o700);cfg[k]=str(p)
        cfg['node']=str(NODE)
        Path(cfg['readiness']).write_text('{"status":"READY","TEST_ONLY":true}')
        (Path(cfg['input'])/'evaluation.mp4').write_bytes(b'TEST_ONLY_NOT_ORIGINAL_MEDIA')
        (Path(cfg['input'])/'render-receipt.json').write_text('{"status":"PASS","TEST_ONLY":true}')
        (Path(cfg['deps'])/'package-lock.json').write_bytes((V.parent/'package-lock.json').read_bytes())
        (Path(cfg['deps'])/'package.json').write_text('{}');p=Path(cfg['deps'])/'node_modules/playwright-core';p.mkdir(parents=True);(p/'index.js').write_text('module.exports={chromium:{}};')
        bindings={k:Path(cfg[k]) for k in ['node','shell','full','readiness']};bindings.update(media=Path(cfg['input'])/'evaluation.mp4',receipt=Path(cfg['input'])/'render-receipt.json',lockfile=Path(cfg['deps'])/'package-lock.json')
        cfg['hashes']={k:sha(p) for k,p in bindings.items()};self.cfg=cfg
        self.config=self.scratch/'config.json';self.savecfg();self.admission=self.scratch/'denied.json';self.admission.write_text('{"independentApproval":false,"runtimeApproval":false,"TEST_ONLY":true}')
        self.env={k:v for k,v in os.environ.items() if not k.startswith('GIT_') and k not in ('PYTHONPATH','NODE_PATH','NODEPATH')};self.env.update(HOME=str(self.home),TMPDIR=cfg['tmp'],TMP=cfg['tmp'],TEMP=cfg['tmp'],MOTION_CONFIG=str(self.config),MOTION_ADMISSION=str(self.admission),MOTION_INPUT=cfg['input'],MOTION_DEPS=cfg['deps'],MOTION_BROWSER=cfg['full'],MOTION_SHELL=cfg['shell'],MOTION_FULL=cfg['full'],TEST_SOURCE=str(self.src),PYTHONDONTWRITEBYTECODE='1')
    def savecfg(self):self.config.write_text(json.dumps(self.cfg))
    def child(self,helper,tag,extra=None):
        arm=(extra or {}).get('DIAGNOSTIC_ARM','B-fullChromium1255') or 'B-fullChromium1255'
        case=self.scratch/tag;tmp=case/arm/'tmp';tmp.mkdir(parents=True);out=tmp.parent/'output';events=case/'events.jsonl'
        e={**self.env,'TMPDIR':str(tmp),'TMP':str(tmp),'TEMP':str(tmp),'DIAGNOSTIC_ROOT':str(case),'DIAGNOSTIC_ARM':arm,'MOTION_OUT':str(out),'TEST_EVENTS':str(events),'TEST_ONLY_SYNTHETIC_MEDIA':'1',**(extra or {})}
        before=fp(self.root);c=subprocess.run([str(NODE),'--import',str(HOOK),str(self.src/helper)],env=e,capture_output=True,text=True,timeout=10)
        ev=[json.loads(x) for x in events.read_text().splitlines()] if events.exists() else []
        receipt=json.loads((out/'playback.json').read_text()) if (out/'playback.json').exists() else None
        rows.append({'test':self._testMethodName,'helper':helper,'tag':tag,'exit':c.returncode,'stderr':c.stderr,'events':ev,'receipt':receipt,'unchanged':fp(self.root)==before})
        self.assertFalse(json.loads(self.admission.read_text())['runtimeApproval'])
        return c,ev,receipt,fp(self.root)==before
    def test_helper_complete_flows_and_failure_cleanup(self):
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for mode in ['ok','launch-fail','newPage-fail','goto-fail','evaluate-fail','screenshot-fail','cleanup-all','proof-and-context-fail','late-pageerror']:
                c,ev,r,_=self.child(helper,helper+'-'+mode,{'TEST_MODE':mode});names=[x['name'] for x in ev]
                self.assertIsNotNone(r,c.stderr);self.assertEqual(c.returncode,0 if mode=='ok' else 1);self.assertEqual(r['status'],'PASS' if mode=='ok' else 'FAIL');self.assertTrue(r['finalizedAfterCleanup']);self.assertIn('server-close',names)
                if mode!='launch-fail':
                    for n in ['context-close','browser-close']:self.assertIn(n,names)
                if mode=='cleanup-all':
                    self.assertEqual(len(r['failures']),3)
                if mode=='proof-and-context-fail':self.assertEqual([x['message'] for x in r['failures']],['TEST_PROOF','TEST_CONTEXT_CLOSE'])
                if mode=='late-pageerror':self.assertIn('TEST_LATE_PAGE',r['errors'][0])
                if helper.startswith('diagnostic') and mode=='ok':
                    self.assertEqual(r['cdp']['backend'],'UNKNOWN');self.assertFalse(r['smoothPresentationCertified'])
    def test_direct_admission_bool_config_all_six(self):
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for n,mutation in enumerate([{'runtimeApproval':1},{'independentApproval':1},{'reviewer':' '},{'configSHA256':'0'*64},{'hashes':{}},{'scope':'OTHER'}]):
                c,ev,r,unchanged=self.child(helper,helper+str(n),{'TEST_ADMISSION_MUTATION':json.dumps(mutation)})
                self.assertNotEqual(c.returncode,0);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
    def test_direct_readiness_before_writes(self):
        Path(self.cfg['readiness']).write_text('{"status":"UNKNOWN"}');self.cfg['hashes']['readiness']=sha(self.cfg['readiness']);self.savecfg()
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            c,ev,r,unchanged=self.child(helper,helper);self.assertNotEqual(c.returncode,0);self.assertIn('readiness',c.stderr);self.assertEqual(ev,[]);self.assertTrue(unchanged)
    def test_direct_diagnostic_browser_binding_counterexample(self):
        foreign=self.scratch/'UNAPPROVED_TEST_ONLY_BROWSER';foreign.write_text('not a browser');foreign.chmod(0o700)
        alias=self.scratch/'full-alias';alias.symlink_to(self.cfg['full'])
        for arm,key,other in [('A-shell1255','shell','full'),('B-fullChromium1255','full','shell')]:
            bound={'DIAGNOSTIC_ARM':arm,'MOTION_BROWSER':self.cfg[key]}
            mutations=[{'MOTION_FULL':str(foreign)},{'MOTION_SHELL':str(foreign)},{'MOTION_FULL':str(alias)},{'MOTION_SHELL':str(alias)},{'MOTION_BROWSER':self.cfg[other]},{'MOTION_FULL':self.cfg['shell']},{'MOTION_SHELL':self.cfg['full']},{'DIAGNOSTIC_ARM':''}]
            for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
                for i,mutation in enumerate(mutations):
                    with self.subTest(arm=arm,helper=helper,mutation=mutation):
                        extra={**bound,**mutation}
                        if mutation.get('DIAGNOSTIC_ARM')=='':extra.update(TMPDIR=self.cfg['tmp'],TMP=self.cfg['tmp'],TEMP=self.cfg['tmp'])
                        c,ev,r,unchanged=self.child(helper,arm+helper+str(i),extra)
                        self.assertNotEqual(c.returncode,0,c.stderr);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
    def test_direct_original_media_pin_counterexample(self):
        self.assertNotEqual(self.cfg['hashes']['media'],'58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4')
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            c,ev,r,unchanged=self.child(helper,helper,{'TEST_ONLY_REAL_MEDIA_PIN':'1'})
            self.assertNotEqual(c.returncode,0);self.assertIn('original media hash mismatch',c.stderr);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
    def test_accepted_canonical_profile_with_spaces_counterexample(self):
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            with self.subTest(helper=helper):
                c,ev,r,_=self.child(helper,helper+' canonical output with spaces')
                names=[x['name'] for x in ev]
                for k in ['launch','context-close','browser-close','server-close']:self.assertIn(k,names)
                self.assertEqual(c.returncode,0,c.stderr);self.assertEqual(r['status'],'PASS')
    def test_direct_new_config_output_protection(self):
        # Independently cover the new repository/tmp/lock/readiness closure,
        # rather than only the implementer's historical input/deps/source table.
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for k in ['repository','tmp','lock','readiness']:
                c,ev,r,unchanged=self.child(helper,helper+k,{'MOTION_OUT':str(Path(self.cfg[k])/'unapproved-output')})
                self.assertNotEqual(c.returncode,0);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
            c,ev,r,unchanged=self.child(helper,helper+'-actual-tmp',{'DIAGNOSTIC_ARM':'unapproved-arm'})
            self.assertNotEqual(c.returncode,0);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
    def test_launcher_original_media_prewrite_rejection(self):
        with patch.dict(os.environ,self.env,clear=True):
            ns=runpy.run_path(str(self.src/'run-ab.py'));g=ns['main'].__globals__
            # Admission is a memory-only external-boundary substitution. Production
            # fixed media constant and all config parsing remain unmodified.
            g['admit']=lambda *_:{'TEST_ONLY':'no true approval flags'}
            out=self.scratch/'must-not-exist';before=fp(self.root)
            with patch.object(sys,'argv',['TEST_ONLY_FUNCTION_MAIN','--config',str(self.config),'--admission',str(self.admission),'--output',str(out)]):
                with self.assertRaisesRegex(RuntimeError,'original media hash mismatch'):g['main']()
            self.assertFalse(out.exists());self.assertEqual(fp(self.root),before)
    def test_direct_each_current_source_binding(self):
        names=['candidate-playback.mjs','diagnostic-observer.mjs','diagnostic-playback.mjs','fresh-output.mjs','process-attestation.mjs','run-ab.py']
        hashes={n:sha(self.src/n) for n in names}
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for i,n in enumerate(names):
                for j,changed in enumerate([{k:v for k,v in hashes.items() if k!=n},{**hashes,n:'0'*64}]):
                    c,ev,r,unchanged=self.child(helper,helper+str(i)+str(j),{'TEST_ADMISSION_MUTATION':json.dumps({'hashes':changed})})
                    self.assertNotEqual(c.returncode,0);self.assertEqual(ev,[]);self.assertIsNone(r);self.assertTrue(unchanged)
    def test_launcher_to_exact_helper_subprocess_contract(self):
        # Function-memory TEST_ONLY main, not real launcher CLI: external host/ps,
        # admission reads, fixed-media sentinel and approval-write are mocked.
        # Every child is exact helper source + TEST_ONLY external hook.
        with patch.dict(os.environ,self.env,clear=True):
            ns=runpy.run_path(str(self.src/'run-ab.py'));g=ns['main'].__globals__;g['MEDIA_SHA']=self.cfg['hashes']['media'];g['host']=lambda:{'TEST_ONLY':'no host sampling'}
            positive={'runtimeApproval':True,'independentApproval':True,'reviewer':'TEST_ONLY_READ_MOCK','scope':'EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB','configSHA256':sha(self.config),'hashes':{f:sha(self.src/f) for f in g['FROZEN']}}
            original_read=Path.read_text;original_write=Path.write_text;original_popen=subprocess.Popen;original_run=subprocess.run;children=[];suppressed=[]
            def read(p,*a,**kw):return json.dumps(positive) if p==self.admission else original_read(p,*a,**kw)
            def write(p,data,*a,**kw):
                if p.name=='admission-used.json':suppressed.append('TEST_ONLY approval disk write intercepted');return len(data)
                return original_write(p,data,*a,**kw)
            def popen(cmd,*a,**kw):
                e=kw['env'];arm=e['DIAGNOSTIC_ARM'];events=self.scratch/(arm+'-events.jsonl');e={**e,'TEST_EVENTS':str(events),'TEST_ONLY_SYNTHETIC_MEDIA':'1'};kw['env']=e
                children.append({'argv':cmd,'env':{k:v for k,v in e.items() if k.startswith(('MOTION_','DIAGNOSTIC_')) or k in ['TMP','TEMP','TMPDIR']},'arm':arm})
                return original_popen([cmd[0],'--import',str(HOOK),*cmd[1:]],*a,**kw)
            def run(cmd,*a,**kw):
                if cmd[0]=='/bin/ps':return subprocess.CompletedProcess(cmd,0,'','')
                raise AssertionError('TEST_ONLY forbidden external subprocess '+str(cmd))
            out=self.scratch/'launcher-output'
            with patch.object(Path,'read_text',read),patch.object(Path,'write_text',write),patch.object(subprocess,'Popen',popen),patch.object(subprocess,'run',run),patch.object(sys,'argv',['TEST_ONLY_FUNCTION_MAIN','--config',str(self.config),'--admission',str(self.admission),'--output',str(out)]):
                code=g['main']()
            self.assertEqual(code,0);self.assertEqual([x['arm'] for x in children],['A-shell1255','B-fullChromium1255']);self.assertEqual(len(suppressed),1);self.assertFalse((out/'admission-used.json').exists())
            for ch in children:
                arm=ch['arm'];receipt=json.loads((out/arm/'output/playback.json').read_text());self.assertEqual(receipt['status'],'PASS');self.assertEqual(ch['env']['TMPDIR'],str(out/arm/'tmp'));self.assertEqual(ch['env']['DIAGNOSTIC_ROOT'],str(out));self.assertEqual(receipt['cdp']['backend'],'UNKNOWN')
            rows.append({'test':'launcher-function-memory-to-exact-helper','exit':code,'children':children,'approvalWritesIntercepted':suppressed,'nativeLaunches':0,'fixtureMediaSubstitution':'function global MEDIA_SHA only; actual launcher pin unmodified'})
    def test_profile_space_inventory_matrix(self):
        module=(self.src/'process-attestation.mjs').as_uri()
        code="""import {attestPrivateRoot as attest} from MODULE;
const executable='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile='/private/owned scratch/playback profile';
const options={executable,profile};
const root=`123 ${executable} --headless=new --user-data-dir=${profile}`;
const child=`124 ${executable} --type=renderer --user-data-dir=${profile}`;
const positives=[[root],[root,child],[root+' --no-first-run',child],[root.replace('--headless=new','--headless')]];
for(const lines of positives)attest(lines,options);
const negatives=[[child],[],[root,root.replace('123','999')],[root.replace(executable,executable+'-foreign')],[root.replace('--headless=new','--headed')],[root.replace(profile,profile+'-foreign')],[root.replace(profile,profile+' extra value')],[root+' --user-data-dir='+profile],[root.replace(profile,profile.slice(0,-1))]];
for(const lines of negatives){let rejected=false;try{attest(lines,options);}catch{rejected=true;}if(!rejected)throw Error('accepted bad inventory '+JSON.stringify(lines));}
console.log(JSON.stringify({TEST_ONLY:true,positives:positives.length,negatives:negatives.length,nativeLaunches:0}));
""".replace('MODULE',json.dumps(module))
        r=subprocess.run([str(NODE),'--input-type=module','-e',code],env=self.env,capture_output=True,text=True,timeout=10)
        rows.append({'test':self._testMethodName,'exit':r.returncode,'stdout':r.stdout,'stderr':r.stderr})
        self.assertEqual(r.returncode,0,r.stderr)
    def test_both_arms_with_spaces_complete_mocked_flow(self):
        for key in ['shell','full']:
            old=Path(self.cfg[key]);new=old.with_name(key+' executable with spaces');old.rename(new);self.cfg[key]=str(new);self.env['MOTION_'+key.upper()]=str(new)
        self.savecfg()
        for arm,key in [('A-shell1255','shell'),('B-fullChromium1255','full')]:
            for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
                c,ev,r,_=self.child(helper,arm+helper+' spaced output',{'DIAGNOSTIC_ARM':arm,'MOTION_BROWSER':self.cfg[key]})
                self.assertEqual(c.returncode,0,c.stderr);self.assertEqual(r['status'],'PASS')
                self.assertEqual(next(x for x in ev if x['name']=='launch')['options']['executablePath'],self.cfg[key])
    def tearDown(self):
        self.t.cleanup()
    def negative(self,helper,tag,arm,mut,unset=(),realpin=False):
        case=self.scratch/tag;tmp=case/arm/'tmp';tmp.mkdir(parents=True);out=tmp.parent/'output';events=case/'events'
        e={**self.env,'TMPDIR':str(tmp),'TMP':str(tmp),'TEMP':str(tmp),'DIAGNOSTIC_ROOT':str(case),'DIAGNOSTIC_ARM':arm,'MOTION_BROWSER':self.cfg['shell' if arm.startswith('A-') else 'full'],'MOTION_OUT':str(out),'TEST_EVENTS':str(events),'TEST_ONLY_SYNTHETIC_MEDIA':'1',**mut}
        if realpin:e['TEST_ONLY_REAL_MEDIA_PIN']='1'
        for k in unset:e.pop(k,None)
        before=fp(self.root)
        c=subprocess.run([str(NODE),'--import',str(HOOK),str(self.src/helper)],env=e,capture_output=True,text=True,timeout=10)
        unchanged=before==fp(self.root)
        rows.append({'test':self._testMethodName,'tag':tag,'helper':helper,'arm':arm,'mutation':mut,'unset':list(unset),'exit':c.returncode,'stderr':c.stderr,'unchanged':unchanged,'eventsExist':events.exists()})
        self.assertNotEqual(c.returncode,0,c.stderr);self.assertTrue(unchanged,c.stderr);self.assertFalse(events.exists());self.assertFalse(out.exists())
    def test_own_f1_missing_crossed_selectors_and_actual_temps(self):
        alias=self.scratch/'browser alias';alias.symlink_to(self.cfg['full']);tmpalias=self.scratch/'tmp alias';tmpalias.symlink_to(self.cfg['tmp'])
        mutations=[({},['MOTION_SHELL']),({},['MOTION_FULL']),({},['MOTION_BROWSER']),({},['DIAGNOSTIC_ARM']),({},['DIAGNOSTIC_ROOT']),({'DIAGNOSTIC_ARM':'A-shell1255x'},[]),({'MOTION_BROWSER':str(alias)},[]),({'MOTION_FULL':self.cfg['full']+'/../full'},[]),({'MOTION_SHELL':self.cfg['full'],'MOTION_FULL':self.cfg['shell']},[]),({'TMP':self.cfg['tmp']},[]),({'TEMP':self.cfg['tmp']},[]),({'TMPDIR':str(tmpalias),'TMP':str(tmpalias),'TEMP':str(tmpalias)},[])]
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for arm in ['A-shell1255','B-fullChromium1255']:
                for i,(mut,unset) in enumerate(mutations):self.negative(helper,helper+arm+str(i),arm,mut,unset)
    def test_own_f2_config_consistent_nonoriginal_and_supplied_mismatch(self):
        for helper in ['candidate-playback.mjs','diagnostic-playback.mjs']:
            for arm in ['A-shell1255','B-fullChromium1255']:
                self.negative(helper,helper+arm+'realpin',arm,{},realpin=True)
                original=self.cfg['hashes']['media'];self.cfg['hashes']['media']='0'*64;self.savecfg()
                self.negative(helper,helper+arm+'supplied',arm,{})
                self.cfg['hashes']['media']=original;self.savecfg()
    def test_own_f3_prefix_suffix_boundaries_and_helper_inventory(self):
        code="""import {attestPrivateRoot as attest} from MODULE;
const executable='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',profile='/owned scratch/profile name';
const root=`111 ${executable} --headless=new --user-data-dir=${profile}`;
const helper=`112 ${executable} --type=renderer --user-data-dir=${profile}`;
const positives=[[root],[root,helper],[root+' --no-first-run'],[root+'\\t--no-first-run'],[root.replace('--headless=new','--headless=old')],[root.replace('--headless=new','--headless')]];
const negatives=[[helper],[root,root.replace('111','113')],[root.replace(executable,executable+'x')],[root.replace(executable,'prefix'+executable)],[root.replace('--headless=new','--headless=newer')],[root.replace('--headless=new','--headless=')],[root.replace('--headless=new','--headed')],[root.replace('--user-data-dir=','--user-data-directory=')],[root.replace('--user-data-dir=','--user-data-dir =')],[root.replace(profile,profile+'suffix')],[root.replace(profile,'prefix'+profile)],[root.replace(profile,profile+' extra')],[root+' --user-data-dir='+profile],[root+' --type=renderer'],[root+' -not-a-double-dash'],[root+'--bad-boundary'],[root.replace(profile,profile.slice(0,-1))]];
const results=[];for(const [expected,cases] of [[true,positives],[false,negatives]])for(const lines of cases){let accepted=true;try{attest(lines,{executable,profile});}catch{accepted=false;}results.push({expected,accepted,lines});}
console.log(JSON.stringify({TEST_ONLY_NO_RUNTIME_APPROVAL:true,results}));if(results.some(r=>r.expected!==r.accepted))process.exit(1);
""".replace('MODULE',json.dumps((self.src/'process-attestation.mjs').as_uri()))
        c=subprocess.run([str(NODE),'--input-type=module','-e',code],env=self.env,capture_output=True,text=True,timeout=10)
        rows.append({'test':self._testMethodName,'exit':c.returncode,'stdout':c.stdout,'stderr':c.stderr});self.assertEqual(c.returncode,0,c.stdout+c.stderr)

if __name__=='__main__':unittest.main(verbosity=2)
