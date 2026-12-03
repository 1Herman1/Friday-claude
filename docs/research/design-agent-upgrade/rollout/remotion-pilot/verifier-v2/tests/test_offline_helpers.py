"""Mock boundary regression; never native/runtime evidence, no true admission file."""
import os
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from test_portability import Portability,NODE,sha,fingerprint
import json,subprocess,unittest,runpy
class OfflineHelpers(Portability):
 def test_mock_attestation_and_aggregate_cleanup(self):
  deps=Path(self.cfg['deps']);(deps/'package.json').write_text('{}');mod=deps/'node_modules/playwright-core';mod.mkdir(parents=True);(mod/'index.js').write_text('module.exports={chromium:{}};')
  for helper in ('candidate-playback.mjs','diagnostic-playback.mjs'):
   for mode in ('multiprocess','single','wrong-root','wrong-headless','wrong-profile','duplicate-root','helper-only','ps-throw','all-cleanup-fail'):
    with self.subTest(helper=helper,mode=mode):
     case=self.scratch/(helper+'-'+mode);tmp=case/'B-fullChromium1255/tmp';tmp.mkdir(parents=True);out=tmp.parent/'output';events=case/'events'
     env={**self.env,'TMPDIR':str(tmp),'TMP':str(tmp),'TEMP':str(tmp),'MOTION_OUT':str(out),'MOTION_INPUT':self.cfg['input'],'MOTION_DEPS':self.cfg['deps'],'MOTION_BROWSER':self.cfg['full'],'MOTION_SHELL':self.cfg['shell'],'MOTION_FULL':self.cfg['full'],'MOTION_CONFIG':str(self.config),'MOTION_ADMISSION':str(self.admission),'DIAGNOSTIC_ROOT':str(case),'DIAGNOSTIC_ARM':'B-fullChromium1255','TEST_EVENTS':str(events),'TEST_MODE':mode,'TEST_SOURCE':str(self.src)}
     r=subprocess.run([NODE,'--import',str(self.src/'tests/offline-hook.mjs'),str(self.src/helper)],env=env,capture_output=True,text=True,timeout=10)
     self.assertNotEqual(r.returncode,0);self.assertTrue((out/'playback.json').exists(),r.stderr)
     receipt=json.loads((out/'playback.json').read_text());ev=events.read_text().splitlines();messages=[f['message'] for f in receipt['failures']]
     self.assertEqual('attestation-accepted' in ev,mode in ('multiprocess','single','all-cleanup-fail'))
     self.assertEqual(receipt['status'],'FAIL');self.assertTrue(receipt['finalizedAfterCleanup'])
     for e in ('browser-acquired','context-close','browser-close','server-close'):self.assertIn(e,ev)
     if mode=='all-cleanup-fail':
      for e in ('OFFLINE_STOP_BEFORE_CDP_PAGE_OR_PLAY','TEST_CONTEXT_CLOSE','TEST_BROWSER_CLOSE','TEST_SERVER_CLOSE'):self.assertIn(e,messages)
     if mode=='ps-throw':self.assertIn('TEST_PS_FAILURE',messages);self.assertIn('TEST_CONTEXT_CLOSE',messages)
     self.assertFalse(json.loads(self.admission.read_text())['runtimeApproval'])
 def test_direct_helper_independent_aliases_before_writes(self):
  deps=Path(self.cfg['deps']);(deps/'package.json').write_text('{}');mod=deps/'node_modules/playwright-core';mod.mkdir(parents=True);(mod/'index.js').write_text('module.exports={chromium:{}};')
  case=self.scratch/'guard';tmp=case/'B-fullChromium1255/tmp';tmp.mkdir(parents=True)
  env={**self.env,'TMPDIR':str(tmp),'TMP':str(tmp),'TEMP':str(tmp),'MOTION_OUT':str(self.out),'MOTION_INPUT':self.cfg['input'],'MOTION_DEPS':self.cfg['deps'],'MOTION_BROWSER':self.cfg['full'],'MOTION_SHELL':self.cfg['shell'],'MOTION_FULL':self.cfg['full'],'MOTION_CONFIG':str(self.config),'MOTION_ADMISSION':str(self.admission),'DIAGNOSTIC_ROOT':str(case),'DIAGNOSTIC_ARM':'B-fullChromium1255','TEST_EVENTS':str(case/'events'),'TEST_MODE':'single','TEST_SOURCE':str(self.src)}
  alias=self.scratch/'input-alias';alias.symlink_to(self.cfg['input'],target_is_directory=True)
  dependency_alias=self.scratch/'dependency-alias';dependency_alias.symlink_to(self.cfg['deps'],target_is_directory=True)
  source_alias=self.scratch/'source-alias';source_alias.symlink_to(self.src,target_is_directory=True)
  targets=[self.src/'out',Path(self.cfg['deps'])/'out',Path(self.cfg['input'])/'out',alias/'out',dependency_alias/'out',source_alias/'out']
  foreign=self.root/'outside-fake-private';foreign_tmp=foreign/'B-fullChromium1255/tmp';foreign_tmp.mkdir(parents=True)
  for helper in ('candidate-playback.mjs','diagnostic-playback.mjs'):
   for out in targets+[self.out]:
    child={**env,'MOTION_OUT':str(out)}
    if out==self.out:child.update(DIAGNOSTIC_ROOT=str(foreign),TMPDIR=str(foreign_tmp),TMP=str(foreign_tmp),TEMP=str(foreign_tmp))
    before=fingerprint(self.root);r=subprocess.run([NODE,'--import',str(self.src/'tests/offline-hook.mjs'),str(self.src/helper)],env=child,capture_output=True,text=True,timeout=10)
    self.assertNotEqual(r.returncode,0);self.assertEqual(fingerprint(self.root),before,r.stderr)
    self.assertRegex(r.stderr,'overlaps|canonical|private')
 def test_partial_dependency_failure_consumes_fresh_output(self):
  deps=Path(self.cfg['deps']);(deps/'package.json').write_text('{}')
  for helper in ('candidate-playback.mjs','diagnostic-playback.mjs'):
   case=self.scratch/(helper+'-dependency-failure');tmp=case/'B-fullChromium1255/tmp';tmp.mkdir(parents=True);out=tmp.parent/'output'
   env={**self.env,'TMPDIR':str(tmp),'TMP':str(tmp),'TEMP':str(tmp),'MOTION_OUT':str(out),'MOTION_INPUT':self.cfg['input'],'MOTION_DEPS':self.cfg['deps'],'MOTION_BROWSER':self.cfg['full'],'MOTION_SHELL':self.cfg['shell'],'MOTION_FULL':self.cfg['full'],'MOTION_CONFIG':str(self.config),'MOTION_ADMISSION':str(self.admission),'DIAGNOSTIC_ROOT':str(case),'DIAGNOSTIC_ARM':'B-fullChromium1255','TEST_EVENTS':str(case/'events'),'TEST_MODE':'dependency-failure','TEST_SOURCE':str(self.src)}
   cmd=[NODE,'--import',str(self.src/'tests/offline-hook.mjs'),str(self.src/helper)]
   r=subprocess.run(cmd,env=env,capture_output=True,text=True,timeout=10);self.assertNotEqual(r.returncode,0);self.assertIn('playwright-core',r.stderr);self.assertTrue(out.is_dir());self.assertEqual(list(out.iterdir()),[])
   before=fingerprint(self.root);r=subprocess.run(cmd,env=env,capture_output=True,text=True,timeout=10);self.assertNotEqual(r.returncode,0);self.assertIn('fresh output required',r.stderr);self.assertEqual(fingerprint(self.root),before)
 def test_admission_in_memory_exact_six_and_config(self):
  g=runpy.run_path(str(self.src/'run-ab.py'));positive={'independentApproval':True,'runtimeApproval':True,'reviewer':'TEST_ONLY_FUNCTION_VALUE','scope':'EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB','configSHA256':sha(self.config),'hashes':{f:sha(self.src/f) for f in g['FROZEN']}}
  self.assertEqual(len(positive['hashes']),6);self.assertIs(g['admit_data'](positive,sha(self.config)),positive)
  for key,value in [('runtimeApproval',1),('independentApproval',1),('reviewer',' '),('configSHA256','0'*64),('hashes',{})]:
   with self.assertRaises(RuntimeError):g['admit_data']({**positive,key:value},sha(self.config))
  for f in positive['hashes']:
   with self.assertRaises(RuntimeError):g['admit_data']({**positive,'hashes':{k:v for k,v in positive['hashes'].items() if k!=f}},sha(self.config))
if __name__=='__main__':unittest.main()
