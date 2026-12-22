import { createHash } from 'node:crypto'
import { posix as path } from 'node:path'
import ts from 'typescript'
import type { OutputBundle } from 'rollup'
import type { Plugin } from 'vite'

const ENTRY_RETRIES = 3
const ROUTE_RETRIES = 2
const GRAPH_FORMAT = 'unified-entry-route-v2'
const ROUTE_MARKER = /^"__PS_ROUTE_(URLS|STYLES|LIMIT)_(\d+)__"$/

function staticClosure(bundle: OutputBundle, entry: string) {
  const closure = new Set<string>()
  function visit(name: string) {
    if (closure.has(name)) return
    const chunk = bundle[name]
    if (chunk?.type !== 'chunk') throw new Error(`Missing static module ${name}`)
    closure.add(name)
    chunk.imports.forEach(visit)
  }
  visit(entry)
  return closure
}

function routeStyles(bundle: OutputBundle, target: string, initial: Set<string>) {
  const visited = new Set(initial)
  const styles = new Set<string>()
  function visit(name: string) {
    if (visited.has(name)) return
    visited.add(name)
    const chunk = bundle[name]
    if (chunk?.type !== 'chunk') throw new Error(`Missing route module ${name}`)
    chunk.imports.forEach(visit)
    for (const style of chunk.viteMetadata?.importedCss ?? []) styles.add('/' + style)
  }
  visit(target)
  return [...styles]
}

function relativeSpecifier(from: string, to: string) {
  const relative = path.relative(path.dirname(from), to)
  return relative.startsWith('.') ? relative : './' + relative
}

