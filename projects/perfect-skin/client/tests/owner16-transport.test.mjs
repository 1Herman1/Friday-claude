import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

const root = new URL('../', import.meta.url).pathname
const raw = await readFile(new URL('../public/snapshot/catalog.json', import.meta.url), 'utf8')
const catalog = JSON.parse(raw)
const product = catalog.products.find(row => !row.detail.isProfessional).detail
let serial = 0
async function client(mode = 'network') {
  const result = await build({
    stdin: {
      contents: `export * from './src/lib/api'; export { cartApi } from './src/lib/cart-api'; export { fetchPublicPosts, deleteAdminPost } from './src/lib/admin-api'; export { readRequest } from './src/hooks/read-request'; // instance ${serial++}`,
      resolveDir: root, loader: 'ts',
    },
    bundle: true, write: false, format: 'esm', platform: 'node',
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://fake.invalid', VITE_API_MODE: mode, BASE_URL: '/', DEV: false, VITE_PRIVATE_PREVIEW: '1' }) },
    alias: { '@': root + 'src' },
  })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64') + '#instance-' + serial)
}
const failure = (status = 503) => new Response(JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'Сервер временно недоступен. Повторите попытку.' } }), { status })
const restore = globalThis.fetch
const tick = () => new Promise(resolve => setImmediate(resolve))

test('HTTP 200 invalid JSON rejects through the real posts caller, without a success callback', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client()
  globalThis.fetch = async () => new Response('<html>proxy page</html>', { status: 200 })
  let success = false
  await assert.rejects(api.fetchPublicPosts({ kind: 'article', limit: 12, offset: 12 }).then(value => { success = true; return value }), error => error.code === 'PARSE_ERROR' && error.status === 200)
  assert.equal(success, false)
})

test('an aborted response body cannot resolve as successful data', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client(), controller = new AbortController()
  const reason = new DOMException('Загрузка отменена', 'AbortError')
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => { controller.abort(reason); throw reason } })
  await assert.rejects(api.fetchPublicPosts({ kind: 'news' }, controller.signal), error => error === reason)
})

test('an aborted fetch keeps cancellation identity', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client(), controller = new AbortController()
  const reason = new DOMException('Загрузка отменена', 'AbortError')
  globalThis.fetch = async () => { controller.abort(reason); throw reason }
  await assert.rejects(api.fetchPublicPosts({}, controller.signal), error => error === reason)
})

test('gateway HTML and malformed error envelopes produce human-readable errors', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client()
  for (const body of ['<html>Unavailable</html>', JSON.stringify({ error: { code: {}, message: { debug: 'private' } } })]) {
    globalThis.fetch = async () => new Response(body, { status: 503 })
    await assert.rejects(api.fetchPublicPosts(), error => error.status === 503 && typeof error.message === 'string' && !error.message.includes('[object Object]') && typeof error.code === 'string')
  }
})

test('explicit no-content DELETE remains compatible', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client(), calls = []
  globalThis.fetch = async (url, init) => { calls.push([url, init.method]); return new Response(null, { status: 204 }) }
  await api.deleteAdminPost('FAKE-post')
  assert.deepEqual(calls, [['https://fake.invalid/api/v1/admin/posts/FAKE-post', 'DELETE']])
})

for (const fault of ['network', '503', 'timeout']) {
  test(`real posts caller retries the same failed cursor after ${fault}, once per action`, async t => {
    t.after(() => { globalThis.fetch = restore })
    const api = await client(), calls = [], controllers = []
    let recover = false
    const feed = { items: [], total: 12, offset: 12, limit: 12 }
    globalThis.fetch = async (url, init) => {
      calls.push(url); controllers.push(init.signal)
      if (recover) return new Response(JSON.stringify(feed))
      if (fault === 'network') throw new TypeError('FAKE offline')
      if (fault === '503') return failure()
      return new Promise(() => {})
    }
    const load = signal => api.fetchPublicPosts({ kind: 'article', limit: 12, offset: 12 }, signal)
    await assert.rejects(api.readRequest(load, new AbortController(), 15), /соединения|недоступен|ожидания/)
    assert.equal(calls.length, 1, 'no hidden automatic retry')
    if (fault === 'timeout') assert.equal(controllers[0].aborted, true)
    recover = true
    assert.deepEqual(await api.readRequest(load, new AbortController(), 1000), feed)
    assert.deepEqual(calls, Array(2).fill('https://fake.invalid/api/v1/posts?kind=article&limit=12&offset=12'))
  })
}

