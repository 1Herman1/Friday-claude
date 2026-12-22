// Offline template -> unchanged production renderer -> HTML contract.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const root = new URL('../', import.meta.url).pathname
const require = createRequire(import.meta.url)
const compiled = await build({
  stdin: { contents: `export * from '../server/src/lib/seo-html'; export * from '../shared/src/seo-meta'`, resolveDir: root },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  alias: { '@ps/shared': root + '../shared/src' },
})
const module = { exports: {} }
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports)
const seo = module.exports
const pages = ['/', '/catalog', '/contacts'].map(path => {
  const meta = path === '/' ? seo.metaForHome() : seo.metaForStatic(path)
  const bodyHtml = path === '/'
    ? seo.homeBody({ h1: meta.h1, description: meta.description, categories: [], popular: [] })
    : path === '/catalog'
      ? seo.catalogBody({ h1: meta.h1, description: meta.description, categories: [] })
      : seo.staticBody(meta.h1, null, seo.contactsHtml())
  return { path, meta, bodyHtml, canonicalUrl: 'https://fake.invalid' + path,
    ogType: 'website', ogImage: null, jsonLd: [{ '@type': 'WebSite', name: '</script><img src=x onerror=alert(1)>' }] }
})

function assertPages(template) {
  for (const page of pages) {
    const html = seo.renderPageHtml(template, page, true)
    assert.ok(html.includes(`<div id="root"><main>${page.bodyHtml}</main></div>`), page.path)
    assert.ok(page.bodyHtml.includes('<h1>'))
    assert.ok(html.includes(`<title>${seo.escapeHtml(page.meta.title)}</title>`))
    assert.ok(html.includes(`<link rel="canonical" href="${page.canonicalUrl}">`))
    assert.ok(html.includes('content="index,follow"'))
    assert.ok(html.includes('\\u003c/script\\u003e'))
    assert.ok(!html.includes('</script><img src=x'))
    assert.ok(seo.renderPageHtml(template, page, false).includes('content="noindex,nofollow"'))
    assert.ok(seo.renderPageHtml(template, { ...page, meta: { ...page.meta, noindex: true } }, true).includes('content="noindex,nofollow"'))
  }
  const special = { ...pages[0], meta: { ...pages[0].meta, title: '<script>"&', description: '<img>"&' } }
  const html = seo.renderPageHtml(template, special, true)
  assert.ok(html.includes('<title>&lt;script&gt;&quot;&amp;</title>'))
  assert.ok(!html.includes('<title><script>'))
}

test('rollback empty-root source passes the real renderer', { skip: !process.env.PS_BASE_HTML }, () => {
  assertPages(readFileSync(process.env.PS_BASE_HTML, 'utf8'))
})
test('exact failed r7 production emission throws the original contract error on all three pages', { skip: !process.env.PS_R7_HTML }, () => {
  const html = readFileSync(process.env.PS_R7_HTML, 'utf8')
  assert.match(html, /<div id="root">\s*<div id="ps-boot"/)
  for (const page of pages) assert.throws(() => seo.renderPageHtml(html, page, true), /index\.html клиента не содержит/)
})
for (const name of ['index.html', 'dist/index.html']) {
  test(`${name}: all real page bodies, metadata, canonical, noindex and escaping survive injection`, () => {
    assertPages(readFileSync(root + name, 'utf8'))
  })
}

test('unchanged renderer still rejects a missing root or head', () => {
  for (const template of ['<html><head></head><body></body></html>', '<div id="root"></div>']) {
    assert.throws(() => seo.renderPageHtml(template, pages[0], true), /index\.html клиента не содержит/)
  }
})

test('real SEO route turns the exact r7 contract error into 503 and accepts corrected emission', async () => {
  // Capture the real not-found handler; no Fastify listener, DB or network.
  for (const [template, status] of [[process.env.PS_R7_HTML, 503], [root + 'dist/index.html', 200]]) {
    if (!template) continue
    const result = await build({
      stdin: { contents: `export { default } from '../server/src/routes/seo-html'`, resolveDir: root },
      bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
      define: { 'import.meta.url': JSON.stringify(new URL('../../server/src/lib/discontinued.ts', import.meta.url).href) },
      alias: { '@ps/shared': root + '../shared/src' },
      plugins: [{ name: 'offline-boundaries', setup(b) {
        b.onResolve({ filter: /(?:services\/(?:catalog|seo|post)\.service|lib\/env)\.js$/ }, args => ({ path: args.path, namespace: 'offline' }))
        b.onLoad({ filter: /.*/, namespace: 'offline' }, ({ path }) => ({ contents:
          path.endsWith('/env.js')
            ? `export const clientIndexPath=${JSON.stringify(template)}, indexingOpen=false, publicUrl='https://fake.invalid'`
            : `const forbidden=()=>{throw Error('FAKE boundary: unexpected DB service call')}; export const getProducts=forbidden, getProductBySlug=forbidden, loadNavCategories=forbidden, postService=new Proxy({}, {get:()=>forbidden})`,
        }))
      } }],
    })
    const route = { exports: {} }
    new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, route, route.exports)
    let handler
    await route.exports.default({ rateLimit: () => async () => {}, setNotFoundHandler(_options, fn) { handler = fn } })
    const headers = {}, errors = []
    const reply = { header(k,v) { headers[k] = v; return this }, code(n) { this.status = n; return this }, type(v) { this.mime = v; return this }, send(body) { this.body = body; return this } }
    await handler({ method: 'GET', url: '/contacts', protocol: 'https', hostname: 'fake.invalid', log: { error: (...args) => errors.push(args) } }, reply)
    assert.equal(reply.status, status)
    assert.equal(reply.mime, 'text/html; charset=utf-8')
    assert.ok(reply.body.includes('content="noindex,nofollow"'))
    if (status === 503) {
      assert.equal(headers['Retry-After'], '30')
      assert.match(errors[0][0].err.message, /index\.html клиента не содержит/)
      assert.ok(!reply.body.includes('<main>'))
    } else {
      assert.equal(errors.length, 0)
      assert.ok(reply.body.includes(`<main>${pages[2].bodyHtml}</main>`))
    }
  }
})
