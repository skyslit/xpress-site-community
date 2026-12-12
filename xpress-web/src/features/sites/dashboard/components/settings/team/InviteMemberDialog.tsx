import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
import { apiErrorMessage } from '@/lib/http/errors'
import {
  inviteMemberFormSchema,
  SITE_ROLE_OPTIONS,
  type InviteMemberFormValues,
} from '@/features/sites/api/site-team.schemas'
import { CapabilityCheckboxes } from './CapabilityCheckboxes'

type InviteMemberDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  loading?: boolean
  onInvite: (input: InviteMemberFormValues) => Promise<void>
}

const defaultValues: InviteMemberFormValues = {
  email: '',
  role: 'manager',
  capabilities: [],
}

export const InviteMemberDialog = ({
  open,
  onOpenChange,
  loading = false,
  onInvite,
}: InviteMemberDialogProps) => {
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<InviteMemberFormValues>({
    resolver: zodResolver(inviteMemberFormSchema),
    defaultValues,
  })

  const role = useWatch({ control: form.control, name: 'role' })
  const capabilities = useWatch({ control: form.control, name: 'capabilities' }) ?? []

  useEffect(() => {
    if (!open) return
    form.reset(defaultValues)
    setServerError(null)
  }, [open, form])

  useEffect(() => {
    if (role !== 'custom') {
      form.setValue('capabilities', [])
    }
  }, [role, form])

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null)
    try {
      await onInvite(values)
      onOpenChange(false)
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Failed to send invitation'))
    }
  })

  const { errors } = form.formState

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite team member</DialogTitle>
          <DialogDescription>
            Send an email invitation with a role. They&apos;ll join after signing in and
            accepting.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-4">
          {serverError ? <FormBanner message={serverError} /> : null}

          <FieldGroup>
            <Field data-invalid={Boolean(errors.email)}>
              <FieldLabel htmlFor="team-invite-email">Email</FieldLabel>
              <Input
                id="team-invite-email"
                type="email"
                autoComplete="email"
                autoCapitalize="off"
                placeholder="colleague@example.com"
                disabled={loading}
                aria-invalid={Boolean(errors.email)}
                {...form.register('email', {
                  onChange: () => setServerError(null),
                })}
              />
              <FieldError errors={[errors.email]} />
            </Field>

            <Field data-invalid={Boolean(errors.role)}>
              <FieldLabel htmlFor="team-invite-role">Role</FieldLabel>
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value)
                      setServerError(null)
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger
                      id="team-invite-role"
                      className="w-full"
                      aria-invalid={Boolean(errors.role)}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SITE_ROLE_OPTIONS.filter((option) => option.value !== 'owner').map(
                        (option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError errors={[errors.role]} />
            </Field>

            {role === 'custom' ? (
              <Field data-invalid={Boolean(errors.capabilities)}>
                <CapabilityCheckboxes
                  value={capabilities}
                  disabled={loading}
                  onChange={(next) => {
                    form.setValue('capabilities', next, { shouldValidate: true })
                    setServerError(null)
                  }}
                />
                <FieldError errors={[errors.capabilities]} />
              </Field>
            ) : null}
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={loading}>
              Send invite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
