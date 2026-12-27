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
async function mount(t, member, confirmationEmail, payment = 'test_available') {
  const container = installDOM(); const writes = []; let refreshes = 0; let reject = false
  const recipient = { name: 'Private fixture', phone: '+79999999999', email: 'fixture@example.invalid' }
  globalThis.__checkoutFixture = {
    auth: { user: member ? recipient : null, isAuthed: member, isLoading: false },
    cart: { cart: { subtotal: 12500, items: [{ id: 'item', product: { name: 'Private product' }, variant: { volumeLabel: '30 ml' }, quantity: 1 }] },
      isLoading: false, getWriteError: () => null, refresh: async () => { refreshes++ } },
    api: { getDeliveryMethods: async () => ({ subtotal: 12500, goodsAfterDiscount: 12500, methods: [{ code: 'pickup', title: 'Private pickup', cost: 0, isFree: true, requiresAddress: false }] }) },
    send: async (path, init) => { writes.push({ path, init }); if (reject) throw Error('private failure');
      return { number: 'PS-000001', createdAt: '2026-12-24T00:00:00Z', confirmationEmail, payment: { status: payment, paymentStatus: 'pending' } } },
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

const notices = [
  ['disabled', 'Подтверждение по email отключено'],
  ['unavailable', 'Email получателя не указан'],
  ['failed', 'Не удалось отправить подтверждение'],
  ['preview', 'Только предпросмотр письма'],
  ['smtp_accepted', 'Почтовый сервер принял письмо'],
  [undefined, 'Статус отправки письма неизвестен'],
  ['delivered', 'Статус отправки письма неизвестен'],
  ['__proto__', 'Статус отправки письма неизвестен'],
]
for (const member of [false, true]) {
  for (const [state, expected] of notices) {
    test(`${member ? 'member' : 'guest'} actual checkout notice ${state} is truthful and preserves payment CTA`, async t => {
      const f = await mount(t, member, state)
      checkboxes(f.container).forEach(n => f.change(n, true))
      await f.dispatch(); await until(() => f.container.textContent.includes('Заказ принят'))
      const text = f.container.textContent
      assert(text.includes(expected), text)
      assert(text.includes('Заказ уже создан'), text)
      assert(!text.includes('Мы напишем вам на почту о статусе заказа'))
      assert(!text.includes('Письмо доставлено')); assert(!text.includes('Оплата подтверждена'))
      assert(text.includes('Начать тестовую оплату')); assert(text.includes('без реальных денег'))
      assert.equal(f.writes.length, 1); assert.equal(f.refreshes, 1)
      assert.equal(submit(f.container), undefined)
      assert(!nodes(f.container, n => n.nodeName === 'BUTTON').some(n => /повторить заказ|отправить снова/i.test(n.textContent)))
      if (state === 'smtp_accepted') assert(text.includes('Доставка получателю не подтверждена'))
    })
  }
}
test('email failure leaves disabled payment unavailable', async t => {
  const f = await mount(t, true, 'failed', 'disabled')
  checkboxes(f.container).forEach(n => f.change(n, true)); await f.dispatch()
  await until(() => f.container.textContent.includes('Заказ принят'))
  assert(f.container.textContent.includes('Не удалось отправить подтверждение'))
  assert(f.container.textContent.includes('Тестовая оплата пока недоступна'))
  assert(!f.container.textContent.includes('Начать тестовую оплату'))
  assert.equal(f.writes.length, 1)
})
