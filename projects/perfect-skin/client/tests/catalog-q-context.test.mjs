import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import React from 'react'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: { contents: `export { useCatalogFacets } from './src/hooks/useCatalogFacets'; export { useCatalogList } from './src/hooks/useCatalogList'`, resolveDir: root },
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
  alias: { '@': root + 'src' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_API_MODE: 'api', VITE_API_URL: 'https://fixture.invalid' }) },
  plugins: [{ name: 'fake-session-boundary', setup(b) {
    b.onResolve({ filter: /(?:@\/context\/AuthContext|\.\.\/context\/AuthContext)$/ }, () => ({ path: 'session', namespace: 'fixture' }))
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const useAuth = () => globalThis.__catalogTestViewer' }))
  } }],
})
const compiled = { exports: {} }
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports)

// Same focused React dispatcher host as workflow15-loading.test.mjs. Run the
// real hooks/API/cache, replacing only session and transport; no DOM or browser.
function host(hook) {
  const internal = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const slots = []; let cursor = 0, effects = []
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const dispatcher = {
    useRef(value) { const i = cursor++; return slots[i] ??= { current: value } },
    useState(value) { const i = cursor++; if (!(i in slots)) slots[i] = typeof value === 'function' ? value() : value; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }] },
    useMemo(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) slots[i] = { deps, value: fn() }; return slots[i].value },
    useCallback(fn, deps) { return this.useMemo(() => fn, deps) },
    useEffect(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() } }) },
  }
  return {
    read(filters) {
      const previous = internal.ReactCurrentDispatcher.current
      cursor = 0; effects = []; internal.ReactCurrentDispatcher.current = dispatcher
      let result
      try { result = hook(filters) } finally { internal.ReactCurrentDispatcher.current = previous }
      effects.forEach(effect => effect()); return result
    },
    close() { for (const slot of slots) slot?.cleanup?.() },
  }
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
const body = count => ({ categories: [], brands: [], lines: [], needs: [], skinTypes: [], actives: [{ value: 'retinol', label: 'Ретинол', count }], price: { min: 100, max: 200 } })
function fixture(t) {
  const original = globalThis.fetch, requests = []
  globalThis.__catalogTestViewer = { viewerKey: 'guest', sessionError: null, retrySession() {} }
  globalThis.fetch = (url, options) => new Promise((resolve, reject) => requests.push({ url: new URL(url), signal: options.signal, resolve, reject }))
  const hook = host(compiled.exports.useCatalogFacets)
  t.after(() => { hook.close(); globalThis.fetch = original; delete globalThis.__catalogTestViewer })
  const settle = async (index, outcome) => {
    if (outcome === 'network') requests[index].reject(new TypeError('fixture'))
    else requests[index].resolve(new Response(JSON.stringify(outcome === 'error'
      ? { error: { code: 'OLD_FAILURE', message: 'fixture failure' } } : body(outcome)), { status: outcome === 'error' ? 500 : 200 }))
    await flush()
  }
  return { hook, requests, settle }
}

test('list and facets send the same q and repeated filters; clearing removes q', async t => {
  const { hook, requests } = fixture(t), list = host(compiled.exports.useCatalogList)
  t.after(() => list.close())
  const filters = { q: 'Глейс crème', active: ['retinol', 'detail:Пептиды'], need: ['hydration'], skin: ['dry'], category: 'face', brand: ['brand'], line: ['line'], minPrice: 0, maxPrice: 200 }
  hook.read(filters); list.read({ ...filters, limit: 24, offset: 0, sort: 'newest' }); await flush()
  for (const r of requests) {
    assert.equal(r.url.searchParams.get('q'), filters.q)
    assert.deepEqual(r.url.searchParams.getAll('active'), filters.active)
    for (const name of ['need', 'skin', 'brand', 'line']) assert.deepEqual(r.url.searchParams.getAll(name), filters[name])
    assert.equal(r.url.searchParams.get('minPrice'), '0')
  }
  hook.read({ ...filters, q: undefined }); await flush()
  assert.equal(requests.length, 3)
  assert.equal(requests[2].url.searchParams.has('q'), false)
  assert.equal(requests[0].signal.aborted, true)
})
for (const outcome of [1, 'error', 'network']) {
  test(`q change and clearing reject obsolete ${outcome} without ending current loading`, async t => {
    const { hook, requests, settle } = fixture(t)
    hook.read({ q: 'old' }); await flush()
    hook.read({ q: 'Глейс' }); await flush()
    assert.equal(requests.length, 2)
    assert.equal(requests[0].signal.aborted, true)
    await settle(0, outcome)
    const pending = hook.read({ q: 'Глейс' })
    assert.equal(pending.loading, true); assert.equal(pending.data, null); assert.equal(pending.error, null)
    await settle(1, 2)
    assert.equal(hook.read({ q: 'Глейс' }).data.actives[0].count, 2)
    hook.read({}); await flush()
    await settle(2, 4)
    const cleared = hook.read({})
    assert.equal(cleared.loading, false); assert.equal(cleared.error, null)
    assert.equal(cleared.data.actives[0].count, 4)
    assert.equal(requests[2].url.searchParams.has('q'), false)
  })
}
test('late search success cannot replace an already successful cleared response', async t => {
  const { hook, settle } = fixture(t)
  hook.read({ q: 'old' }); await flush()
  hook.read({}); await flush()
  await settle(1, 4); await settle(0, 1)
  assert.equal(hook.read({}).data.actives[0].count, 4)
})
test('viewer change discards prior viewer facets and cache even for the same q', async t => {
  const { hook, settle } = fixture(t)
  globalThis.__catalogTestViewer.viewerKey = 'professional:approved'
  hook.read({ q: 'Глейс' }); await flush(); await settle(0, 9)
  assert.equal(hook.read({ q: 'Глейс' }).data.actives[0].count, 9)
  globalThis.__catalogTestViewer.viewerKey = 'guest'
  const changed = hook.read({ q: 'Глейс' }); await flush()
  assert.equal(changed.data, null); assert.equal(changed.loading, true)
  await settle(1, 1)
  assert.equal(hook.read({ q: 'Глейс' }).data.actives[0].count, 1)
})
