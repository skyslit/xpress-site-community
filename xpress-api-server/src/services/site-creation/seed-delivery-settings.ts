import { getDb } from '../../db'
import { getCountryByCode, scaleSeedMoney } from './countries'
import type { BuiltStoreAddress } from './types'

const COLLECTION = 'delivery-settings'

export async function seedDeliverySettings(
  siteId: string,
  storeAddress?: BuiltStoreAddress,
): Promise<void> {
  const country = getCountryByCode(storeAddress?.countryCode)
  const isIndia = country.countryCode === 'IN'
  const deliveryFee = scaleSeedMoney(75, country)
  const minOrderValue = scaleSeedMoney(500, country)
  const internationalFee = scaleSeedMoney(500, country)

  await getDb().collection(COLLECTION).insertOne({
    siteId,
    ...(storeAddress && { storeAddress }),
    internationalOption: {
      internationalFee,
      offerFreeDelivery: false,
      minOrderValue: 0,
    },
    deliveryOptions: [
      {
        id: 'standard',
        title: 'Standard Delivery',
        description: 'Standard shipping for your order',
        enabled: true,
        isDefault: true,
        expectedDeliveryDays: 7,
        hideExpectedDeliveryEta: false,
        offerFreeDelivery: true,
        minOrderValue,
        dispatchSettings: {
          dispatchDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
          dispatchTime: [new Date('1970-01-01T16:00:00+05:30')],
          timerBeforeInHours: '5',
        },
        conditionalRates: [
          {
            isBaseFare: true,
            withinDistrict: deliveryFee,
            withinState: isIndia ? deliveryFee : 0,
            outOfState: isIndia ? deliveryFee : 0,
          },
        ],
      },
    ],
    updatedAt: new Date(),
  })
}
