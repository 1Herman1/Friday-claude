import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { transformSync } = require('esbuild')
const src = process.env.SEARCH_SOURCE_ROOT || fileURLToPath(new URL('../src/', import.meta.url))
const source = name => fs.readFileSync(`${src}${name}`, 'utf8')

// Actual TSX + input modality + scroll-lock executed with deterministic hooks,
// JSX trees and DOM/timers. This is not a React renderer or browser simulation.
function harness({ buttonActive = false, keyboardOpen = false, explicit = true, focusImmediately = true } = {}) {
  const listeners = new Map(), timers = new Map(), allTimers = new Map()
  let next = 0, dead = false, closes = 0, clears = 0, navigations = []
  class Element {
    isConnected = true; hidden = false; visibility = 'visible'; display = 'block'; focuses = 0
    getClientRects() { return this.hidden || this.display === 'none' ? [] : [1] }
    closest() { return this.hidden ? this : null }
    focus() { this.focuses++; document.activeElement = this }
    blur() { if (document.activeElement === this) document.activeElement = document.body }
  }
  const document = { body: new Element(), documentElement: new Element(), activeElement: null }
  const button = new Element(), input = new Element()
  document.body.style = {}; document.documentElement.style = { setProperty() {} }
  document.activeElement = buttonActive || keyboardOpen ? button : document.body
  const window = {
    addEventListener(k, f, capture = false) { const key = `${k}:${capture}`; if (!listeners.has(key)) listeners.set(key, new Set()); listeners.get(key).add(f) },
    removeEventListener(k, f, capture = false) { listeners.get(`${k}:${capture}`)?.delete(f) },
  }
  function dispatch(type, data = {}) { for (const capture of [true, false]) for (const f of [...(listeners.get(`${type}:${capture}`) || [])]) f(data) }
  const base = { document, window, HTMLElement: Element, getComputedStyle: e => ({ visibility: e.visibility, display: e.display }),
    setTimeout: (f, ms) => { const id = ++next; timers.set(id, { f, ms }); allTimers.set(id, f); return id }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {} }
  const jsx = (type, props) => ({ type, props })
  const stubs = {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    'react-dom': { createPortal: tree => tree },
    'react-router-dom': { useLocation: () => ({ pathname: '/' }), useNavigate: () => path => navigations.push(path), Link: 'link' },
    '@/context/DrawerContext': { useDrawer: () => ({ close() {}, openQuiz() {} }) },
    '@/hooks/useProductSearch': { useProductSearch: () => ({ query: '', results: [], popular: [], total: 0, clear: () => clears++ }) },
    '@/hooks/useMediaQuery': { useMediaQuery: () => true },
    '@/hooks/useScrollDirection': { useScrollDirection: () => ({ hidden: false, scrolled: false }) },
    '@/lib/scene-pin': { useScenePinned: () => false },
    '@/context/AuthContext': { useAuth: () => ({}), isStaff: () => false, isApprovedPro: () => false },
    '@/context/CartContext': { useCart: () => ({ count: 0 }) },
    '@/context/FavoritesContext': { useFavorites: () => ({ count: 0 }) },
  }
  function evaluate(code, hooks = {}) {
    const ctx = { ...base, exports: {}, require: id => id === 'react' ? hooks : stubs[id] || {} }; ctx.module = ctx
    vm.runInNewContext(transformSync(code, { loader: 'tsx', jsx: 'automatic', format: 'cjs' }).code, ctx)
    return ctx.exports
  }
  stubs['@/lib/input-modality'] = evaluate(source('lib/input-modality.ts'))
  stubs['@/lib/scroll-lock'] = evaluate(source('lib/scroll-lock.ts'))
  function renderer(file, name) {
    const slots = []; let cursor = 0, effects = [], dirty = false, tree, props
    const hooks = {
      useState(value) { const i = cursor++; if (!slots[i]) slots[i] = { value }; return [slots[i].value, v => { assert.equal(dead, false, 'no state after unmount'); slots[i].value = typeof v === 'function' ? v(slots[i].value) : v; dirty = true }] },
      useRef(value) { const i = cursor++; return slots[i] ??= { current: value } },
      useEffect(effect, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((d, n) => !Object.is(d, old.deps[n]))) effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: effect() } }) },
    }
    const Component = evaluate(source(file), hooks)[name]
    return { render(p = props) { props = p; let count = 0; do { assert.ok(++count < 20); cursor = 0; effects = []; dirty = false; tree = Component(props); walk(tree, n => { if (n.type === 'input' && n.props.ref) n.props.ref.current = input }); for (const f of effects) f() } while (dirty); return tree },
      unmount() { for (const s of slots) s?.cleanup?.() }, get tree() { return tree } }
  }
  function walk(node, fn) { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) { node.forEach(n => walk(n, fn)); return } fn(node); walk(node.props?.children, fn) }
  function find(tree, pred) { let found; walk(tree, n => { if (pred(n)) found = n }); assert.ok(found, 'actual JSX node exists'); return found }
  // Bind actual Layout -> actual Header button -> actual SearchModal props.
  const HeaderType = () => {}, SearchType = () => {}
  stubs['./Header'] = { Header: HeaderType }; stubs['./SearchModal'] = { SearchModal: SearchType }
  const layout = renderer('components/layout/Layout.tsx', 'Layout')
  const header = renderer('components/layout/Header.tsx', 'Header')
  const modal = renderer('components/layout/SearchModal.tsx', 'SearchModal')
  const render = () => { const tree = layout.render({}); const props = find(tree, n => n.type === SearchType).props; modal.render(explicit ? props : { ...props, triggerRef: undefined }); return tree }
  let tree = render()
  const open = () => {
    tree = layout.render({})
    header.render(find(tree, n => n.type === HeaderType).props)
    const search = find(header.tree, n => n.type === 'button' && n.props['aria-label'] === 'Поиск')
    dispatch(keyboardOpen ? 'keydown' : 'pointerdown', { key: 'Enter' })
    search.props.onClick({ currentTarget: button, detail: keyboardOpen ? 0 : 1 })
    render()
  }
  function run(ms) { for (const [id, t] of [...timers]) if (t.ms === ms) { timers.delete(id); t.f() } }
  open(); if (focusImmediately) run(0); modal.render()
  return { button, input, document, dispatch, timers, allTimers, open, render,
    lockOther: () => stubs['@/lib/scroll-lock'].lockBodyScroll(),
    unlockOther: () => stubs['@/lib/scroll-lock'].unlockBodyScroll(),
    get closes() { return closes }, get clears() { return clears }, get navigations() { return navigations },
    escape() { dispatch('keydown', { key: 'Escape' }) },
    pointerClose(type = 'mouse') { dispatch('pointerdown', { pointerType: type }); find(modal.tree, n => n.props?.['aria-label'] === 'Закрыть поиск').props.onClick() },
    exit() { run(150); render() },
    externalClose() { const props = find(layout.tree, n => n.type === SearchType).props; closes++; props.onClose(); render() },
    unmount() { modal.unmount(); header.unmount(); layout.unmount(); dead = true },
  }
}

