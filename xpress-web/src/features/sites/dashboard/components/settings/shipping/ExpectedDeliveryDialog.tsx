import { useState } from 'react'
import { CalendarClockIcon, MinusIcon, PlusIcon, XIcon } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { dateFromTimeInput, formatTimeLabel } from '@/lib/date'
import { cn } from '@/lib/utils'
import {
  DISPATCH_DAY_CHIPS,
  EMPTY_DISPATCH_SETTINGS,
  EXPECTED_DELIVERY_OPTIONS,
  daysToExpectedOption,
  expectedOptionToDays,
  formatExpectedDeliveryDate,
  formatExpectedDeliveryDaysPreview,
  toggleDispatchDay,
  type DispatchSettings,
  type ExpectedDeliveryOptionKey,
} from '../../../lib/shipping-delivery'

type ExpectedDeliverySaveParams = {
  days: number
  hideExpectedDeliveryEta: boolean
  dispatchSettings?: DispatchSettings
}

type ExpectedDeliveryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  feeText?: string
  description?: string
  initialDays: number
  initialHideEta: boolean
  showDispatchSettings?: boolean
  initialDispatchSettings?: DispatchSettings
  onSave: (params: ExpectedDeliverySaveParams) => void
}

export const ExpectedDeliveryDialog = ({
  open,
  onOpenChange,
  title,
  feeText,
  description,
  initialDays,
  initialHideEta,
  showDispatchSettings = false,
  initialDispatchSettings,
  onSave,
}: ExpectedDeliveryDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      {open ? (
        <ExpectedDeliveryDialogBody
          title={title}
          feeText={feeText}
          description={description}
          initialDays={initialDays}
          initialHideEta={initialHideEta}
          showDispatchSettings={showDispatchSettings}
          initialDispatchSettings={initialDispatchSettings}
          onSave={(params) => {
            onSave(params)
            onOpenChange(false)
          }}
          onCancel={() => onOpenChange(false)}
        />
      ) : null}
    </DialogContent>
  </Dialog>
)

