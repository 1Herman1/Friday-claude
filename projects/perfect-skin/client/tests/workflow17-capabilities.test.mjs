import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import vm from 'node:vm'
import ts from 'typescript'

const sources = await Promise.all(['browser-capabilities', 'media-policy'].map(async name => {
  const source = await fs.readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8')
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
}))
function capabilities(globals = {}) {
  return Object.assign({}, ...sources.map(source => {
    const exports = {}
    vm.runInNewContext(source, { exports, ...globals })
    return exports
  }))
}

test('undefined window and navigator preserve static content and disable optional motion', () => {
  const { mediaQuery, saveDataEnabled, dataConnection } = capabilities()
  assert.equal(mediaQuery('(prefers-reduced-motion: reduce)').matches, true)
  assert.equal(mediaQuery('(min-width: 1024px)').matches, false)
  assert.equal(saveDataEnabled(), false)
  assert.equal(dataConnection(), undefined)
})

test('undefined navigator does not crash SaveData or connection reads', () => {
  const { saveDataEnabled, dataConnection } = capabilities({ window: {} })
  assert.equal(saveDataEnabled(), false)
  assert.equal(dataConnection(), undefined)
})

test('undefined navigator does not crash the media-policy consumer', () => {
  assert.equal(capabilities().dataConnection(), undefined)
})

test('missing matchMedia never enables the actual CatalogGroupReview motion query', () => {
  const { mediaQuery } = capabilities({ window: {} })
  assert.equal(mediaQuery('(prefers-reduced-motion: no-preference)').matches, false)
  assert.equal(mediaQuery('(min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches, false)
  assert.equal(mediaQuery('(prefers-reduced-motion: reduce)').matches, true)
})

for (const api of ['modern', 'legacy', 'none', 'modern-add-only', 'modern-remove-only', 'legacy-add-only', 'legacy-remove-only', 'partial-modern-with-legacy']) {
  test(`${api}: listeners are paired, removable, and retain the native receiver`, () => {
    const calls = []
    const native = { matches: false }
    function add(type, listener) { assert.equal(this, native); calls.push(['add-modern', type, listener]) }
    function remove(type, listener) { assert.equal(this, native); calls.push(['remove-modern', type, listener]) }
    if (['modern', 'modern-add-only', 'partial-modern-with-legacy'].includes(api)) native.addEventListener = add
    if (['modern', 'modern-remove-only'].includes(api)) native.removeEventListener = remove
    if (['legacy', 'legacy-add-only', 'partial-modern-with-legacy'].includes(api)) native.addListener = function (listener) { assert.equal(this, native); calls.push(['add-legacy', 'change', listener]) }
    if (['legacy', 'legacy-remove-only', 'partial-modern-with-legacy'].includes(api)) native.removeListener = function (listener) { assert.equal(this, native); calls.push(['remove-legacy', 'change', listener]) }
    const { mediaQuery } = capabilities({ window: { matchMedia: () => native } })
    const query = mediaQuery('screen')
    const listener = () => {}
    query.addEventListener('change', listener)
    native.matches = true
    assert.equal(query.matches, true)
    query.removeEventListener('change', listener)
    const paired = ['modern', 'legacy', 'partial-modern-with-legacy'].includes(api)
    const family = api === 'modern' ? 'modern' : 'legacy'
    assert.deepEqual(calls, paired ? [[`add-${family}`, 'change', listener], [`remove-${family}`, 'change', listener]] : [])
  })
}

test('native change events reach consumers and disposal prevents later delivery', () => {
  const listeners = new Set()
  const native = { matches: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) }
  const { mediaQuery } = capabilities({ window: { matchMedia: () => native } })
  const query = mediaQuery('(prefers-reduced-motion: reduce)')
  const values = []
  const update = event => values.push(event.matches)
  query.addEventListener('change', update)
  native.matches = true
  for (const listener of listeners) listener({ matches: native.matches })
  query.removeEventListener('change', update)
  for (const listener of listeners) listener({ matches: false })
  assert.deepEqual(values, [true])
  assert.equal(listeners.size, 0)
})

test('SaveData reads the actual connection value on every call', () => {
  const connection = { saveData: false }
  const { saveDataEnabled, dataConnection } = capabilities({ navigator: { connection } })
  assert.equal(saveDataEnabled(), false)
  assert.equal(dataConnection(), connection)
  connection.saveData = true
  assert.equal(saveDataEnabled(), true)
})
