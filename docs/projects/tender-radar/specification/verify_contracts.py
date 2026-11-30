"""Offline wire/mapping checks only. No collector, classifier or semantic engine."""
from pathlib import Path
import json, copy, re, datetime, urllib.parse, hashlib, sys, importlib.metadata
from jsonschema import Draft202012Validator, FormatChecker
R=Path(__file__).resolve().parent
from local_integrity import verify_local
local_integrity=verify_local(R)

def read(p): return json.loads((R/p).read_text())
def save(p,x):
    if p=='verification-contracts.json': print(json.dumps(x,ensure_ascii=False,indent=2))
fc=FormatChecker()
@fc.checks('date-time')
def date_time(x):
    if not isinstance(x,str): return True
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)',x): return False
    try: return datetime.datetime.fromisoformat(x.replace('Z','+00:00')).tzinfo is not None
    except ValueError: return False
@fc.checks('date')
def date(x):
    if not isinstance(x,str): return True
    try: return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}',x)) and datetime.date.fromisoformat(x) is not None
    except ValueError: return False
@fc.checks('uri')
def uri(x):
    if not isinstance(x,str): return True
    if re.search(r'[\s<>"{}|\\^`\x00-\x20\x7f]',x) or re.search(r'%(?![A-Fa-f0-9]{2})',x): return False
    try:
        u=urllib.parse.urlsplit(x)
        if u.scheme in ('http','https'):
            return bool(u.hostname) and u.username is None and u.password is None and (u.port is None or 0<u.port<65536) and bool(re.fullmatch(r'[A-Za-z0-9.\-:\[\]]+',u.netloc))
        return bool(re.fullmatch(r'urn:[A-Za-z0-9][A-Za-z0-9-]*:[A-Za-z0-9._~!$&\'()*+,;=:@%/?#-]+',x))
    except ValueError: return False
assert all(n in fc.checkers for n in ['date-time','date','uri'])
s=read('architecture/record.schema.json'); Draft202012Validator.check_schema(s); v=Draft202012Validator(s,format_checker=fc)
examples=read('architecture/examples.synthetic.json')['records']; cases=[]
def add(name,r,valid): cases.append({'name':name,'expected_valid':valid,'record':r})
def changed(base,path,value):
    r=copy.deepcopy(base); a=r
    parts=path.split('/')
    for k in parts[:-1]: a=a[int(k)] if isinstance(a,list) else a[k]
    if isinstance(a,list): a[int(parts[-1])]=value
    else: a[parts[-1]]=value
    return r
base=examples[0]; post=examples[1]
for i,r in enumerate(examples): add('example-'+str(i),r,True)
for a in ['UNKNOWN','CONDITIONAL','EXPLICIT_NONE']:
    add('postpay30-advance-'+a,changed(post,'payment/advance/status',a),True)
for n,path,value in [('postpay31','payment/settlement/terms/0/term/days_max',31),('postpay-incomplete','payment/settlement/completeness','INCOMPLETE'),('postpay-conflict','payment/schedule_confirmation/state','CONFLICT'),('advance-conflict','payment/advance/status','CONFLICT')]: add(n,changed(post,path,value),False)
adv=copy.deepcopy(post); adv['payment'].update(scope='VERIFIED_LOT_VERSION',decision='PASS_ADVANCE',evidence_ids=['synthetic:evidence']); adv['payment']['advance'].update(status='CONFIRMED_POSITIVE',amount=None,percent='0.01',evidence_ids=['synthetic:evidence'])
# Isolate percent guard; no postpay/EXPLICIT_NONE side-condition.
for token,valid in [('0',False),('0.0',False),('00',False),('00.0',False),('0.01',True),('100',True),(None,False),('100.01',False)]: add('percent-'+str(token),changed(adv,'payment/advance/percent',token),valid)
add('advance-positive-financial-unknown',adv,True)
add('financial-unconfirmed-pass',changed(adv,'financial_fit/status','PASS'),False)
mixed=changed(adv,'payment/settlement/terms/0/term/days_max',45)
add('mixed-long-pass-rejected',mixed,False)
add('mixed-long-review',changed(mixed,'payment/decision','NEEDS_REVIEW'),True)
add('advance-unknown-remainder-pass-rejected',changed(adv,'payment/settlement/completeness','UNKNOWN'),False)
for token,valid in [('9007199254740993',True),('9223372036854775807',True),('9223372036854775808',True),('9'*38,True),('1'+'0'*38,False),('00',False)]:
    add('money-'+token,changed(base,'budget/value',{'minor_units':token,'currency':'RUB','scale':2}),valid)
