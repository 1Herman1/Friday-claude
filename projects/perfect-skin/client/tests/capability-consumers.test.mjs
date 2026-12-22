import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { buildSync } from 'esbuild'

// FAKE DOM, clock and React hook lifecycle. Both complete source consumers and
// their actual capability helper are bundled unchanged; no browser is launched.
const client = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(new URL('../package.json', import.meta.url))
const React = require('react')
assert.equal(process.env.NODE_ENV, 'test')
const compile = entry => buildSync({ absWorkingDir: client, entryPoints: [entry],
  bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic',
  packages: 'external', alias: { '@': client + 'src' }, loader: { '.css': 'empty' },
  define: { 'import.meta.env': '{}' },
}).outputFiles[0].text
const glowCode = compile('src/lib/button-glow.ts')
const catalogCode = compile('src/components/catalog/CatalogEditorial.tsx')

function boundary(api = 'modern', enabled = true, overrides = {}) {
  let serial = 0, mutation, observed
  const frames = new Map(), timers = new Map(), calls = []
  function target() {
    const listeners = new Map()
    return { listeners,
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn) },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn) },
      emit(type, event) { for (const fn of [...(listeners.get(type) || [])]) fn(event) },
    }
  }
  const lists = new Map()
  function media(query) {
    if (lists.has(query)) return lists.get(query)
    const native = { matches: query === '(prefers-reduced-motion: reduce)' ? !enabled : enabled, listeners: new Set() }
    function add(fn) { assert.equal(this, native); calls.push(['add', native, fn]); native.listeners.add(fn) }
    function remove(fn) { assert.equal(this, native); calls.push(['remove', native, fn]); assert(native.listeners.delete(fn)) }
    const methods = {
      addEventListener(type, fn) { assert.equal(type, 'change'); add.call(this, fn) },
      removeEventListener(type, fn) { assert.equal(type, 'change'); remove.call(this, fn) },
      addListener: add, removeListener: remove,
    }
    const keys = api === 'modern' ? ['addEventListener', 'removeEventListener']
      : api === 'legacy' ? ['addListener', 'removeListener']
      : api === 'mixed' ? ['addEventListener', 'removeListener']
      : api === 'legacy-after-half' ? ['addEventListener', 'addListener', 'removeListener']
      : api === 'both' ? Object.keys(methods)
      : api === 'none' || api === 'missing' ? [] : [api]
    for (const key of keys) native[key] = methods[key]
    lists.set(query, native)
    return native
  }
  const window = { ...target(), location: { pathname: '/catalog' }, innerHeight: 800, innerWidth: 1280,
    setTimeout(fn, ms) { assert.equal(ms, 120); timers.set(++serial, fn); return serial },
    clearTimeout(id) { timers.delete(id) },
  }
  if (api !== 'missing') window.matchMedia = function (query) { assert.equal(this, window); return media(query) }
  class Element {
    constructor(rect = { left: 10, top: 10, right: 110, bottom: 54, width: 100, height: 44 }) {
      this.rect = rect; this.isConnected = true; this.attrs = new Map(); this.dataset = {}; this.style = new Map()
      this.style.setProperty = this.style.set; this.style.removeProperty = this.style.delete
    }
    closest(selector) { return selector.includes('[inert]') || selector.includes('data-card-theme') ? null : this }
    matches(selector) { return selector.includes(':disabled') ? false : selector.includes('.bg-primary') }
    setAttribute(k, v) { this.attrs.set(k, v) }
    removeAttribute(k) { this.attrs.delete(k); if (k === 'data-active') delete this.dataset.active }
    getBoundingClientRect() { return this.rect }
    contains(el) { return this === el }
  }
  const el = new Element()
  const document = { ...target(), hidden: false, documentElement: {}, querySelectorAll: () => [el], timeline: { currentTime: 123 } }
  const context = { window, document, Element, Node: Element,
    MutationObserver: class { constructor(fn) { mutation = fn } observe(_, options) { observed = options } disconnect() { mutation = null } },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial }, cancelAnimationFrame(id) { frames.delete(id) },
    getComputedStyle(tile) { return { transform: tile.style.get('--catalog-transform') || 'matrix(1, 0, 0, 1, 0, 0)' } },
    ...overrides,
  }
  const flush = map => { const callbacks = [...map.values()]; map.clear(); callbacks.forEach(fn => fn()) }
  const emit = () => document.emit('pointermove', { target: el, pointerType: 'mouse', clientX: 35, clientY: 30 })
  const change = (query, matches) => { const m = lists.get(query); m.matches = matches; for (const fn of [...m.listeners]) fn({ matches }) }
  const drain = () => {
    assert.equal(frames.size + timers.size, 0)
    for (const t of [window, document]) for (const set of t.listeners.values()) assert.equal(set.size, 0)
    for (const m of lists.values()) assert.equal(m.listeners.size, 0)
    const adds = calls.filter(c => c[0] === 'add'), removes = calls.filter(c => c[0] === 'remove')
    assert.equal(adds.length, removes.length)
    for (const [, native, fn] of adds) assert(removes.some(c => c[1] === native && c[2] === fn))
  }
  return { context, window, document, el, Element, lists, calls, frames, timers, emit, change, drain,
    paint: () => flush(frames), settle: () => flush(timers), mutate: () => mutation?.(), observed: () => observed }
}
function load(code, f, extraRequire = require) {
  const module = { exports: {} }
  vm.runInNewContext(code, { ...f.context, module, exports: module.exports, require: extraRequire })
  return module.exports
}
const reduced = '(prefers-reduced-motion: reduce)'
const fine = '(hover: hover) and (pointer: fine)'
const motion = '(min-width: 1024px) and (hover: hover) and (prefers-reduced-motion: no-preference)'

