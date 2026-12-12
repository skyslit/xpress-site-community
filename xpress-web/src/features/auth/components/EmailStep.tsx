import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { FormBanner } from '@/components/common/FormBanner'
import { emailFormSchema, type EmailFormValues } from '../api/auth.schemas'

type EmailStepProps = {
  defaultEmail: string
  title?: string
  description?: string
  isSubmitting: boolean
  error: string | null
  onSubmit: (email: string) => void
  onDirty: () => void
}

export const EmailStep = ({
  defaultEmail,
  title = 'Sign in or create an account on Xpress',
  description = 'This is the gateway to your amazing online presence!\nEnter your email to continue',
  isSubmitting,
  error,
  onSubmit,
  onDirty,
}: EmailStepProps) => {
  const form = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: defaultEmail },
  })

  const email = useWatch({ control: form.control, name: 'email' })
  const fieldError = form.formState.errors.email
  const [descriptionLead, descriptionTrail] = description.split('\n')

  return (
    <div className="space-y-7">
      <div className="space-y-2 text-center">
        <h1 className="font-bricolage text-[28px] leading-[1.2] font-medium tracking-[-0.6px] text-balance text-foreground sm:text-[30px]">
          {title}
        </h1>
        <p className="font-plex text-[13px] font-normal leading-relaxed text-muted-foreground sm:text-xs">
          {descriptionLead}
          {descriptionTrail ? (
            <>
              <br />
              {descriptionTrail}
            </>
          ) : null}
        </p>
      </div>

      <FormBanner message={error} />

      <form noValidate onSubmit={form.handleSubmit((values) => onSubmit(values.email))}>
        <FieldGroup className="gap-3">
          <Field data-invalid={Boolean(fieldError)}>
            <FieldLabel htmlFor="email" className="sr-only">
              Email address
            </FieldLabel>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder="Your email"
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldError)}
              className="font-plex h-12 w-full min-w-0 rounded-lg border border-border bg-background px-4 text-[13px] font-normal shadow-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-0"
              {...form.register('email', { onChange: onDirty })}
            />
            <FieldError errors={[fieldError]} />
          </Field>

          <Button
            type="submit"
            size="lg"
            className="font-inter h-12 w-full rounded-xl text-[13px] font-bold"
            disabled={!email?.trim()}
            loading={isSubmitting}
          >
            Continue
          </Button>
        </FieldGroup>
      </form>
    </div>
  )
}