for name,path,value in [('date-impossible','observed_at','2026-02-30T09:00:00Z'),('date-no-zone','observed_at','2026-12-01T09:00:00'),('uri-space','origins/0/url','https://example.invalid/a b'),('uri-relative','origins/0/url','/a'),('uri-bad-escape','origins/0/url','https://example.invalid/%ZZ'),('uri-no-host','origins/0/url','https:///a')]: add(name,changed(base,path,value),False)
# Full finance event roundtrip fixture, still synthetic manual input.
f=copy.deepcopy(base); f['financial_fit']['events']=[{'event_id':'e'+str(i),'event':kind,'at':None,'direction':direction,'kind':kind,'amount':{'minor_units':amount,'currency':'RUB','scale':2},'evidence_ids':[]} for i,(kind,direction,amount) in enumerate([('DEPOSIT','LOCK','10000'),('GUARANTEE_FEE','OUTFLOW','1000'),('GUARANTEE_NOMINAL','NOMINAL_ONLY','500000'),('DEPOSIT','RELEASE','10000')])]; add('financial-events-distinct-roundtrip',f,True)
# Prices: unknown/reported/incomparable always NA. Numeric reduction isn't computed here.
price=copy.deepcopy(base)
for k,amount in [('initial','10000'),('award','8500'),('contract','9000')]:
    price['outcome']['prices'][k]={'amount':{'minor_units':amount,'currency':'RUB','scale':2},'state':'VERIFIED','vat':'INCLUDED','basis':'TOTAL_LOT','scope_id':'synthetic:lot','volume_basis':'same total volume','version_id':'v-'+k,'effective_at':'2026-12-01T09:00:00Z','evidence_ids':['synthetic:price-'+k]}
price['outcome']['prices']['comparison']={'status':'COMPARABLE','initial_version_id':'v-initial','contract_version_id':'v-contract','evidence_ids':['synthetic:comparison'],'reason':'Synthetic oracle, not a source fact'}
price['outcome']['prices']['reduction']={'status':'VALUE','percent':'10','reason':'Synthetic expected reduction'}
add('prices-independent-roundtrip',price,True)
for name,path,value in [('zero-denominator','outcome/prices/initial/amount/minor_units','0'),('unknown-denominator','outcome/prices/initial/amount',None),('incomparable','outcome/prices/comparison/status','INCOMPARABLE'),('reported','outcome/prices/contract/state','REPORTED')]:
    bad=changed(price,path,value); add('price-'+name+'-value-rejected',bad,False)
    good=changed(bad,'outcome/prices/reduction',{'status':'NA','percent':None,'reason':name})
    if name=='unknown-denominator': good['outcome']['prices']['initial']['state']='UNKNOWN'
    add('price-'+name+'-NA',good,True)
c07=copy.deepcopy(base)
# C07 reported values are preserved from frozen W02, never promoted to VERIFIED.
from decimal import Decimal
import csv
c07row=next(x for x in csv.DictReader((R/'research/W02/examples.csv').open(encoding='utf-8-sig')) if x['case_id']=='C07')
for kind,major in [('initial',c07row['budget_rub']),('contract','1727320')]:
    c07['outcome']['prices'][kind].update(amount={'minor_units':str(int(Decimal(major)*100)),'currency':'RUB','scale':2},state='REPORTED',evidence_ids=['synthetic:c07-secondary-'+kind])
