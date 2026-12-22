import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import vm from 'node:vm'
const dist=new URL('../dist/',import.meta.url)
const html=await fs.readFile(new URL('index.html',dist),'utf8')
const config=JSON.parse(html.match(/var config = (\{[^;]+\});/)[1])
const names=await fs.readdir(new URL('assets/',dist))
test('all recovery graphs contain finalized Vite output and no cross-slot JS references',async()=>{
 const original=names.filter(n=>n.endsWith('.js')&&!/-r[0-9a-f]{20}-[123]\.js$/.test(n))
 for(let slot=1;slot<config.entries.length;slot++)for(const name of original){
  const recovered=name.replace(/\.js$/,`-r${config.version}-${slot}.js`)
  const code=await fs.readFile(new URL('assets/'+recovered,dist),'utf8')
  assert.doesNotMatch(code,/__VITE_PRELOAD__/)
  for(const old of original)assert.ok(!code.includes(old),`${recovered} references original ${old}`)
  for(const other of [1,2,3].filter(n=>n!==slot))assert.ok(!code.includes(`-r${config.version}-${other}.js`))
 }
})
test('URL input is only an exact current-build slot selector; no injected paths or source',()=>{
 const script=html.match(/<script>\s*(\(function \(\) \{\s*var config =[\s\S]*?)<\/script>/)[1]
 for(const token of ['https://evil.test/a.js','javascript:alert(1)','</script><script>alert(1)</script>',`${config.version}.999`,'oldversion.1']){
  const nodes=[];const listeners={};const location={href:'https://perfect.test/about?x=1&ps-recover='+encodeURIComponent(token)+'#section',assign:u=>{location.href=u}}
  vm.runInNewContext(script,{URL,location,window:{addEventListener:(n,fn)=>listeners[n]=fn},document:{createElement:()=>({}),body:{appendChild:n=>nodes.push(n)}}})
  assert.equal(nodes[0].src,config.entries[0]);listeners['ps:retry-entry']()
  const next=new URL(location.href);assert.equal(next.origin,'https://perfect.test');assert.equal(next.pathname,'/about');assert.equal(next.searchParams.get('ps-recover'),config.version+'.1');assert.equal(next.searchParams.get('x'),'1');assert.equal(next.hash,'#section')
 }
})
