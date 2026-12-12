import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { FormBanner } from '@/components/common/FormBanner'
import { webDeviceLabel } from '../api/auth.api'
import { authErrorMessage } from '../api/auth.messages'
import type { StandaloneStatus } from '../api/standalone-auth.api'
import {
  useRecoveryQuestions,
  useResetPasswordWithAnswers,
  useStandaloneLogin,
  useStandaloneSetup,
} from '../hooks/useAuthMutations'

/**
 * Sign-in for self-hosted (STANDALONE_MODE) servers, which usually cannot send
 * email: first-account setup, email + password, and password recovery through
 * two security questions. Rules mirror xpress-api-server's standalone routes.
 */

type Mode = 'login' | 'recover'

type StandaloneAuthProps = {
  status: StandaloneStatus
  onSignedIn: () => void
}

const INPUT_CLASS =
  'font-plex h-12 w-full min-w-0 rounded-lg border border-border bg-background px-4 text-[13px] font-normal shadow-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-0'
const SELECT_CLASS = `${INPUT_CLASS} appearance-none`
const BUTTON_CLASS = 'font-inter h-12 w-full rounded-xl text-[13px] font-bold'
const LINK_CLASS =
  'font-plex text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

const email = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address')
const answer = z.string().trim().min(2, 'Please answer this question').max(200)
const newPassword = (min: number) =>
  z
    .object({
      password: z.string().min(min, `Use at least ${min} characters`).max(128),
      confirmPassword: z.string(),
    })
    .refine((values) => values.password === values.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    })

const Heading = ({ title, description }: { title: string; description: string }) => (
  <div className="space-y-2 text-center">
    <h1 className="font-bricolage text-[28px] leading-[1.2] font-medium tracking-[-0.6px] text-balance text-foreground sm:text-[30px]">
      {title}
    </h1>
    <p className="font-plex text-[13px] font-normal leading-relaxed text-muted-foreground sm:text-xs">
      {description}
    </p>
  </div>
)

const LabeledField = ({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: { message?: string }
  children: ReactNode
}) => (
  <Field data-invalid={Boolean(error)}>
    <FieldLabel htmlFor={id} className="font-plex text-[12px] text-muted-foreground">
      {label}
    </FieldLabel>
    {children}
    <FieldError errors={[error]} />
  </Field>
)

// ------------------------------------------------------------------ setup

const SetupForm = ({ status, onSignedIn }: StandaloneAuthProps) => {
  const schema = z
    .object({
      email,
      question1: z.string().min(1, 'Choose a question'),
      answer1: answer,
      question2: z.string().min(1, 'Choose a question'),
      answer2: answer,
    })
    .and(newPassword(status.passwordMinLength))
    .refine((values) => values.question1 !== values.question2, {
      message: 'Choose two different questions',
      path: ['question2'],
    })
  type Values = z.infer<typeof schema>

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      question1: status.securityQuestions[0],
      answer1: '',
      question2: status.securityQuestions[1],
      answer2: '',
    },
  })
  const setup = useStandaloneSetup()
  const [error, setError] = useState<string | null>(null)
  const errors = form.formState.errors

  const submit = (values: Values) => {
    setError(null)
    setup.mutate(
      {
        email: values.email,
        password: values.password,
        securityQuestions: [
          { question: values.question1, answer: values.answer1 },
          { question: values.question2, answer: values.answer2 },
        ],
        deviceName: webDeviceLabel(),
      },
      {
        onSuccess: onSignedIn,
        onError: (cause) => setError(authErrorMessage(cause, 'Setup failed. Please try again.')),
      },
    )
  }

  return (
    <div className="space-y-7">
      <Heading
        title="Set up your store admin"
        description="Create the owner account for this server. The security questions let you reset your password if you forget it."
      />
      <FormBanner message={error} />
      <form noValidate onSubmit={form.handleSubmit(submit)}>
        <FieldGroup className="gap-3">
          <LabeledField id="setup-email" label="Email" error={errors.email}>
            <Input id="setup-email" type="email" autoComplete="email" autoCapitalize="none" className={INPUT_CLASS} disabled={setup.isPending} {...form.register('email')} />
          </LabeledField>
          <LabeledField id="setup-password" label={`Password (at least ${status.passwordMinLength} characters)`} error={errors.password}>
            <Input id="setup-password" type="password" autoComplete="new-password" className={INPUT_CLASS} disabled={setup.isPending} {...form.register('password')} />
          </LabeledField>
          <LabeledField id="setup-confirm" label="Confirm password" error={errors.confirmPassword}>
            <Input id="setup-confirm" type="password" autoComplete="new-password" className={INPUT_CLASS} disabled={setup.isPending} {...form.register('confirmPassword')} />
          </LabeledField>

          {([1, 2] as const).map((n) => (
            <div key={n} className="space-y-3 pt-2">
              <LabeledField id={`setup-question${n}`} label={`Security question ${n}`} error={errors[`question${n}`]}>
                <select id={`setup-question${n}`} className={SELECT_CLASS} disabled={setup.isPending} {...form.register(`question${n}`)}>
                  {status.securityQuestions.map((question) => (
                    <option key={question} value={question}>
                      {question}
                    </option>
                  ))}
                </select>
              </LabeledField>
              <LabeledField id={`setup-answer${n}`} label="Answer" error={errors[`answer${n}`]}>
                <Input id={`setup-answer${n}`} autoComplete="off" className={INPUT_CLASS} disabled={setup.isPending} {...form.register(`answer${n}`)} />
              </LabeledField>
            </div>
          ))}

          <Button type="submit" size="lg" className={`${BUTTON_CLASS} mt-2`} loading={setup.isPending}>
            Create account
          </Button>
        </FieldGroup>
      </form>
    </div>
  )
}

