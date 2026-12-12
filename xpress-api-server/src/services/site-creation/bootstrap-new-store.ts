import { seedStoreSettings } from './seed-store-settings'
import { seedDemoCatalog } from './seed-demo-catalog'
import { seedDemoComboOffers } from './seed-demo-combo-offers'
import { addCategoryToNavbar, seedHomePage } from './seed-home-page'
import type { BuiltStoreAddress } from './types'

/**
 * Post-create bootstrap. Failures are logged and swallowed so site create still returns.
 */
export async function bootstrapNewStore(
  siteId: string,
  businessCategory: string,
  storeAddress: BuiltStoreAddress,
): Promise<void> {
  try {
    await seedStoreSettings(siteId, storeAddress)

    const demo = await seedDemoCatalog(siteId, businessCategory, storeAddress.countryCode)
    if (!demo) return

    await seedHomePage(siteId, demo, storeAddress.countryCode)
    await seedDemoComboOffers(siteId, demo.productIds)

    for (const category of demo.categories) {
      await addCategoryToNavbar(siteId, category.id, category.title)
    }
  } catch (error) {
    console.error('Failed to create store components:', error)
  }
}