c07['outcome']['prices']['reduction']['reason']='C07: reported secondary prices preserved; originals absent; no verified comparability or statistic'
add('C07-no-original-no-statistic',c07,True)
add('price-no-evidence',changed(price,'outcome/prices/contract/evidence_ids',[]),False)
# Record frozen explicit cases; this receipt is reproducible.
save('architecture/schema-validation-cases.synthetic.json',{'synthetic':True,'scope':'wire only; full record mutants','cases':cases})
results=[]
for c in cases:
    errors=list(v.iter_errors(c['record'])); results.append({'name':c['name'],'expected_valid':c['expected_valid'],'actual_valid':not errors,'passed':(not errors)==c['expected_valid'],'errors':[{'path':'/'.join(map(str,e.absolute_path)),'message':e.message} for e in errors]})
original=read('fixtures/w03-original.synthetic.json')['cases']; mappings=read('taxonomy/qualification-crosswalk.json')['cases']; recs=read('taxonomy/records.synthetic.json')['records']; by={x['id']:x for x in original}; mapped={x['case_id']:x for x in mappings}
roundtrips=[]
def get(r,path):
    for part in path.split('/'): r=r[int(part)] if isinstance(r,list) else r[part]
    return r
for r in recs:
    back={x['source'].split('/')[1]:get(r,x['target']) for x in mapped[r['record_id']]['fields']}
    errors=list(v.iter_errors(r)); eq=back==by[r['record_id']]['expected']
    roundtrips.append({'id':r['record_id'],'wire_valid':not errors,'expected_roundtrip_equal':eq,'errors':[e.message for e in errors]})
assert len(by)==len(recs)==len(mapped)==44 and set(by)==set(mapped)=={r['record_id'] for r in recs}
# JSON decimal strings and opaque leading-zero identifier roundtrip.
serialization=[]
for c in cases:
    if c['expected_valid']:
        rt=json.loads(json.dumps(c['record'],ensure_ascii=False)); serialization.append({'id':c['name'],'equal':rt==c['record'],'external_id_preserved':rt['origins'][0]['external_id']=='00001'})
law_schema=read('taxonomy/waste-cases.schema.json'); Draft202012Validator.check_schema(law_schema)
law_validator=Draft202012Validator(law_schema,format_checker=fc)
law_cases=read('taxonomy/waste-cases.synthetic.json'); law_valid=law_validator.is_valid(law_cases)
law_bad=copy.deepcopy(law_cases); law_bad['cases'][0]['applicable_date']='2026-02-30'
law_negative_rejected=not law_validator.is_valid(law_bad)
unchanged=local_integrity['status']=='PASS_LOCAL_INTEGRITY'
report={'scope':'OFFLINE_CONTRACT_CHECKS_ONLY','profile':'offline_contract_v2 (explicit stdlib date-time/date/URI, HTTP(S)/URN subset; no leap seconds; no network)','python':sys.version,'jsonschema':importlib.metadata.version('jsonschema'),'formats_registered':['date-time','date','uri'],'meta_schema':'PASS','wire_cases':results,'wire_count':len(results),'wire_passed':sum(x['passed'] for x in results),'taxonomy_roundtrips':roundtrips,'taxonomy_count':len(roundtrips),'taxonomy_passed':sum(x['wire_valid'] and x['expected_roundtrip_equal'] for x in roundtrips),'serialization_roundtrips':serialization,'local_integrity':local_integrity,'external_provenance':'NOT_VERIFIED','semantic_validator_implemented':False,'classifier_implemented':False,'legal_rule_engine_executed':False,'A2_A3_A4_A5_accepted':False,'independent_review':'PENDING_PARENT'}
report['legal_wire']={'fixtures':len(law_cases['cases']),'valid':law_valid,'impossible_date_rejected':law_negative_rejected,'legal_semantics_executed':False}
report['passed']=law_valid and law_negative_rejected and all(x['passed'] for x in results) and all(x['wire_valid'] and x['expected_roundtrip_equal'] for x in roundtrips) and all(x['equal'] and x['external_id_preserved'] for x in serialization) and unchanged
save('verification-contracts.json',report)
# Full report emitted on stdout; sealed package is never rewritten.
if not report['passed']:
    print(json.dumps([x for x in results if not x['passed']],ensure_ascii=False,indent=2))
sys.exit(0 if report['passed'] else 1)
