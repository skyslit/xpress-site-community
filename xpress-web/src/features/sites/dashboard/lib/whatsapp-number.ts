/** Dial codes used to split stored digits into country + local (longest match first). */
export const WHATSAPP_DIAL_CODES = [
  '880',
  '971',
  '966',
  '254',
  '234',
  '91',
  '94',
  '92',
  '86',
  '84',
  '82',
  '81',
  '66',
  '65',
  '63',
  '62',
  '61',
  '60',
  '55',
  '52',
  '49',
  '44',
  '39',
  '34',
  '33',
  '31',
  '27',
  '20',
  '7',
  '1',
] as const

const DIAL_CODES_BY_LENGTH = [...WHATSAPP_DIAL_CODES].sort((a, b) => b.length - a.length)

export const DEFAULT_WHATSAPP_DIAL_CODE = '91'

export type ParsedWhatsAppNumber = {
  countryCode: string
  phoneNumber: string
}

export const parseWhatsAppNumber = (raw: string): ParsedWhatsAppNumber => {
  const cleaned = raw.replace(/\D/g, '')
  if (!cleaned) {
    return { countryCode: DEFAULT_WHATSAPP_DIAL_CODE, phoneNumber: '' }
  }

  for (const code of DIAL_CODES_BY_LENGTH) {
    if (cleaned.startsWith(code) && cleaned.length >= code.length + 5) {
      return { countryCode: code, phoneNumber: cleaned.slice(code.length) }
    }
  }

  return { countryCode: DEFAULT_WHATSAPP_DIAL_CODE, phoneNumber: cleaned }
}

export const formatWhatsAppForStorage = (
  countryCode: string,
  phoneNumber: string,
): string => {
  const dial = countryCode.replace(/\D/g, '')
  const phone = phoneNumber.replace(/\D/g, '')
  if (!phone) return ''
  return dial + phone
}

export const formatWhatsAppForDisplay = (raw: string): string => {
  const parsed = parseWhatsAppNumber(raw)
  if (!parsed.phoneNumber) return ''
  return `+${parsed.countryCode} ${parsed.phoneNumber}`
}

export const validateWhatsAppInput = (
  countryCode: string,
  phoneNumber: string,
): string | null => {
  const dial = countryCode.replace(/\D/g, '')
  const phone = phoneNumber.replace(/\D/g, '')

  if (!phone) return null

  if (!dial) {
    return 'Please enter a country code (e.g. 91).'
  }

  if (phone.length <= 5) {
    return 'Please enter a number with more than 5 digits.'
  }

  if (dial.length + phone.length > 15) {
    return 'WhatsApp number must be 15 digits or fewer.'
  }

  return null
}