const ExpectedDeliveryDialogBody = ({
  title,
  feeText,
  description,
  initialDays,
  initialHideEta,
  showDispatchSettings,
  initialDispatchSettings,
  onSave,
  onCancel,
}: {
  title: string
  feeText?: string
  description?: string
  initialDays: number
  initialHideEta: boolean
  showDispatchSettings: boolean
  initialDispatchSettings?: DispatchSettings
  onSave: (params: ExpectedDeliverySaveParams) => void
  onCancel: () => void
}) => {
  const [selectedOption, setSelectedOption] = useState<ExpectedDeliveryOptionKey>(
    daysToExpectedOption(initialDays),
  )
  const [customDays, setCustomDays] = useState(
    initialDays !== 0 && initialDays !== 1 && initialDays !== 2 ? String(initialDays) : '',
  )
  const [hideEta, setHideEta] = useState(initialHideEta)
  const [dispatchSettings, setDispatchSettings] = useState(
    () => initialDispatchSettings ?? EMPTY_DISPATCH_SETTINGS,
  )
  const [pendingTime, setPendingTime] = useState('12:00')
  const [pendingTimeDirty, setPendingTimeDirty] = useState(false)

  const days = expectedOptionToDays(selectedOption, customDays)

  const bumpCustom = (delta: number) => {
    const n = Number.parseInt(customDays.trim(), 10)
    const next = Number.isNaN(n) ? Math.max(0, delta) : Math.max(0, n + delta)
    setCustomDays(String(next))
  }

  const addPendingTime = () => {
    const date = dateFromTimeInput(pendingTime)
    if (!date) return
    setDispatchSettings((prev) => ({
      ...prev,
      dispatchTime: [...prev.dispatchTime, date.toISOString()],
    }))
    setPendingTimeDirty(false)
  }

  const handleSave = () => {
    let nextDispatch = dispatchSettings
    if (showDispatchSettings && pendingTimeDirty) {
      const date = dateFromTimeInput(pendingTime)
      if (date) {
        nextDispatch = {
          ...dispatchSettings,
          dispatchTime: [...dispatchSettings.dispatchTime, date.toISOString()],
        }
      }
    }
    onSave({
      days,
      hideExpectedDeliveryEta: hideEta,
      ...(showDispatchSettings ? { dispatchSettings: nextDispatch } : {}),
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {showDispatchSettings ? 'Expected delivery & dispatch' : 'Expected delivery'}
        </DialogTitle>
        <DialogDescription>
          Choose how this option appears to customers at checkout.
        </DialogDescription>
      </DialogHeader>

      <div className="rounded-xl border border-border bg-muted/40 px-4 py-3.5">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
            <CalendarClockIcon className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-sm font-medium text-foreground">{title}</p>
              {feeText ? (
                <p className="shrink-0 text-sm font-medium text-foreground">{feeText}</p>
              ) : null}
            </div>
            {description ? (
              <p className="truncate text-xs text-muted-foreground">{description}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {hideEta
                ? 'Hidden on storefront'
                : `Expected delivery by ${formatExpectedDeliveryDate(days)} · ${formatExpectedDeliveryDaysPreview(days)}`}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-border px-4 py-3.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <Label htmlFor="hide-eta" className="text-sm font-medium">
            Hide expected delivery on storefront
          </Label>
          <p className="text-xs text-muted-foreground">
            Customers will not see a delivery date for this option.
          </p>
        </div>
        <Switch id="hide-eta" checked={hideEta} onCheckedChange={setHideEta} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Set expected delivery</p>
        <div role="radiogroup" aria-label="Expected delivery" className="grid gap-2">
          {EXPECTED_DELIVERY_OPTIONS.map((option) => {
            const selected = selectedOption === option.key
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedOption(option.key)}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-xl border px-3 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected
                    ? 'border-action/40 bg-action/5 text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted/40',
                )}
              >
                {option.label}
                <span
                  className={cn(
                    'flex size-4 items-center justify-center rounded-full border',
                    selected ? 'border-action' : 'border-muted-foreground/40',
                  )}
                  aria-hidden="true"
                >
                  {selected ? <span className="size-2 rounded-full bg-action" /> : null}
                </span>
              </button>
            )
          })}
        </div>

        {selectedOption === 'custom' && (
          <div className="space-y-2 pt-1">
            <Label htmlFor="custom-days">Number of days</Label>
            <div className="flex items-center gap-2">
              <Input
                id="custom-days"
                inputMode="numeric"
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 5"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => bumpCustom(-1)}
                aria-label="Decrease days"
              >
                <MinusIcon />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => bumpCustom(1)}
                aria-label="Increase days"
              >
                <PlusIcon />
              </Button>
            </div>
          </div>
        )}
      </div>

      {showDispatchSettings ? (
        <div className="space-y-4 border-t border-border pt-4">
          <div>
            <p className="text-sm font-medium text-foreground">Dispatch settings</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Days and times you ship orders. Used for storefront ETA and the order-before timer.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Dispatch days</Label>
            <p className="text-xs text-muted-foreground">Select the days you dispatch orders.</p>
            <div className="grid grid-cols-4 gap-2">
              {DISPATCH_DAY_CHIPS.map(({ value, label }) => {
                const selected = dispatchSettings.dispatchDays.includes(value)
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      setDispatchSettings((prev) => ({
                        ...prev,
                        dispatchDays: toggleDispatchDay(prev.dispatchDays, value),
                      }))
                    }
                    className={cn(
                      'cursor-pointer rounded-full border px-2 py-2 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'border-action/40 bg-action/10 text-action'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted/40',
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Dispatch time</Label>
            <p className="text-xs text-muted-foreground">
              Add one or more times of day when orders go out.
            </p>
            {dispatchSettings.dispatchTime.map((iso, index) => (
              <div
                key={`${iso}-${index}`}
                className="flex items-center justify-between rounded-xl border border-border px-3 py-2.5"
              >
                <span className="text-sm text-foreground">{formatTimeLabel(iso)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground"
                  aria-label={`Remove ${formatTimeLabel(iso)}`}
                  onClick={() =>
                    setDispatchSettings((prev) => ({
                      ...prev,
                      dispatchTime: prev.dispatchTime.filter((_, i) => i !== index),
                    }))
                  }
                >
                  <XIcon className="size-4" />
                </Button>
              </div>
            ))}
            <div
              className={cn(
                'flex items-center gap-2',
                dispatchSettings.dispatchTime.length === 0 &&
                  'rounded-xl border border-dashed border-border bg-muted/30 p-3',
              )}
            >
              <Input
                type="time"
                value={pendingTime}
                onChange={(e) => {
                  setPendingTime(e.target.value)
                  setPendingTimeDirty(true)
                }}
                aria-label="New dispatch time"
              />
              <Button type="button" variant="outline" onClick={addPendingTime}>
                <PlusIcon className="size-4" aria-hidden="true" />
                Add
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="timer-before">Show timer before</Label>
            <p className="text-xs text-muted-foreground">
              Storefront timer starts this many hours before the next dispatch time. Set 0 to turn
              the timer off.
            </p>
            <div className="flex items-stretch overflow-hidden rounded-lg border border-border">
              <Input
                id="timer-before"
                inputMode="numeric"
                value={dispatchSettings.timerBeforeInHours}
                onChange={(e) =>
                  setDispatchSettings((prev) => ({
                    ...prev,
                    timerBeforeInHours: e.target.value.replace(/\D/g, ''),
                  }))
                }
                placeholder="e.g. 2"
                className="rounded-none border-0 shadow-none focus-visible:ring-0"
              />
              <span className="flex min-w-12 items-center justify-center border-l border-border bg-muted/50 px-3 text-sm text-muted-foreground">
                hr
              </span>
            </div>
          </div>
        </div>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={handleSave}>
          Save
        </Button>
      </DialogFooter>
    </>
  )
}
