import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { REGEXP_ONLY_DIGITS } from 'input-otp'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { FormBanner } from '@/components/common/FormBanner'
import { OTP_LENGTH } from '@/config/constants'
import { authErrorMessage } from '@/features/auth/api/auth.messages'
import {
  emailFormSchema,
  otpFormSchema,
  type ChangeEmailPurpose,
  type EmailFormValues,
  type OtpFormValues,
} from '@/features/auth/api/auth.schemas'
import {
  useGenerateChangeEmailOtp,
  useVerifyChangeEmailOtp,
} from '@/features/auth/hooks/useAuthMutations'

type ChangeEmailStep =
  | 'confirm_current'
  | 'verify_old_otp'
  | 'enter_new_email'
  | 'verify_new_otp'

type ChangeEmailDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentEmail: string
}

export const ChangeEmailDialog = ({
  open,
  onOpenChange,
  currentEmail,
}: ChangeEmailDialogProps) => {
  const generateOtp = useGenerateChangeEmailOtp()
  const verifyOtp = useVerifyChangeEmailOtp()

  const [step, setStep] = useState<ChangeEmailStep>('confirm_current')
  const [newEmail, setNewEmail] = useState('')
  const [challengeToken, setChallengeToken] = useState<string | null>(null)
  const [currentEmailProof, setCurrentEmailProof] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const emailForm = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: '' },
  })

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: { otp: '' },
  })

  const otpValue = useWatch({ control: otpForm.control, name: 'otp' }) ?? ''
  const isOtpStep = step === 'verify_old_otp' || step === 'verify_new_otp'
  const busy = generateOtp.isPending || verifyOtp.isPending

  useEffect(() => {
    if (!open) return
    setStep('confirm_current')
    setNewEmail('')
    setChallengeToken(null)
    setCurrentEmailProof(null)
    setError(null)
    emailForm.reset({ email: '' })
    otpForm.reset({ otp: '' })
  }, [open, emailForm, otpForm])

  const requestOtp = async (email: string, purpose: ChangeEmailPurpose) => {
    setError(null)
    try {
      const result = await generateOtp.mutateAsync({
        email,
        purpose,
        previousToken: challengeToken ?? undefined,
        currentEmailProof: purpose === 'new' ? (currentEmailProof ?? undefined) : undefined,
      })
      setChallengeToken(result.hashedOTP)
      otpForm.reset({ otp: '' })
      setStep(purpose === 'current' ? 'verify_old_otp' : 'verify_new_otp')
    } catch (err) {
      setError(authErrorMessage(err, 'Failed to send OTP. Please try again.'))
    }
  }

  const handleConfirmCurrent = async () => {
    await requestOtp(currentEmail.trim(), 'current')
  }

  const handleEmailContinue = emailForm.handleSubmit(async ({ email }) => {
    const trimmed = email.trim()
    setNewEmail(trimmed)
    await requestOtp(trimmed, 'new')
  })

  const handleOtpContinue = otpForm.handleSubmit(async ({ otp }) => {
    if (!challengeToken) {
      setError('Please request a new code to continue.')
      return
    }

    const purpose: ChangeEmailPurpose = step === 'verify_old_otp' ? 'current' : 'new'
    const email = purpose === 'current' ? currentEmail : newEmail
    setError(null)

    try {
      const result = await verifyOtp.mutateAsync({
        email,
        otp,
        token: challengeToken,
        purpose,
        currentEmailProof: purpose === 'new' ? (currentEmailProof ?? undefined) : undefined,
      })

      if (purpose === 'current') {
        setChallengeToken(null)
        setCurrentEmailProof(result.currentEmailProof ?? null)
        otpForm.reset({ otp: '' })
        emailForm.reset({ email: '' })
        setStep('enter_new_email')
        return
      }

      toast.success(`Email updated to ${result.email}`)
      onOpenChange(false)
    } catch (err) {
      setError(authErrorMessage(err, 'Failed to verify OTP. Please try again.'))
    }
  })

  const handleResend = async () => {
    const purpose: ChangeEmailPurpose = step === 'verify_old_otp' ? 'current' : 'new'
    const email = purpose === 'current' ? currentEmail : newEmail
    await requestOtp(email, purpose)
  }

  const handleBack = () => {
    setError(null)
    otpForm.reset({ otp: '' })

    if (step === 'verify_old_otp') {
      setChallengeToken(null)
      setCurrentEmailProof(null)
      setStep('confirm_current')
      return
    }
    if (step === 'enter_new_email') {
      setNewEmail('')
      setChallengeToken(null)
      setCurrentEmailProof(null)
      setStep('confirm_current')
      return
    }
    if (step === 'verify_new_otp') {
      setChallengeToken(null)
      setStep('enter_new_email')
      emailForm.reset({ email: newEmail })
    }
  }

  const title =
    step === 'confirm_current'
      ? 'Confirm current email'
      : step === 'enter_new_email'
        ? 'Enter new email'
        : "We've sent you a code"

  const description =
    step === 'confirm_current'
      ? 'We’ll send a verification code to your current email.'
      : step === 'enter_new_email'
        ? 'Enter the new email address you want to use.'
        : 'Enter the 6-digit code we emailed you.'

  const activeEmail = step === 'verify_old_otp' ? currentEmail : newEmail

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {isOtpStep && activeEmail ? (
          <p className="text-sm font-medium break-all text-foreground">{activeEmail}</p>
        ) : null}

        <FormBanner message={error} />

        {step === 'confirm_current' ? (
          <div className="space-y-4">
            <p className="text-sm font-medium break-all text-foreground">{currentEmail}</p>
            <div className="flex flex-row gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="action"
                className="flex-1 sm:flex-none"
                loading={generateOtp.isPending}
                disabled={busy}
                onClick={() => void handleConfirmCurrent()}
              >
                Send code
              </Button>
            </div>
          </div>
        ) : isOtpStep ? (
          <form noValidate onSubmit={(e) => void handleOtpContinue(e)} className="space-y-4">
            <FieldGroup>
              <Field data-invalid={Boolean(otpForm.formState.errors.otp)}>
                <FieldLabel htmlFor="change-email-otp" className="sr-only">
                  One-time code
                </FieldLabel>
                <Controller
                  control={otpForm.control}
                  name="otp"
                  render={({ field }) => (
                    <InputOTP
                      id="change-email-otp"
                      maxLength={OTP_LENGTH}
                      pattern={REGEXP_ONLY_DIGITS}
                      autoComplete="one-time-code"
                      disabled={busy}
                      aria-invalid={Boolean(otpForm.formState.errors.otp)}
                      containerClassName="w-full justify-center"
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={(value) => {
                        field.onChange(value)
                        if (error) setError(null)
                      }}
                    >
                      <InputOTPGroup>
                        {Array.from({ length: OTP_LENGTH }, (_, index) => (
                          <InputOTPSlot key={index} index={index} />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  )}
                />
                <FieldError errors={[otpForm.formState.errors.otp]} />
              </Field>

              <div className="flex flex-row gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={handleBack}
                  disabled={busy}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="action"
                  className="flex-1 sm:flex-none"
                  loading={verifyOtp.isPending}
                  disabled={otpValue.length !== OTP_LENGTH || busy}
                >
                  Continue
                </Button>
              </div>

              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={busy}
                className="text-left text-sm text-accent underline underline-offset-2 transition-opacity hover:opacity-80 disabled:text-muted-foreground disabled:no-underline"
              >
                Resend code
              </button>
            </FieldGroup>
          </form>
        ) : (
          <form noValidate onSubmit={(e) => void handleEmailContinue(e)} className="space-y-4">
            <FieldGroup>
              <Field data-invalid={Boolean(emailForm.formState.errors.email)}>
                <FieldLabel htmlFor="change-email-address">New email</FieldLabel>
                <Input
                  id="change-email-address"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="off"
                  disabled={busy}
                  {...emailForm.register('email', {
                    onChange: () => {
                      if (error) setError(null)
                    },
                  })}
                />
                <FieldError errors={[emailForm.formState.errors.email]} />
              </Field>

              <div className="flex flex-row gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={handleBack}
                  disabled={busy}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="action"
                  className="flex-1 sm:flex-none"
                  loading={generateOtp.isPending}
                  disabled={busy}
                >
                  Continue
                </Button>
              </div>
            </FieldGroup>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
