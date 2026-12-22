// Declared FAKE DOM host. Actual React commits, main entry and entry boundary;
// actual emitted inline failure/recovery scripts. No browser or network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { build } from 'esbuild'
import ts from 'typescript'
import React from 'react'
import { flushSync } from 'react-dom'
import { installDOM, nodes } from './production-fake-dom.mjs'

const root = new URL('../', import.meta.url).pathname
const require = createRequire(import.meta.url)
const html = readFileSync(root + 'dist/index.html', 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const failure = scripts.find(s => s.includes('function failBoot'))
const recovery = scripts.find(s => s.includes('var config ='))
const config = JSON.parse(recovery.match(/var config = (\{[^;]+\});/)[1])

test('emitted SEO content suppresses pending boot, and emitted cleanup matches the tested boundary', () => {
  assert.match(html, /#root:not\(:empty\)\s*\+\s*#ps-boot:not\(\[data-failure\]\)\s*\{\s*display:\s*none\s*!important/)
  const chunks = readdirSync(root+'dist/assets').filter(n => n.endsWith('.js'))
  const cleanup = chunks.map(n => readFileSync(root+'dist/assets/'+n,'utf8')).find(code => code.includes('componentDidMount') && code.includes('ps-boot'))
  assert.ok(cleanup, 'actual emitted React boundary contains sibling cleanup')
  const ast = ts.createSourceFile('emitted.js',cleanup,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS)
  let method
  function visit(node) {
    if (ts.isMethodDeclaration(node) && node.name.getText(ast) === 'componentDidMount' && node.body.getText(ast).includes('ps-boot')) method = node
    ts.forEachChild(node,visit)
  }
  visit(ast); assert.ok(method)
  const h = host()
  const run = new Function(method.body.getText(ast).slice(1,-1))
  run(); run() // Also safe when StrictMode repeats the committed mount.
  assert.equal(h.doc.getElementById('ps-boot'),null)
})
const compiled = await build({
  entryPoints: [root + 'src/main.tsx'], bundle: true, write: false,
  format: 'cjs', platform: 'node', packages: 'external', loader: { '.css': 'empty' },
  jsx: 'automatic', plugins: [{ name: 'entry-only', setup(b) {
    // Keep actual main, React, ReactDOM and EntryBoundary. Unrelated application
    // and input effects are replaced at their import boundary, never a response.
    b.onResolve({ filter: /(?:^\.\/App|snapshot-bootstrap|button-glow-lifetime|\/press)$/ }, args => ({ path: args.path, namespace: 'entry-only' }))
    b.onLoad({ filter: /.*/, namespace: 'entry-only' }, () => ({ resolveDir: root, contents: `import React from 'react'; export default function App(){return React.createElement('main',null,'FAKE mounted application')}; export const initPress=()=>{}; export const ButtonGlowLifetime=()=>null` }))
  } }],
})

function host(slot = 0) {
  const container = installDOM(), doc = container.ownerDocument
  container.setAttribute('id', 'root')
  const proto = Object.getPrototypeOf(container)
  proto.hasAttribute = function(k) { return this.getAttribute(k) !== null }
  proto.remove = function() { this.parentNode?.removeChild(this) }
  Object.defineProperty(proto, 'dataset', { configurable: true, get() {
    return new Proxy({}, { set: (_target, key, value) => {
      this.setAttribute('data-' + key.replace(/[A-Z]/g, c => '-'+c.toLowerCase()), value); return true
    } })
  } })
  doc.getElementById = id => nodes(doc.documentElement, n => n.getAttribute('id') === id)[0] ?? null
  // Construct declared host nodes with actual emitted boot attributes.
  const boot = doc.createElement('div'), label = doc.createElement('span'), button = doc.createElement('button')
  for (const [, k, v] of html.match(/<div id="ps-boot"[^>]*>/)[0].matchAll(/([\w-]+)="([^"]*)"/g)) boot.setAttribute(k, v)
  label.setAttribute('id','ps-boot-label'); button.setAttribute('id','ps-boot-retry'); button.hidden = true
  boot.appendChild(label); boot.appendChild(button)
  // Genuine template topology is the assertion, not a hardcoded repaired tree.
  if (html.includes('<div id="root"></div>')) doc.body.appendChild(boot)
  else container.appendChild(boot)
  const listeners = new Map(), timers = new Map()
  const win = globalThis.window
  win.addEventListener = (name, fn, options) => { const items = listeners.get(name) ?? []; items.push({fn, once:options?.once}); listeners.set(name, items) }
  win.dispatchEvent = e => { const items = listeners.get(e.type) ?? []; listeners.set(e.type, items.filter(i => !i.once)); items.forEach(i => i.fn(e)) }
  doc.querySelector = selector => nodes(doc.documentElement, n => selector === '[role="alert"]' && n.getAttribute('role') === 'alert')[0] ?? null
  boot.querySelector = selector => selector === 'button' ? button : nodes(boot, n => n.hasAttribute('data-recovery-exhausted'))[0] ?? null
  const location = { href: 'https://fake.invalid/catalog?x=1' + (slot ? '&ps-recover='+config.version+'.'+slot : '') + '#keep', assign(url) { this.assigned = url } }
  const context = { window: win, document: doc, location, URL, Event, HTMLScriptElement: class {},
    setTimeout(fn, ms) { timers.set(1, {fn, ms}); return 1 }, clearTimeout(id) { timers.delete(id) } }
  vm.runInNewContext(failure, context); vm.runInNewContext(recovery, context)
  return { container, doc, boot, label, button, win, timers, location, context }
}

test('emitted loader is a sibling, pending until a real main React commit removes it', async () => {
  const h = host()
  assert.equal(h.boot.parentNode, h.doc.body)
  assert.equal(h.boot.getAttribute('role'), 'status')
  assert.equal(h.timers.get(1).ms, 18000)
  const module = { exports: {} }
  new Function('require','module','exports',compiled.outputFiles[0].text)(require,module,module.exports)
  assert.equal(h.timers.size, 0, 'main entry started cancels module deadline')
  await new Promise(resolve => setImmediate(resolve))
  flushSync(() => {})
  assert.ok(h.container.textContent.includes('FAKE mounted application'))
  assert.equal(h.doc.getElementById('ps-boot'), null, 'committed boundary removes sibling loader')
  h.win.dispatchEvent({type:'unhandledrejection'})
  assert.ok(h.container.textContent.includes('FAKE mounted application'), 'late faults stay local')
})

test('all original early faults retain the visible failure, retry and late-entry guard', () => {
  for (const kind of ['module-resource', 'module-runtime', 'unhandled-rejection', 'module-timeout']) {
    const h = host()
    if (kind === 'module-timeout') h.timers.get(1).fn()
    else if (kind === 'unhandled-rejection') h.win.dispatchEvent({type:'unhandledrejection'})
    else h.win.dispatchEvent({type:'error', target: kind === 'module-runtime' ? h.win : Object.assign(new h.context.HTMLScriptElement(), {type:'module'})})
    assert.equal(h.boot.getAttribute('data-failure'), kind)
    assert.equal(h.boot.getAttribute('role'), 'alert')
    assert.equal(h.button.hidden, false)
    assert.ok(h.label.textContent.includes('Не удалось'))
    const module = { exports: {} }
    new Function('require','module','exports',compiled.outputFiles[0].text)(require,module,module.exports)
    assert.equal(h.container.textContent.includes('FAKE mounted application'), false)
    h.button.listeners.get('click')()
    assert.equal(new URL(h.location.assigned).searchParams.get('ps-recover'), config.version+'.1')
  }
})

test('emitted three entry retries preserve URL and stop at exhaustion', () => {
  assert.equal(config.entries.length, 4)
  for (let slot = 0; slot < 4; slot++) {
    const h = host(slot)
    h.timers.get(1).fn()
    const script = h.doc.body.lastChild
    assert.equal(script.src, config.entries[slot])
    h.button.listeners.get('click')()
    if (slot < 3) {
      const next = new URL(h.location.assigned)
      assert.equal(next.searchParams.get('ps-recover'), config.version+'.'+(slot+1))
      assert.equal(next.searchParams.get('x'),'1'); assert.equal(next.hash,'#keep')
    } else {
      assert.equal(h.location.assigned, undefined)
      assert.equal(h.button.disabled, true)
      assert.ok(h.boot.textContent.includes('Повторная загрузка не помогла'))
    }
  }
})
