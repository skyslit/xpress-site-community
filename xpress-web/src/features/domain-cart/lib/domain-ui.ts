import type { DomainResult, DomainResultUI } from '../types'

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const

export const convertDomainToUI = (domain: DomainResult): DomainResultUI => {
  const oneYearPrice = domain.standardPrice.find((p) => p.duration === 1)
  const oneYearRenewalPrice = domain.renewalPrice.find((p) => p.duration === 1)

  const price = oneYearPrice
    ? oneYearPrice.total || oneYearPrice.price
    : domain.standardPrice[0]?.price || 0
  const renewalPrice = oneYearRenewalPrice
    ? oneYearRenewalPrice.total || oneYearRenewalPrice.price
    : domain.renewalPrice[0]?.price || 0
  const renewalPeriod = oneYearRenewalPrice
    ? 1
    : domain.renewalPrice[0]?.duration || 1
  const currency =
    oneYearPrice?.Currency || domain.standardPrice[0]?.Currency || 'INR'

  return {
    name: domain.domain,
    available: domain.available === 'true',
    price,
    renewalPrice,
    renewalPeriod,
    isPremium: domain.isPremium === 'true',
    currency,
    needPayment: domain.needPayment,
  }
}

export const formatPrice = (price: number, currency: string) => {
  const formattedPrice = price.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  if (currency === 'INR') return `₹${formattedPrice}`
  return `$${formattedPrice}`
}

export const getRenewalText = (domain: DomainResultUI) => {
  const periodText = domain.renewalPeriod === 1 ? 'year' : 'years'
  if (!domain.needPayment) {
    return `Renew for free every ${domain.renewalPeriod} ${periodText}`
  }
  return `Renew at ${formatPrice(domain.renewalPrice, domain.currency)} every ${domain.renewalPeriod} ${periodText}`
}
