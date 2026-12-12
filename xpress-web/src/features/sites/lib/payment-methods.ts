import type {
  ChargeType,
  KnownPaymentMethodId,
  PaymentMethod,
  PaymentMethodCatalogItem,
  SupportedPayment,
} from '@/features/sites/api/payment-methods.schemas'

export const isKnownPaymentMethodId = (
  value: string | undefined,
): value is KnownPaymentMethodId =>
  value === 'cod' || value === 'razorpay' || value === 'upi'

type PaymentMethodConfigMeta = {
  title: string
  description: string
  enableSubtitle: string
}

const FIRST_PARTY_CONFIG_META: Record<'cod' | 'upi', PaymentMethodConfigMeta> = {
  cod: {
    title: 'Cash On Delivery',
    description: 'Collect payment when the order is delivered.',
    enableSubtitle: 'Collect payment when order is delivered',
  },
  upi: {
    title: 'Pay via UPI & Notify',
    description: 'Show your UPI ID or QR and verify payments manually.',
    enableSubtitle: 'Collect payment via UPI ID or QR',
  },
}

export const PAYMENT_INSTRUMENTS: SupportedPayment[] = [
  { id: 'visa', label: 'Visa' },
  { id: 'mastercard', label: 'Mastercard' },
  { id: 'amex', label: 'Amex' },
  { id: 'rupay', label: 'RuPay' },
  { id: 'upi', label: 'UPI' },
  { id: 'google-pay', label: 'Google Pay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'bhim', label: 'BHIM' },
]

const DEFAULT_COD: PaymentMethod = {
  id: 'cod',
  name: 'Cash on Delivery',
  description: 'Collect payment when order is delivered',
  isEnabled: true,
  isConnected: true,
  icon: 'cash-outline',
  features: [],
  upiRequireTransactionId: false,
  extraChargeEnabled: false,
  extraChargeType: 'fixed',
  extraChargeValue: 50,
  prePaymentEnabled: false,
  prePaymentType: 'percentage',
  prePaymentValue: 10,
}

const DEFAULT_UPI: PaymentMethod = {
  id: 'upi',
  name: 'UPI Payments',
  description: 'Accept payments via UPI apps like Google Pay, PhonePe, Paytm',
  isEnabled: false,
  isConnected: false,
  icon: 'phone-portrait-outline',
  features: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'],
  upiRequireTransactionId: false,
  extraChargeEnabled: false,
  extraChargeType: 'fixed',
  extraChargeValue: 50,
  prePaymentEnabled: false,
  prePaymentType: 'percentage',
  prePaymentValue: 10,
}

const DEFAULT_GATEWAY_CHARGE = {
  extraChargeEnabled: false,
  extraChargeType: 'fixed' as ChargeType,
  extraChargeValue: 50,
  prePaymentEnabled: false,
  prePaymentType: 'percentage' as ChargeType,
  prePaymentValue: 10,
  upiRequireTransactionId: false,
  features: [] as string[],
}

const UPI_LIST_NAME = 'Pay via UPI & Notify'
const UPI_DESCRIPTION =
  'Collect payment via UPI ID or QR and verify manually before confirming order'
const COD_LIST_NAME = 'Cash On Delivery'

export type PaymentMethodRow = {
  kind: 'cod' | 'upi' | 'catalog'
  method: PaymentMethod
  catalog: PaymentMethodCatalogItem | null
  displayName: string
  description: string
  statusDetail: string | null
}

export const formatChargePreview = (type: ChargeType, value: number, currencySymbol: string) =>
  type === 'percentage' ? `${value}%` : `${currencySymbol}${value}`

export const catalogIdentity = (
  item: PaymentMethodCatalogItem,
): Pick<PaymentMethod, 'name' | 'description' | 'icon' | 'features'> => ({
  name: item.name,
  description: item.description,
  icon: item.icon || 'card-outline',
  features: item.features,
})

export const catalogInsert = (
  item: PaymentMethodCatalogItem,
  connected: boolean,
): PaymentMethod => ({
  id: item.id,
  ...catalogIdentity(item),
  isEnabled: false,
  isConnected: connected,
  ...DEFAULT_GATEWAY_CHARGE,
})

export const checkoutTitleFallback = (
  method: PaymentMethod,
  catalog?: PaymentMethodCatalogItem | null,
) => {
  if (catalog?.label?.trim()) return catalog.label.trim()
  if (method.id === 'cod') return 'Cash On Delivery'
  if (method.id === 'upi') return 'Show UPI ID/QR'
  return `Pay Online via ${method.name}`
}

const catalogStatusDetail = (catalog: PaymentMethodCatalogItem | null) => {
  const labels =
    catalog?.supportedPayments.map((payment) => payment.label).filter(Boolean) ?? []
  return labels.length > 0 ? labels.join(', ') : null
}

export const buildPaymentMethodRows = (
  stored: PaymentMethod[],
  catalog: PaymentMethodCatalogItem[],
  statusByCatalogId: Record<string, { connected: boolean; known: boolean }> = {},
): PaymentMethodRow[] => {
  const byId = new Map(stored.map((method) => [method.id, method]))
  const cod = byId.get('cod') ?? DEFAULT_COD
  const upi = byId.get('upi') ?? DEFAULT_UPI

  const rows: PaymentMethodRow[] = [
    {
      kind: 'cod',
      method: cod,
      catalog: null,
      displayName: COD_LIST_NAME,
      description: cod.description || DEFAULT_COD.description,
      statusDetail: null,
    },
    {
      kind: 'upi',
      method: upi,
      catalog: null,
      displayName: UPI_LIST_NAME,
      description: UPI_DESCRIPTION,
      statusDetail: 'UPI Manual Verification',
    },
  ]

  for (const item of catalog) {
    const existing = byId.get(item.id)
    const identity = catalogIdentity(item)
    const status = statusByCatalogId[item.id]
    const isConnected = status?.known
      ? status.connected
      : Boolean(existing?.isConnected)
    const base = existing ?? catalogInsert(item, isConnected)
    const method = { ...base, ...identity, isConnected }
    rows.push({
      kind: 'catalog',
      method,
      catalog: item,
      displayName: item.name.trim(),
      description: item.description,
      statusDetail: catalogStatusDetail(item),
    })
  }

  return rows
}

export const withMethodUpdate = (
  methods: PaymentMethod[],
  methodId: string,
  updates: Partial<PaymentMethod>,
  insert?: PaymentMethod,
): PaymentMethod[] => {
  const index = methods.findIndex((method) => method.id === methodId)
  if (index === -1) {
    const base = insert ?? {
      id: methodId,
      name: updates.name || methodId,
      description: '',
      isEnabled: false,
      isConnected: false,
      icon: 'card-outline',
      ...DEFAULT_GATEWAY_CHARGE,
    }
    return [...methods, { ...base, ...updates, id: methodId }]
  }
  return methods.map((method) =>
    method.id === methodId ? { ...method, ...updates, id: methodId } : method,
  )
}

export const paymentMethodConfigMeta = (
  method: PaymentMethod,
  catalog?: PaymentMethodCatalogItem | null,
): PaymentMethodConfigMeta => {
  if (method.id === 'cod' || method.id === 'upi') {
    return FIRST_PARTY_CONFIG_META[method.id]
  }
  const name = catalog?.name?.trim() || method.name.trim()
  return {
    title: name,
    description:
      catalog?.description?.trim()
      || method.description
      || 'Collect online payments at checkout',
    enableSubtitle: `Collect online payments via ${name}`,
  }
}

export const paymentMethodDisplayName = (method: PaymentMethod) => {
  if (method.id === 'cod') return COD_LIST_NAME
  if (method.id === 'upi') return UPI_LIST_NAME
  return method.name.trim()
}

/** Badge visibility from accepted override or catalog instruments. */
export const paymentMethodBadgeFlags = (
  kind: PaymentMethodRow['kind'],
  method: PaymentMethod,
  catalog?: PaymentMethodCatalogItem | null,
) => {
  if (kind === 'upi') return { showUpi: true, showRupay: false }
  if (kind !== 'catalog') return { showUpi: false, showRupay: false }

  const ids = new Set(
    method.acceptedPayments != null
      ? selectedInstrumentIds(method.acceptedPayments)
      : (catalog?.supportedPayments.map((payment) => payment.id) ?? []),
  )
  return { showUpi: ids.has('upi'), showRupay: ids.has('rupay') }
}

export const buildFeatureBullets = (
  method: PaymentMethod,
  currencySymbol: string,
): string[] => {
  const bullets: string[] = []

  if (method.extraChargeEnabled) {
    bullets.push(
      method.extraChargeType === 'percentage'
        ? `${method.extraChargeValue}% extra charge enabled`
        : `${currencySymbol}${method.extraChargeValue} extra charge enabled`,
    )
  }

  if (method.id === 'cod' && method.prePaymentEnabled) {
    bullets.push(
      method.prePaymentType === 'percentage'
        ? `${method.prePaymentValue}% pre-payment enabled`
        : `${currencySymbol}${method.prePaymentValue} pre-payment enabled`,
    )
  }

  if (method.id === 'cod') {
    bullets.push(...(method.features ?? []))
  }

  return bullets
}

export const isChargeFeatureBullet = (feature: string) =>
  feature.includes('extra charge enabled') || feature.includes('pre-payment enabled')

export const getUpiIdValidationError = (value: string): string | null => {
  const trimmed = value.trim()
  if (!trimmed) return 'Please enter your UPI ID'
  if (!trimmed.includes('@')) return 'Enter a valid UPI ID (e.g. yourname@paytm)'
  return null
}

export const hasEnabledOnlinePaymentMethod = (methods: PaymentMethod[]) =>
  methods.some((m) => m.id !== 'cod' && m.isEnabled)

export const isLastEnabledMethod = (methods: PaymentMethod[], methodId: string) => {
  const target = methods.find((m) => m.id === methodId)
  return Boolean(target?.isEnabled && methods.filter((m) => m.isEnabled).length === 1)
}

export const selectedInstrumentIds = (
  payments: PaymentMethod['acceptedPayments'],
): string[] => {
  if (!payments) return []
  const allowed = new Set(PAYMENT_INSTRUMENTS.map((option) => option.id))
  const seen = new Set<string>()
  const ids: string[] = []
  for (const entry of payments) {
    const id = typeof entry === 'string' ? entry.trim() : entry.id.trim()
    if (!id || !allowed.has(id) || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

/** Stable fingerprint for draft reset without object-identity churn. */
export const paymentMethodDraftKey = (method: PaymentMethod) =>
  [
    method.id,
    method.isEnabled,
    method.isConnected,
    method.label ?? '',
    method.description ?? '',
    method.sortOrder ?? '',
    method.upiId ?? '',
    method.upiRequireTransactionId,
    method.extraChargeEnabled,
    method.extraChargeType,
    method.extraChargeValue,
    method.prePaymentEnabled,
    method.prePaymentType,
    method.prePaymentValue,
    JSON.stringify(method.acceptedPayments ?? null),
  ].join('|')
