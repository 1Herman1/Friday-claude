import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import crypto from 'node:crypto'
const read = path => fs.readFile(new URL('../'+path,import.meta.url))
test('supplied source mark remains byte identical',async()=>{
 const source=await read('public/logo/favicon3.png')
 assert.equal(crypto.createHash('sha256').update(source).digest('hex'),'51f40b455ddbd02d99e27d3a6044a51d1cf49a3149ec73096c9d32fc0158698f')
})
test('ICO includes the exact generated 16/32/48 PNG payloads',async()=>{
 const ico=await read('public/favicon.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3)
 for(const [index,size] of [16,32,48].entries()){
  const p=6+index*16;assert.equal(ico[p],size)
  const offset=ico.readUInt32LE(p+12),length=ico.readUInt32LE(p+8)
  assert.deepEqual(ico.subarray(offset,offset+length),await read(`public/logo/favicon-${size}.png`))
 }
})
test('all browser icon and manifest references are cache-versioned',async()=>{
 const html=(await read('index.html')).toString()
 for(const line of html.split('\n').filter(line=>/rel="(?:icon|apple-touch-icon|manifest)"/.test(line)))assert.match(line,/\?v=ps14/)
 const manifest=JSON.parse((await read('public/site.webmanifest')).toString())
 for(const icon of manifest.icons)assert.match(icon.src,/\.png\?v=ps14$/)
})
test('loader contract has no artificial timer, media gate, fixed overlay, or animation',async()=>{
 const loader=(await read('src/components/layout/EntryLoader.tsx')).toString();const css=(await read('src/components/layout/entry-loader.css')).toString()
 assert.doesNotMatch(loader,/setTimeout|setInterval|onLoad|onError|decode\(|document\.images/)
 assert.doesNotMatch(css,/position:\s*(fixed|absolute)|animation|transition/)
 assert.match(loader,/role="status"/);assert.match(loader,/role="alert"/)
})
