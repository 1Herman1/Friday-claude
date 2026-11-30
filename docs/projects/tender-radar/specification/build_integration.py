"""Bounded packaging of frozen planning inputs; no product implementation."""
from pathlib import Path
import json, hashlib, shutil, re
R=Path(__file__).resolve().parent
B=R.parent
assert R.name=='integrated-spec'
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def load(p): return json.loads(p.read_text())
def save(p,x): p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
checks={}
for folder,manifest in [('correction-contracts','input-sha256.json'),('correction-plan','source-hashes.json')]:
 for p,h in load(B/folder/manifest).items():
  assert sha(Path(p))==h,p
  checks[p]=h
for x in load(B/'correction-contracts/digest.json')['files']:
 p=B/'correction-contracts'/x['path']; assert sha(p)==x['sha256'],str(p)
for p in [* (B/'correction-contracts').rglob('*'),*(B/'correction-plan').rglob('*'),*(B/'review-design').rglob('*')]:
 if p.is_file(): checks[str(p)]=sha(p)
provenance=[]
def cp(src,dst):
 p=B/src;q=R/dst;q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
 checks[str(p)]=sha(p);provenance.append({'source':str(p),'target':dst,'sha256':sha(p)})
for name in ['architecture.md','contracts-and-acceptance.md','record.schema.json','examples.synthetic.json','schema-validation-cases.synthetic.json','C07-provenance.json']:
 cp('correction-contracts/architecture/'+name,'architecture/'+name)
for name in ['taxonomy.md','taxonomy.json','methodology.md','tz_additions.md','synthetic_fixtures.json','records.synthetic.json','qualification-crosswalk.json','legal-crosswalk.json','waste-cases.schema.json','waste-cases.synthetic.json','waste-primary-675.md','ledger.json','sources.json']:
 cp('correction-contracts/taxonomy/'+name,'taxonomy/'+name)
# Export only cited legal passages, never full retrieval dumps.
p=R/'taxonomy/waste-primary-675.md'; original=p.read_text()
parts=[original[original.index('## 2'):original.index('Председатель')], original[original.index('1. Настоящее Положение'):original.index('2. Лицензирование')],original[original.index('б) для услуг по транспортированию'):original.index('в) ',original.index('б) для услуг по транспортированию'))]]
p.write_text('# ПП675 — выбранные цитируемые положения\n\nНе полный документ. Источник, hash полного frozen extract и locators: legal-crosswalk.json. Новая live-проверка не проводилась.\n\n'+'\n\n'.join(parts))
law=load(R/'taxonomy/legal-crosswalk.json'); item=law['sources'][0];item['frozen_full_extract_sha256']=item['primary_sha256'];item['primary_sha256']=sha(p);item['primary_local_scope']='Selected verbatim passages only, not full document';save(R/'taxonomy/legal-crosswalk.json',law)
for x in provenance:
 if x['target'] in ['taxonomy/waste-primary-675.md','taxonomy/legal-crosswalk.json']:x['transformation']='selected legal passages / local excerpt hash; original hash retained'
c=load(R/'architecture/C07-provenance.json');c['source_file_scope']='Excluded frozen full retrieval dump; sha256 identifies external source, not an included file';save(R/'architecture/C07-provenance.json',c)
for x in provenance:
 if x['target']=='architecture/C07-provenance.json':x['transformation']='Added external excluded-source boundary; amounts/quotes/source hash unchanged'
for old in ['architecture/C07-secondary-source.json','taxonomy/waste-primary-675.json']:
 (R/old).unlink(missing_ok=True)
# Original oracle is an explicit fixture, not an exported baseline directory.
cp('taxonomy/synthetic_fixtures.json','fixtures/w03-original.synthetic.json')
cp('platforms/platform_registry.csv','research/W01/platform_registry.csv')
cp('platforms/report.md','research/W01/report.md')
for name in ['examples.csv','report.md','ledger.json']:
 cp('competition/'+name,'research/W02/'+name)
cp('correction-contracts/planner-handoff.md','contracts/planner-handoff.md')
tz=Path('/Users/germanbryzgalov/Friday-claude/docs/projects/tender-radar/TZ.md')
(R/'docs').mkdir(exist_ok=True);shutil.copyfile(tz,R/'docs/TZ.md');checks[str(tz)]=sha(tz)
text=(R/'contracts/planner-handoff.md').read_text()
semantic=dict(re.findall(r'^(S[1-9]): (.+)$',text,re.M))
acs={m.group(1):m.group(2).strip().rstrip('|').strip() for m in re.finditer(r'^\| (AC\d\d)\b(.*)$',text,re.M)}
assert len(semantic)==9 and len(acs)==38
b=load(B/'correction-plan/backlog.json');ts={t['id']:t for t in b['tasks']};cs={c['id']:c for c in b['acceptance_matrix']}
b['schema_version']='1.2-integrated-record2-candidate';b['status']='integrated_prepared_pending_independent_review'
b['assumptions']['pending_inputs']=['Independent final review, parent acceptance and separate implementation authorization remain outstanding.']
b['semantic_id_namespace']='semantic S1–S9 != stage S1–S5; AC01–AC38'
b['semantic_validation_profile']['rules_version']='Record 2.0 / contracts/planner-handoff.md S1–S9'
b['semantic_validation_profile']['format_profile_evidence']='format-profile.json + verification-contracts.json; future runtime startup receipts separately'
b['report_columns_note']='Semantic report columns map to Record 2.0 qualification, payment, financial_fit and outcome.prices. No report implementation.'
for x in b['semantic_crosswalk']:
 sid=x['source_id'];x['source_text']=(semantic|acs)[sid];x.pop('integration',None)
 cs[x['criterion_id']]['expected']=x['source_text']
