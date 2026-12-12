import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { createOffer } from '../store-offers'
import { roundMoney } from '../store-tax-settings/product-price'

function toPaise(amount: number): number {
  return Math.round(roundMoney(amount) * 100)
}

function allocateKeptPaise(basePaise: number[], targetPaise: number): number[] {
  const total = basePaise.reduce((sum, base) => sum + base, 0)
  const target = Math.min(Math.max(0, targetPaise), total)
  if (total === 0 || target === 0) return basePaise.map(() => 0)

  const kept = basePaise.map((base) => Math.floor((base * target) / total))
  const leftover = target - kept.reduce((sum, value) => sum + value, 0)
  const order = basePaise
    .map((base, index) => ({ index, remainder: (base * target) % total }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  for (let n = 0; n < leftover && n < order.length; n++) {
    kept[order[n].index] += 1
  }
  return kept
}

function comboPriceFromSum(sum: number, factor: number): number {
  const discounted = roundMoney(sum * factor)
  return Math.min(discounted, Math.max(0, roundMoney(sum - 1)))
}

function productLinePrices(
  productIds: string[],
  priceById: Map<string, number>,
  comboPrice: number,
): Array<{ productId: string; comboLinePrice: number }> {
  const basePaise = productIds.map((id) => toPaise(priceById.get(id) ?? 0))
  const keptPaise = allocateKeptPaise(basePaise, toPaise(comboPrice))
  return productIds.map((productId, index) => ({
    productId,
    comboLinePrice: keptPaise[index] / 100,
  }))
}

/**
 * Seeds two enabled combo offers from demo products: one 2-product, one 3-product.
 */
export async function seedDemoComboOffers(siteId: string, productIds: string[]): Promise<void> {
  if (productIds.length < 3) {
    console.warn('Skipping demo combo offers: need at least 3 products, got', productIds.length)
    return
  }

  const ids = productIds.slice(0, 3)
  const docs = await getDb()
    .collection('products')
    .find(
      { siteId, _id: { $in: ids.map((id) => new ObjectId(id)) } },
      { projection: { price: 1 } },
    )
    .toArray()

  const priceById = new Map(
    docs.map((doc) => [
      String(doc._id),
      typeof doc.price === 'number' && Number.isFinite(doc.price) ? doc.price : 0,
    ]),
  )

  const sumOf = (selected: string[]) =>
    roundMoney(selected.reduce((sum, id) => sum + (priceById.get(id) ?? 0), 0))

  const twoIds = ids.slice(0, 2)
  const threeIds = ids.slice(0, 3)
  const twoCombo = comboPriceFromSum(sumOf(twoIds), 0.8)
  const threeCombo = comboPriceFromSum(sumOf(threeIds), 0.75)

  await createOffer(siteId, {
    offer: {
      type: 'combo',
      name: 'Sample Starter Pack',
      productIds: twoIds,
      comboPrice: twoCombo,
      comboPriceIncludesTax: true,
      productLinePrices: productLinePrices(twoIds, priceById, twoCombo),
      enabled: true,
    },
  })

  await createOffer(siteId, {
    offer: {
      type: 'combo',
      name: 'Sample Value Pack',
      productIds: threeIds,
      comboPrice: threeCombo,
      comboPriceIncludesTax: true,
      productLinePrices: productLinePrices(threeIds, priceById, threeCombo),
      enabled: true,
    },
  })
}
