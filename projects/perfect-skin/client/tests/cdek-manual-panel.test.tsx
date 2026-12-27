import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { isValidElement, type ReactNode, type ReactElement } from 'react'
import { readFileSync } from 'node:fs'
import { CdekPanel } from '../src/components/admin/orders/CdekPanel'
import type { AdminOrderDetail } from '../src/lib/admin-api'

const mocks = vi.hoisted(() => ({ submit: vi.fn(), confirm: vi.fn(), role: 'orders_manager' }))
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useState: (value: unknown) => [value, vi.fn()],
}))
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { role: mocks.role } }) }))
vi.mock('@/lib/admin-api', () => ({
  adminCdekSubmit: mocks.submit, adminGetOrder: vi.fn(), adminCdekPrint: vi.fn(), adminCdekRefresh: vi.fn(),
}))

// Component fixture only: evaluate JSX handlers without a browser or DOM.
const order = {
  id: 'order-1', number: 'PS-TEST', deliveryMethod: 'cdek_pvz', status: 'packed', paymentStatus: 'paid',
  cdek: { enabled: true, state: null, canSubmit: true, awaitingPayment: false, history: [] },
} as AdminOrderDetail

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}
function button(detail = order, label = 'Передать в СДЭК') {
  return elements(CdekPanel({ order: detail, onUpdated: vi.fn() })).find(
    (element) => element.type === 'button' && element.props.children === label
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.role = 'orders_manager'
  mocks.submit.mockResolvedValue(order)
  vi.stubGlobal('window', { confirm: mocks.confirm })
})
afterEach(() => vi.unstubAllGlobals())

it('paid action confirms actual availability and packing; cancel sends nothing', () => {
  mocks.confirm.mockReturnValue(false)
  const action = button()
  expect(action).toBeDefined()
  ;(action!.props.onClick as () => void)()
  expect(mocks.confirm).toHaveBeenCalledWith(expect.stringMatching(/наличие.*собран/))
  expect(mocks.submit).not.toHaveBeenCalled()
})

it('confirmed paid action calls the existing manual API without force', async () => {
  mocks.confirm.mockReturnValue(true)
  ;(button()!.props.onClick as () => void)()
  await Promise.resolve()
  expect(mocks.submit).toHaveBeenCalledTimes(1)
  expect(mocks.submit).toHaveBeenCalledWith(order.id)
})

it('unpaid action stays disabled and force remains super_admin only', () => {
  const unpaid = { ...order, cdek: { ...order.cdek, canSubmit: false, awaitingPayment: true } }
  expect(button(unpaid)?.props.disabled).toBe(true)
  expect(button(unpaid, 'Передать без оплаты')).toBeUndefined()
  mocks.role = 'super_admin'
  expect(button(unpaid, 'Передать без оплаты')).toBeDefined()
})

it('source wiring: order page mounts panel and API uses the manual POST route', () => {
  const page = readFileSync(new URL('../src/components/admin/pages/AdminOrderPage.tsx', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/lib/admin-api.ts', import.meta.url), 'utf8')
  expect(page).toContain('<CdekPanel')
  expect(api).toMatch(/async function adminCdekSubmit[\s\S]*?\/api\/v1\/admin\/orders\/\$\{encodeURIComponent\(id\)\}\/cdek[\s\S]*?method: 'POST'/)
})
