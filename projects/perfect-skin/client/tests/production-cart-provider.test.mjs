// Real React/AuthProvider/CartProvider and real transport, with a declared FAKE DOM/API boundary.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { installDOM } from './production-fake-dom.mjs'
const root = new URL('../', import.meta.url).pathname
const require = createRequire(import.meta.url)
const until = async predicate => {
  const deadline = Date.now() + 1500
  while (!predicate()) {
    assert(Date.now() < deadline, 'mounted provider condition timed out')
    await new Promise(resolve => setTimeout(resolve, 2))
  }
}
async function mount(t, respond) {
  const container = installDOM()
  const built = await build({ stdin: { contents: `
    import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
    import {AuthProvider} from './src/context/AuthContext'; import {CartProvider,useCart} from './src/context/CartContext';
    export function mount(container) { let current; function Probe(){current=useCart();return <output>{current.count}</output>}
      const root=createRoot(container); flushSync(()=>root.render(<AuthProvider><CartProvider requestTimeoutMs={50}><Probe/></CartProvider></AuthProvider>));
      return {get current(){return current}, unmount(){flushSync(()=>root.unmount())}} }
  `, resolveDir: root, loader: 'tsx' }, bundle: true, write: false, format: 'cjs', platform: 'node', packages: 'external',
    alias: { '@': root + 'src', '@ps/shared': root + '../shared/src' }, jsx: 'automatic',
    define: { 'import.meta.env': JSON.stringify({ VITE_API_MODE: 'network', VITE_API_URL: 'https://fake.invalid', DEV: false }) },
  })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports)
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    assert.equal(new URL(url).origin, 'https://fake.invalid')
    if (new URL(url).pathname === '/api/v1/auth/me') return Response.json({ error: { code: 'UNAUTHORIZED', message: 'FAKE guest' } }, { status: 401 })
    return respond(new URL(url).pathname, init)
  }
  const mounted = module.exports.mount(container)
  t.after(() => { mounted.unmount(); globalThis.fetch = original })
  await until(() => mounted.current?.cart && !mounted.current.isLoading)
  return mounted
}
const empty = () => ({ id: null, items: [], itemsCount: 0, subtotal: 0, warnings: [] })
const filled = () => ({ id: 'FAKE-cart', items: [{ id: 'FAKE-item', productId: 'FAKE-product', variantId: 'FAKE-variant', quantity: 1 }], itemsCount: 1, subtotal: 12500, warnings: [] })

test('current production guest cart reads, adds and removes through actual mounted providers without owner headers', async t => {
  let cart = empty(); const writes = []
  const mounted = await mount(t, (path, init) => {
    if (init.method) {
      writes.push({ path, method: init.method, headers: init.headers, body: init.body })
      cart = init.method === 'POST' ? filled() : empty()
    }
    return Response.json(cart)
  })
  await mounted.current.addItem('FAKE-variant', 1)
  await until(() => mounted.current.count === 1)
  await mounted.current.removeItem('FAKE-item')
  await until(() => mounted.current.count === 0)
  assert.deepEqual(writes.map(r => [r.path, r.method]), [['/api/v1/cart/items', 'POST'], ['/api/v1/cart/items/FAKE-item', 'DELETE']])
  assert(writes.every(r => r.headers['X-PS-Expected-Owner'] === undefined))
  assert.equal(writes[1].headers['Content-Type'], undefined)
})

test('unconfirmed legacy write retains visible cart and prevents replay after refresh', async t => {
  let writes = 0
  const mounted = await mount(t, (_path, init) => {
    if (init.method) { writes++; return Response.json({ error: { code: 'FAKE_GATEWAY', message: 'FAKE unavailable' } }, { status: 503 }) }
    return Response.json(filled())
  })
  await assert.rejects(mounted.current.removeItem('FAKE-item'), e => e.code === 'CART_WRITE_UNCONFIRMED')
  await until(() => mounted.current.writeError)
  assert.equal(mounted.current.count, 1)
  await mounted.current.refresh()
  await assert.rejects(mounted.current.removeItem('FAKE-item'), e => e.code === 'CART_WRITE_UNCONFIRMED')
  assert.equal(writes, 1)
})

test('advertised owner protocol still rejects a missing owner token in the actual context', async t => {
  let writes = 0
  const mounted = await mount(t, (_path, init) => {
    if (init.method) { writes++; assert.equal(init.headers['X-PS-Expected-Owner'], 'g.none'); return Response.json(filled()) }
    return Response.json(empty(), { headers: { 'X-PS-Owner-Context': 'g.none' } })
  })
  await assert.rejects(mounted.current.addItem('FAKE-variant', 1), e => e.code === 'CART_SESSION_CHANGED')
  await until(() => mounted.current.writeError)
  assert.equal(mounted.current.count, 0)
  assert.equal(writes, 1)
})