for n,task in [(33,'T07'),(34,'T18'),(35,'T06'),(36,'T04'),(37,'T12'),(38,'T07')]:
 sid=f'AC{n}';cid='ARCH_'+sid;ts[task]['acceptance'].append(cid)
 c={'id':cid,'group':'architecture_acceptance','case':sid+' Record 2.0 positive/negative oracle','expected':acs[sid],'evidence':f'architecture-receipts.json#{sid}; offline wire evidence is partial, future semantic/product receipt required'}
 b['acceptance_matrix'].append(c)
 b['semantic_crosswalk'].append({'source_id':sid,'source_text':acs[sid],'criterion_id':cid,'task_id':task,'owner':ts[task]['owner'],'evidence':c['evidence'],'status':'planned_not_executed'})
cs['INT01']['expected']='Record 2.0 integrated with qualification crosswalk, financial_fit, payment.schedule_confirmation, outcome.prices; exact candidate hashes and offline receipts. Independent review/parent acceptance separate.'
cs['MAP01']['expected']='Lossless W03→Record 2.0 qualification→W03 for all 44 fixtures, absent optional keys preserved; ITEM/LOT labels, mixed_lot, typed attributes and distinct requirement/capability evidence.'
cs['Q02']['expected']='Record 2.0 operational_status FEASIBLE_CONFIRMED/INFEASIBLE_CONFIRMED/UNKNOWN/NOT_APPLICABLE, separate topic_status and financial_fit; unknown resources not inferred FAIL.'
cs['FIN01']['evidence']='Record 2.0 financial_fit; future financial-assessment/domain receipt; verification-contracts.json wire-only'
cs['PRICE01']['evidence']='Record 2.0 outcome.prices; verification-contracts.json wire roundtrip; same-lot originals still BLOCKED'
replacements={'Integration F03 pending.':'Record 2.0 schedule_confirmation integrated; runtime not implemented.','Конкретные DTO pending integration.':'Record 2.0 DTO integrated; report not implemented.','DTO F02 pending integration.':'Record 2.0 financial_fit integrated; runtime not implemented.'}
for t in ts.values():
 for a,z in replacements.items():t['atomic_result']=t['atomic_result'].replace(a,z)
