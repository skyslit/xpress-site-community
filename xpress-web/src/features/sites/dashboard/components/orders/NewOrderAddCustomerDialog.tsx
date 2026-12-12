import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { SavedCustomer } from '@/features/sites/api/store-customers.schemas'
import { useSaveSavedCustomer } from '../../hooks/useStoreOrderExtras'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { isIndia, validateCustomerForm } from '../../lib/in-app-sale/customer-validation'

type NewOrderAddCustomerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  requireAddress?: boolean
  secondaryPhoneEnabled: boolean
  secondaryPhoneRequired: boolean
  onCreated: (customer: SavedCustomer) => void
}

export const NewOrderAddCustomerDialog = ({
  open,
  onOpenChange,
  siteId,
  requireAddress = true,
  secondaryPhoneEnabled,
  secondaryPhoneRequired,
  onCreated,
}: NewOrderAddCustomerDialogProps) => {
  const { country: siteCountry } = useSiteDashboardContext()
  const saveCustomer = useSaveSavedCustomer(siteId)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [secondaryPhone, setSecondaryPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [pinCode, setPinCode] = useState('')
  const [country, setCountry] = useState(siteCountry)
  const [validationError, setValidationError] = useState<string | null>(null)
  const isIndiaCountry = isIndia(country)

  const reset = () => {
    setName('')
    setEmail('')
    setPhone('')
    setSecondaryPhone('')
    setAddress('')
    setCity('')
    setState('')
    setPinCode('')
    setCountry(siteCountry)
    setValidationError(null)
  }

  const handleSave = async () => {
    const secondary = secondaryPhone.trim()
    const error = validateCustomerForm(
      {
        name,
        email,
        phone,
        secondaryPhone: secondary,
        address,
        city,
        state: isIndiaCountry ? state : '',
        pinCode,
        country,
      },
      { requireAddress, secondaryPhoneRequired },
    )
    if (error) {
      setValidationError(error)
      return
    }

    try {
      const customer = await saveCustomer.mutateAsync({
        customerInfo: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          ...(secondary ? { secondaryPhone: secondary } : {}),
        },
        deliveryAddress: {
          name: name.trim(),
          address: address.trim(),
          city: city.trim(),
          state: isIndiaCountry ? state.trim() : '',
          pinCode: pinCode.trim(),
          country: country.trim(),
          phone: phone.trim(),
        },
      })
      toast.success('Customer saved')
      reset()
      onOpenChange(false)
      onCreated(customer)
    } catch {
      toast.error('Could not save customer')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) reset()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription>Save a customer for reuse in manual orders.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <Field>
            <FieldLabel htmlFor="customer-name">Name</FieldLabel>
            <Input id="customer-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="customer-email">Email</FieldLabel>
            <Input id="customer-email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="customer-phone">Phone</FieldLabel>
            <Input id="customer-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          {secondaryPhoneEnabled ? (
            <Field>
              <FieldLabel htmlFor="customer-secondary-phone">
                {secondaryPhoneRequired ? 'Secondary phone' : 'Secondary phone (optional)'}
              </FieldLabel>
              <Input
                id="customer-secondary-phone"
                value={secondaryPhone}
                onChange={(e) => setSecondaryPhone(e.target.value)}
              />
            </Field>
          ) : null}
          <Field>
            <FieldLabel htmlFor="customer-address">Address</FieldLabel>
            <Input
              id="customer-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>
          <div className={`grid gap-3 ${isIndiaCountry ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Field>
              <FieldLabel htmlFor="customer-city">City</FieldLabel>
              <Input id="customer-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </Field>
            {isIndiaCountry ? (
              <Field>
                <FieldLabel htmlFor="customer-state">State</FieldLabel>
                <Input
                  id="customer-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                />
              </Field>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="customer-pin">
                {isIndiaCountry ? 'PIN code' : 'Postal / ZIP code'}
              </FieldLabel>
              <Input
                id="customer-pin"
                value={pinCode}
                onChange={(e) => {
                  const next = e.target.value
                  setPinCode(
                    isIndiaCountry ? next.replace(/\D/g, '').slice(0, 6) : next.slice(0, 12),
                  )
                }}
                inputMode={isIndiaCountry ? 'numeric' : 'text'}
                maxLength={isIndiaCountry ? 6 : 12}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="customer-country">Country</FieldLabel>
              <Input
                id="customer-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
            </Field>
          </div>
          {validationError ? <p className="text-sm text-destructive">{validationError}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saveCustomer.isPending}>
            Save customer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
