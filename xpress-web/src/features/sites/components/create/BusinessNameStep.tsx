import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Input } from '@/components/ui/input'
import { Field, FieldError } from '@/components/ui/field'
import {
  businessNameFormSchema,
  type BusinessNameFormValues,
} from '../../api/sites.schemas'
import { SetupStepFooter } from './SetupStepFooter'

type BusinessNameStepProps = {
  defaultValue: string
  onSubmit: (companyName: string) => void
}

export const BusinessNameStep = ({ defaultValue, onSubmit }: BusinessNameStepProps) => {
  const form = useForm<BusinessNameFormValues>({
    resolver: zodResolver(businessNameFormSchema),
    defaultValues: { companyName: defaultValue },
  })

  const companyName = useWatch({ control: form.control, name: 'companyName' })
  const fieldError = form.formState.errors.companyName

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={form.handleSubmit((values) => onSubmit(values.companyName))}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-6 sm:px-10">
        <div className="mx-auto flex w-full max-w-lg flex-col items-center text-center">
          <h1 className="font-bricolage text-balance text-[1.625rem] leading-tight font-medium tracking-tight text-foreground sm:text-[2rem]">
            What’s your business called?
          </h1>

          <Field data-invalid={Boolean(fieldError)} className="mt-8 w-full gap-2">
            <Input
              id="companyName"
              autoComplete="organization"
              placeholder="Your Business Name"
              aria-label="Business name"
              className="font-plex h-12 w-full min-w-0 rounded-lg border border-border bg-background px-4 text-sm font-normal shadow-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-0 sm:text-base"
              value={companyName ?? ''}
              onChange={(event) => {
                form.setValue('companyName', event.target.value, { shouldValidate: true })
              }}
            />
            <FieldError className="text-center">{fieldError?.message}</FieldError>
          </Field>

          <p className="font-plex mt-3 max-w-md text-xs leading-snug font-normal text-muted-foreground sm:text-sm">
            Your visitors will see this name across your whole site.
          </p>
        </div>
      </div>

      <SetupStepFooter continueType="submit" />
    </form>
  )
}