for (const buttonActive of [false, true]) test(`actual pointer open then Escape restores button; button-active=${buttonActive}`, () => {
  const h = harness({ buttonActive })
  assert.equal(h.document.activeElement, h.input)
  assert.equal(h.document.body.style.overflow, 'hidden')
  h.escape(); assert.equal(h.document.body.style.overflow, '')
  assert.equal(h.clears, 0, 'close delay stays 150ms')
  h.exit(); assert.equal(h.document.activeElement, h.button, 'focus returns to actual Header search button')
  assert.equal(h.clears, 1); h.unmount()
})
test('genuine keyboard entry and Escape restore the trigger', () => {
  const h = harness({ keyboardOpen: true }); h.escape(); h.exit(); assert.equal(h.document.activeElement, h.button); h.unmount()
})
for (const pointer of ['mouse', 'touch']) test(`${pointer} close blurs instead of restoring`, () => {
  const h = harness(); h.pointerClose(pointer); h.exit(); assert.equal(h.document.activeElement, h.document.body); assert.equal(h.button.focuses, 0); h.unmount()
})
for (const mode of ['disconnected', 'hidden', 'visibility', 'unknown']) test(`${mode} opener is safe`, () => {
  const h = harness({ explicit: mode !== 'unknown' })
  if (mode === 'disconnected') h.button.isConnected = false
  if (mode === 'hidden') h.button.hidden = true
  if (mode === 'visibility') h.button.visibility = 'hidden'
  h.escape(); h.exit(); assert.equal(h.button.focuses, 0); assert.equal(h.document.body.focuses, 0); h.unmount()
})
test('optional API preserves a genuine active opener for existing callers', () => {
  const h = harness({ explicit: false, keyboardOpen: true }); h.escape(); h.exit(); assert.equal(h.document.activeElement, h.button); h.unmount()
})
test('duplicate close completes once and preserves another body lock', () => {
  const h = harness(); h.lockOther(); h.escape(); h.escape(); h.exit(); assert.equal(h.clears, 1); assert.equal(h.document.body.style.overflow, 'hidden'); h.unmount(); assert.equal(h.document.body.style.overflow, 'hidden'); h.unlockOther(); assert.equal(h.document.body.style.overflow, '')
})
test('close/reopen invalidates an already dequeued close callback', () => {
  const h = harness(); h.escape(); const stale = [...h.timers].filter(([,t]) => t.ms === 150).map(([id]) => id)
  h.externalClose(); h.open(); for (const id of stale) h.allTimers.get(id)()
  assert.equal(h.clears, 0); assert.equal(h.document.body.style.overflow, 'hidden'); h.unmount()
})
test('unmount cancels focus/close callbacks including already dequeued callbacks', () => {
  const h = harness({ focusImmediately: false }); h.escape(); const stale = [...h.timers].filter(([,t]) => t.ms === 0 || t.ms === 150).map(([id]) => id); h.unmount()
  for (const id of stale) h.allTimers.get(id)()
  assert.equal(h.clears, 0); assert.equal(h.document.body.style.overflow, '')
})

test('external close/unmount while open releases only its own body lock', () => {
  const h = harness(); h.lockOther(); h.externalClose(); assert.equal(h.document.body.style.overflow, 'hidden'); h.unmount(); h.unlockOther(); assert.equal(h.document.body.style.overflow, '')
})
