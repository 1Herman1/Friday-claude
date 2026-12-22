import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
// Compile the actual production guard, not a test-side replica.
const source = readFileSync(new URL('../src/components/catalog/product-price.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
const { hasAvailablePrice } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
test('only finite positive numeric prices can be purchased', () => {
 for (const value of [null, undefined, 0, -1, NaN, Infinity, -Infinity, '100', 'invalid', {}, true]) assert.equal(hasAvailablePrice(value), false, String(value))
 for (const value of [1, 100, 1020000]) assert.equal(hasAvailablePrice(value), true)
})
