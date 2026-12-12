import type { StoreOffer } from '@/features/sites/api/store-offers.api'
import { formatSpan, offerStatusTone } from '@/features/sites/lib/offer-status'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

export function formatOfferRupee(amount: number, currencySymbol: string): string {
  if (!Number.isFinite(amount)) return `${currencySymbol}0`
  const rounded = Math.round(amount * 100) / 100
  return `${currencySymbol}${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function offerImageUrl(siteId: string, image?: string | null) {
  return image ? getSiteAssetUrl(siteId, image) : ''
}

export function offerStatusLabel(offer: StoreOffer, now = Date.now()) {
  const tone = offerStatusTone(offer, now)
  if (tone === 'disabled') return 'Disabled'
  if (tone === 'upcoming') return 'Upcoming'
  if (tone === 'expired') return 'Expired'
  return 'Active'
}

export function offerUnitsSold(offer: StoreOffer): number {
  return typeof offer.unitsSold === 'number' && Number.isFinite(offer.unitsSold)
    ? Math.max(0, Math.floor(offer.unitsSold))
    : 0
}

export function offerSoldLabel(offer: StoreOffer): string {
  return `${offerUnitsSold(offer)} sold`
}

export function offerExpiresLabel(offer: StoreOffer, now = Date.now()): string | null {
  if (!offer.endsAt) return null
  const end = new Date(offer.endsAt)
  if (Number.isNaN(end.getTime()) || end.getTime() <= now) return null
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
  const today = new Date(now)
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  if (endDay === todayDay) return 'Expires today'
  return `Ends in ${formatSpan(end.getTime() - now)}`
}

export function offerUnitsLeftLabel(offer: StoreOffer): string | null {
  const limit = offer.maxOrderQuantity
  if (limit === undefined || limit === null) return null
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 0) return null
  if (limit === 0) return 'Sold out'
  return limit === 1 ? '1 left' : `${limit} left`
}