test('failed mutations are never automatically replayed', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client(); let calls = 0
  globalThis.fetch = async () => { calls++; return failure() }
  await assert.rejects(api.deleteAdminPost('FAKE-post'), error => error.status === 503)
  await tick()
  assert.equal(calls, 1)
})

test('snapshot timeout releases the pending producer, and retry consumes the actual resolver result', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client('snapshot'), calls = []
  let recover = false, finishOld
  globalThis.fetch = (url, init) => {
    calls.push({ url, signal: init?.signal })
    if (recover) return Promise.resolve(new Response(raw))
    return new Promise(resolve => { finishOld = resolve }) // FAKE boundary ignores abort
  }
  const load = signal => api.fetchApi('/api/v1/products/' + product.slug, { signal })
  await assert.rejects(api.readRequest(load, new AbortController(), 15), /Время ожидания/)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal?.aborted, true, 'the real catalog transport must be cancelled')
  recover = true
  const result = await api.readRequest(load, new AbortController(), 1000)
  assert.deepEqual(result, product, 'resolver output reaches the exact public detail caller')
  assert.equal(calls.length, 2, 'retry starts a new producer request')
  finishOld(new Response(JSON.stringify({ ...catalog, products: [] })))
  await tick()
  assert.deepEqual(await api.fetchApi('/api/v1/products/' + product.slug), product, 'late cancelled producer cannot poison the replacement cache')
  assert.equal(calls.length, 2)
})

test('snapshot readers share transport while independent cancellation preserves the remaining reader', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client('snapshot'), calls = []
  let finish
  globalThis.fetch = (url, init) => { calls.push(init); return new Promise(resolve => { finish = resolve }) }
  const first = new AbortController(), second = new AbortController()
  const a = api.fetchApi('/api/v1/products/' + product.slug, { signal: first.signal })
  const b = api.fetchApi('/api/v1/products/' + product.slug, { signal: second.signal })
  await tick()
  assert.equal(calls.length, 1)
  const rejected = assert.rejects(Promise.race([a, new Promise((_, reject) => setTimeout(() => reject(new Error('Cancellation did not settle')), 100))]), { name: 'AbortError' })
  first.abort()
  await rejected
  assert.equal(calls[0].signal.aborted, false)
  finish(new Response(raw))
  assert.deepEqual(await b, product)
})

test('pre-cancelled snapshot calls never start catalog transport', async t => {
  t.after(() => { globalThis.fetch = restore })
  const api = await client('snapshot'), controller = new AbortController(); controller.abort()
  let calls = 0
  globalThis.fetch = async () => { calls++; return new Response(raw) }
  await assert.rejects(api.fetchApi('/api/v1/products/' + product.slug, { signal: controller.signal }), { name: 'AbortError' })
  assert.equal(calls, 0)
})

for (const read of ['cart', 'delivery']) {
  test(`snapshot ${read} reader releases catalog transport on cancellation`, async t => {
    t.after(() => { globalThis.fetch = restore })
    const api = await client('snapshot'), controller = new AbortController(), calls = []
    globalThis.fetch = (url, init) => { calls.push(init); return new Promise(() => {}) }
    const request = read === 'cart' ? api.cartApi().getCart(controller.signal)
      : api.cartApi().getDeliveryMethods(undefined, undefined, controller.signal)
    const rejected = assert.rejects(Promise.race([request, new Promise((_, reject) => setTimeout(() => reject(new Error('Cancellation did not settle')), 100))]), { name: 'AbortError' })
    await tick()
    controller.abort()
    await rejected
    assert.equal(calls.length, 1)
    assert.equal(calls[0].signal.aborted, true)
  })
}
