import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deepEqual } from '@/lib/deep-equal'
import { apiErrorMessage } from '@/lib/http/errors'
import type { AddressContact } from '@/features/sites/api/address-contact.schemas'
import { DesignField } from '../../components/design/DesignField'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useAddressContact,
  useUpdateAddressContact,
} from '../../hooks/useAddressContact'

const AddressContactSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: addressContact,
    isPending,
    isError,
    refetch,
  } = useAddressContact(siteId)
  const updateAddressContact = useUpdateAddressContact(siteId)

  usePageTitle(`Address & Contact · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading address & contact" />
  }

  if (isError || !addressContact) {
    return (
      <ErrorState
        title="Couldn't load address & contact"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <AddressContactForm
      key={siteId}
      slug={slug}
      initial={addressContact}
      saving={updateAddressContact.isPending}
      onSave={updateAddressContact.mutateAsync}
    />
  )
}

type AddressContactFormProps = {
  slug: string
  initial: AddressContact
  saving: boolean
  onSave: (next: AddressContact) => Promise<AddressContact>
}

const AddressContactForm = ({
  slug,
  initial,
  saving,
  onSave,
}: AddressContactFormProps) => {
  const [baseline, setBaseline] = useState(initial)
  const [form, setForm] = useState<AddressContact>(initial)

  const isDirty = !deepEqual(form, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const handleSave = async () => {
    try {
      const saved = await onSave(form)
      setBaseline(saved)
      setForm(saved)
      toast.success('Address & contact saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save address & contact'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Address & Contact' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Address & Contact Info
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Store address and contact details shown on your site.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              className="gap-2"
              disabled={saving || !isDirty}
              loading={saving}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>
          <SettingsCard title="Address">
            <DesignField id="address-line1" label="Address line 1">
              <Input
                id="address-line1"
                value={form.address.addressLine1}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    address: { ...prev.address, addressLine1: e.target.value },
                  }))
                }
                placeholder="Street address"
              />
            </DesignField>
            <DesignField id="address-line2" label="Address line 2">
              <Input
                id="address-line2"
                value={form.address.addressLine2}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    address: { ...prev.address, addressLine2: e.target.value },
                  }))
                }
                placeholder="Apartment, suite, etc. (optional)"
              />
            </DesignField>
            <DesignField id="city" label="City">
              <Input
                id="city"
                value={form.address.city}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    address: { ...prev.address, city: e.target.value },
                  }))
                }
                placeholder="City"
              />
            </DesignField>
            <DesignField id="state" label="State">
              <Input
                id="state"
                value={form.address.state}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    address: { ...prev.address, state: e.target.value },
                  }))
                }
                placeholder="State"
              />
            </DesignField>
            <DesignField id="pin" label="Pin code">
              <Input
                id="pin"
                value={form.address.pin}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    address: { ...prev.address, pin: e.target.value },
                  }))
                }
                placeholder="PIN / ZIP"
                inputMode="numeric"
              />
            </DesignField>
          </SettingsCard>

          <SettingsCard title="Contact">
            <DesignField id="contact-email" label="Email">
              <Input
                id="contact-email"
                type="email"
                inputMode="email"
                value={form.contact.email}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, email: e.target.value },
                  }))
                }
                placeholder="hello@example.com"
                autoComplete="email"
              />
            </DesignField>
            <DesignField id="contact-phone" label="Phone">
              <Input
                id="contact-phone"
                type="tel"
                inputMode="numeric"
                value={form.contact.phone}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      phone: e.target.value.replace(/\D/g, ''),
                    },
                  }))
                }
                placeholder="Phone number"
                autoComplete="tel"
              />
            </DesignField>
          </SettingsCard>
      </div>
      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saving || !isDirty}
        loading={saving}
        onSave={() => void handleSave()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </div>
  )
}

export default AddressContactSection
