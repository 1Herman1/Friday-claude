import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { transformSync } = require('esbuild')
const src = fileURLToPath(new URL('../src/', import.meta.url))
const source = fs.readFileSync(process.env.DIALOG_SOURCE || `${src}hooks/useDialog.ts`, 'utf8')

// A deterministic hook/effect evaluator, not a React renderer or a paint simulator.
// State updates are queued until commit; effects see the render's captured values.
function harness(initial = false) {
  let cursor = 0, pending = [], dirty = false, output, open = initial, dead = false
  let next = 0, locks = 0, focus = 0, closes = 0
  const slots = [], rafs = new Map(), allRafs = new Map(), timers = new Map(), listeners = new Map()
  class Element {
    isConnected = true; parentElement = null; tabIndex = 0
    closest() { return null } matches() { return false } getClientRects() { return [1] }
    getBoundingClientRect() { return { width: 10, height: 10, top: 0, bottom: 10, left: 0, right: 10 } }
    focus() { focus++; document.activeElement = this }
    contains(e) { return e === this } querySelectorAll() { return [] }
  }
  const opener = new Element(), dialog = new Element(), target = new Element()
  const document = { activeElement: opener, addEventListener: (k, f) => listeners.set(k, f), removeEventListener: (k, f) => { if (listeners.get(k) === f) listeners.delete(k) } }
  const react = {
    useState(value) {
      const i = cursor++; if (!slots[i]) slots[i] = { value, updates: [] }
      return [slots[i].value, v => { if (dead) throw Error('state update after unmount'); slots[i].updates.push(v); dirty = true }]
    },
    useRef(value) { const i = cursor++; return slots[i] ??= { current: value } },
    useEffect(effect, deps) {
      const i = cursor++, old = slots[i]
      if (!old || deps.some((d, n) => !Object.is(d, old.deps[n]))) {
        pending.push(() => { old?.cleanup?.(); slots[i] = { deps, effect, cleanup: effect() } })
      }
    },
  }
  const context = { exports: {}, require: id => id === 'react' ? react : { lockBodyScroll: () => locks++, unlockBodyScroll: () => locks-- }, document, HTMLElement: Element,
    window: { innerWidth: 1000, innerHeight: 1000 }, Node: {}, getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    requestAnimationFrame: f => { const id = ++next; rafs.set(id, f); allRafs.set(id, f); return id }, cancelAnimationFrame: id => rafs.delete(id),
    setTimeout: (f, ms) => { const id = ++next; timers.set(id, { f, ms }); return id }, clearTimeout: id => timers.delete(id) }
  context.module = context
  vm.runInNewContext(transformSync(source, { loader: 'ts', format: 'cjs' }).code, context)
  const initialFocus = { current: target }, returnFocus = { current: [opener] }, close = () => { closes++ }
  function commit(value = open) {
    open = value
    for (const s of slots) if (s?.updates) { for (const v of s.updates) s.value = typeof v === 'function' ? v(s.value) : v; s.updates = [] }
    dirty = false; cursor = 0; pending = []
    output = context.exports.useDialog(open, close, initialFocus, returnFocus)
    output.dialogRef.current = output.mounted ? dialog : null
    for (const effect of pending) effect()
    return output
  }
  function flush() { let n = 0; while (dirty) { assert.ok(++n < 20); commit() } return output }
  const api = { commit, flush, get state() { return output }, get frames() { return rafs.size }, get locks() { return locks }, get focus() { return focus }, get closes() { return closes }, opener, target, dialog, document, listeners,
    frame() { const queued = [...rafs]; rafs.clear(); for (const [, f] of queued) f(); },
    queued() { return [...rafs.keys()] }, force(ids) { for (const id of ids) allRafs.get(id)() },
    exit() { for (const [id, { f, ms }] of [...timers]) { assert.equal(ms, 200); timers.delete(id); f() } flush() },
    strictReplay() { for (const s of slots) if (s?.effect) { s.cleanup?.(); s.cleanup = s.effect() } },
    unmount() { for (const s of slots) s?.cleanup?.(); dead = true },
  }
  commit(); flush(); return api
}

