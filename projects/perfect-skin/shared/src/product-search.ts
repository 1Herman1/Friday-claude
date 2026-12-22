export interface SearchableProduct {
  name: string
  shortDescription?: string | null
  description?: string | null
  brand?: { name: string; slug?: string } | null
}

const GLACEE_ALIASES = ['глеис', 'глеиси', 'гласе', 'глассе', 'глясе', 'гляссе', 'глеисэ']
const CONFUSABLES: Record<string, string> = { а: 'a', е: 'e', ё: 'e', с: 'c', о: 'o', р: 'p', х: 'x', у: 'y', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', і: 'i' }

export function normalizeProductSearch(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .split(' ').map(token => {
      if (!/[a-z]/.test(token)) return token
      if (/[бгджзийлпфцчшщъыьэюя]/.test(token)) {
        const cyrillic: Record<string, string> = { a: 'а', e: 'е', c: 'с', o: 'о', p: 'р', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', b: 'в', h: 'н', i: 'і' }
        return token.replace(/[aecopxykmtbhi]/g, letter => cyrillic[letter])
      }
      return token.replace(/[аесорхукмтвні]/g, letter => CONFUSABLES[letter])
    }).join(' ')
}

function canonicalTokens(value: string): string[] {
  return value.split(' ').map(token => GLACEE_ALIASES.includes(token) ? 'glacee' : token)
}

// Optimal-string-alignment distance: one adjacent transposition is one typo.
function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = 0; i <= a.length; i++) rows[i][0] = i
  for (let j = 0; j <= b.length; j++) rows[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
      }
    }
  }
  return rows[a.length][b.length]
}

/** Lower is better; null means no match. */
export function productSearchRank(product: SearchableProduct, input: string): number | null {
  const query = normalizeProductSearch(input)
  if (query.length < 2) return null
  const title = normalizeProductSearch(product.name)
  if (title === query) return 0
  if (title.includes(query)) return 10
  const brand = normalizeProductSearch(product.brand?.name ?? '')
  if (brand.includes(query)) return 20
  if (normalizeProductSearch(`${product.shortDescription ?? ''} ${product.description ?? ''}`).includes(query)) return 30
  const tokens = canonicalTokens(query)
  const fields = canonicalTokens(`${title} ${brand}`).filter(Boolean)
  if (tokens.every(token => fields.some(field => field.startsWith(token)))) return 40
  const candidates = [...fields, ...(fields.includes('glacee') ? GLACEE_ALIASES : [])]
  let distance = 0
  for (const token of tokens) {
    if (fields.some(field => field.startsWith(token))) continue
    if (!/^(?:[a-z]{4,40}|[а-я]{4,40})$/.test(token)) return null
    const budget = 1 - distance
    const closest = Math.min(...candidates.filter(field => Math.abs(field.length - token.length) <= budget).map(field => editDistance(token, field)))
    if (closest > budget) return null
    distance += closest
  }
  return 100 + distance
}
