import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { addDays, endOfDay, format, startOfDay } from 'date-fns'
import { CalendarIcon, CheckIcon, CopyIcon, TriangleAlertIcon } from 'lucide-react'
import { FormBanner } from '@/components/common/FormBanner'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  API_KEY_DESCRIPTION_MAX_LENGTH,
  API_KEY_EXPIRY_PRESETS,
  API_KEY_MAX_LIFETIME_DAYS,
  createApiKeyFormSchema,
  type CreateApiKeyFormValues,
  type CreateApiKeyPayload,
  type CreatedApiKey,
} from '@/features/sites/api/api-keys.schemas'

const DAY_MS = 24 * 60 * 60 * 1000

const defaultValues: CreateApiKeyFormValues = {
  description: '',
  expiryChoice: '30',
  customExpiryDate: undefined,
}

/** Resolves the form's expiry choice to the instant the key stops working. */
const resolveExpiry = (values: CreateApiKeyFormValues, now = new Date()): Date => {
  const latest = new Date(now.getTime() + API_KEY_MAX_LIFETIME_DAYS * DAY_MS)
  if (values.expiryChoice === 'custom' && values.customExpiryDate) {
    const end = endOfDay(values.customExpiryDate)
    return end.getTime() > latest.getTime() ? latest : end
  }
  return new Date(now.getTime() + Number(values.expiryChoice) * DAY_MS)
}

const formatExpiry = (date: Date) => format(date, "d MMM yyyy, h:mm a")

/** Holds the one-time secret in state: give it a new `key` on each open so nothing carries over. */
type CreateApiKeyDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  loading?: boolean
  onCreate: (payload: CreateApiKeyPayload) => Promise<CreatedApiKey>
}

export const CreateApiKeyDialog = ({
  open,
  onOpenChange,
  loading = false,
  onCreate,
}: CreateApiKeyDialogProps) => {
  const [serverError, setServerError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedApiKey | null>(null)
  const [copied, setCopied] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)

  const form = useForm<CreateApiKeyFormValues>({
    resolver: zodResolver(createApiKeyFormSchema),
    defaultValues,
  })

  const values = useWatch({ control: form.control }) as CreateApiKeyFormValues
  const expiryChoice = values.expiryChoice

  const onSubmit = form.handleSubmit(async (formValues) => {
    setServerError(null)
    try {
      const result = await onCreate({
        description: formValues.description.trim(),
        expiresAt: resolveExpiry(formValues).toISOString(),
      })
      setCreated(result)
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Failed to create API key'))
    }
  })

  const copySecret = async () => {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.secret)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setServerError('Could not copy. Select the key and copy it manually.')
    }
  }

  const { errors } = form.formState
  const today = startOfDay(new Date())
  const lastSelectableDay = addDays(today, API_KEY_MAX_LIFETIME_DAYS)
  const previewExpiry =
    expiryChoice !== 'custom' || values.customExpiryDate ? resolveExpiry(values) : null

  if (created) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="sm:max-w-lg"
          // Losing the secret by a stray click would force a new key.
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Your new API key</DialogTitle>
            <DialogDescription>
              Copy this key and store it somewhere safe. For your security it won&apos;t be
              shown again.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {serverError ? <FormBanner message={serverError} /> : null}
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={created.secret}
                aria-label="API key"
                className="font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button
                type="button"
                variant="outline"
                className="shrink-0 cursor-pointer gap-1.5"
                onClick={() => void copySecret()}
              >
                {copied ? (
                  <CheckIcon className="size-4" aria-hidden="true" />
                ) : (
                  <CopyIcon className="size-4" aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                Anyone with this key can act on your store through the API until{' '}
                <strong>{formatExpiry(new Date(created.apiKey.expiresAt))}</strong>. Never
                share it or commit it to code.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" className="cursor-pointer" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create API key</DialogTitle>
          <DialogDescription>
            Keys let your own apps and scripts access this store. Each key expires within{' '}
            {API_KEY_MAX_LIFETIME_DAYS} days.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-4">
          {serverError ? <FormBanner message={serverError} /> : null}

          <FieldGroup>
            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="api-key-description">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </FieldLabel>
              <Input
                id="api-key-description"
                placeholder="e.g. Inventory sync script"
                maxLength={API_KEY_DESCRIPTION_MAX_LENGTH}
                disabled={loading}
                aria-invalid={Boolean(errors.description)}
                {...form.register('description', { onChange: () => setServerError(null) })}
              />
              <FieldError errors={[errors.description]} />
            </Field>

            <Field data-invalid={Boolean(errors.customExpiryDate)}>
              <FieldLabel htmlFor="api-key-expiry">Expires in</FieldLabel>
              <Controller
                control={form.control}
                name="expiryChoice"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(next) => {
                      field.onChange(next)
                      if (next === 'custom') setCalendarOpen(true)
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger id="api-key-expiry" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {API_KEY_EXPIRY_PRESETS.map((days) => (
                        <SelectItem key={days} value={String(days)}>
                          {days} days
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">Custom date</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />

              {expiryChoice === 'custom' ? (
                <Controller
                  control={form.control}
                  name="customExpiryDate"
                  render={({ field }) => (
                    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={loading}
                          className="w-full cursor-pointer justify-start gap-2 font-normal"
                          aria-invalid={Boolean(errors.customExpiryDate)}
                        >
                          <CalendarIcon className="size-4" aria-hidden="true" />
                          {field.value ? format(field.value, 'd MMM yyyy') : 'Pick a date'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          defaultMonth={field.value ?? today}
                          onSelect={(date) => {
                            field.onChange(date)
                            if (date) setCalendarOpen(false)
                          }}
                          disabled={{ before: today, after: lastSelectableDay }}
                          startMonth={today}
                          endMonth={lastSelectableDay}
                        />
                      </PopoverContent>
                    </Popover>
                  )}
                />
              ) : null}

              {previewExpiry ? (
                <FieldDescription>Expires on {formatExpiry(previewExpiry)}</FieldDescription>
              ) : null}
              <FieldError errors={[errors.customExpiryDate]} />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="cursor-pointer" disabled={loading}>
              {loading ? 'Creating…' : 'Create key'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
