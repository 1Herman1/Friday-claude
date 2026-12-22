import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { build } from 'esbuild'
import postcss from 'postcss'

const compiled = (await build({ entryPoints: [new URL('../src/lib/button-glow.ts', import.meta.url).pathname], bundle: true, write: false, format: 'cjs' })).outputFiles[0].text
const css = postcss.parse(readFileSync(new URL('../src/button-glow.css', import.meta.url), 'utf8'))

// FAKE DOM/scheduler boundary only. The production controller is compiled unchanged.
// This does not certify browser matching, compositing or visual smoothness.
function fixture({ kit = true, reduced = false, fine = true, kind = 'button' } = {}) {
  const events = new Map(), frames = new Map(), timers = new Map(), media = []
  let serial = 0, mutation, observed
  class Element {
    constructor() { this.attrs = new Map(); this.style = new Map(); this.style.setProperty = this.style.set; this.style.removeProperty = this.style.delete; this.isConnected = true; this.blocked = false; this.disabled = false; this.rect = { left: 10, top: 10, right: 210, bottom: 54, width: 200, height: 44 } }
    matches(selector) {
      if (selector === '.ps-button') return kit
      if (selector.includes(':disabled')) return this.disabled || this.attrs.get('aria-disabled') === 'true' || this.attrs.get('aria-busy') === 'true'
      if (selector.includes('.bg-primary')) return this.attrs.get('aria-pressed') === 'true' && selector.includes('[aria-pressed="true"]')
      return false
    }
    closest(selector) {
      if (selector.includes('[inert]')) return this.blocked ? this : null
      if (selector === 'footer' || selector.includes('data-card-theme')) return null
      return kit || (kind === 'button' && selector.split(',').some(part => part.trim() === 'button')) || (kind === 'footer-link' && selector.includes('footer a')) ? this : null
    }
    setAttribute(k, v) { this.attrs.set(k, v) }
    removeAttribute(k) { this.attrs.delete(k) }
    getBoundingClientRect() { return this.rect }
    contains(node) { return node === this }
  }
  const addEventListener = (name, fn) => { if (!events.has(name)) events.set(name, new Set()); events.get(name).add(fn) }
  const removeEventListener = (name, fn) => events.get(name)?.delete(fn)
  const document = { hidden: false, documentElement: {}, addEventListener, removeEventListener, querySelectorAll: () => [el] }
  const window = { location: { pathname: '/catalog' }, innerHeight: 800, innerWidth: 1280, addEventListener, removeEventListener,
    matchMedia(query) { const m = { matches: query.includes('reduce') ? reduced : fine, addEventListener, removeEventListener }; media.push(m); return m },
    setTimeout(fn) { const id = ++serial; timers.set(id, fn); return id }, clearTimeout(id) { timers.delete(id) } }
  const el = new Element(), module = { exports: {} }
  vm.runInNewContext(compiled, { module, exports: module.exports, window, document, Element, Node: Element,
    MutationObserver: class { constructor(fn) { mutation = fn } observe(_, options) { observed = options } disconnect() { mutation = null } },
    requestAnimationFrame(fn) { const id = ++serial; frames.set(id, fn); return id }, cancelAnimationFrame(id) { frames.delete(id) } })
  const dispose = module.exports.initButtonGlow()
  const emit = (name, extra = {}) => { for (const fn of events.get(name) || []) fn({ target: el, pointerType: 'mouse', clientX: 35, clientY: 30, ...extra }) }
  const flush = map => { const callbacks = [...map.values()]; map.clear(); callbacks.forEach(fn => fn()) }
  return { el, document, window, media, frames, timers, events, dispose, emit, paint: () => flush(frames), settle: () => flush(timers), mutate: () => mutation?.(), get observed() { return observed } }
}