for (const initial of [false, true]) {
  test(`hidden committed boundary and two frames, initial open=${initial}`, () => {
    const h = harness(initial)
    if (!initial) {
      h.commit(true)
      assert.equal(h.state.mounted, false)
      // Even if a frame runs before React commits setMounted, entry must not advance.
      assert.equal(h.frames, 0, 'entry must wait for mounted commit')
      h.frame(); h.flush()
    }
    assert.equal(h.state.mounted, true); assert.equal(h.state.shown, false)
    assert.equal(h.locks, 1)
    h.frame(); h.flush(); assert.equal(h.state.shown, false, 'first post-commit frame stays hidden')
    h.frame(); h.flush(); assert.equal(h.state.shown, true)
    h.unmount(); assert.equal(h.locks, 0)
  })
}
for (const phase of [0, 1]) {
  test(`cancel frame phase ${phase}, stale callback cannot enter later generation`, () => {
    const h = harness(true)
    if (phase) { h.frame(); h.flush() }
    const stale = h.queued(); assert.equal(stale.length, 1)
    h.commit(false); h.flush(); assert.equal(h.frames, 0)
    h.commit(true); h.flush()
    h.force(stale); h.flush()
    assert.equal(h.state.shown, false)
    assert.equal(h.frames, 1, 'stale outer callback must not queue nested work')
    h.frame(); h.flush(); assert.equal(h.state.shown, false)
    h.frame(); h.flush(); assert.equal(h.state.shown, true)
    h.unmount(); h.force(stale)
  })
  test(`unmount cancels phase ${phase} and invalidates already dequeued callbacks`, () => {
    const h = harness(true); if (phase) h.frame()
    const stale = h.queued(); h.unmount(); assert.equal(h.frames, 0); h.force(stale); assert.equal(h.frames, 0); assert.equal(h.locks, 0)
  })
}
test('StrictMode cleanup/replay invalidates previous generation', () => {
  const h = harness(true), stale = h.queued()
  h.strictReplay(); h.force(stale); assert.equal(h.frames, 1); assert.equal(h.locks, 1)
  h.frame(); h.flush(); assert.equal(h.state.shown, false)
  h.frame(); h.flush(); assert.equal(h.state.shown, true); h.unmount()
})
test('reopen during exit cancels 200ms timer and restarts hidden protocol', () => {
  const h = harness(true); h.frame(); h.frame(); h.flush()
  h.commit(false); h.flush(); assert.equal(h.state.shown, false); assert.equal(h.state.mounted, true)
  h.commit(true); h.flush(); h.exit(); assert.equal(h.state.mounted, true)
  h.frame(); h.flush(); assert.equal(h.state.shown, false)
  h.frame(); h.flush(); assert.equal(h.state.shown, true)
  h.commit(false); h.flush(); h.exit(); assert.equal(h.state.mounted, false); assert.equal(h.locks, 0)
  assert.equal(h.document.activeElement, h.opener); h.unmount()
})
test('focus, Escape and body lock survive entry; unchanged 200ms exit', () => {
  const h = harness(true); assert.equal(h.document.activeElement, h.target)
  let prevented = 0, stopped = 0
  h.listeners.get('keydown')({ key: 'Escape', preventDefault() { prevented++ }, stopImmediatePropagation() { stopped++ } })
  assert.equal(h.closes, 1); assert.equal(prevented, 1); assert.equal(stopped, 1)
  const event = { key: 'Tab', preventDefault() {} }; h.listeners.get('keydown')(event)
  assert.equal(h.document.activeElement, h.target)
  h.commit(false); h.flush(); assert.equal(h.locks, 1); h.exit(); assert.equal(h.locks, 0); h.unmount()
})

// Evaluate the actual TSX consumer; JSX is a plain data tree at this unit boundary.
test('actual SideDrawer binds mounted/shown to enter/exit and reduced-motion classes', () => {
  let state
  const jsx = (type, props) => ({ type, props })
  const code = transformSync(fs.readFileSync(`${src}components/cart/SideDrawer.tsx`, 'utf8'), { loader: 'tsx', jsx: 'automatic', format: 'cjs' }).code
  const ctx = { exports: {}, document: { body: {} }, require: id => {
    if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx }
    if (id === 'react') return { useId: () => 'title', useRef: () => ({ current: null }) }
    if (id === 'react-dom') return { createPortal: tree => tree }
    if (id.includes('useDialog')) return { useDialog: () => state }
    if (id.includes('DrawerContext')) return { useDrawer: () => ({}) }
    return {}
  } }
  ctx.module = ctx
  vm.runInNewContext(code, ctx)
  const render = () => ctx.exports.default({ open: true, onClose() {}, title: 'Избранное' })
  state = { mounted: false, shown: false }; assert.equal(render(), null)
  for (const shown of [false, true]) {
    state = { mounted: true, shown, dialogRef: {} }
    const tree = render(), dialog = tree.props.children.find(n => n.props?.role === 'dialog')
    assert.match(dialog.props.className, shown ? /translate-x-0 opacity-100 duration-300/ : /translate-x-full opacity-0 duration-200 pointer-events-none/)
    assert.match(dialog.props.className, /motion-reduce:translate-x-0 motion-reduce:transition-opacity/)
  }
})
