"""Offline planning proof, not a semantic runtime or product acceptance test.
Reads only this candidate; emits receipt on stdout.
"""
from pathlib import Path
from collections import deque
import json, hashlib, copy, re
ROOT=Path(__file__).resolve().parent
from local_integrity import verify_local
local_integrity=verify_local(ROOT)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def validate(b):
    ts={t['id']:t for t in b['tasks']}; cs={c['id']:c for c in b['acceptance_matrix']}; bs={x['id']:x for x in b['external_blockers']}
    assert len(ts)==len(b['tasks']) and len(cs)==len(b['acceptance_matrix'])
    assigned=set()
    for t in ts.values():
        assert set(t['depends_on'])<=ts.keys()
        assert set(t['external_dependencies'])<=bs.keys()
        assert set(t['acceptance'])<=cs.keys()
        assert t['owner'] not in t['reviewers']
        assert t['files'] and t['atomic_result'] and len(t['effort_hours'])==2
        assigned.update(t['acceptance'])
    assert assigned==cs.keys(),cs.keys()-assigned
    for x in bs.values(): assert set(x['blocks'])=={t['id'] for t in ts.values() if x['id'] in t['external_dependencies']}
    done=[]
    while len(done)<len(ts):
        ready=[k for k,t in ts.items() if k not in done and set(t['depends_on'])<=set(done)]
        assert ready,'DAG cycle'
        done.extend(ready)
    expected={f'S{i}' for i in range(1,10)}|{f'AC{i:02d}' for i in range(1,39)}
    xw=b['semantic_crosswalk'];assert {x['source_id'] for x in xw}==expected and len(xw)==len(expected)
    for x in xw:
        t=ts[x['task_id']];assert x['criterion_id'] in t['acceptance'] and x['owner']==t['owner'] and x['evidence'] and x['source_text']
    for g in b['gates']:assert set(g['requires_tasks'])<=ts.keys()
    for s in b['stages']:
        assert set(s['tasks'])=={k for k,t in ts.items() if t['stage']==s['id']}
        assert s['effort_hours_estimate']==[sum(ts[k]['effort_hours'][i] for k in s['tasks']) for i in (0,1)]
    total=[sum(t['effort_hours'][i] for t in ts.values()) for i in (0,1)]
    assert total==b['estimates']['corrected_total_hours']
    assert b['implementation_authorized'] is False
    assert all(c in b['report_columns'] for c in ['PAYMENT_MATCH','FINANCIAL_FIT','OPERATIONAL_FIT','initial_price','contract_or_award_price'])
    handoff=(ROOT/'contracts/planner-handoff.md').read_text()
    texts=dict(re.findall(r'^(S[1-9]): (.+)$',handoff,re.M))
    texts.update({m.group(1):m.group(2).strip().rstrip('|').strip() for m in re.finditer(r'^\| (AC\d\d)\b(.*)$',handoff,re.M)})
    for x in xw:
        assert x['source_text']==texts[x['source_id']], 'stale source obligation'
        assert cs[x['criterion_id']]['expected']==texts[x['source_id']], 'stale criterion obligation'
    assert {x['finding'] for x in b['integration_obligations']}=={'F01','F02','F03','F07','F08','F09','F10'}
    assert all(x['status']=='integrated_candidate_not_closed' and x['parent_closure'] is False for x in b['integration_obligations'])
    for path in ['architecture/record.schema.json','taxonomy/qualification-crosswalk.json','taxonomy/records.synthetic.json','format-profile.json']:
        assert (ROOT/path).is_file(), path
    return done

def simulate(b,blocked):
    order=validate(b); ts={t['id']:t for t in b['tasks']};states={};reasons={}
    for k in order:
        t=ts[k];why=[x for x in t['external_dependencies'] if x in blocked]+[x for x in t['depends_on'] if states[x]=='BLOCKED']
        states[k]='BLOCKED' if why else 'REACHABLE'
        reasons[k]=why
    gates={g['id']:('REACHABLE' if all(states[k]=='REACHABLE' for k in g['requires_tasks']) else 'BLOCKED') for g in b['gates']}
    return dict(tasks=states,gates=gates,block_reasons=reasons)

def assert_zero_scenario(b):
    result=simulate(b,{'B02','B03','B05','B06','B09'})
    for g in ['G1','G2','GCURRENT','G4']:assert result['gates'][g]=='REACHABLE',g
    for g in ['G1R','G3','GCALENDAR','GEXPANSION']:assert result['gates'][g]=='BLOCKED',g
    for t in ['T04','T05','T06','T07','T17','T18','T13','T16']:assert result['tasks'][t]=='REACHABLE',t
    for t in ['T03R','T11','T12','T19','T20','T21']:assert result['tasks'][t]=='BLOCKED',t
    return result