/** Owns every executable URL used by both recovery paths. */
export function entryRecovery(): Plugin {
  let isBuild = false
  const routeReferences: string[] = []
  return {
    name: 'ps-entry-and-route-recovery',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    transformIndexHtml(html, context) {
      if (!context.server) return html
      return [{ tag: 'script', injectTo: 'body', children: "window.addEventListener('ps:retry-entry', function () { location.reload() })" }]
    },
    async transform(source, importer) {
      if (!isBuild) return
      if (!importer.endsWith('/src/App.tsx') && !importer.endsWith('/src/components/admin/AdminApp.tsx')) return
      let code = source
      for (const [loader, expression, specifier] of source.matchAll(/\blazy\(\(\) => (import\('(@\/components\/[^']+)'\))/g)) {
        const resolved = await this.resolve(specifier, importer)
        if (!resolved || resolved.external) this.error(`Cannot resolve route module ${specifier}`)
        const index = routeReferences.push(this.emitFile({ type: 'chunk', id: resolved.id })) - 1
        const marker = (kind: string) => JSON.stringify(`__PS_ROUTE_${kind}_${index}__`)
        code = code.replace(loader, `retryableLazyWithSlots(${marker('LIMIT')}, (attempt: number, signal: AbortSignal) =>
          (attempt === 0 ? ${expression} : importRouteRetry(${marker('URLS')}, attempt, ${marker('STYLES')}, signal))`)
      }
      if (code === source) this.error(`No recoverable routes in ${importer}`)
      return `import { importRouteRetry, retryableLazyWithSlots } from '@/components/loading/retryable-lazy';\n${code}`
    },
    augmentChunkHash() {
      return GRAPH_FORMAT
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const chunks = Object.values(bundle).filter(item => item.type === 'chunk')
        const entry = chunks.find(item => item.isEntry && Object.keys(item.modules).some(id => id.endsWith('/src/main.tsx')))
        const html = bundle['index.html']
        if (!entry || !html || html.type !== 'asset') this.error('Recovery requires built index and main entry')
        const initial = staticClosure(bundle, entry.fileName)
        const entries: string[] = []
        const targets = routeReferences.map(reference => this.getFileName(reference))
        const styles = targets.map(target => routeStyles(bundle, target, initial))
        const version = createHash('sha256').update(GRAPH_FORMAT).update(JSON.stringify({
          chunks: chunks.map(c => [c.fileName, c.code]).sort(),
          targets,
          styles,
        })).digest('hex').slice(0, 20)
        const assets = Object.keys(bundle).filter(name => bundle[name].type === 'asset')
        const originals = new Map(chunks.map(chunk => {
          const source = ts.createSourceFile(chunk.fileName, chunk.code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS)
          const literals: ts.StringLiteral[] = []
          function visit(node: ts.Node) {
            if (ts.isStringLiteral(node)) literals.push(node)
            else ts.forEachChild(node, visit)
          }
          visit(source)
          return [chunk.fileName, { source, literals }] as const
        }))

        for (let generation = 0; generation <= ENTRY_RETRIES; generation++) {
          const names = (name: string, slot: number) => {
            const bootName = generation === 0 ? name : name.replace(/\.js$/, `-r${version}-${generation}.js`)
            return slot === 0 || initial.has(name) ? bootName
              : path.join(path.dirname(bootName), `__route_retry_${slot}`, path.basename(bootName))
          }
          entries.push('/' + names(entry.fileName, 0))
          for (let slot = 0; slot <= ROUTE_RETRIES; slot++) {
            for (const chunk of chunks) {
              const original = chunk.fileName
              if (slot !== 0 && initial.has(original)) continue
              const fileName = names(original, slot)
              const references = new Map<string, string>()
              for (const target of chunks) {
                const destination = names(target.fileName, slot)
                references.set(relativeSpecifier(original, target.fileName), relativeSpecifier(fileName, destination))
                references.set(target.fileName, destination)
                references.set('/' + target.fileName, '/' + destination)
              }
              for (const asset of assets) {
                references.set(relativeSpecifier(original, asset), relativeSpecifier(fileName, asset))
              }
              const { source, literals } = originals.get(original)!
              let code = ''
              let offset = 0
              for (const literal of literals) {
                const marker = ROUTE_MARKER.exec(JSON.stringify(literal.text))
                const reference = references.get(literal.text)
                if (!marker && (reference === undefined || reference === literal.text)) continue
                let replacement = JSON.stringify(reference)
                if (marker) {
                  const [, kind, index] = marker
                  const target = targets[Number(index)]
                  if (!target || initial.has(target)) this.error(`Route marker has no lazy chunk: ${index}`)
                  if (kind === 'STYLES') replacement = JSON.stringify(styles[Number(index)])
                  if (kind === 'LIMIT') replacement = String(ROUTE_RETRIES - slot)
                  if (kind === 'URLS') replacement = JSON.stringify(
                    Array.from({ length: ROUTE_RETRIES - slot }, (_, retry) => '/' + names(target, slot + retry + 1)),
                  )
                }
                code += source.text.slice(offset, literal.getStart(source)) + replacement
                offset = literal.end
              }
              code += source.text.slice(offset)
              if (/__VITE_PRELOAD__|__PS_ROUTE_(?:URLS|STYLES|LIMIT)_/.test(code)) {
                this.error(`Unresolved recovery metadata in ${fileName}`)
              }
              if (generation === 0 && slot === 0) chunk.code = code
              else this.emitFile({ type: 'asset', fileName, source: code })
            }
          }
        }
          const config = JSON.stringify({ version, entries }).replace(/</g, '\\u003c')
          const startup = `<script>
(function () {
  var config = ${config};
  var key = 'ps-recover';
  var token = new URL(location.href).searchParams.get(key);
  var slot = 0;
  for (var i = 1; i < config.entries.length; i++) {
    if (token === config.version + '.' + i) slot = i;
  }
  var navigating = false;
  window.addEventListener('ps:retry-entry', function () {
    if (navigating) return;
    if (slot + 1 >= config.entries.length) {
      var alert = document.querySelector('[role="alert"]');
      if (alert && !alert.querySelector('[data-recovery-exhausted]')) {
        var message = document.createElement('p');
        message.dataset.recoveryExhausted = '';
        message.textContent = 'Повторная загрузка не помогла. Попробуйте позже или свяжитесь с магазином.';
        alert.appendChild(message);
        var button = alert.querySelector('button');
        if (button) button.disabled = true;
      }
      return;
    }
    navigating = true;
    var next = new URL(location.href);
    next.searchParams.set(key, config.version + '.' + (slot + 1));
    location.assign(next.href);
  });
  var script = document.createElement('script');
  script.type = 'module';
  script.crossOrigin = '';
  script.src = config.entries[slot];
  document.body.appendChild(script);
})();
</script>`
          html.source = String(html.source).replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '').replace(/<script\b[^>]*type="module"[^>]*src="[^"]+"[^>]*><\/script>/g, '').replace('</body>', startup + '\n</body>')
      },
    },
  }
}
