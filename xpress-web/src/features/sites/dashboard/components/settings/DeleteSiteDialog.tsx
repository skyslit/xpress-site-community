import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { DefaultValues } from 'react-hook-form'
import { z } from 'zod'
import { FormBanner } from '@/components/common/FormBanner'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  deleteSiteBodySchema,
  SITE_DELETE_REASONS,
  type DeleteSiteBody,
} from '@/features/sites/api/sites.schemas'

type Step = 'reason' | 'confirm'

type DeleteSiteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteName: string
  loading?: boolean
  error?: string | null
  onConfirm: (input: DeleteSiteBody) => Promise<void>
}

type DeleteSiteFormValues = DeleteSiteBody & { confirmName: string }

const defaultValues: DefaultValues<DeleteSiteFormValues> = {
  customReason: '',
  confirmName: '',
}

export const DeleteSiteDialog = ({
  open,
  onOpenChange,
  siteName,
  loading = false,
  error = null,
  onConfirm,
}: DeleteSiteDialogProps) => {
  const [step, setStep] = useState<Step>('reason')

  const formSchema = useMemo(
    () =>
      deleteSiteBodySchema.and(
        z.object({
          confirmName: z.string().refine((value) => value === siteName, {
            message: 'Site name does not match',
          }),
        }),
      ),
    [siteName],
  )

  const form = useForm<DeleteSiteFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues,
    mode: 'onChange',
  })

  const reasonKey = useWatch({ control: form.control, name: 'reason' })
  const customReason = useWatch({ control: form.control, name: 'customReason' })
  const requiresCustomText =
    SITE_DELETE_REASONS.find((reason) => reason.key === reasonKey)
      ?.requiresCustomText === true

  const reasonParsed = deleteSiteBodySchema.safeParse({
    reason: reasonKey,
    customReason,
  })
  const canContinue = reasonParsed.success
  const canDelete = form.formState.isValid

  useEffect(() => {
    if (!open) return
    form.reset(defaultValues)
    setStep('reason')
  }, [open, form])

  const handleBack = () => {
    if (loading) return
    form.setValue('confirmName', '', { shouldValidate: true })
    setStep('reason')
  }

  const handleContinue = () => {
    if (!canContinue || loading) return
    setStep('confirm')
  }

  const onSubmit = form.handleSubmit(({ confirmName: _confirmName, ...values }) =>
    onConfirm(values),
  )

  const { errors } = form.formState

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (loading && !nextOpen) return
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        showCloseButton={!loading}
        className="flex max-h-[min(90dvh,560px)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-5">
          <DialogHeader className="gap-1.5 sm:text-left">
            <DialogTitle className="pr-8">Delete site</DialogTitle>
            <DialogDescription>
              {step === 'reason'
                ? `This removes ${siteName || 'this site'} from your account.`
                : 'Type the site name to confirm deletion.'}
            </DialogDescription>
          </DialogHeader>

          <form
            id="delete-site-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (step === 'reason') {
                handleContinue()
                return
              }
              void onSubmit(event)
            }}
            className="mt-5 space-y-4"
          >
            <FormBanner message={error} />

            {step === 'reason' ? (
              <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(errors.reason)}>
                  <FieldLabel htmlFor="delete-site-reason">
                    Reason for deletion
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="reason"
                    render={({ field }) => (
                      <Select
                        value={field.value || undefined}
                        onValueChange={field.onChange}
                        disabled={loading}
                      >
                        <SelectTrigger id="delete-site-reason" className="w-full">
                          <SelectValue placeholder="Select a reason" />
                        </SelectTrigger>
                        <SelectContent>
                          {SITE_DELETE_REASONS.map((reason) => (
                            <SelectItem key={reason.key} value={reason.key}>
                              {reason.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <FieldError errors={[errors.reason]} />
                </Field>

                {requiresCustomText ? (
                  <Field data-invalid={Boolean(errors.customReason)}>
                    <FieldLabel htmlFor="delete-site-custom-reason">
                      Tell us more
                    </FieldLabel>
                    <Textarea
                      id="delete-site-custom-reason"
                      rows={2}
                      placeholder="What would have helped you stay?"
                      disabled={loading}
                      {...form.register('customReason')}
                    />
                    <FieldError errors={[errors.customReason]} />
                  </Field>
                ) : null}
              </FieldGroup>
            ) : (
              <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(errors.confirmName)}>
                  <FieldLabel htmlFor="delete-site-confirm-name">
                    Confirm by typing the site name
                  </FieldLabel>
                  <Input
                    id="delete-site-confirm-name"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={siteName}
                    disabled={loading}
                    aria-invalid={Boolean(errors.confirmName)}
                    {...form.register('confirmName')}
                  />
                  <FieldError errors={[errors.confirmName]} />
                </Field>
              </FieldGroup>
            )}
          </form>
        </div>

        <DialogFooter className="shrink-0 items-center border-t border-border bg-muted/30 px-6 py-4">
          {step === 'reason' ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="h-9"
                disabled={!canContinue || loading}
                onClick={handleContinue}
              >
                Continue
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={handleBack}
                disabled={loading}
              >
                Back
              </Button>
              <Button
                type="submit"
                form="delete-site-form"
                variant="destructive"
                className="h-9"
                loading={loading}
                disabled={!canDelete}
              >
                Delete site
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
