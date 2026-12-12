import { useEffect, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { REGEXP_ONLY_DIGITS } from 'input-otp'
import { ChevronLeftIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { FormBanner } from '@/components/common/FormBanner'
import { OTP_LENGTH } from '@/config/constants'
import { otpFormSchema, type OtpFormValues } from '../api/auth.schemas'

type OtpStepProps = {
  email: string
  isSubmitting: boolean
  isResending: boolean
  canResend: boolean
  resendSeconds: number
  error: string | null
  onSubmit: (otp: string) => void
  onResend: () => void
  onBack: () => void
  onDirty: () => void
}

export const OtpStep = ({
  email,
  isSubmitting,
  isResending,
  canResend,
  resendSeconds,
  error,
  onSubmit,
  onResend,
  onBack,
  onDirty,
}: OtpStepProps) => {
  const form = useForm<OtpFormValues>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: { otp: '' },
  })

  const otp = useWatch({ control: form.control, name: 'otp' }) ?? ''
  const fieldError = form.formState.errors.otp
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    containerRef.current?.querySelector('input')?.focus()
  }, [])

  return (
    <div ref={containerRef} className="space-y-6">
      <div className="relative flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onBack}
          disabled={isSubmitting}
          aria-label="Back to email"
          className="absolute left-0"
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
        </Button>
        <p className="w-full text-center text-sm font-medium text-muted-foreground">
          Verify Email Address
        </p>
      </div>

      <div className="space-y-2">
        <h1 aria-live="polite" className="text-2xl font-semibold tracking-tight text-foreground">
          We've sent you a code
        </h1>
        <p className="text-sm text-muted-foreground">A 6-digit code has been sent to:</p>
        <p className="text-sm font-medium break-all text-foreground">{email}</p>
      </div>

      <FormBanner message={error} />

      <form noValidate onSubmit={form.handleSubmit((values) => onSubmit(values.otp))}>
        <FieldGroup>
          <Field data-invalid={Boolean(fieldError)}>
            <FieldLabel htmlFor="otp" className="sr-only">
              One-time password
            </FieldLabel>

            <Controller
              control={form.control}
              name="otp"
              render={({ field }) => (
                <InputOTP
                  id="otp"
                  maxLength={OTP_LENGTH}
                  pattern={REGEXP_ONLY_DIGITS}
                  autoComplete="one-time-code"
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldError)}
                  containerClassName="w-full justify-center"
                  value={field.value}
                  onBlur={field.onBlur}
                  onChange={(value) => {
                    field.onChange(value)
                    onDirty()
                  }}
                >
                  <InputOTPGroup className="gap-1.5 sm:gap-2">
                    {Array.from({ length: OTP_LENGTH }, (_, index) => (
                      <InputOTPSlot
                        key={index}
                        index={index}
                        className="h-11 w-9 text-base sm:h-12 sm:w-10 sm:text-lg"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              )}
            />

            <FieldError errors={[fieldError]} />
          </Field>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={otp.length !== OTP_LENGTH}
            loading={isSubmitting}
          >
            Continue
          </Button>
        </FieldGroup>
      </form>

      <div className="space-y-1 text-sm">
        <p className="text-muted-foreground">
          Didn't get an email? Check your Spam/Junk folder or:
        </p>
        <Button
          type="button"
          variant="link"
          onClick={onResend}
          disabled={!canResend || isResending || isSubmitting}
          loading={isResending}
          className="h-auto p-0"
        >
          {canResend ? 'Resend code' : `Resend code in ${resendSeconds}s`}
        </Button>
      </div>
    </div>
  )
}
