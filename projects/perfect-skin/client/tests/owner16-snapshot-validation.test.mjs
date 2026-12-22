import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

const root = new URL('../', import.meta.url).pathname
const raw = await readFile(root + 'public/snapshot/catalog.json', 'utf8')
const catalog = JSON.parse(raw)
const product = catalog.products.find(row => !row.detail.isProfessional).detail
const detailPath = '/api/v1/products/' + product.slug
const originalFetch = globalThis.fetch
let serial = 0
async function client() {
  const built = await build({
    stdin: { contents: `export { fetchApi } from './src/lib/api'; // ${serial++}`, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': root + 'src' },
    define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/', VITE_API_MODE: 'snapshot', VITE_PRIVATE_PREVIEW: '1' }) },
  })
  return import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64') + '#' + serial)
}
const humanError = error => error.name === 'ApiError' && error.code === 'INVALID_SNAPSHOT'
  && error.status === 502 && /Некорректный.*каталог/.test(error.message)

const invalid = [
  ['empty object', () => ({})],
  ['null', () => null],
  ['missing products', x => { delete x.products; return x }],
  ['missing category children', x => { delete x.categoriesTree[0].children; return x }],
  ['nested category children', x => { x.categoriesTree[0].children = [{ ...x.categoriesTree[0], children: null }]; return x }],
  ['missing label group', x => { delete x.labels.brands; return x }],
  ['non-string label', x => { x.labels.needs.bad = {}; return x }],
  ['null product', x => { x.products[0] = null; return x }],
  ['missing detail', x => { delete x.products[0].detail; return x }],
  ['missing canonical product id', x => { delete x.products[0].detail.id; return x }],
  ['invalid variant id', x => { x.products[0].detail.variants[0].id = 42; return x }],
  ['invalid canonical slug', x => { x.products[0].detail.slug = null; return x }],
  ['missing variants', x => { delete x.products[0].detail.variants; return x }],
  ['invalid variant price', x => { x.products[0].detail.variants[0].retailPrice = 'free'; return x }],
  ['missing needs', x => { delete x.products[0].detail.needs; return x }],
  ['invalid skin type', x => { x.products[0].detail.skinTypes = [null]; return x }],
  ['missing categories', x => { delete x.products[0].detail.categories; return x }],
  ['invalid ingredient', x => { x.products[0].detail.ingredients = [null]; return x }],
  ['invalid details actives', x => { x.products[0].detail.details.actives = {}; return x }],
  ['missing rank', x => { delete x.products[0].meta.newestRank; return x }],
]
for (const [name, corrupt] of invalid) {
  test(`invalid snapshot ${name}: real categories rejects, explicit product retry consumes actual catalog`, async t => {
    t.after(() => { globalThis.fetch = originalFetch })
    const api = await client(), calls = []
    const broken = JSON.stringify(corrupt(structuredClone(catalog)))
    globalThis.fetch = async (url, init) => {
      calls.push({ url, signal: init?.signal })
      return new Response(calls.length === 1 ? broken : raw)
    }
    await assert.rejects(api.fetchApi('/api/v1/categories/tree'), humanError)
    assert.equal(calls.length, 1, 'no automatic replay')
    assert.deepEqual(await api.fetchApi(detailPath), product)
    assert.deepEqual(await api.fetchApi('/api/v1/categories/tree'), catalog.categoriesTree)
    assert.equal(calls.length, 2, 'recovered fulfilled cache is reused')
    assert.deepEqual(calls.map(x => x.url), ['/snapshot/catalog.json', '/snapshot/catalog.json'])
  })
}

test('real product failure evicts invalid snapshot before same-action retry', async t => {
  t.after(() => { globalThis.fetch = originalFetch })
  const api = await client(); let calls = 0
  globalThis.fetch = async () => new Response(++calls === 1 ? '{}' : raw)
  await assert.rejects(api.fetchApi(detailPath), humanError)
  assert.deepEqual(await api.fetchApi(detailPath), product)
  assert.equal(calls, 2)
})

test('actual catalog reaches categories, list, facets and detail without losing optional fields', async t => {
  t.after(() => { globalThis.fetch = originalFetch })
  const api = await client(); let calls = 0
  globalThis.fetch = async () => { calls++; return new Response(raw) }
  assert.deepEqual(await api.fetchApi('/api/v1/categories/tree'), catalog.categoriesTree)
  assert.deepEqual(await api.fetchApi(detailPath), product)
  const list = await api.fetchApi('/api/v1/products?limit=60&sort=price_asc')
  assert.ok(list.items.some(row => row.id === product.id))
  const facets = await api.fetchApi('/api/v1/products/facets?category=' + product.categories[0].slug)
  assert.ok(facets.categories.some(row => row.value === product.categories[0].slug))
  assert.equal(calls, 1)
})

test('optional flags and details may be absent; unknown fields survive validation', async t => {
  t.after(() => { globalThis.fetch = originalFetch })
  const api = await client(), value = structuredClone(catalog)
  const expected = value.products.find(row => row.detail.id === product.id).detail
  delete expected.details
  delete expected.isProfessional
  delete expected.priceHidden
  for (const variant of expected.variants) {
    delete variant.isProfessional
    delete variant.priceHidden
    variant.wholesalePrice = null
  }
  expected.extension = { retained: true }
  globalThis.fetch = async () => new Response(JSON.stringify(value))
  assert.deepEqual(await api.fetchApi(detailPath), expected)
})

test('invalid JSON rejects with a human error and permits an explicit retry', async t => {
  t.after(() => { globalThis.fetch = originalFetch })
  const api = await client(); let calls = 0
  globalThis.fetch = async () => new Response(++calls === 1 ? '<html>FAKE gateway</html>' : raw)
  await assert.rejects(api.fetchApi(detailPath), humanError)
  assert.deepEqual(await api.fetchApi(detailPath), product)
  assert.equal(calls, 2)
})

test('cancellation while decoding a snapshot preserves the reader reason and releases cache', async t => {
  t.after(() => { globalThis.fetch = originalFetch })
  const api = await client(), controller = new AbortController()
  const reason = new DOMException('FAKE reader cancelled', 'AbortError')
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    if (calls > 1) return new Response(raw)
    return { ok: true, json: async () => { controller.abort(reason); throw reason } }
  }
  await assert.rejects(api.fetchApi(detailPath, { signal: controller.signal }), error => error === reason)
  assert.deepEqual(await api.fetchApi(detailPath), product)
  assert.equal(calls, 2)
})
