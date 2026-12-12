export type PriceInfo = {
  duration: number
  durationType: string
  price: number
  additionalCost: number | null
  total: number | null
  Currency: string
}

export type PremiumPrice = {
  PremiumRegistrationPrice: number
  PremiumRenewalPrice: number
  PremiumRestorePrice: number
  PremiumTransferPrice: number
  IcannFee: number
  EapFee: number
}

export type DomainResult = {
  domain: string
  available: string
  isPremium: string
  premiumPrice: PremiumPrice
  standardPrice: PriceInfo[]
  renewalPrice: PriceInfo[]
  needPayment: boolean
}

export type DomainSearchResponse = {
  preferredDomain: DomainResult
  otherVariations: DomainResult[]
}

export type DomainResultUI = {
  name: string
  available: boolean
  price: number
  renewalPrice: number
  renewalPeriod: number
  isPremium: boolean
  currency: string
  needPayment: boolean
}

export type DomainPurchaseOrder = {
  domain: string
  years: number
  firstName: string
  lastName: string
  address1: string
  address2: string
  city: string
  stateProvince: string
  postalCode: string
  country: string
  emailAddress: string
  phone: string
  gstin?: string
  otpToken?: string
  siteId?: string
  extendedAttributes?: string
  idnCode?: string
}

export type OrderResponse = {
  _id: string
  domain: string
  years: number
  firstName: string
  lastName: string
  address1: string
  address2: string
  city: string
  stateProvince: string
  postalCode: string
  country: string
  emailAddress: string
  phone: string
  otp: string
  otpToken: string
  isAuthenticated: boolean
  price: number
  additionalCost: number
  gstRate: number
  gstAmount: number
  taxExclusivePrice: number
  tld: string
  manifestId: string
  tldInfo: unknown
  status: string
  createdAt: string
  needPayment: boolean
  siteId: string
}

export type SendOtpResponse = {
  otpToken: string
}