b['external_blockers'][0]['name']='Independent final review, parent acceptance, source selection and implementation authorization outstanding'
b['external_blockers'][0]['unblock']='Integrated Record 2.0 candidate exists; parent must obtain independent review and accept exact hashes; implementation needs separate authorization.'
b['reachability_model']['required_assumptions']='Counterfactual only: future independent acceptance/implementation permission, lawful current samples and host/channel/privacy approvals. None granted by packaging.'
coverage=[('F01',['T02','T07','T10'],'MAP01',['AC33']),('F02',['T02','T18','T10'],'FIN01',['AC34']),('F03',['T02','T06','T17'],'SEM_S5',['AC35']),('F07',['T02','T04','T17'],'ARCH_AC36',['AC36']),('F08',['T02','T04','T17'],'ARCH_AC36',['AC27','AC36','S4']),('F09',['T07'],'ARCH_AC38',['AC38']),('F10',['T02','T11','T12'],'PRICE01',['AC37'])]
b['integration_obligations']=[{'finding':f,'status':'integrated_candidate_not_closed','tasks':t,'criterion':c,'crosswalk_ids':a,'evidence':'integration-crosswalk.json; verification-contracts.json; verification-plan.json','parent_closure':False} for f,t,c,a in coverage]
save(R/'backlog.json',b);save(R/'integration-crosswalk.json',{'revision':'Record 2.0','findings':b['integration_obligations'],'semantic_and_ac':b['semantic_crosswalk'],'acceptance':'NOT_CLAIMED'})
save(R/'format-profile.json',{'id':'offline_contract_v2','implementation':'verify_contracts.py','formats':['date-time','date','uri'],'required_registered':True,'uri_subset':'HTTP(S)/URN; no network permission','date_time':'explicit timezone; no leap seconds; impossible dates rejected','semantic_iana_check':'planned S7, not implemented','scope':'Offline wire profile, not production validator'})
# Standalone integrated tests retain every original negative case.
v=(B/'correction-contracts/verify_contracts.py').read_text().replace("R.parent/'competition/examples.csv'","R/'research/W02/examples.csv'").replace("baseline/taxonomy/synthetic_fixtures.json","fixtures/w03-original.synthetic.json").replace("input-sha256.json","source-hashes.json").replace("save('verification.json',report)","save('verification-contracts.json',report)")
(R/'verify_contracts.py').write_text(v)
v=(B/'correction-plan/verify_plan.py').read_text().replace("ROOT.name=='correction-plan'","ROOT.name=='integrated-spec'").replace('range(1,33)','range(1,39)').replace("'build_correction.py'","'build_integration.py'").replace("ROOT/'verification.json'","ROOT/'verification-plan.json'").replace('DTO integration pending; correction-contracts not read','Record 2.0 integrated; runtime semantics and independent acceptance outstanding')
v=v.replace("source_hashes=json.loads", "expect_reject('remove_AC38_crosswalk',lambda v:v['semantic_crosswalk'].pop(),validate)\nsource_hashes=json.loads")
v=v.replace('import json, hashlib, copy','import json, hashlib, copy, re')
v=v.replace('    return done', r'''    handoff=(ROOT/'contracts/planner-handoff.md').read_text()
    texts=dict(re.findall(r'^(S[1-9]): (.+)$',handoff,re.M))
    texts.update({m.group(1):m.group(2).strip().rstrip('|').strip() for m in re.finditer(r'^\| (AC\d\d)\b(.*)$',handoff,re.M)})
    for x in xw:
        assert x['source_text']==texts[x['source_id']], 'stale source obligation'
        assert cs[x['criterion_id']]['expected']==texts[x['source_id']], 'stale criterion obligation'
    assert {x['finding'] for x in b['integration_obligations']}=={'F01','F02','F03','F07','F08','F09','F10'}
    assert all(x['status']=='integrated_candidate_not_closed' and x['parent_closure'] is False for x in b['integration_obligations'])
    for path in ['architecture/record.schema.json','taxonomy/qualification-crosswalk.json','taxonomy/records.synthetic.json','format-profile.json']:
        assert (ROOT/path).is_file(), path
    return done''')
v=v.replace("source_hashes=json.loads", "expect_reject('stale_S5_obligation',lambda v:next(x for x in v['semantic_crosswalk'] if x['source_id']=='S5').update(source_text='legacy advance veto'),validate)\nexpect_reject('stale_AC38_criterion',lambda v:next(x for x in v['acceptance_matrix'] if x['id']=='ARCH_AC38').update(expected='generic licence'),validate)\nsource_hashes=json.loads")
(R/'verify_plan.py').write_text(v)
# Generate readable plan from full integrated data, keeping all tasks/criteria/risks.
p=['# W05 — интегрированный план Record 2.0','Статус: prepared, independent review pending. Не приложение и не парсер. Findings не закрыты; A2–A5 BLOCKED. Реализация не разрешена.','## Границы и зависимости',json.dumps(b['assumptions'],ensure_ascii=False,indent=2),'## Атомарные задачи']
for t in b['tasks']:
 p += ['### '+t['id']+' — '+t.get('title',t.get('name','')), '```json',json.dumps(t,ensure_ascii=False,indent=2),'```']
p+=['## Полная crosswalk S1–S9 / AC01–38','| ID | Criterion | Task / owner | Будущий receipt |','|---|---|---|---|']
for x in b['semantic_crosswalk']: p.append(f"| {x['source_id']} | {x['criterion_id']} | {x['task_id']} / {x['owner']} | {x['evidence']} |")
p+=['## Полные критерии (не результаты выполнения)']
for c in b['acceptance_matrix']:p += [f"### {c['id']}",c['case'],c['expected'],'Evidence: '+c['evidence']]
for k in ['external_blockers','gates','semantic_validation_profile','reachability_model','estimates','integration_obligations','review_protocol','expansion_policy']:
 p+=['## '+k,'```json',json.dumps(b[k],ensure_ascii=False,indent=2),'```']
p+=['## Риски','Нет current samples — A2/A4 BLOCKED. Нет оригиналов протоколов — A3/R05 BLOCKED. Нет наблюдаемого разрешённого scheduler/delivery — A5 BLOCKED. Нет owner thresholds/business observations — expansion BLOCKED. Нет календаря — только conversion BLOCKED; WORKING branch не блокируется. Независимая квалификация не зависит от payment; unknown finance сохраняется как NEEDS_REVIEW. Profile/wire PASS не подтверждает факты, SQL roundtrip или реализацию semantic engine.']
(R/'plan.md').write_text('\n\n'.join(p)+'\n')
save(R/'source-hashes.json',checks);save(R/'copy-provenance.json',provenance)
print(json.dumps({'copied':len(provenance),'frozen_paths':len(checks),'crosswalk':len(b['semantic_crosswalk']),'criteria':len(b['acceptance_matrix'])}))
