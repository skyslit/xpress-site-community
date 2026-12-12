const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length === 0 || EMAIL_REGEX.test(trimmed)
}

export function isValidPhone(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length === 0) return true
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 6 || digits.length > 15) return false
  return true
}

export function isSamePhone(a: string, b: string): boolean {
  const x = a.replace(/\D/g, '')
  const y = b.replace(/\D/g, '')
  if (!x || !y) return false
  return x.length >= y.length ? x.endsWith(y) : y.endsWith(x)
}

export function isIndia(country: string): boolean {
  const c = country.trim().toUpperCase()
  return c === 'IN' || c === 'INDIA'
}

export function isValidPinCode(value: string, country: string): boolean {
  const code = value.trim()
  if (code.length === 0) return true
  if (isIndia(country)) return /^\d{6}$/.test(code)
  return /^[A-Za-z0-9][A-Za-z0-9\s-]{1,11}$/.test(code)
}

export function getPinCodeErrorText(country: string): string {
  return isIndia(country)
    ? 'Enter a valid 6-digit PIN code'
    : 'Enter a valid postal / ZIP code'
}

export type CustomerFormValues = {
  name: string
  email: string
  phone: string
  secondaryPhone: string
  address: string
  city: string
  state: string
  pinCode: string
  country: string
}

export type ValidateCustomerOptions = {
  requireAddress?: boolean
  secondaryPhoneRequired?: boolean
}

export function validateCustomerForm(
  values: CustomerFormValues,
  options: ValidateCustomerOptions = {},
): string | null {
  const requireAddress = options.requireAddress !== false
  const india = isIndia(values.country)

  if (!values.name.trim()) return 'Customer name is required'
  if (!values.email.trim() && !values.phone.trim()) return 'Email or phone is required'
  if (!isValidEmail(values.email)) return 'Enter a valid email address'
  if (!isValidPhone(values.phone)) return 'Enter a valid phone number'

  const secondaryPhone = values.secondaryPhone.trim()
  if (options.secondaryPhoneRequired && !secondaryPhone) return 'Secondary phone number is required'
  if (!isValidPhone(secondaryPhone)) return 'Enter a valid secondary phone number'
  if (isSamePhone(secondaryPhone, values.phone)) {
    return 'Secondary phone number must be different from the phone number'
  }

  if (!requireAddress) return null

  if (!values.address.trim()) return 'Address is required'
  if (!values.city.trim()) return 'City is required'
  if (india && !values.state.trim()) return 'State is required'
  if (!values.pinCode.trim()) {
    return india ? 'PIN code is required' : 'Postal / ZIP code is required'
  }
  if (!values.country.trim()) return 'Country is required'
  if (!isValidPinCode(values.pinCode, values.country)) return getPinCodeErrorText(values.country)
  return null
}

export function validateSavedCustomer(
  customer: {
    customerInfo?: { name?: string; email?: string; phone?: string; secondaryPhone?: string }
    deliveryAddress?: {
      name?: string
      address?: string
      city?: string
      state?: string
      pinCode?: string
      country?: string
      phone?: string
    }
  },
  requireAddress: boolean,
  fallbackCountry: string,
): string | null {
  const info = customer.customerInfo ?? {}
  const addr = customer.deliveryAddress ?? {}
  return validateCustomerForm(
    {
      name: info.name?.trim() || addr.name?.trim() || '',
      email: info.email?.trim() || '',
      phone: info.phone?.trim() || addr.phone?.trim() || '',
      secondaryPhone: info.secondaryPhone?.trim() || '',
      address: addr.address?.trim() || '',
      city: addr.city?.trim() || '',
      state: addr.state?.trim() || '',
      pinCode: addr.pinCode?.trim() || '',
      country: addr.country?.trim() || fallbackCountry,
    },
    { requireAddress },
  )
}
