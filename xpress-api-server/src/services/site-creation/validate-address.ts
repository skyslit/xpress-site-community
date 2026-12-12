import type { BuiltStoreAddress } from './types'
import { getCountryByCode } from './countries'

type PostalLookupResult = {
  isValid: boolean
  state?: string
  district?: string
}

type PostalCodesModule = {
  find: (postalCode: string) => PostalLookupResult
}

let postalCodesPromise: Promise<PostalCodesModule> | null = null

const loadPostalCodes = (): Promise<PostalCodesModule> => {
  postalCodesPromise ??= import('postalcodes-india').then((mod) => ({ find: mod.find }))
  return postalCodesPromise
}

export async function validateAndBuildStoreAddress(
  input: unknown,
): Promise<{ error: string } | { storeAddress: BuiltStoreAddress }> {
  if (!input || typeof input !== 'object') {
    return { error: 'storeAddress is required' }
  }

  const { name, phone, fullAddress, city, pincode, countryCode } = input as Record<
    string,
    unknown
  >

  const country = getCountryByCode(typeof countryCode === 'string' ? countryCode : undefined)
  const isIndia = country.countryCode === 'IN'

  const trimmedName = typeof name === 'string' ? name.trim() : ''
  if (!trimmedName) return { error: 'name is required' }

  const trimmedPhone = typeof phone === 'string' ? phone.trim() : ''
  if (isIndia) {
    if (!/^[6-9]\d{9}$/.test(trimmedPhone)) {
      return { error: 'phone must be a valid 10-digit mobile number' }
    }
  } else if (!/^\d{7,15}$/.test(trimmedPhone)) {
    return { error: 'phone must be a valid phone number' }
  }

  const trimmedAddress = typeof fullAddress === 'string' ? fullAddress.trim() : ''
  if (!trimmedAddress) return { error: 'fullAddress is required' }

  const trimmedCity = typeof city === 'string' ? city.trim() : ''
  if (!trimmedCity) return { error: 'city is required' }

  const trimmedPincode = typeof pincode === 'string' ? pincode.trim() : ''
  let state = ''
  let district = ''

  if (isIndia) {
    if (!/^\d{6}$/.test(trimmedPincode)) {
      return { error: 'Pincode must be a valid 6-digit number' }
    }
    const postalcodes = await loadPostalCodes()
    const pinInfo = postalcodes.find(trimmedPincode)
    if (!pinInfo?.isValid || !pinInfo.state || !pinInfo.district) {
      return { error: 'Pincode is not valid' }
    }
    state = pinInfo.state
    district = pinInfo.district
  } else if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{1,11}$/.test(trimmedPincode)) {
    return { error: 'Postal / ZIP code is not valid' }
  }

  return {
    storeAddress: {
      name: trimmedName,
      phone: trimmedPhone,
      fullAddress: trimmedAddress,
      city: trimmedCity,
      pincode: trimmedPincode,
      state,
      district,
      country: country.countryName,
      countryCode: country.countryCode,
    },
  }
}
