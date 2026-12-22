import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { test } from 'node:test'

let instance = 0
async function loadTransport(mode) {
  const root = new URL('../', import.meta.url).pathname
  const result = await build({
    stdin: { contents: "export * as api from './src/lib/api'; export * as admin from './src/lib/admin-api'", resolveDir: root },
    bundle: true, write: false, format: 'esm', platform: 'node',
    alias: { '@': root + 'src', '@ps/shared': root + '../shared/src' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_MODE: mode, VITE_API_URL: 'http://127.0.0.1:59998' }) },
  })
  const modules = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64') + '#' + instance++)
  return { ...modules, cleanup() {} }
}

test('snapshot writes require an exact synthetic JSON API path and method', async t => {
  const transport = await loadTransport('snapshot')
  t.after(transport.cleanup)
  const { fetchApi, fetchBlob } = transport.api
  const fetchMock = t.mock.method(globalThis, 'fetch', () => {
    assert.fail('snapshot write called fetch')
  })
  const readOnly = { code: 'SNAPSHOT_READ_ONLY' }
  for (const [path, method, expected] of [
    ['/api/v1/auth/me/marketing', 'pAtCh', { consent: true }],
    ['/api/v1/pro/apply', 'post', { proStatus: 'pending', lane: 'yellow' }],
  ]) {
    const options = { method, body: '{"consent":true}' }
    assert.deepEqual(await fetchApi(path, options), expected)
    await assert.rejects(fetchBlob(path, options), readOnly)
    for (const variant of [
      path + '?fixture=1', path + '?', path + '#fixture', path + '/',
      'http://127.0.0.1:59998' + path, '//127.0.0.1:59998' + path,
      'https://signed.example.test' + path,
    ]) {
      await assert.rejects(fetchApi(variant, options), readOnly)
    }
    await assert.rejects(fetchApi(path, { method: 'PUT' }), readOnly)
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    for (const action of [fetchApi, fetchBlob]) {
      await assert.rejects(action('/api/v1/auth/me', { method }), readOnly)
    }
  }
  const file = new File(['synthetic'], 'fixture.txt')
  await assert.rejects(transport.admin.adminUploadProductImage('fixture', file), readOnly)
  await assert.rejects(transport.admin.uploadVideoMedia('fixture', 'poster', file), readOnly)
  await assert.rejects(transport.admin.uploadConsentDoc('fixture', file), readOnly)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('HTTP and signed reads, and live writes, retain normal transport', async t => {
  const snapshot = await loadTransport('snapshot')
  t.after(snapshot.cleanup)
  const live = await loadTransport('live')
  t.after(live.cleanup)
  const fetchMock = t.mock.method(globalThis, 'fetch', (_url, options) =>
    new Response(options.method === 'HEAD' ? null : '{"ok":true}'))
  const signed = 'https://signed.example.test/file?sig=fixture'
  assert.deepEqual(await snapshot.api.fetchApi(signed), { ok: true })
  assert.equal(await (await snapshot.api.fetchBlob(signed)).text(), '{"ok":true}')
  assert.equal(await snapshot.api.fetchApi('/api/v1/read', { method: 'HEAD' }), undefined)
  assert.deepEqual(await live.api.fetchApi('/api/v1/consultations', { method: 'POST', body: '{}' }), { ok: true })
  assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [url, init] }) => [url, init.method]), [
    [signed, undefined], [signed, undefined],
    ['http://127.0.0.1:59998/api/v1/read', 'HEAD'],
    ['http://127.0.0.1:59998/api/v1/consultations', 'POST'],
  ])
})
