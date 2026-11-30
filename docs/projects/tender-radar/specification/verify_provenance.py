"""Explicit external audit. Exit 2 UNAVAILABLE, 1 mismatch, 0 verified.
root-map JSON: {"roots": {"original absolute prefix": "available absolute prefix"},
"correction_plan": "absolute directory", "correction_contracts": "absolute directory"}.
No implicit original roots or sibling discovery. Read-only; stdout receipt.
"""
from pathlib import Path
import argparse,ast,hashlib,json,sys
from local_integrity import verify_local
R=Path(__file__).resolve().parent
verify_local(R)
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root-map',type=Path)
a=p.parse_args()
unavailable=[]; mismatches=[]; checked=[]
def load(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
try: config=load(a.root_map) if a.root_map else {}
except OSError as e: config={};unavailable.append(str(e))
def mapped(original):
    original=Path(original)
    for old,new in sorted(config.get('roots',{}).items(),key=lambda x:len(x[0]),reverse=True):
        if original.is_relative_to(Path(old)):
            return Path(new)/original.relative_to(Path(old))
    unavailable.append('UNMAPPED: '+str(original));return None
def check(path,expected):
    if path is None:return
    try:
        actual=sha(path);checked.append(str(path))
        if actual!=expected:mismatches.append(str(path))
    except OSError as e:unavailable.append(str(e))
for original,h in load(R/'source-hashes.json').items():check(mapped(original),h)
for x in load(R/'copy-provenance.json'):check(mapped(x['source']),x['sha256'])
try:
    cp=Path(config['correction_plan']);cc=Path(config['correction_contracts'])
    for name,h in load(cp/'hashes.json')['files'].items():check(cp/name,h)
    for x in load(cc/'digest.json')['files']:check(cc/x['path'],x['sha256'])
    def mutants(path):
        return {ast.literal_eval(n.args[0]) for n in ast.walk(ast.parse(path.read_text())) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='expect_reject'}
    if not mutants(cp/'verify_plan.py')<=mutants(R/'verify_plan.py'):mismatches.append('inherited mutants')
    law=load(R/'taxonomy/legal-crosswalk.json')['sources'][0]
    check(cc/'taxonomy/waste-primary-675.md',law['frozen_full_extract_sha256'])
    raw=(cc/'taxonomy/waste-primary-675.md').read_text()
    excerpt=(R/'taxonomy/waste-primary-675.md').read_text().split('\n\n',2)[2]
    if not all(line in raw for line in excerpt.splitlines() if line.strip()):mismatches.append('legal excerpt lines')
except (KeyError,OSError) as e:unavailable.append(str(e))
status='FAIL' if mismatches else 'UNAVAILABLE/NOT_VERIFIED' if unavailable else 'PASS_EXTERNAL_PROVENANCE'
print(json.dumps({'status':status,'checked_count':len(checked),'unavailable':unavailable,'mismatches':mismatches,'product_acceptance':False},ensure_ascii=False,indent=2))
sys.exit(1 if mismatches else 2 if unavailable else 0)