// ------------------------------------------------------------------ login

const LoginForm = ({
  onSignedIn,
  onForgot,
  defaultEmail,
}: {
  onSignedIn: () => void
  onForgot: (email: string) => void
  defaultEmail: string
}) => {
  const schema = z.object({ email, password: z.string().min(1, 'Enter your password') })
  type Values = z.infer<typeof schema>
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: defaultEmail, password: '' },
  })
  const login = useStandaloneLogin()
  const [error, setError] = useState<string | null>(null)
  const errors = form.formState.errors

  const submit = (values: Values) => {
    setError(null)
    login.mutate(
      { ...values, deviceName: webDeviceLabel() },
      {
        onSuccess: onSignedIn,
        onError: (cause) => {
          form.resetField('password')
          setError(authErrorMessage(cause, 'Sign-in failed. Please try again.'))
        },
      },
    )
  }

  return (
    <div className="space-y-7">
      <Heading title="Sign in to your store" description="Enter the email and password of your admin account." />
      <FormBanner message={error} />
      <form noValidate onSubmit={form.handleSubmit(submit)}>
        <FieldGroup className="gap-3">
          <LabeledField id="login-email" label="Email" error={errors.email}>
            <Input id="login-email" type="email" autoComplete="username" autoCapitalize="none" className={INPUT_CLASS} disabled={login.isPending} {...form.register('email', { onChange: () => setError(null) })} />
          </LabeledField>
          <LabeledField id="login-password" label="Password" error={errors.password}>
            <Input id="login-password" type="password" autoComplete="current-password" className={INPUT_CLASS} disabled={login.isPending} {...form.register('password', { onChange: () => setError(null) })} />
          </LabeledField>
          <Button type="submit" size="lg" className={BUTTON_CLASS} loading={login.isPending}>
            Sign in
          </Button>
        </FieldGroup>
      </form>
      <div className="text-center">
        <button type="button" className={LINK_CLASS} onClick={() => onForgot(form.getValues('email'))}>
          Forgot your password?
        </button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ recovery

const RecoveryForm = ({
  status,
  defaultEmail,
  onSignedIn,
  onBack,
}: {
  status: StandaloneStatus
  defaultEmail: string
  onSignedIn: () => void
  onBack: () => void
}) => {
  const [account, setAccount] = useState<{ email: string; questions: [string, string] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lookup = useRecoveryQuestions()
  const reset = useResetPasswordWithAnswers()

  const emailForm = useForm<{ email: string }>({
    resolver: zodResolver(z.object({ email })),
    defaultValues: { email: defaultEmail },
  })

  const answersSchema = z
    .object({ answer1: answer, answer2: answer })
    .and(newPassword(status.passwordMinLength))
  type AnswerValues = z.infer<typeof answersSchema>
  const answersForm = useForm<AnswerValues>({
    resolver: zodResolver(answersSchema),
    defaultValues: { answer1: '', answer2: '', password: '', confirmPassword: '' },
  })

  const findAccount = ({ email: value }: { email: string }) => {
    setError(null)
    lookup.mutate(
      { email: value },
      {
        onSuccess: (questions) => setAccount({ email: value, questions }),
        onError: (cause) => setError(authErrorMessage(cause, 'Could not look up that account.')),
      },
    )
  }

  const submitAnswers = (values: AnswerValues) => {
    if (!account) return
    setError(null)
    reset.mutate(
      {
        email: account.email,
        answers: [values.answer1, values.answer2],
        newPassword: values.password,
        deviceName: webDeviceLabel(),
      },
      {
        onSuccess: onSignedIn,
        onError: (cause) => setError(authErrorMessage(cause, 'Password reset failed. Please try again.')),
      },
    )
  }

  const back = (
    <div className="text-center">
      <button type="button" className={LINK_CLASS} onClick={onBack}>
        Back to sign in
      </button>
    </div>
  )

  if (!account) {
    const errors = emailForm.formState.errors
    return (
      <div className="space-y-7">
        <Heading title="Reset your password" description="Enter your admin email to answer your security questions." />
        <FormBanner message={error} />
        <form noValidate onSubmit={emailForm.handleSubmit(findAccount)}>
          <FieldGroup className="gap-3">
            <LabeledField id="recover-email" label="Email" error={errors.email}>
              <Input id="recover-email" type="email" autoComplete="username" autoCapitalize="none" className={INPUT_CLASS} disabled={lookup.isPending} {...emailForm.register('email')} />
            </LabeledField>
            <Button type="submit" size="lg" className={BUTTON_CLASS} loading={lookup.isPending}>
              Continue
            </Button>
          </FieldGroup>
        </form>
        {back}
      </div>
    )
  }

  const errors = answersForm.formState.errors
  return (
    <div className="space-y-7">
      <Heading title="Answer your security questions" description={`Resetting the password for ${account.email}. Answers are not case-sensitive.`} />
      <FormBanner message={error} />
      <form noValidate onSubmit={answersForm.handleSubmit(submitAnswers)}>
        <FieldGroup className="gap-3">
          <LabeledField id="recover-answer1" label={account.questions[0]} error={errors.answer1}>
            <Input id="recover-answer1" autoComplete="off" className={INPUT_CLASS} disabled={reset.isPending} {...answersForm.register('answer1')} />
          </LabeledField>
          <LabeledField id="recover-answer2" label={account.questions[1]} error={errors.answer2}>
            <Input id="recover-answer2" autoComplete="off" className={INPUT_CLASS} disabled={reset.isPending} {...answersForm.register('answer2')} />
          </LabeledField>
          <LabeledField id="recover-password" label={`New password (at least ${status.passwordMinLength} characters)`} error={errors.password}>
            <Input id="recover-password" type="password" autoComplete="new-password" className={INPUT_CLASS} disabled={reset.isPending} {...answersForm.register('password')} />
          </LabeledField>
          <LabeledField id="recover-confirm" label="Confirm new password" error={errors.confirmPassword}>
            <Input id="recover-confirm" type="password" autoComplete="new-password" className={INPUT_CLASS} disabled={reset.isPending} {...answersForm.register('confirmPassword')} />
          </LabeledField>
          <Button type="submit" size="lg" className={BUTTON_CLASS} loading={reset.isPending}>
            Reset password and sign in
          </Button>
        </FieldGroup>
      </form>
      {back}
    </div>
  )
}

// ------------------------------------------------------------------ entry

export const StandaloneAuth = ({ status, onSignedIn }: StandaloneAuthProps) => {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')

  if (status.setupRequired) {
    return <SetupForm status={status} onSignedIn={onSignedIn} />
  }

  if (mode === 'recover') {
    return (
      <RecoveryForm
        status={status}
        defaultEmail={email}
        onSignedIn={onSignedIn}
        onBack={() => setMode('login')}
      />
    )
  }

  return (
    <LoginForm
      defaultEmail={email}
      onSignedIn={onSignedIn}
      onForgot={(value) => {
        setEmail(value)
        setMode('recover')
      }}
    />
  )
}