test('F17-04: missing matchMedia initializes actual glow, keeps focus and finite cleanup', () => {
  const f = boundary('missing')
  const dispose = load(glowCode, f).initButtonGlow()
  f.emit(); f.paint()
  assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.document.emit('focusin', { target: f.el })
  assert.equal(f.el.attrs.get('data-ps-glow-surface'), 'light')
  dispose(); f.drain(); assert.equal(f.el.attrs.size, 0)
})
for (const api of ['modern', 'legacy', 'both', 'legacy-after-half']) test(`F17-04: ${api} receiver, live capabilities, pending RAF and teardown`, () => {
  const f = boundary(api), dispose = load(glowCode, f).initButtonGlow()
  assert.equal(f.calls.filter(c => c[0] === 'add').length, 2)
  for (let i = 0; i < 20; i++) f.emit()
  assert.equal(f.frames.size, 1); f.paint()
  assert.equal(f.el.style.get('--ps-mx'), '25.00px')
  assert.equal(f.el.style.get('--ps-my'), '20.00px')
  assert.equal(f.el.attrs.has('data-ps-glow'), true)
  assert.equal(f.frames.size, 0)
  f.change(reduced, true); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.settle(); assert.equal(f.el.style.size, 0)
  f.emit(); assert.equal(f.frames.size, 0)
  f.change(reduced, false); f.emit(); assert.equal(f.frames.size, 1)
  f.change(fine, false); assert.equal(f.frames.size, 0)
  f.change(fine, true); f.emit(); f.paint()
  assert.equal(f.el.attrs.has('data-ps-glow'), true)
  dispose(); f.drain(); assert.equal(f.el.style.size, 0)
  f.emit(); f.paint(); f.settle(); f.drain()
})
for (const api of ['none', 'mixed', 'addEventListener', 'removeEventListener', 'addListener', 'removeListener']) test(`F17-04: incomplete ${api} does not subscribe or leak`, () => {
  const f = boundary(api), dispose = load(glowCode, f).initButtonGlow()
  assert.equal(f.calls.length, 0)
  f.emit(); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), true)
  f.emit(); assert.equal(f.frames.size, 1)
  dispose(); f.drain(); assert.equal(f.el.style.size, 0)
})
for (const phase of ['pending', 'active', 'fading']) test(`F17-04: legacy cleanup in ${phase} phase is finite`, () => {
  const f = boundary('legacy'), dispose = load(glowCode, f).initButtonGlow()
  f.emit(); if (phase !== 'pending') f.paint()
  if (phase === 'fading') { f.document.emit('pointerleave'); assert.equal(f.timers.size, 1) }
  dispose(); f.drain(); assert.equal(f.el.style.size + f.el.attrs.size, 0)
})

