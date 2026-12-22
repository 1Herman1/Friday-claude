import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
const root = new URL('../', import.meta.url).pathname

test('actual shared destination and existing link use the exact verified URL without form data', async () => {
  const result = await build({ entryPoints: [root + 'src/lib/consultation.ts'], bundle: true, write: false, format: 'cjs', platform: 'node' })
  const module = { exports: {} }
  new Function('module', 'exports', result.outputFiles[0].text)(module, module.exports)
  assert.equal(module.exports.CONSULTATION_TELEGRAM, 'https://t.me/isseimi_and_glacce')
  let count = 0
  for (const file of ['src/components/home/ConsultationPopup.tsx']) {
    const source = readFileSync(root + file, 'utf8')
    const links = source.match(/href=\{CONSULTATION_TELEGRAM\}/g) ?? []
    assert.equal(links.length, 1, file); count += links.length
  }
  assert.equal(count, 1)
})
