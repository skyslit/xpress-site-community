import { useState } from 'react'
import { MapPinIcon, PencilIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  getStoreAddressFieldError,
  isStoreAddressFormValid,
  storeAddressToFormValues,
  type StoreAddress,
  type StoreAddressFormValues,
} from '../../../lib/shipping-delivery'

type StoreAddressCardProps = {
  address: StoreAddress | null
  onSave: (values: StoreAddressFormValues) => void | Promise<void>
  saving?: boolean
  isIndia: boolean
}

export const StoreAddressCard = ({
  address,
  onSave,
  saving = false,
  isIndia,
}: StoreAddressCardProps) => {
  const [dialogOpen, setDialogOpen] = useState(false)
  const hasAddress = Boolean(address?.pincode?.trim())

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">Store Location</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">
          Specify the location from where you pack and ship once an order is received.
        </p>
      </div>

      {!hasAddress && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>No store address added yet.</AlertTitle>
          <AlertDescription>
            A valid store address is required to calculate location-based shipping rates for your
            customers.
          </AlertDescription>
        </Alert>
      )}

      {hasAddress && address ? (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-4 text-left shadow-sm transition-[border-color,box-shadow] hover:border-foreground/25 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
            <MapPinIcon className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-muted-foreground">Items will be shipped from</p>
              <PencilIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
            {address.name ? (
              <p className="truncate text-sm font-medium text-foreground">{address.name}</p>
            ) : null}
            {(address.city || address.district || address.state) && (
              <p className="truncate text-sm text-foreground">
                {[address.city, address.district, address.state].filter(Boolean).join(', ')}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {address.fullAddress}
              {address.pincode ? `, ${address.pincode}` : ''}
            </p>
            {address.phone ? (
              <p className="text-xs text-muted-foreground">Ph: {address.phone}</p>
            ) : null}
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-4 py-3.5 text-sm font-medium text-action transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          Add address
        </button>
      )}

      <StoreAddressDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        address={address}
        saving={saving}
        isIndia={isIndia}
        onSave={async (values) => {
          await onSave(values)
          setDialogOpen(false)
        }}
      />
    </section>
  )
}

type StoreAddressDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  address: StoreAddress | null
  onSave: (values: StoreAddressFormValues) => void | Promise<void>
  saving?: boolean
  isIndia: boolean
}

const StoreAddressDialog = ({
  open,
  onOpenChange,
  address,
  onSave,
  saving = false,
  isIndia,
}: StoreAddressDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      {open ? (
        <StoreAddressDialogBody
          address={address}
          onSave={onSave}
          onCancel={() => onOpenChange(false)}
          saving={saving}
          isIndia={isIndia}
        />
      ) : null}
    </DialogContent>
  </Dialog>
)

const StoreAddressDialogBody = ({
  address,
  onSave,
  onCancel,
  saving = false,
  isIndia,
}: {
  address: StoreAddress | null
  onSave: (values: StoreAddressFormValues) => void | Promise<void>
  onCancel: () => void
  saving?: boolean
  isIndia: boolean
}) => {
  const [values, setValues] = useState<StoreAddressFormValues>(() =>
    storeAddressToFormValues(address),
  )
  const [showErrors, setShowErrors] = useState(false)

  const setField = (field: keyof StoreAddressFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    if (!isStoreAddressFormValid(values, isIndia)) {
      setShowErrors(true)
      return
    }
    await onSave({
      name: values.name.trim(),
      phone: values.phone.trim(),
      fullAddress: values.fullAddress.trim(),
      city: values.city.trim(),
      pincode: values.pincode.trim(),
    })
  }

  const errorFor = (field: keyof StoreAddressFormValues) =>
    showErrors ? getStoreAddressFieldError(field, values[field], isIndia) : null

  return (
    <>
      <DialogHeader>
        <DialogTitle>Store address</DialogTitle>
        <DialogDescription>
          This address is used to calculate location-based shipping rates.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-4">
        <Field data-invalid={Boolean(errorFor('name'))}>
          <FieldLabel htmlFor="store-name">Contact name</FieldLabel>
          <Input
            id="store-name"
            value={values.name}
            onChange={(e) => setField('name', e.target.value)}
            autoComplete="name"
          />
          <FieldError>{errorFor('name')}</FieldError>
        </Field>

        <Field data-invalid={Boolean(errorFor('phone'))}>
          <FieldLabel htmlFor="store-phone">
            {isIndia ? 'Mobile number' : 'Phone number'}
          </FieldLabel>
          <Input
            id="store-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={values.phone}
            onChange={(e) =>
              setField(
                'phone',
                isIndia
                  ? e.target.value.replace(/\D/g, '').slice(0, 10)
                  : e.target.value.replace(/\D/g, '').slice(0, 15),
              )
            }
          />
          <FieldError>{errorFor('phone')}</FieldError>
        </Field>

        <Field data-invalid={Boolean(errorFor('fullAddress'))}>
          <FieldLabel htmlFor="store-full-address">Full address</FieldLabel>
          <Textarea
            id="store-full-address"
            value={values.fullAddress}
            onChange={(e) => setField('fullAddress', e.target.value)}
            autoComplete="street-address"
          />
          <FieldError>{errorFor('fullAddress')}</FieldError>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={Boolean(errorFor('city'))}>
            <FieldLabel htmlFor="store-city">City</FieldLabel>
            <Input
              id="store-city"
              value={values.city}
              onChange={(e) => setField('city', e.target.value)}
              autoComplete="address-level2"
            />
            <FieldError>{errorFor('city')}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errorFor('pincode'))}>
            <FieldLabel htmlFor="store-pincode">
              {isIndia ? 'Pincode' : 'Postal / ZIP code'}
            </FieldLabel>
            <Input
              id="store-pincode"
              inputMode={isIndia ? 'numeric' : 'text'}
              autoComplete="postal-code"
              autoCapitalize={isIndia ? undefined : 'characters'}
              value={values.pincode}
              onChange={(e) =>
                setField(
                  'pincode',
                  isIndia
                    ? e.target.value.replace(/\D/g, '').slice(0, 6)
                    : e.target.value.slice(0, 12),
                )
              }
            />
            <FieldError>{errorFor('pincode')}</FieldError>
          </Field>
        </div>
      </FieldGroup>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void handleSave()}
          loading={saving}
        >
          Save changes
        </Button>
      </DialogFooter>
    </>
  )
}
