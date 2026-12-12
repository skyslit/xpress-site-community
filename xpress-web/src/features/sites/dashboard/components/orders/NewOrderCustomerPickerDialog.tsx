import { useMemo, useState } from 'react'
import { PlusIcon, SearchIcon } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import type { SavedCustomer } from '@/features/sites/api/store-customers.schemas'
import { cn } from '@/lib/utils'
import { useCheckoutSettings } from '../../hooks/useCheckoutSettings'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useSavedCustomers } from '../../hooks/useStoreOrderExtras'
import { validateSavedCustomer } from '../../lib/in-app-sale/customer-validation'
import { NewOrderAddCustomerDialog } from './NewOrderAddCustomerDialog'

type NewOrderCustomerPickerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  requireAddress?: boolean
  onSelectCustomer: (customer: SavedCustomer) => void
  loading?: boolean
}

function formatCustomerAddressSnippet(customer: SavedCustomer): string {
  const addr = customer.deliveryAddress
  if (!addr) return ''
  return [addr.address, addr.city, addr.state, addr.pinCode].filter(Boolean).join(', ')
}

export const NewOrderCustomerPickerDialog = ({
  open,
  onOpenChange,
  siteId,
  requireAddress = true,
  onSelectCustomer,
  loading,
}: NewOrderCustomerPickerDialogProps) => {
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { country: siteCountry } = useSiteDashboardContext()
  const { data: customers, isPending } = useSavedCustomers(siteId)
  const { data: checkoutSettings } = useCheckoutSettings(siteId)
  const secondaryPhoneEnabled = checkoutSettings?.enableSecondaryPhone === true
  const secondaryPhoneRequired =
    secondaryPhoneEnabled && checkoutSettings?.secondaryPhoneRequired === true

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customers ?? []
    return (customers ?? []).filter((customer) => {
      const name = customer.customerInfo?.name?.toLowerCase() ?? ''
      const email = customer.customerInfo?.email?.toLowerCase() ?? ''
      const phone = customer.customerInfo?.phone?.toLowerCase() ?? ''
      return name.includes(q) || email.includes(q) || phone.includes(q)
    })
  }, [customers, search])

  const selectedCustomer = filtered.find((customer) => customer._id === selectedId)

  const handleConfirm = () => {
    if (!selectedCustomer) return
    if (secondaryPhoneRequired && !selectedCustomer.customerInfo?.secondaryPhone) {
      toast.error(
        'This customer has no secondary phone number, which your checkout settings require. Add them as a new customer with a secondary phone number.',
      )
      return
    }
    const validationError = validateSavedCustomer(selectedCustomer, requireAddress, siteCountry)
    if (validationError) {
      toast.error(validationError)
      return
    }
    onSelectCustomer(selectedCustomer)
    setSelectedId(null)
    onOpenChange(false)
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next)
          if (!next) setSelectedId(null)
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Select customer</DialogTitle>
            <DialogDescription>Choose a saved customer for this order.</DialogDescription>
          </DialogHeader>

          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <SearchIcon
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customers…"
                className="pl-9"
              />
            </div>
            <Button type="button" variant="outline" onClick={() => setAddOpen(true)}>
              <PlusIcon aria-hidden="true" />
              New
            </Button>
          </div>

          <div className="max-h-80 overflow-y-auto rounded-lg border border-border">
            {isPending ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                Loading customers…
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No customers found.</p>
            ) : (
              <ul className="divide-y divide-border">
                {filtered.map((customer) => {
                  const selected = selectedId === customer._id
                  const addressSnippet = formatCustomerAddressSnippet(customer)
                  return (
                    <li key={customer._id}>
                      <button
                        type="button"
                        disabled={loading}
                        className={cn(
                          'flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left transition-colors',
                          selected ? 'bg-primary/5' : 'hover:bg-muted/50',
                        )}
                        onClick={() => setSelectedId(customer._id)}
                      >
                        <span className="text-sm font-medium text-foreground">
                          {customer.customerInfo?.name ?? 'Unknown'}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {[customer.customerInfo?.email, customer.customerInfo?.phone]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        {addressSnippet ? (
                          <span className="text-xs text-muted-foreground">{addressSnippet}</span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!selectedCustomer || loading}
              onClick={handleConfirm}
            >
              Confirm selection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewOrderAddCustomerDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        siteId={siteId}
        requireAddress={requireAddress}
        secondaryPhoneEnabled={secondaryPhoneEnabled}
        secondaryPhoneRequired={secondaryPhoneRequired}
        onCreated={(customer) => {
          onSelectCustomer(customer)
          onOpenChange(false)
        }}
      />
    </>
  )
}
