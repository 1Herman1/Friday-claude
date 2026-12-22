export interface ActiveSource {
  id: string
  ingredients?: readonly { name: string; slug: string; isKey: boolean }[]
  details?: { actives?: readonly string[] } | null
}

// Exact explicit names only. No chemical aliases, transliteration or name/line inference.
export function buildActiveIndex(products: readonly ActiveSource[]) {
  const named = new Map<string, string>()
  const labels = new Map<string, string>()
  for (const product of products) for (const ingredient of product.ingredients ?? []) {
    if (ingredient.isKey !== true || !ingredient.slug || !ingredient.name) continue
    if (['__proto__', 'constructor', 'prototype', 'toString', 'all_types'].includes(ingredient.slug)) continue
    labels.set(ingredient.slug, ingredient.name)
    if (!named.has(ingredient.name)) named.set(ingredient.name, ingredient.slug)
  }
  const values = new Map<string, Set<string>>()
  for (const product of products) {
    const entries = new Set<string>()
    for (const ingredient of product.ingredients ?? []) {
      if (ingredient.isKey === true && labels.has(ingredient.slug)) entries.add(ingredient.slug)
    }
    for (const name of product.details?.actives ?? []) {
      if (typeof name !== 'string' || !name.trim()) continue
      const value = named.get(name) ?? `detail:${name}`
      labels.set(value, name)
      entries.add(value)
    }
    values.set(product.id, entries)
  }
  return { labels, values }
}
