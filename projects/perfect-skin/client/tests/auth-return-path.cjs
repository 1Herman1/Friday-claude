const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const client = path.resolve(__dirname, '..');
const root = path.resolve(client, '../../..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const evidence = process.env.AUTH_EVIDENCE_DIR;
const phase = process.env.AUTH_PHASE || 'green';
const rejected = [null, '', '/\\auth-boundary.invalid/landing', '//auth-boundary.invalid/landing', 'https://auth-boundary.invalid', 'http://[', 'javascript:alert(1)', 'data:text/html,bad', 'orders', '\\auth-boundary.invalid', ' /orders', '/orders ', '/\t/auth-boundary.invalid', '/\n/auth-boundary.invalid', '/\r/auth-boundary.invalid', '/\0orders', '/orders\u007f', '/orders\u0085', '/%5cauth-boundary.invalid', '/%2fauth-boundary.invalid', '/%252fauth-boundary.invalid', '/%255cauth-boundary.invalid', '/%25252fauth-boundary.invalid', '/%09/auth-boundary.invalid', '/%250a/auth-boundary.invalid', '/%20/auth-boundary.invalid', '/orders?x=%5c', '/orders?x=%250a', '/orders#%00', '/orders?bad=%', '/orders?bad=%E0%A4%A', '/a/..//auth-boundary.invalid', '/%2e%2e//auth-boundary.invalid', '/orders/%2fdetail', '/orders/%252fdetail', '/orders/%5cdetail', 'https://127.0.0.1/orders'];
const accepted = ['/', '/orders', '/orders/detail?query=value#fragment', '/catalog', '/catalog/face?brand=test#products', '/product/serum', '/cart', '/bonus', '/admin', '/existing-unknown-local-route?ok=1#here', '/orders?return=%2Fcatalog', '/orders?return=%252Fcatalog', '/catalog?search=%D0%BA%D1%80%D0%B5%D0%BC'];
const cases = [...rejected.map(next => ({ next, expected:'/orders' })), ...accepted.map(next => ({next, expected:next})), { next:'/\\auth-boundary.invalid/landing', route:'/pro/register', expected:'/pro' }, { next:'/cart', pro:true, expected:'/pro' }];
cases.push(...[{"next": "/catalog?q=50%25", "expected": "/catalog?q=50%25", "kind": "preservation"}, {"next": "/orders#%25", "expected": "/orders#%25", "kind": "preservation"}, {"next": "/orders?filter=%7B%22discount%22%3A%2250%25%22%7D", "expected": "/orders?filter=%7B%22discount%22%3A%2250%25%22%7D", "kind": "preservation"}, {"next": "/catalog?q=100%25%20organic#50%25", "expected": "/catalog?q=100%25%20organic#50%25", "kind": "preservation"}, {"next": "/orders?literal=%2525", "expected": "/orders?literal=%2525", "kind": "preservation"}, {"next": "/orders?target=https%3A%2F%2Fexample.invalid%2Fa%3Fx%3D50%25#keep%25", "expected": "/orders?target=https%3A%2F%2Fexample.invalid%2Fa%3Fx%3D50%25#keep%25", "kind": "preservation"}, {"next": "/orders?separator=%2f%252F%3f%23", "expected": "/orders?separator=%2f%252F%3f%23", "kind": "preservation"}, {"next": "/orders#%2f%252f%3f%23", "expected": "/orders#%2f%252f%3f%23", "kind": "preservation"}, {"next": "/orders?literal=%25zz", "expected": "/orders?literal=%25zz", "kind": "preservation"}, {"next": "/catalog?json=%7B%22x%22%3A%22a%20b%25%22%7D", "expected": "/catalog?json=%7B%22x%22%3A%22a%20b%25%22%7D", "kind": "preservation"}, {"next": "/orders?bad=%", "expected": "/orders", "kind": "security"}, {"next": "/orders#%zz", "expected": "/orders", "kind": "security"}, {"next": "/orders?bad=%E0%A4%A", "expected": "/orders", "kind": "security"}, {"next": "/orders?bad=%ED%A0%80", "expected": "/orders", "kind": "security"}, {"next": "/orders?data=%25255c", "expected": "/orders", "kind": "security"}, {"next": "/orders#%25250a", "expected": "/orders", "kind": "security"}, {"next": "/orders/%2fdetail", "expected": "/orders", "kind": "security"}, {"next": "/orders/%252fdetail", "expected": "/orders", "kind": "security"}, {"next": "/orders/%25252fdetail", "expected": "/orders", "kind": "security"}, {"next": "/orders/%5cdetail", "expected": "/orders", "kind": "security"}, {"next": "/%252e%252e/%252freview.invalid", "expected": "/orders", "kind": "security"}, {"next": "/%253f%252f%252freview.invalid", "expected": "/orders", "kind": "security"}, {"next": "/catalog?q=50%25", "pro": true, "expected": "/pro"}, {"next": "/catalog?q=50%25", "route": "/pro/register", "expected": "/pro"}, {"next": null, "expected": "/orders"}]);
function query(c) { const q = new URLSearchParams(); if(c.next !== null) q.set('next', c.next); if(c.pro) q.set('pro','1'); return q.toString(); }
function loadTs(filename, overrides) {
 const source = fs.readFileSync(filename, 'utf8').replace("import.meta.env.VITE_API_MODE === 'snapshot'", 'false');
 const compiled = ts.transpileModule(source, {compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports = {};
 vm.runInNewContext(compiled, { exports, URL, location:{pathname:overrides.pathname || '/auth',origin:'http://127.0.0.1:1234'}, require(id) { if(id in overrides) return overrides[id]; if(id.startsWith('@/')) { const base=path.join(client,'src',id.slice(2)); return loadTs(fs.existsSync(base+'.ts')?base+'.ts':base+'.tsx',overrides); } return require(require.resolve(id,{paths:[root]})); } }, {filename});
 return exports;
}
function unit() {
 const rows=[];
 for(const c of cases) {
  let destination, success; const Fake=props=>{success=props.onSuccess;return null};
  const mod=loadTs(path.join(client,'src/components/pages/AuthPage.tsx'),{pathname:c.route,'react-router-dom':{...require('react-router-dom'),useNavigate:()=>value=>{destination=value},useSearchParams:()=>[new URLSearchParams(query(c))]},'@/components/auth/EmailLoginForm':{EmailLoginForm:Fake},'@/components/icons':{IconUser:()=>null}});
  require('react-dom/server').renderToStaticMarkup(React.createElement(mod.AuthPage)); assert.equal(typeof success,'function'); success();
  rows.push({...c,destination,pass:destination===c.expected});
 }
 return rows;
}
const rows=unit();
const failures=rows.filter(row=>!row.pass);
const receipt={phase,mode:'unit',scope:'actual AuthPage through React SSR; only EmailLoginForm success is FAKE; no OTP/API/browser',rows,total:rows.length,failed:failures.length};
if(evidence){fs.mkdirSync(evidence,{recursive:true});fs.writeFileSync(path.join(evidence,phase+'-unit.json'),JSON.stringify(receipt,null,2));}
console.log(JSON.stringify({phase,mode:'unit',total:receipt.total,failed:failures.length,failures},null,2));
assert.ok(rows.length>0);assert.equal(failures.length,0,'unsafe destination or local return regression');