test('обычная кнопка фасовки получает координаты без ps-button и не перехватывает покупку', () => {
  const f = fixture({ kit: false }); f.emit('pointermove'); f.paint()
  assert.equal(f.el.attrs.has('data-ps-glow'), true)
  assert.equal(f.el.style.get('--ps-mx'), '25.00px')
  assert.equal(f.events.has('click'), false)
  assert.equal(f.frames.size, 0); f.dispose()
})
test('обычная текстовая ссылка подвала не получает кнопочное свечение', () => {
  const f = fixture({ kit: false, kind: 'footer-link' }); f.emit('pointermove'); f.paint()
  assert.equal(f.el.attrs.has('data-ps-glow'), false); f.dispose()
})
test('inert/hidden/aria-hidden предка наблюдаются и немедленно гасят активный слой', () => {
  const f = fixture(); f.emit('pointermove'); f.paint()
  for (const name of ['inert', 'hidden', 'aria-hidden']) assert(f.observed.attributeFilter.includes(name), name)
  f.el.blocked = true; f.mutate()
  assert.equal(f.el.attrs.has('data-ps-glow'), false)
  assert.equal(f.el.style.size, 0); f.dispose()
})
test('20 moves → один кадр; idle без цикла; уход до кадра, scroll, disabled, detach, dispose', () => {
  const f = fixture()
  for (let i = 0; i < 20; i++) f.emit('pointermove')
  assert.equal(f.frames.size, 1); f.paint(); assert.equal(f.frames.size, 0)
  f.emit('scroll'); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  assert.equal(f.el.style.get('--ps-mx'), '25.00px'); f.settle(); assert.equal(f.el.style.size, 0)
  f.emit('pointermove'); f.emit('pointerout', { relatedTarget: null }); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.emit('pointermove'); f.paint(); f.el.disabled = true; f.mutate(); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.el.disabled = false; f.emit('pointermove'); f.paint(); f.el.isConnected = false; f.mutate(); assert.equal(f.el.style.size, 0)
  f.dispose(); f.emit('pointermove'); assert.equal(f.frames.size, 0); assert.equal(f.timers.size, 0)
  assert([...f.events.values()].every(set => set.size === 0))
})
test('reduced/coarse/touch/hidden/admin/offscreen не запускают слой', () => {
  for (const options of [{ reduced: true }, { fine: false }]) { const f = fixture(options); f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), false); f.dispose() }
  const f = fixture(); f.emit('pointermove', { pointerType: 'touch' }); assert.equal(f.frames.size, 0)
  f.document.hidden = true; f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.document.hidden = false; f.window.location.pathname = '/admin'; f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), false)
  f.window.location.pathname = '/catalog'; f.el.rect.top = 900; f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), false); f.dispose()
})
test('выбранная тёмная фасовка получает светлое пятно, в том числе после смены варианта', () => {
  const f = fixture({ kit: false }); f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.get('data-ps-glow-surface'), 'ink')
  assert(f.observed.attributeFilter.includes('aria-pressed'))
  f.el.attrs.set('aria-pressed', 'true'); f.mutate(); assert.equal(f.el.attrs.get('data-ps-glow-surface'), 'light'); f.dispose()
})
test('смена reduced-motion отменяет ожидающий кадр, при возврате новый mount не получает старые координаты', () => {
  const f = fixture(); f.emit('pointermove'); assert.equal(f.frames.size, 1)
  f.media[0].matches = true; f.emit('change'); f.paint()
  assert.equal(f.el.attrs.has('data-ps-glow'), false); assert.equal(f.el.style.size, 0)
  f.media[0].matches = false; f.emit('pointermove'); f.paint(); assert.equal(f.el.attrs.has('data-ps-glow'), true)
  f.dispose(); assert.equal(f.el.style.size, 0); assert.equal(f.el.attrs.has('data-ps-glow-surface'), false)
})
test('CSS: blur больше Simba, нет сдвига/scale, позиционирование контролов сохраняется', () => {
  const rules = []; css.walkRules(rule => rules.push(rule))
  const glow = rules.find(r => r.selector.includes('::before') && r.nodes.some(n => n.prop === 'filter'))
  assert(glow.nodes.some(n => n.prop === 'filter' && parseInt(n.value.match(/\d+/)[0]) > 14))
  assert(glow.nodes.some(n => n.prop === 'pointer-events' && n.value === 'none'))
  assert(!rules.some(r => r.nodes.some(n => n.prop === 'transform')), 'glow must not reset layout transforms')
  const base = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  const positionRules = []; postcss.parse(base).walkRules(r => { if (r.nodes.some(n => n.prop === 'position' && n.value === 'relative') && r.selector.includes('data-ps-glow-surface')) positionRules.push(r) })
  assert.equal(positionRules.length, 1)
  assert(positionRules.every(r => r.parent.type === 'atrule' && r.parent.name === 'layer'), 'utility absolute/fixed must win')
  assert(!/button\s*\{[^}]*active:scale/.test(base), 'native buttons must keep a stable hitbox before pointer/focus preparation')
  assert(rules.some(r => r.selector.includes(':focus-visible') && r.nodes.some(n => n.prop === 'outline')))
})
