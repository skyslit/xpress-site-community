import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { FormBanner } from '@/components/common/FormBanner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  storeAddressFormSchema,
  type StoreAddressFormValues,
} from '../../api/sites.schemas'
import { COUNTRIES, getCountryByCode } from '../../data/countries'
import { SetupStepFooter } from './SetupStepFooter'

type StoreAddressStepProps = {
  defaultValues: Partial<StoreAddressFormValues>
  error: string | null
  onSubmit: (values: StoreAddressFormValues) => void
}

const inputClassName =
  'font-plex h-12 w-full min-w-0 rounded-lg border border-border bg-background px-4 text-base font-normal shadow-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-0'

export const StoreAddressStep = ({
  defaultValues,
  error,
  onSubmit,
}: StoreAddressStepProps) => {
  const [countryModalOpen, setCountryModalOpen] = useState(false)
  const [countrySearch, setCountrySearch] = useState('')
  const selectedCountryItemRef = useRef<HTMLButtonElement | null>(null)

  const form = useForm<StoreAddressFormValues>({
    resolver: zodResolver(storeAddressFormSchema),
    defaultValues: {
      firstName: defaultValues.firstName ?? '',
      lastName: defaultValues.lastName ?? '',
      phone: defaultValues.phone ?? '',
      fullAddress: defaultValues.fullAddress ?? '',
      city: defaultValues.city ?? '',
      pincode: defaultValues.pincode ?? '',
      countryCode: defaultValues.countryCode ?? 'IN',
    },
  })

  const values = useWatch({ control: form.control })
  const selectedCountry = getCountryByCode(values.countryCode)
  const isIndia = values.countryCode === 'IN'
  const q = countrySearch.trim().toLowerCase()
  const filteredCountries = q
    ? COUNTRIES.filter(
        (c) =>
          c.countryName.toLowerCase().includes(q) ||
          c.countryCode.toLowerCase().includes(q),
      )
    : COUNTRIES

  const setField = (name: keyof StoreAddressFormValues, value: string) => {
    form.setValue(name, value, { shouldValidate: true })
  }

  useEffect(() => {
    if (!countryModalOpen || q) return
    requestAnimationFrame(() => {
      selectedCountryItemRef.current?.scrollIntoView({ block: 'center' })
    })
  }, [countryModalOpen, q])

  return (
    <>
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-6 sm:px-10 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="mx-auto w-full max-w-lg pb-4">
            <div className="flex flex-col items-center text-center">
              <h1 className="font-bricolage text-balance text-[1.625rem] leading-tight font-medium tracking-tight text-foreground sm:text-[2rem]">
                Where is your business based on?
              </h1>
              <p className="font-plex mt-3 max-w-md text-sm leading-snug font-normal text-muted-foreground">
                This will help us create the best website experience for you.
              </p>
            </div>

            <FormBanner message={error} className="mt-6" />

            <div className="mt-8 space-y-5">
              <Field data-invalid={Boolean(form.formState.errors.countryCode)}>
                <FieldLabel className="font-jakarta font-semibold">Country</FieldLabel>
                <button
                  type="button"
                  className={`${inputClassName} mt-2 flex items-center justify-between text-left`}
                  onClick={() => {
                    setCountrySearch('')
                    setCountryModalOpen(true)
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true">{selectedCountry.flagEmoji}</span>
                    <span>{selectedCountry.countryName}</span>
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </button>
                <FieldError>{form.formState.errors.countryCode?.message}</FieldError>
              </Field>

              <div>
                <FieldLabel className="font-jakarta font-semibold">Contact name</FieldLabel>
                <FieldGroup className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Field data-invalid={Boolean(form.formState.errors.firstName)}>
                    <Input
                      id="firstName"
                      autoComplete="given-name"
                      placeholder="First name"
                      aria-label="First name"
                      className={inputClassName}
                      value={values.firstName ?? ''}
                      onChange={(e) => setField('firstName', e.target.value)}
                    />
                    <FieldError>{form.formState.errors.firstName?.message}</FieldError>
                  </Field>
                  <Field data-invalid={Boolean(form.formState.errors.lastName)}>
                    <Input
                      id="lastName"
                      autoComplete="family-name"
                      placeholder="Last name"
                      aria-label="Last name"
                      className={inputClassName}
                      value={values.lastName ?? ''}
                      onChange={(e) => setField('lastName', e.target.value)}
                    />
                    <FieldError>{form.formState.errors.lastName?.message}</FieldError>
                  </Field>
                </FieldGroup>
              </div>

              <Field data-invalid={Boolean(form.formState.errors.phone)}>
                <FieldLabel htmlFor="phone" className="font-jakarta font-semibold">
                  Phone number
                </FieldLabel>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder={isIndia ? '10-digit mobile number' : 'Phone number'}
                  maxLength={isIndia ? 10 : 15}
                  className={inputClassName}
                  value={values.phone ?? ''}
                  onChange={(e) =>
                    setField(
                      'phone',
                      e.target.value.replace(/\D/g, '').slice(0, isIndia ? 10 : 15),
                    )
                  }
                />
                <FieldError>{form.formState.errors.phone?.message}</FieldError>
              </Field>

              <Field data-invalid={Boolean(form.formState.errors.fullAddress)}>
                <FieldLabel htmlFor="fullAddress" className="font-jakarta font-semibold">
                  Street address
                </FieldLabel>
                <Input
                  id="fullAddress"
                  autoComplete="street-address"
                  placeholder="House no., building, street, area"
                  className={inputClassName}
                  value={values.fullAddress ?? ''}
                  onChange={(e) => setField('fullAddress', e.target.value)}
                />
                <FieldError>{form.formState.errors.fullAddress?.message}</FieldError>
              </Field>

              <FieldGroup className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={Boolean(form.formState.errors.city)}>
                  <FieldLabel htmlFor="city" className="font-jakarta font-semibold">
                    City
                  </FieldLabel>
                  <Input
                    id="city"
                    autoComplete="address-level2"
                    placeholder="Enter city"
                    className={inputClassName}
                    value={values.city ?? ''}
                    onChange={(e) => setField('city', e.target.value)}
                  />
                  <FieldError>{form.formState.errors.city?.message}</FieldError>
                </Field>
                <Field data-invalid={Boolean(form.formState.errors.pincode)}>
                  <FieldLabel htmlFor="pincode" className="font-jakarta font-semibold">
                    {isIndia ? 'Pincode' : 'Postal / ZIP code'}
                  </FieldLabel>
                  <Input
                    id="pincode"
                    inputMode={isIndia ? 'numeric' : 'text'}
                    autoComplete="postal-code"
                    placeholder={isIndia ? '6-digit pincode' : 'Postal / ZIP code'}
                    maxLength={isIndia ? 6 : 12}
                    className={inputClassName}
                    value={values.pincode ?? ''}
                    onChange={(e) =>
                      setField(
                        'pincode',
                        isIndia
                          ? e.target.value.replace(/\D/g, '').slice(0, 6)
                          : e.target.value.slice(0, 12),
                      )
                    }
                  />
                  <FieldError>{form.formState.errors.pincode?.message}</FieldError>
                </Field>
              </FieldGroup>
            </div>
          </div>
        </div>

        <SetupStepFooter continueType="submit" />
      </form>

      <Dialog
        open={countryModalOpen}
        onOpenChange={(open) => {
          setCountryModalOpen(open)
          if (!open) setCountrySearch('')
        }}
      >
        <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          <DialogHeader className="border-b border-border px-5 py-4">
            <DialogTitle className="font-bricolage text-lg">Select country</DialogTitle>
          </DialogHeader>
          <div className="border-b border-border px-5 py-3">
            <div className="flex h-11 items-center gap-2 rounded-lg bg-muted/60 px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <Input
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country..."
                className="h-auto border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                autoFocus
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            {filteredCountries.map((country) => {
              const selected = country.countryCode === values.countryCode
              return (
                <button
                  key={country.countryCode}
                  ref={selected ? selectedCountryItemRef : undefined}
                  type="button"
                  className={`font-plex flex h-[52px] w-full items-center justify-between rounded-[10px] px-3.5 text-left text-base hover:bg-[#F3F3F3] ${
                    selected ? 'bg-[#F3F3F3] font-medium' : 'font-normal'
                  }`}
                  onClick={() => {
                    setField('countryCode', country.countryCode)
                    setCountryModalOpen(false)
                    setCountrySearch('')
                  }}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3 pr-3">
                    <span className="text-xl leading-none" aria-hidden="true">
                      {country.flagEmoji}
                    </span>
                    <span className="truncate">{country.countryName}</span>
                  </span>
                  {selected ? (
                    <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[#0D0D0D]">
                      <Check className="size-4 text-white" strokeWidth={3} />
                    </span>
                  ) : null}
                </button>
              )
            })}
            {filteredCountries.length === 0 ? (
              <p className="font-plex px-3 py-6 text-center text-sm text-muted-foreground">
                No countries found
              </p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
