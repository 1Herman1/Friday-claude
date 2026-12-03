import os
for k in list(os.environ):
 if k.startswith('GIT_') or k in ('PYTHONPATH','NODE_PATH','NODEPATH'):os.environ.pop(k,None)
# The caller must supply private TMPDIR/TMP/TEMP before Python starts.
from pathlib import Path
import sys,json,hashlib,subprocess,time,fcntl,signal,argparse
ROOT=str(Path(__file__).resolve().parent)
P=Path(ROOT);SCRATCH=Path.home()/'.hermes/cache/scratch'
MEDIA_SHA='58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4'
FROZEN=['candidate-playback.mjs','diagnostic-observer.mjs','diagnostic-playback.mjs','fresh-output.mjs','process-attestation.mjs','run-ab.py']
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def canonical(raw):
 p=Path(raw)
 if not p.is_absolute() or str(p.resolve())!=raw:raise RuntimeError('runtime config canonical path required')
 return p
def overlap(a,b):return a==b or a in b.parents or b in a.parents
def validate_output(raw,cfg):
 out=Path(raw)
 if not out.is_absolute() or str(out.resolve())!=raw:raise RuntimeError('canonical private output required')
 if out.exists() or out.is_symlink():raise RuntimeError('fresh private output required')
 if not out.parent.is_dir():raise RuntimeError('existing output parent required')
 if SCRATCH.resolve()!=SCRATCH or SCRATCH not in out.parents:raise RuntimeError('canonical private output required')
 for protected in (P,Path.home()/'Friday-claude',*[Path(cfg[k]) for k in ('deps','input','repository','tmp','lock','readiness')]):
  if overlap(out,protected.resolve()):raise RuntimeError('output overlaps protected source/input/dependency/repository')
 return out
def load_config(path):
 try:
  cfg=json.loads(Path(path).read_text())
  required={'input','deps','repository','tmp','lock','node','shell','full','readiness','hashes'}
  if not isinstance(cfg,dict) or set(cfg)!=required:raise RuntimeError('runtime config exact fields required')
  if SCRATCH.resolve()!=SCRATCH:raise RuntimeError('runtime config canonical scratch required')
  for key in required-{'hashes'}:
   p=canonical(cfg[key])
   if not p.exists():raise RuntimeError('runtime config existing '+key+' required')
   if key not in ('node','shell','full','repository') and SCRATCH not in p.parents:raise RuntimeError('runtime config private '+key+' required')
  if any(not Path(cfg[k]).is_file() for k in ('lock','node','shell','full','readiness')):raise RuntimeError('runtime config existing regular files required')
  for key in ('input','deps','repository','tmp'):
   if not Path(cfg[key]).is_dir():raise RuntimeError('runtime config directory required')
  for key in ('tmp','lock','readiness'):
   if any(overlap(Path(cfg[key]),q.resolve()) for q in (P,Path.home()/'Friday-claude',*[Path(cfg[k]) for k in ('input','deps','repository')])):raise RuntimeError('runtime config protected overlap')
  if any(os.environ.get(k)!=cfg['tmp'] for k in ('TMPDIR','TMP','TEMP')):raise RuntimeError('runtime config private launch temp required before startup')
  bindings={**{k:Path(cfg[k]) for k in ('node','shell','full','readiness')},'media':Path(cfg['input'])/'evaluation.mp4','receipt':Path(cfg['input'])/'render-receipt.json','lockfile':Path(cfg['deps'])/'package-lock.json'}
  if sha(bindings['lockfile'])!='53af5d01241825397e593522fe6960ae12f3ce2f15e8e698b32008ad657f922c':raise RuntimeError('runtime config pinned lock mismatch')
  if cfg['hashes']!={k:sha(p) for k,p in bindings.items()}:raise RuntimeError('runtime config hash mismatch')
  if json.loads(Path(cfg['readiness']).read_text()).get('status')!='READY':raise RuntimeError('runtime config readiness required')
  if json.loads(bindings['receipt'].read_text()).get('status')!='PASS':raise RuntimeError('runtime config render receipt required')
  return cfg
 except Exception as e:raise RuntimeError('runtime config rejected: '+str(e)) from e
def admit_data(a,config_hash):
 if not isinstance(a,dict) or a.get('independentApproval') is not True or a.get('runtimeApproval') is not True or not isinstance(a.get('reviewer'),str) or not a['reviewer'].strip() or a.get('scope')!='EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB' or a.get('configSHA256')!=config_hash or a.get('hashes')!={f:sha(P/f) for f in FROZEN}:raise RuntimeError('INDEPENDENT_ADMISSION_REQUIRED: exact source/config and external runtime approval')
 return a
def admit(path,config):
 try:return admit_data(json.loads(Path(path).read_text()),sha(config))
 except Exception as e:raise RuntimeError('INDEPENDENT_ADMISSION_REQUIRED: exact source/config and external runtime approval') from e

