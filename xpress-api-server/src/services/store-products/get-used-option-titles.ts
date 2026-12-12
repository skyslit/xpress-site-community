import { getDb } from '../../db'

const MAX_PRODUCTS = 100
const MAX_TITLES = 100

const isGenericOptionTitle = (title: string) => {
  const normalized = title.toLowerCase()
  if (normalized === 'default') return true
  return /^option\s*\d+$/i.test(normalized)
}

export async function getUsedOptionTitles(siteId: string): Promise<{ titles: string[] }> {
  const products = await getDb()
    .collection('products')
    .find(
      { siteId, hasProductOptions: true },
      { projection: { _id: 0, productOptions: 1 } },
    )
    .sort({ updatedAt: -1 })
    .limit(MAX_PRODUCTS)
    .toArray()

  const titles: string[] = []
  const seen = new Set<string>()

  outer: for (const product of products) {
    for (const option of product.productOptions ?? []) {
      const trimmed = String(option?.title ?? '').trim()
      if (!trimmed || isGenericOptionTitle(trimmed)) continue

      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue

      seen.add(key)
      titles.push(trimmed)

      if (titles.length >= MAX_TITLES) break outer
    }
  }

  titles.sort((a, b) => a.localeCompare(b))
  return { titles }
}
