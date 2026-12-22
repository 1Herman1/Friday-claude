// FAKE fixtures; computation only, no listener, API, database or browser.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const { transform } = require('sucrase')
const shared = path.resolve(__dirname, '..')
function sourceModule(file) {
  const mod = new Module(file, module)
  mod.filename = file
  mod.paths = Module._nodeModulePaths(path.dirname(file))
  mod._compile(transform(fs.readFileSync(file, 'utf8'), { transforms: ['typescript', 'imports'], filePath: file }).code, file)
  return mod.exports
}
const source = sourceModule(path.join(shared, 'src/product-search.ts'))
const emitted = require('../dist/product-search.js')
const FAKE = { name: 'Hydrating serum', brand: { name: 'GLACÉE Skincare' } }
for (const [label, engine] of [['source', source], ['emitted', emitted]]) {
  for (const q of ['glacee', 'GLACÉE', 'GlAcEe', 'Глейс', 'glаcеe', 'Глeйс', 'glace', 'glaceee', 'glacew', 'galcee']) {
    test(`${label}: FAKE brand matches ${q}`, () => assert.notEqual(engine.productSearchRank(FAKE, q), null))
  }
  for (const q of ['g', 'г', 'zqxvunknown', 'glqxxe', 'hydrxting glxcee', 'hyxrxting']) {
    test(`${label}: FAKE rejects ${q}`, () => assert.equal(engine.productSearchRank(FAKE, q), null))
  }
  test(`${label}: one typo across whole phrase accepted`, () => assert.notEqual(engine.productSearchRank(FAKE, 'hydrxting glacee'), null))
  test(`${label}: exact title and brand rank above fuzzy`, () => {
    assert.ok(engine.productSearchRank({ name: 'glacee' }, 'glacee') < engine.productSearchRank(FAKE, 'glacee'))
    assert.ok(engine.productSearchRank(FAKE, 'glacee') < engine.productSearchRank(FAKE, 'glacew'))
  })
  test(`${label}: decomposed accent and Cyrillic й normalization`, () => {
    assert.equal(engine.normalizeProductSearch('GLACE\u0301E'), 'glacee')
    assert.equal(engine.normalizeProductSearch('Глейс'), 'глеис')
  })
}
test('source and emitted ranks agree across FAKE matrix', () => {
  for (const q of ['glacee', 'Глейс', 'glаcеe', 'hydrxting glxcee', 'hyxrxting', 'hydrxting glacee', 'g', 'zqxvunknown']) assert.equal(source.productSearchRank(FAKE, q), emitted.productSearchRank(FAKE, q))
})
const { readRequest } = sourceModule(path.resolve(shared, '../client/src/hooks/read-request.ts'))
test('noncooperative FAKE read times out without hanging', async () => {
  const c = new AbortController()
  await assert.rejects(readRequest(() => new Promise(() => {}), c, 15), /Время ожидания/)
  assert.equal(c.signal.aborted, true)
})
test('obsolete FAKE request aborts even if loader ignores signal', async () => {
  const c = new AbortController()
  const result = readRequest(() => new Promise(() => {}), c, 500)
  c.abort()
  await assert.rejects(result, { name: 'AbortError' })
})