def host():
 r={'wall':time.time(),'monotonic':time.monotonic(),'loadavg':os.getloadavg(),'raw':{}}
 for cmd in [('/usr/bin/vm_stat',),('/usr/sbin/sysctl','vm.swapusage'),('/usr/bin/pmset','-g','therm')]:
  try:
   c=subprocess.run(cmd,capture_output=True,text=True,timeout=2);r['raw'][' '.join(cmd)]={'exit':c.returncode,'stdout':c.stdout,'stderr':c.stderr}
  except Exception as e:r['raw'][' '.join(cmd)]={'status':'UNKNOWN','error':str(e)}
 return r

def main():
 parser=argparse.ArgumentParser(description='Externally gated diagnostic A→B; not a runtime permission grant')
 parser.add_argument('--config',required=True);parser.add_argument('--admission',required=True);parser.add_argument('--output',required=True)
 args=parser.parse_args()
 cfg=load_config(args.config);out=validate_output(args.output,cfg)
 approval=admit(args.admission,args.config) # before any output/dependency/browser work
 INPUT=Path(cfg['input']);DEPS=Path(cfg['deps'])
 if sha(INPUT/'evaluation.mp4')!=MEDIA_SHA:raise RuntimeError('original media hash mismatch')
 for key in ('node','shell','full'):
  if not os.access(cfg[key],os.X_OK):raise RuntimeError('runtime executable not ready')
 out.mkdir(mode=0o700);(out/'admission-used.json').write_text(json.dumps(approval,indent=2))
 shell=Path(cfg['shell']);full=Path(cfg['full'])
 results=[]
 lock=Path(cfg['lock'])
 with lock.open('r+') as f:
  fcntl.flock(f,fcntl.LOCK_EX)
  for arm,exe in [('A-shell1255',shell),('B-fullChromium1255',full)]:
   admit(args.admission,args.config);load_config(args.config)
   if sha(INPUT/'evaluation.mp4')!=MEDIA_SHA:raise RuntimeError('media changed before arm')
   run=out/arm;run.mkdir();tmp=run/'tmp';tmp.mkdir()
   env=dict(os.environ,MOTION_OUT=str(run/'output'),MOTION_INPUT=str(INPUT),MOTION_DEPS=str(DEPS),DIAGNOSTIC_ROOT=str(out),DIAGNOSTIC_ARM=arm,MOTION_CONFIG=str(Path(args.config).resolve()),MOTION_ADMISSION=str(Path(args.admission).resolve()),MOTION_SHELL=cfg['shell'],MOTION_FULL=cfg['full'],MOTION_BROWSER=str(exe))
   for k in ('TMPDIR','TMP','TEMP'):env[k]=str(tmp)
   cmd=[cfg['node'],str(P/'diagnostic-playback.mjs')]
   (run/'command.json').write_text(json.dumps({'argv':cmd,'cwd':ROOT,'env':{k:v for k,v in env.items() if k.startswith(('MOTION_','DIAGNOSTIC_')) or k in ('TMPDIR','TMP','TEMP')},'executableSHA256':sha(exe),'scrubbed':['GIT_*','PYTHONPATH','NODE_PATH','NODEPATH']},indent=2))
   samples=[host()];started=time.monotonic();timedout=False
   with (run/'stdout.txt').open('w') as stdout,(run/'stderr.txt').open('w') as stderr:
    child=subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=stdout,stderr=stderr,start_new_session=True)
    while child.poll() is None:
     try:child.wait(timeout=2)
     except subprocess.TimeoutExpired:
      samples.append(host())
      if time.monotonic()-started>45:
       timedout=True;os.killpg(child.pid,signal.SIGTERM)
       try:child.wait(timeout=5)
       except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);child.wait()
   samples.append(host());(run/'host-samples.json').write_text(json.dumps(samples,indent=2))
   ps=subprocess.run(['/bin/ps','-axo','pid=,command='],capture_output=True,text=True,check=True).stdout
   leftovers=[l for l in ps.splitlines() if '--user-data-dir='+str(tmp) in l]
   mediaAfter=sha(INPUT/'evaluation.mp4')
   r={'arm':arm,'exit':child.returncode,'timedout':timedout,'leftovers':leftovers,'mediaSHA256After':mediaAfter,'oneFirstPlayOnly':True,'noRetry':True}
   (run/'execution.json').write_text(json.dumps(r,indent=2));results.append(r)
   if leftovers or mediaAfter!=MEDIA_SHA:raise RuntimeError('containment/integrity failure; stop, no retry')
  fcntl.flock(f,fcntl.LOCK_UN)
 (out/'execution.json').write_text(json.dumps({'measuredArms':results,'diagnosticOnly':True,'smoothnessVerdict':'NOT_CERTIFIED'},indent=2))
 return 0 if len(results)==2 and all(r['exit']==0 and not r['timedout'] for r in results) else 1
if __name__=='__main__':sys.exit(main())
