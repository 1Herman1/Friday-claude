// Actual mounted CheckoutPage and React callbacks; declared fake DOM, auth/cart and API boundaries.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { installDOM, nodes } from './production-fake-dom.mjs'
const require = createRequire(import.meta.url)
const root = new URL('../', import.meta.url).pathname
const until = async predicate => {
  const deadline = Date.now() + 1500
  while (!predicate()) {
    assert(Date.now() < deadline, 'mounted checkout timed out')
    await new Promise(resolve => setTimeout(resolve, 2))
  }
}
const built = await build({ stdin: { contents: `
  import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
  import {MemoryRouter} from 'react-router-dom'; import {CheckoutPage} from './src/components/pages/CheckoutPage';
  export function mount(container) {const root=createRoot(container); flushSync(()=>root.render(<MemoryRouter future={{v7_startTransition: true, v7_relativeSplatPath: true}}><CheckoutPage/></MemoryRouter>));
    return {flush: flushSync, unmount(){flushSync(()=>root.unmount())}}}
`, resolveDir: root, loader: 'tsx' }, bundle: true, write: false, format: 'cjs', platform: 'node', packages: 'external',
  alias: { '@': root + 'src', '@ps/shared': root + '../shared/src' }, jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_MODE: 'network', DEV: false }) },
  plugins: [{ name: 'private-checkout-boundaries', setup(b) {
    b.onLoad({ filter: /context\/AuthContext\.tsx$/ }, () => ({ contents: 'export const useAuth=()=>globalThis.__checkoutFixture.auth', loader: 'js' }))
    b.onLoad({ filter: /context\/CartContext\.tsx$/ }, () => ({ contents: 'export const useCart=()=>globalThis.__checkoutFixture.cart', loader: 'js' }))
    b.onLoad({ filter: /lib\/cart-api\.ts$/ }, () => ({ contents: 'export const cartApi=()=>globalThis.__checkoutFixture.api', loader: 'js' }))
    b.onLoad({ filter: /lib\/api\.ts$/ }, () => ({ contents: 'export class ApiError extends Error {}; export const fetchApi=(...args)=>globalThis.__checkoutFixture.send(...args)', loader: 'js' }))
    b.onLoad({ filter: /checkout\/BonusSpendSection\.tsx$/ }, () => ({ contents: 'export const BonusSpendSection=()=>null', loader: 'js' }))
  } }],
})
const module = { exports: {} }
new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports)
const props = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))]
const checkboxes = c => nodes(c, n => n.nodeName === 'INPUT' && props(n)?.type === 'checkbox')
const submit = c => nodes(c, n => n.nodeName === 'BUTTON' && /Оформить заказ|Оформляем заказ/.test(n.textContent))[0]
async function mount(t, member) {
  const container = installDOM(); const writes = []; let refreshes = 0; let reject = false
  const recipient = { name: 'Private fixture', phone: '+79999999999', email: 'fixture@example.invalid' }
  globalThis.__checkoutFixture = {
    auth: { user: member ? recipient : null, isAuthed: member, isLoading: false },
    cart: { cart: { subtotal: 12500, items: [{ id: 'item', product: { name: 'Private product' }, variant: { volumeLabel: '30 ml' }, quantity: 1 }] },
      isLoading: false, getWriteError: () => null, refresh: async () => { refreshes++ } },
    api: { getDeliveryMethods: async () => ({ subtotal: 12500, goodsAfterDiscount: 12500, methods: [{ code: 'pickup', title: 'Private pickup', cost: 0, isFree: true, requiresAddress: false }] }) },
    send: async (path, init) => { writes.push({ path, init }); if (reject) throw Error('private failure');
      return { number: 'PS-000001', createdAt: '2026-12-24T00:00:00Z', payment: { status: 'disabled', paymentStatus: 'pending' } } },
  }
  const mounted = module.exports.mount(container)
  t.after(() => { mounted.unmount(); delete globalThis.__checkoutFixture })
  await until(() => submit(container))
  const change = (node, value) => mounted.flush(() => props(node).onChange({ target: { value, checked: value } }))
  if (!member) {
    const inputs = nodes(container, n => n.nodeName === 'INPUT')
    for (const [type, value] of [['text', recipient.name], ['tel', recipient.phone], ['email', recipient.email]]) {
      const input = inputs.find(n => props(n)?.type === type)
      assert(input, `recipient ${type}`); change(input, value)
    }
  }
  return { container, writes, change, mounted, get refreshes() { return refreshes }, fail(value) { reject = value },
    // Deliberately invoke the mounted callback even when button is disabled.
    dispatch: () => props(submit(container)).onClick() }
}
for (const member of [false, true]) {
  for (const choices of [[false, false], [true, false], [false, true]]) {
    test(`${member ? 'member' : 'guest'} direct submit rejects choices ${choices}`, async t => {
      const f = await mount(t, member)
      assert.deepEqual(checkboxes(f.container).map(n => props(n).checked), [false, false])
      choices.forEach((value, i) => f.change(checkboxes(f.container)[i], value))
      assert.equal(submit(f.container).disabled, true)
      await f.dispatch()
      await f.dispatch()
      await until(() => f.container.textContent.includes('Для оформления заказа нужны оба согласия'))
      assert.equal(f.writes.length, 0); assert.equal(f.refreshes, 0)
      assert(!f.container.textContent.includes('Начать тестовую оплату'))
    })
  }
  test(`${member ? 'member' : 'guest'} payload carries both choices; revoked consent blocks retry, remount resets`, async t => {
    const f = await mount(t, member)
    checkboxes(f.container).forEach(n => f.change(n, true))
    assert.equal(submit(f.container).disabled, false)
    f.fail(true); await f.dispatch()
    await until(() => f.container.textContent.includes('Ошибка при оформлении заказа'))
    assert.equal(f.writes.length, 1); assert.equal(f.refreshes, 0)
    assert.equal(f.writes[0].path, '/api/v1/orders')
    assert.deepEqual(JSON.parse(f.writes[0].init.body), { deliveryMethod: 'pickup', recipient: { name: 'Private fixture', phone: '+79999999999', email: 'fixture@example.invalid' }, expectedTotal: 12500, consentGiven: true, consentOffer: true })
    f.change(checkboxes(f.container)[1], false)
    await f.dispatch(); await until(() => f.container.textContent.includes('Для оформления заказа нужны оба согласия'))
    assert.equal(f.writes.length, 1)
    f.change(checkboxes(f.container)[1], true); f.fail(false)
    await f.dispatch(); await until(() => f.refreshes === 1)
    assert.equal(f.writes.length, 2)
    await until(() => !f.container.textContent.includes('Ошибка при оформлении заказа'))
    assert(!f.container.textContent.includes('Ошибка при оформлении заказа'))
    f.mounted.unmount()
    const next = module.exports.mount(f.container)
    t.after(() => next.unmount())
    await until(() => checkboxes(f.container).length === 2)
    assert.deepEqual(checkboxes(f.container).map(n => props(n).checked), [false, false])
  })
}
