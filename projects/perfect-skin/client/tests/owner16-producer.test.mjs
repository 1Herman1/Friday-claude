import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { createOwner16Producer } from './owner16-producer.mjs'

test('real post handler/service/schema return flows into the real client cursor consumer', async t => {
  const producer = await createOwner16Producer()
  t.after(() => producer.close())
  const built = await build({ stdin: { contents: "export { fetchPublicPosts } from './src/lib/admin-api'", resolveDir: new URL('../', import.meta.url).pathname }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': new URL('../src', import.meta.url).pathname }, define: { 'import.meta.env': JSON.stringify({ VITE_API_MODE: 'network', VITE_API_URL: 'https://fake.invalid' }) } })
  const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))
  const previous = globalThis.fetch, receipts = []
  t.after(() => { globalThis.fetch = previous })
  globalThis.fetch = async url => {
    const reply = await producer.respond(String(url))
    receipts.push(reply)
    return new Response(reply.body, { status: reply.status, headers: { 'Content-Type': reply.contentType } })
  }
  for (const kind of ['article', 'news']) {
    for (const offset of [0, 12, 24]) {
      const data = await api.fetchPublicPosts({ kind, limit: 12, offset })
      assert.deepEqual(data, JSON.parse(receipts.at(-1).body), 'entire actual producer response, not a copied success projection')
      assert.equal(data.offset, offset)
      assert.equal(data.total, 36)
      assert.equal(data.items.length, 12)
      assert(data.items.every(row => row.kind === kind))
    }
  }
  assert.deepEqual(producer.queries.map(query => query.skip), [0, 12, 24, 0, 12, 24])
})
