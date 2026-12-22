import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: { contents: `
    export { CategoryListingSkeleton } from './src/components/loading/CategoryListingLayout'
    export { RouteLoading } from './src/components/loading/RouteLoading'
    export { CatalogPage } from './src/components/pages/CatalogPage'
    export { AuthProvider } from './src/context/AuthContext'
    export { useReadResource } from './src/hooks/useReadResource'
    export { SkinFilters } from './src/components/catalog/SkinFilters'
  `, resolveDir: root, loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
  alias: { '@': root + 'src', '@ps/shared': root + '../shared/src' },
  loader: { '.css': 'empty' }, jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ MODE: 'test', DEV: false, PROD: false, VITE_API_MODE: 'api', VITE_API_URL: '' }) },
})
const compiled = { exports: {} }
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports)
const actual = compiled.exports
const h = React.createElement
function render(Component, path, props = {}) {
  return renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(Component, props)))
}
const groups = html => [...html.matchAll(/data-skin-group="([^"]+)"/g)].map(match => match[1])

test('category module wait reserves the same three closed skin groups as the actual cold API page', () => {
  const page = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/catalog/all'] },
    h(actual.AuthProvider, null, h(Routes, null,
      h(Route, { path: '/catalog/:slug', element: h(actual.CatalogPage) })))))
  assert.deepEqual(groups(page), ['skin', 'need', 'active'])
  assert.ok(page.includes('Загрузка товаров'))
  const module = render(actual.RouteLoading, '/catalog/all?active=retinol&active=peptides')
  assert.deepEqual(groups(module), ['skin', 'need', 'active'])
  assert.ok(module.includes('Активные компоненты'))
  assert.ok(module.includes('Загрузка товаров'))
  assert.ok(!module.includes('Нет доступных значений'))
  assert.match(module, /bg-primary[^>]*>2<\/span>/)
})

test('category, search, pro and trailing slash module variants preserve selection counts', () => {
  for (const [slug, search, count] of [
    ['all', '?skin=dry&need=repair&active=retinol', 3],
    ['face', '?active=retinol&active=peptides', 3],
    ['all', '?pro=1&active=retinol&q=serum', 2],
  ]) {
    const html = render(actual.CategoryListingSkeleton, '/catalog/' + slug, { slug, search })
    assert.deepEqual(groups(html), ['skin', 'need', 'active'])
    assert.match(html, new RegExp('bg-primary[^>]*>' + count + '</span>'))
  }
  assert.deepEqual(groups(render(actual.RouteLoading, '/CATALOG/all/')), ['skin', 'need', 'active'])
})

test('product module fallback follows actual router case and trailing slash semantics', () => {
  assert.equal(render(actual.RouteLoading, '/PRODUCT/example/'), render(actual.RouteLoading, '/product/example'))
})

// AuthPage also checks literal location.pathname. Parent/§16 must reconcile that
// consumer before the fallback may normalize these URLs independently.
for (const variant of ['/pro/register/', '/PRO/REGISTER'])
  test.todo(`parent/§16: pro registration consumer and fallback for ${variant}`, () => {
    assert.equal(render(actual.RouteLoading, variant), render(actual.RouteLoading, '/pro/register'))
  })

test('actual read hook keeps withheld and obsolete producer results out of the loading consumer', async () => {
  // A focused hook host: no DOM, browser, listener, timers or invented hook output.
  const internal = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const slots = []; let cursor = 0; let effects = []
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const dispatcher = {
    useRef(value) { const i = cursor++; return slots[i] ??= { current: value } },
    useState(value) { const i = cursor++; if (!(i in slots)) slots[i] = typeof value === 'function' ? value() : value; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }] },
    useMemo(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) slots[i] = { deps, value: fn() }; return slots[i].value },
    useCallback(fn, deps) { return this.useMemo(() => fn, deps) },
    useEffect(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() } }) },
  }
  const pending = []
  const load = signal => new Promise(resolve => pending.push({ signal, resolve }))
  function read(key) {
    const previous = internal.ReactCurrentDispatcher.current
    cursor = 0; effects = []; internal.ReactCurrentDispatcher.current = dispatcher
    let result
    try { result = actual.useReadResource(key, load) } finally { internal.ReactCurrentDispatcher.current = previous }
    effects.forEach(effect => effect()); return result
  }
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
  try {
    assert.equal(read('A').loading, true); await flush()
    assert.equal(pending.length, 1)
    assert.equal(read('A').data, null)
    assert.equal(read('B').loading, true); await flush()
    assert.equal(pending[0].signal.aborted, true)
    pending[0].resolve({ items: ['obsolete'] }); await flush()
    const held = read('B'); assert.equal(held.loading, true); assert.equal(held.data, null)
    const consumer = state => render(actual.SkinFilters, '/catalog/all', {
      facets: state.data, loading: state.loading, error: state.error, retry: state.retry,
      filters: {}, onChange() {},
    })
    assert.ok(consumer(held).includes('Загрузка: Активные компоненты'))
    assert.ok(!consumer(held).includes('obsolete'))
    const producer = { skinTypes: [], needs: [], actives: [{ value: 'retinol', label: 'actual-result', count: 1 }] }
    pending[1].resolve(producer); await flush()
    const ready = read('B'); assert.equal(ready.loading, false); assert.equal(ready.data, producer)
    assert.equal(ready.error, null)
    assert.ok(consumer(ready).includes('actual-result'))
    assert.ok(!consumer(ready).includes('data-loading-skeleton'))
  } finally { for (const slot of slots) slot?.cleanup?.() }
})
