import { getDb } from '../../db'

let items: Array<{ fileName?: string; _id: unknown }> = []
let loaded = false

async function loadItems() {
  if (loaded) return
  items = await getDb().collection('storage').find({ siteId: 'default-images' }).toArray()
  loaded = true
}

/** Resolve a shared default-images file; returns id as `defl-{mongoId}`, or null if missing. */
export async function resolveDefaultImageId(imageName: string): Promise<string | null> {
  await loadItems()

  for (const ext of ['.jpg', '.png'] as const) {
    const item = items.find((entry) => entry.fileName === `${imageName}${ext}`)
    if (item) {
      return `defl-${String(item._id)}`
    }
  }

  console.warn(`Default image not found: ${imageName} (tried .jpg and .png)`)
  return null
}

export async function resolveDefaultImageIds(
  imageName: string,
  suffixes: string[] = [''],
): Promise<(string | null)[]> {
  return Promise.all(suffixes.map((suffix) => resolveDefaultImageId(`${imageName}${suffix}`)))
}
