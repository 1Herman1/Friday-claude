// FAKE database and captured catalog bytes are the only successful data boundaries.
// Post route, service, pagination, schemas and serializers are production code.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import Fastify from 'fastify'

const root = new URL('../', import.meta.url).pathname
let instance = 0
async function bundle(contents, options = {}) {
  const result = await build({
    stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, format: 'esm', platform: 'node',
    alias: { '@': root + 'src' },
    define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/', VITE_API_MODE: 'snapshot', VITE_PRIVATE_PREVIEW: '1' }) },
    ...options,
  })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64') + '#producer-' + instance++)
}

export async function createOwner16Producer() {
  const raw = await readFile(new URL('../public/snapshot/catalog.json', import.meta.url), 'utf8')
  const catalog = JSON.parse(raw)
  const snapshot = await bundle("export { resolveFromSnapshot } from './src/lib/snapshot'")
  // Populate the actual resolver once; no real network is available in this adapter.
  const previous = globalThis.fetch
  try {
    globalThis.fetch = async url => {
      assert.equal(String(url), '/snapshot/catalog.json')
      return new Response(raw)
    }
    await snapshot.resolveFromSnapshot('/api/v1/categories/tree')
  } finally { globalThis.fetch = previous }
  const server = await bundle(`
    export { default as postsRoutes } from '../server/src/routes/posts/index';
    export { registerCommonSchemas } from '../server/src/schemas/common';
    export { ApiError, errorResponse } from '../server/src/lib/errors';
    export { setFakeDB } from '../server/src/lib/db.js';
  `, { plugins: [{ name: 'owner16-fake-database-only', setup(build) {
    build.onResolve({ filter: /(?:^|\/)lib\/db(?:\.js)?$/ }, () => ({ path: 'owner16-fake-db', namespace: 'fake-db' }))
    build.onLoad({ filter: /.*/, namespace: 'fake-db' }, () => ({ contents: 'export let db; export function setFakeDB(value) { db = value }', loader: 'js' }))
  } }] })
  const database = Array.from({ length: 72 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    slug: `owner16-fake-${i}`, title: `FAKE publication ${i}`, body: 'FAKE body; no real user data.',
    kind: i < 36 ? 'article' : 'news', excerpt: null, coverImage: null, isAd: false,
    advertiser: null, erid: null, isActive: true, deletedAt: null, audience: 'public',
    publishedAt: new Date('2026-01-01'), createdAt: new Date('2026-01-01'),
  }))
  const queries = []
  const matching = where => database.filter(post => (!where.kind || post.kind === where.kind) && (!where.slug || post.slug === where.slug))
  server.setFakeDB({ post: {
    findMany: async query => {
      queries.push(query)
      assert.equal(query.where.audience, 'public')
      assert.equal(query.where.isActive, true)
      assert.equal(query.where.deletedAt, null)
      const rows = matching(query.where).slice(query.skip, query.skip + query.take)
      return rows.map(row => Object.fromEntries(Object.keys(query.select).map(key => [key, row[key]])))
    },
    count: async ({ where }) => matching(where).length,
    findFirst: async ({ where }) => matching(where)[0] ?? null,
  } })
  const app = Fastify({ logger: false })
  server.registerCommonSchemas(app)
  app.decorate('authenticateOptional', async () => {}) // FAKE guest at the authentication boundary.
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof server.ApiError) return reply.code(error.status).send(server.errorResponse(error))
    throw error
  })
  app.register(server.postsRoutes, { prefix: '/api/v1' })
  await app.ready() // inject only; this adapter never listens on a socket.
  return {
    catalog, queries,
    async respond(path) {
      const url = new URL(path, 'http://fake.invalid')
      if (url.pathname === '/api/v1/posts' || url.pathname.startsWith('/api/v1/posts/')) {
        const reply = await app.inject({ method: 'GET', url: url.pathname + url.search })
        return { status: reply.statusCode, body: reply.body, contentType: 'application/json' }
      }
      if (url.pathname === '/api/v1/auth/me') {
        return { status: 401, body: JSON.stringify(server.errorResponse(new server.ApiError(401, 'UNAUTHORIZED', 'FAKE guest'))), contentType: 'application/json' }
      }
      if (/^\/api\/v1\/(products(?:\/|$)|categories\/tree$)/.test(url.pathname)) {
        const data = await snapshot.resolveFromSnapshot(url.pathname + url.search)
        return { status: 200, body: JSON.stringify(data), contentType: 'application/json' }
      }
      return { status: 503, body: JSON.stringify(server.errorResponse(new server.ApiError(503, 'FAKE_UNAVAILABLE', 'FAKE endpoint unavailable'))), contentType: 'application/json' }
    },
    close: () => app.close(),
  }
}
