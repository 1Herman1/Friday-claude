"""RF02 full-record decimal regression; stdout receipt, no writes."""
from pathlib import Path
import copy,json,sys
from jsonschema import Draft202012Validator
R=Path(__file__).resolve().parent
from local_integrity import verify_local
verify_local(R)
s=json.loads((R/'architecture/record.schema.json').read_text())
by={c['name']:c['record'] for c in json.loads((R/'architecture/schema-validation-cases.synthetic.json').read_text())['cases']}
v=Draft202012Validator(s)
results=[]
for field,tokens in [('money',[('1\n',False),('9'*38+'\n',False),('1',True),('9'*38,True),('1'+'0'*38,False),('0',True),('00',False)]),('percent',[('0.01\n',False),('0\n',False),('0',False),('0.0',False),('00',False),('00.0',False),('0.01',True),('100',True),('100.01',False)])]:
 for token,expected in tokens:
  r=copy.deepcopy(by['percent-0.01'])
  if field=='money':r['budget']['value']={'minor_units':token,'currency':'RUB','scale':2}
  else:r['payment']['advance']['percent']=token
  actual=v.is_valid(r)
  results.append(dict(field=field,token=token,expected_valid=expected,actual_valid=actual,passed=actual==expected))
report={'scope':'RF02 full-record wire only','count':len(results),'passed':all(x['passed'] for x in results),'results':results}
print(json.dumps(report,ensure_ascii=False,indent=2))
sys.exit(0 if report['passed'] else 1)