b=json.loads((ROOT/'backlog.json').read_text())
order=validate(b)
zero=assert_zero_scenario(b)
actual=simulate(b,set(b['reachability_model']['actual_unresolved_blockers']))
assert actual['gates']['GCURRENT']=='BLOCKED' and actual['gates']['G4']=='BLOCKED'
# Independent blockers stay narrow, including with business observation available.
threshold_only=simulate(b,{'B02'})
assert threshold_only['gates']['G4']=='REACHABLE' and threshold_only['gates']['GEXPANSION']=='BLOCKED'
calendar_only=simulate(b,{'B05'})
assert calendar_only['gates']['GCURRENT']=='REACHABLE' and calendar_only['gates']['GCALENDAR']=='BLOCKED'
protocol_only=simulate(b,{'B03'})
assert protocol_only['gates']['GCURRENT']=='REACHABLE' and protocol_only['gates']['G3']=='BLOCKED'
all_clear=simulate(b,set())
assert all_clear['gates']['GEXPANSION']=='REACHABLE'
# Optional comparator is not a hard external dependency. This is dependency proof,
# not business expand acceptance: owner decision and actual evidence still required.
assert not any('comparator' in x['id'].lower() for x in b['external_blockers'])
assert 'BUS02' in next(t for t in b['tasks'] if t['id']=='T21')['acceptance']
mutations=[]
def expect_reject(name,mutator,checker):
    v=copy.deepcopy(b);mutator(v)
    try:checker(v)
    except AssertionError:mutations.append({'name':name,'detected':True})
    else:raise AssertionError('undetected mutant '+name)
def t(v,id):return next(x for x in v['tasks'] if x['id']==id)
expect_reject('restore_current_dependency_on_historical',lambda v:t(v,'T13')['depends_on'].append('T12'),assert_zero_scenario)
expect_reject('restore_blanket_calendar_blocker',lambda v:t(v,'T06')['depends_on'].append('T19'),validate)
expect_reject('remove_S1_crosswalk',lambda v:v['semantic_crosswalk'].pop(0),validate)
expect_reject('dangling_criterion',lambda v:v['semantic_crosswalk'][0].update(criterion_id='NO_SUCH'),validate)
expect_reject('expand_without_business_task',lambda v:next(g for g in v['gates'] if g['id']=='GEXPANSION').update(requires_tasks=['T16']),assert_zero_scenario)
expect_reject('remove_AC38_crosswalk',lambda v:v['semantic_crosswalk'].pop(),validate)
expect_reject('stale_S5_obligation',lambda v:next(x for x in v['semantic_crosswalk'] if x['source_id']=='S5').update(source_text='legacy advance veto'),validate)
expect_reject('stale_AC38_criterion',lambda v:next(x for x in v['acceptance_matrix'] if x['id']=='ARCH_AC38').update(expected='generic licence'),validate)
# External source checks are an explicit separate provenance operation.
result={
 'status':'PASS_PLANNING_CHECKS_ONLY','implementation_authorized':False,'independent_review':'pending','parent_acceptance':'not_claimed',
 'counts':{'tasks':len(b['tasks']),'criteria':len(b['acceptance_matrix']),'crosswalk':len(b['semantic_crosswalk'])},
 'topological_order':order,'estimates_hours':b['estimates']['corrected_total_hours'],
 'scenario':dict(inputs={'originals':0,'thresholds':None,'calendar_present':False},conditional_assumptions=b['reachability_model']['required_assumptions'],results=zero),
 'actual_authorization_profile':actual,
 'isolated_blocker_probes':{'thresholds_null_with_G4_reachable':threshold_only['gates'],'calendar_absent':calendar_only['gates'],'protocols_absent':protocol_only['gates']},
 'optional_comparator':{'unavailable_is_not_hard_blocker':True,'all_other_dependencies_clear_potential_expansion':all_clear['gates']['GEXPANSION'],'limitation':'Potential task reachability != owner expand decision. Comparator availability evidence and owner decision not observed; all future business tests unexecuted.'},
 'mutation_checks':mutations,'local_integrity':local_integrity,'external_provenance':'NOT_VERIFIED',
 'artifact_hashes':{f:sha(ROOT/f) for f in ['backlog.json','plan.md','verify_plan.py','build_integration.py','source-hashes.json']},
 'limitations':['No product tests or semantic runtime executed','No independent review or coordinator acceptance','No real current samples/protocol collection performed','Originals=0 is frozen review finding, not freshly collected market data','Record 2.0 integrated; runtime semantics and independent acceptance outstanding','Stage S IDs and semantic S IDs intentionally namespaced','DAG proof conditional on future explicit permissions; current implementation remains unauthorized']}
print(json.dumps(result,ensure_ascii=False,indent=2))
# No receipt/manifest mutation during verification.
