"""Offline packaging audit. Writes only this directory; no product execution."""
from pathlib import Path
import json,hashlib,re,csv,ast
R=Path(__file__).resolve().parent
from local_integrity import verify_local
local_integrity=verify_local(R)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(p):return json.loads(p.read_text())
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
provenance=load(R/'copy-provenance.json')
for x in provenance:
 if 'transformation' not in x:assert sha(R/x['target'])==x['sha256'],x['target']
# Preserve all inherited negative calls, with additional mutants allowed.
def mutants(path):
 tree=ast.parse(path.read_text())
 return {ast.literal_eval(n.args[0]) for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='expect_reject'}
EXPECTED_MUTANTS={'restore_blanket_calendar_blocker', 'stale_AC38_criterion', 'restore_current_dependency_on_historical', 'remove_AC38_crosswalk', 'remove_S1_crosswalk', 'expand_without_business_task', 'stale_S5_obligation', 'dangling_criterion'}
assert EXPECTED_MUTANTS<=mutants(R/'verify_plan.py')
contract=load(R/'release-receipts/verify_contracts.json');plan=load(R/'release-receipts/verify_plan.json')
assert contract['passed'] and contract['wire_passed']==contract['wire_count']==47
assert contract['taxonomy_passed']==contract['taxonomy_count']==44
assert plan['counts']=={'tasks':23,'criteria':98,'crosswalk':47}
assert len(plan['mutation_checks'])==8 and all(x['detected'] for x in plan['mutation_checks'])
assert all(x=='BLOCKED' for x in plan['actual_authorization_profile']['gates'].values())
profile=load(R/'format-profile.json');assert profile['id']=='offline_contract_v2'
assert profile['formats']==contract['formats_registered'] and profile['required_registered'] is True
law=load(R/'taxonomy/legal-crosswalk.json')['sources'][0]
assert sha(R/'taxonomy'/law['primary_local'])==law['primary_sha256']
# External full-extract hash/line verification lives in verify_provenance.py.
research=[]
for sub,name,url in [('W01','platform_registry.csv','canonical_url'),('W02','examples.csv','source_url')]:
 p=R/'research'/sub/name
 rows=list(csv.DictReader(p.open(encoding='utf-8-sig')))
 assert all(row[url].startswith(('https://','http://')) for row in rows)
 research.append({'file':str(p.relative_to(R)),'rows':len(rows),'raw_url_field':url,'sha256':sha(p)})
assert [x['rows'] for x in research]==[25,7]
# Bounded static export screen, not an exhaustive secret detector.
scanned=[]
for p in R.rglob('*'):
 if not p.is_file():continue
 rel=p.relative_to(R)
 assert 'baseline' not in rel.parts and p.suffix not in {'.html','.bin','.pdf','.docx','.pyc'}
 assert not re.match(r'(extract_|search_|source_[a-f0-9]|text_\d)',p.name)
 if p.suffix in {'.md','.json','.csv'}:
  text=p.read_text()
  assert not re.search(r'(?i)<(?:html|script)\b|Bearer\s+[A-Za-z0-9._-]{12,}|(?:access_token|refresh_token|csrf_token)\s*[=:]\s*[A-Za-z0-9._-]{12,}',text),str(rel)
  scanned.append(str(rel))
report={'status':'PASS_LOCAL_PACKAGING_CHECKS_ONLY','local_integrity':local_integrity,'external_provenance':'NOT_VERIFIED','inherited_negative_mutants_preserved':sorted(EXPECTED_MUTANTS),'research':research,'legal_local_excerpt_hash':True,'static_sensitive_screen_files':scanned,'limitations':['External provenance NOT_VERIFIED by local checks','No semantic engine, classifier, SQL driver, live source or scheduler execution','All A2–A5 BLOCKED; independent review pending; no findings closed']}
print(json.dumps(report,ensure_ascii=False,indent=2))
