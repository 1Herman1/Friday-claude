"""Offline only: fake files, no approved admission file, dependency/browser invocation forbidden."""
import os
for k in list(os.environ):
 if k.startswith('GIT_') or k in ('PYTHONPATH','NODE_PATH','NODEPATH'):os.environ.pop(k,None)
from pathlib import Path
import unittest,tempfile,shutil,json,subprocess,sys,hashlib,runpy
SOURCE=Path(__file__).resolve().parents[1]
NODE=shutil.which('node')
if not NODE:raise RuntimeError('node required on PATH')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def fingerprint(root):
 return {str(p.relative_to(root)):('link',os.readlink(p)) if p.is_symlink() else ('file',sha(p)) if p.is_file() else ('dir',) for p in root.rglob('*')}
class Portability(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory(dir=os.environ['TMPDIR'],prefix='v2-fake-');self.root=Path(self.t.name).resolve();self.home=self.root/'home';self.scratch=self.home/'.hermes/cache/scratch';self.scratch.mkdir(parents=True)
  self.src=self.scratch/'source';shutil.copytree(SOURCE,self.src)
  self.cfg={}
  for key in ('input','deps','repository','tmp'):
   p=self.scratch/key;p.mkdir();self.cfg[key]=str(p)
  for key in ('lock','node','shell','full','readiness'):
   p=self.scratch/key;p.write_text('TEST_ONLY_NOT_EXECUTABLE');self.cfg[key]=str(p)
  (Path(self.cfg['input'])/'evaluation.mp4').write_bytes(b'TEST_ONLY_NOT_MEDIA')
  (Path(self.cfg['input'])/'render-receipt.json').write_text('{"status":"PASS","TEST_ONLY":true}')
  (Path(self.cfg['deps'])/'package-lock.json').write_bytes((SOURCE.parent/'package-lock.json').read_bytes())
  Path(self.cfg['readiness']).write_text('{"status":"READY","TEST_ONLY":true}')
  self.cfg['hashes']={key:sha(p) for key,p in self.bindings().items()};self.config=self.scratch/'config.json';self.config.write_text(json.dumps(self.cfg))
  self.admission=self.scratch/'denied.json';self.admission.write_text('{"runtimeApproval":false,"independentApproval":false}')
  self.out=self.scratch/'fresh';self.env={**os.environ,'HOME':str(self.home),'TMPDIR':self.cfg['tmp'],'TMP':self.cfg['tmp'],'TEMP':self.cfg['tmp']}
 def tearDown(self):self.t.cleanup()
 def bindings(self):return {**{k:Path(self.cfg[k]) for k in ('node','shell','full','readiness')},'media':Path(self.cfg['input'])/'evaluation.mp4','receipt':Path(self.cfg['input'])/'render-receipt.json','lockfile':Path(self.cfg['deps'])/'package-lock.json'}
 def cli(self,mode=(),out=None):
  self.config.write_text(json.dumps(self.cfg));before=fingerprint(self.root)
  cmd=[sys.executable,'-I','-B',*mode,str(self.src/'run-ab.py'),'--config',str(self.config),'--admission',str(self.admission),'--output',str(out or self.out)]
  r=subprocess.run(cmd,cwd=self.src,env=self.env,capture_output=True,text=True,timeout=10)
  self.assertNotEqual(r.returncode,0,r.stdout);self.assertEqual(fingerprint(self.root),before);return r
 def test_reviewed_semantic_carry(self):
  m=json.loads((SOURCE/'source-manifest.json').read_text())
  for name in ('candidate-playback.mjs','diagnostic-playback.mjs'):
   self.assertEqual(sha(SOURCE/name),m['accepted6'][name]['sha256'])
  self.assertEqual(sha(SOURCE/'process-attestation.mjs'),m['correctionDelta']['process-attestation.mjs']['sha256'])
  self.assertNotEqual(sha(SOURCE/'process-attestation.mjs'),m['accepted6']['process-attestation.mjs']['sha256'])
  prefix=(SOURCE/'diagnostic-observer.mjs').read_text().split('export function armPlan')[0]
  self.assertEqual(hashlib.sha256(prefix.encode()).hexdigest(),m['carriedSections']['observerPrefixSHA256'])
 def test_relocated_root(self):
  g=runpy.run_path(str(self.src/'run-ab.py'));self.assertEqual(Path(g['ROOT']),self.src)
 def test_cli_denied_under_optimization(self):
  for mode in ((),('-O',),('-OO',)):
   with self.subTest(mode=mode):self.assertIn('INDEPENDENT_ADMISSION_REQUIRED',self.cli(mode).stderr)
 def test_cli_each_missing_parameter_before_writes(self):
  for key in tuple(self.cfg):
   saved=self.cfg.pop(key)
   for mode in ((),('-O',),('-OO',)):
    with self.subTest(key=key,mode=mode):self.assertIn('runtime config',self.cli(mode).stderr)
   self.cfg[key]=saved
 def test_cli_independent_protected_aliases(self):
  for protected in ('input','deps','repository'):
   alias=self.scratch/('alias-'+protected);alias.symlink_to(self.cfg[protected],target_is_directory=True)
   for mode in ((),('-O',),('-OO',)):
    for target in (Path(self.cfg[protected])/'out',alias/'out'):
     with self.subTest(protected=protected,mode=mode,target=target):self.assertRegex(self.cli(mode,target).stderr,'overlaps|canonical')
  for mode in ((),('-O',),('-OO',)):
   self.assertIn('overlaps',self.cli(mode,self.src/'out').stderr)
 def test_cli_input_dependency_source_alias_bindings(self):
  for key in ('input','deps'):
   old=self.cfg[key];alias=self.scratch/('bound-alias-'+key);alias.symlink_to(old,target_is_directory=True);self.cfg[key]=str(alias)
   for mode in ((),('-O',),('-OO',)):self.assertIn('canonical',self.cli(mode).stderr)
   self.cfg[key]=old
 def test_cli_source_alias_entry_and_output(self):
  alias=self.scratch/'source-alias';alias.symlink_to(self.src,target_is_directory=True)
  for mode in ((),('-O',),('-OO',)):
   cmd=[sys.executable,'-I','-B',*mode,str(alias/'run-ab.py'),'--config',str(self.config),'--admission',str(self.admission),'--output',str(alias/'out')]
   before=fingerprint(self.root);r=subprocess.run(cmd,cwd=alias,env=self.env,capture_output=True,text=True,timeout=10)
   self.assertNotEqual(r.returncode,0);self.assertIn('canonical',r.stderr);self.assertEqual(fingerprint(self.root),before)
 def test_cli_each_missing_flag_before_writes(self):
  flags=[('--config',str(self.config)),('--admission',str(self.admission)),('--output',str(self.out))]
  for missing in range(3):
   for mode in ((),('-O',),('-OO',)):
    args=[x for i,pair in enumerate(flags) if i!=missing for x in pair]
    before=fingerprint(self.root);r=subprocess.run([sys.executable,'-I','-B',*mode,str(self.src/'run-ab.py'),*args],env=self.env,capture_output=True,text=True,timeout=10)
    self.assertEqual(r.returncode,2);self.assertIn('required',r.stderr);self.assertEqual(fingerprint(self.root),before)
 def test_cli_freshness_and_parent_alias(self):
  existing=self.scratch/'existing';existing.mkdir();(existing/'canary').write_text('preserve')
  broken=self.scratch/'broken';broken.symlink_to(self.scratch/'missing')
  alias=self.scratch/'alias';alias.symlink_to(self.scratch,target_is_directory=True)
  for target in (existing,broken,alias/'new',self.scratch/'absent'/'new'):
   self.assertRegex(self.cli(out=target).stderr,'fresh|canonical|parent')
 def test_pinned_lock_not_just_supplied_hash(self):
  lock=Path(self.cfg['deps'])/'package-lock.json';lock.write_text('{}');self.cfg['hashes']['lockfile']=sha(lock)
  self.assertIn('pinned lock',self.cli().stderr)
 def test_cli_hash_and_readiness_rejected(self):
  for key in self.cfg['hashes']:
   old=self.cfg['hashes'][key];self.cfg['hashes'][key]='0'*64
   self.assertIn('hash',self.cli().stderr);self.cfg['hashes'][key]=old
  Path(self.cfg['readiness']).write_text('{"status":"UNKNOWN"}');self.cfg['hashes']['readiness']=sha(Path(self.cfg['readiness']));self.assertIn('readiness',self.cli().stderr)
 def test_actual_helpers_missing_parameters_no_writes(self):
  for helper in ('candidate-playback.mjs','diagnostic-playback.mjs'):
   env={**self.env,'MOTION_OUT':str(self.out),'MOTION_INPUT':self.cfg['input'],'MOTION_DEPS':self.cfg['deps']}
   before=fingerprint(self.root);r=subprocess.run([NODE,str(self.src/helper)],env=env,capture_output=True,text=True,timeout=10)
   self.assertNotEqual(r.returncode,0);self.assertIn('runtime config',r.stderr);self.assertEqual(fingerprint(self.root),before)
if __name__=='__main__':unittest.main()
