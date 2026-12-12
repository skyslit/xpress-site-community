import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2Icon, Trash2Icon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { FormBanner } from '@/components/common/FormBanner'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { authErrorMessage } from '@/features/auth/api/auth.messages'
import { deleteRequestBodySchema } from '@/features/auth/api/auth.schemas'
import { useSubmitDeleteRequest } from '@/features/auth/hooks/useAuthMutations'
import { useSession } from '@/features/auth/hooks/useSession'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const accountDeletionFormSchema = deleteRequestBodySchema.omit({ email: true })

type AccountDeletionFormValues = z.infer<typeof accountDeletionFormSchema>

const AccountDeletionSection = () => {
  const { site } = useSiteDashboardContext()
  const { session } = useSession()
  const { slug = '' } = useParams<{ slug: string }>()
  const submitRequest = useSubmitDeleteRequest()
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  usePageTitle(`Account Deletion · ${site.name}`)

  const email = session?.email ?? ''

  const form = useForm<AccountDeletionFormValues>({
    resolver: zodResolver(accountDeletionFormSchema),
    defaultValues: {
      name: '',
      reason: '',
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    if (!email) {
      setError('Your account email is required to submit a deletion request.')
      return
    }
    setError(null)
    try {
      await submitRequest.mutateAsync({
        name: values.name,
        email,
        reason: values.reason,
      })
      setSubmitted(true)
      toast.success('Deletion request submitted')
    } catch (err) {
      setError(
        authErrorMessage(err, 'Failed to submit request. Please try again.'),
      )
    }
  })

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Account Deletion' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Account Deletion
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Submit a request to delete your Xpress account.
            </p>
          </div>
        </div>
        {submitted ? (
          <SettingsCard divided={false}>
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-success/10 text-success">
                <CheckCircle2Icon className="size-7" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Request submitted
                </h2>
                <p className="max-w-sm text-sm text-muted-foreground">
                  We’ve received your account deletion request. Our team will
                  process it and follow up by email.
                </p>
              </div>
            </div>
          </SettingsCard>
        ) : (
          <SettingsCard title="Request details" divided={false}>
            <form
              noValidate
              onSubmit={(e) => void onSubmit(e)}
              className="space-y-4 px-4 py-4"
            >
              <FormBanner message={error} />

              <FieldGroup>
                <Field data-invalid={Boolean(form.formState.errors.name)}>
                  <FieldLabel htmlFor="account-deletion-name">
                    Full name
                  </FieldLabel>
                  <Input
                    id="account-deletion-name"
                    autoComplete="name"
                    disabled={submitRequest.isPending}
                    {...form.register('name')}
                  />
                  <FieldError errors={[form.formState.errors.name]} />
                </Field>

                <Field>
                  <FieldLabel htmlFor="account-deletion-email">
                    Account email
                  </FieldLabel>
                  <Input
                    id="account-deletion-email"
                    type="email"
                    value={email}
                    readOnly
                    className="bg-muted/40"
                  />
                </Field>

                <Field data-invalid={Boolean(form.formState.errors.reason)}>
                  <FieldLabel htmlFor="account-deletion-reason">
                    Reason
                  </FieldLabel>
                  <Textarea
                    id="account-deletion-reason"
                    rows={4}
                    placeholder="Tell us why you want to delete your account…"
                    disabled={submitRequest.isPending}
                    {...form.register('reason')}
                  />
                  <FieldError errors={[form.formState.errors.reason]} />
                </Field>
              </FieldGroup>

              <p className="text-xs text-muted-foreground">
                Account deletion is permanent and cannot be undone. We’ll
                confirm by email before removing your data.
              </p>

              <Button
                type="submit"
                variant="destructive"
                className="gap-1.5"
                loading={submitRequest.isPending}
                disabled={!email}
              >
                <Trash2Icon className="size-4" aria-hidden="true" />
                Submit deletion request
              </Button>
            </form>
          </SettingsCard>
        )}
      </div>
    </div>
  )
}

export default AccountDeletionSection