function catalog(f) {
  const refs = [], effects = [], animations = []
  const hooks = { ...React, useRef(initial) { const ref = { current: initial }; refs.push(ref); return ref }, useEffect(fn) { effects.push(fn) } }
  const { CatalogEditorial } = load(catalogCode, f, name => name === 'react' ? hooks : require(name))
  const tree = CatalogEditorial({ categories: [] })
  const slots = [0, 1].map(i => {
    const slot = new f.Element({ left: i * 105, right: i * 105 + 100, top: 0, bottom: 100, width: 100, height: 100 })
    const tile = new f.Element()
    tile.animate = (keyframes, options) => {
      const animation = { keyframes, options, startTime: null, cancelled: 0, cancel() { this.cancelled++ } }
      animations.push(animation); return animation
    }
    slot.firstElementChild = tile; return slot
  })
  const grid = { querySelectorAll: () => slots }
  refs[0].current = grid
  const cleanups = effects.map(fn => fn())
  const move = (extra = {}) => tree.props.onPointerMove({ currentTarget: grid, pointerType: 'mouse', clientX: 50, clientY: 50, ...extra })
  const clean = () => { cleanups.forEach(fn => fn()); f.drain(); slots.forEach(s => { assert.equal(s.dataset.active, undefined); assert.equal(s.firstElementChild.style.size, 0) }) }
  return { tree, slots, animations, move, clean }
}
test('F17-05: actual CatalogEditorial mouse handler is inert without matchMedia', () => {
  const f = boundary('missing'), c = catalog(f)
  assert.doesNotThrow(() => c.move())
  assert.equal(c.animations.length, 0)
  c.tree.props.onPointerLeave(); c.tree.props.onPointerCancel(); c.clean()
})
for (const api of ['modern', 'legacy', 'none', 'mixed']) test(`F17-05: ${api} positive geometry, shared timing, reset and cleanup`, () => {
  const f = boundary(api), c = catalog(f)
  c.move({ pointerType: 'touch' }); assert.equal(c.animations.length, 0)
  c.move()
  assert.equal(c.slots[0].dataset.active, 'true')
  assert.equal(c.slots[0].firstElementChild.style.get('--catalog-transform'), 'translate(0px, 0px) scale(1.05)')
  assert.equal(c.slots[1].firstElementChild.style.get('--catalog-transform'), 'translate(0px, 0px) scale(1)')
  assert.equal(c.animations.length, 2)
  for (const a of c.animations) { assert.equal(a.startTime, 123); assert.equal(a.options.duration, 280); assert.equal(a.options.easing, 'cubic-bezier(.23,1,.32,1)') }
  c.move(); assert.equal(c.animations.length, 2)
  c.move({ clientX: 105 }); assert.equal(c.slots[1].dataset.active, 'true')
  assert(c.animations.slice(0, 2).every(a => a.cancelled === 1))
  c.tree.props.onPointerLeave()
  assert(c.slots.every(s => s.dataset.active === undefined))
  assert(c.slots.every(s => s.firstElementChild.style.get('--catalog-transform') === 'translate(0px, 0px) scale(1)'))
  c.move(); f.change(motion, false); c.move()
  assert(c.slots.every(s => s.dataset.active === undefined))
  assert(c.slots.every(s => s.firstElementChild.style.size === 0))
  c.clean(); assert(c.animations.every(a => a.cancelled === 1))
})
test('F17-05: reduced capability and missing animation/timeline keep direct static branch', () => {
  for (const missing of ['capability', 'animate', 'timeline']) {
    const f = boundary('modern', missing !== 'capability'), c = catalog(f)
    if (missing === 'animate') c.slots[0].firstElementChild.animate = undefined
    if (missing === 'timeline') f.document.timeline = undefined
    c.move(); assert.equal(c.animations.length, 0)
    assert(c.slots.every(s => s.dataset.active === undefined && s.firstElementChild.style.size === 0))
    c.clean()
  }
})
