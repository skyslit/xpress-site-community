import { useEffect, useState } from 'react'
import { Loader2Icon } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  INVITE_EMAIL_PARAM,
  INVITE_SITE_PARAM,
  REDIRECT_PARAM,
} from '@/app/router/paths'
import { safeRedirect } from '@/app/router/safe-redirect'
import { AuthLayout } from '../components/AuthLayout'
import { EmailStep } from '../components/EmailStep'
import { OtpStep } from '../components/OtpStep'
import { useOtpFlow } from '../hooks/useOtpFlow'
import { clearLoggingOut } from '@/lib/auth/logout-intent'
import { useGenerateOtp, useVerifyOtp } from '../hooks/useAuthMutations'
import { authErrorMessage } from '../api/auth.messages'
import { StandaloneAuth } from '../components/StandaloneAuth'
import { useStandaloneStatus } from '../hooks/useStandaloneStatus'

export const LoginPage = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const inviteEmail = searchParams.get(INVITE_EMAIL_PARAM)?.trim() ?? ''
  const inviteSite = searchParams.get(INVITE_SITE_PARAM)?.trim() ?? ''
  const isInviteLogin = Boolean(inviteEmail && inviteSite)

  usePageTitle(
    isInviteLogin
      ? `Sign in to join ${inviteSite} | Xpress Site`
      : 'Login to Your Store | Xpress Site',
    isInviteLogin
      ? `Sign in with ${inviteEmail} to accept your invitation to ${inviteSite}.`
      : 'Log in to your Xpress Site dashboard to manage your online store, update products, track orders, monitor sales, and grow your business.',
  )

  /**
   * Self-hosted (STANDALONE_MODE) servers sign in with a password instead of
   * emailed codes. Regular servers answer 404 (null); on any other failure the
   * page falls back to one-time codes.
   */
  const standaloneStatus = useStandaloneStatus()

  const flow = useOtpFlow()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    clearLoggingOut()
  }, [])

  const generate = useGenerateOtp()
  const verify = useVerifyOtp()
  const clearError = () => setError(null)

  const handleEmailSubmit = (email: string) => {
    clearError()
    generate.mutate(
      { email },
      {
        onSuccess: (data) => {
          flow.startVerification(email, data.hashedOTP)
          toast.success('Code sent to your email')
        },
        onError: (cause) => {
          setError(
            authErrorMessage(
              cause,
              'Failed to send OTP. Please check your connection and try again.',
            ),
          )
        },
      },
    )
  }

  const handleResend = () => {
    if (flow.step !== 'otp') return

    clearError()
    generate.mutate(
      { email: flow.email, previousToken: flow.challengeToken },
      {
        onSuccess: (data) => {
          flow.refreshChallenge(data.hashedOTP)
          toast.success('Code sent to your email')
        },
        onError: (cause) => {
          setError(
            authErrorMessage(
              cause,
              'Failed to send OTP. Please check your connection and try again.',
            ),
          )
        },
      },
    )
  }

  const handleOtpSubmit = (otp: string) => {
    if (flow.step !== 'otp') return

    clearError()
    verify.mutate(
      { email: flow.email, otp, token: flow.challengeToken },
      {
        onSuccess: () => {
          navigate(safeRedirect(searchParams.get(REDIRECT_PARAM)), { replace: true })
        },
        onError: (cause) => {
          setError(
            authErrorMessage(
              cause,
              'Failed to verify OTP. Please check your connection and try again.',
            ),
          )
        },
      },
    )
  }

  const handleBack = () => {
    clearError()
    flow.backToEmail()
  }

  if (standaloneStatus.isPending) {
    // Blank for the first attempt (normally instant). Once it has failed, the
    // server is still starting (a fresh self-hosted container): say so.
    return (
      <AuthLayout>
        {standaloneStatus.failureCount > 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
            <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
            <p className="font-plex text-[13px] text-muted-foreground">
              Waiting for the server to start…
            </p>
          </div>
        ) : null}
      </AuthLayout>
    )
  }

  // Without an answer we cannot tell password sign-in from email codes, and
  // guessing wrong shows a form that cannot work. Let the person retry.
  if (standaloneStatus.isError) {
    return (
      <AuthLayout>
        <ErrorState
          title="Can't reach the server"
          description="Check that it is running, then try again."
          onRetry={() => void standaloneStatus.refetch()}
          retryLabel="Try again"
        />
      </AuthLayout>
    )
  }

  if (standaloneStatus.data) {
    return (
      <AuthLayout>
        <StandaloneAuth
          status={standaloneStatus.data}
          onSignedIn={() =>
            navigate(safeRedirect(searchParams.get(REDIRECT_PARAM)), { replace: true })
          }
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      {flow.step === 'email' ? (
        <EmailStep
          defaultEmail={flow.email || inviteEmail}
          title={
            isInviteLogin
              ? `Sign in to join ${inviteSite}`
              : undefined
          }
          description={
            isInviteLogin
              ? `Continue with ${inviteEmail} to accept your invitation.`
              : undefined
          }
          isSubmitting={generate.isPending}
          error={error}
          onSubmit={handleEmailSubmit}
          onDirty={clearError}
        />
      ) : (
        <OtpStep
          email={flow.email}
          isSubmitting={verify.isPending}
          isResending={generate.isPending}
          canResend={flow.canResend}
          resendSeconds={flow.resendSeconds}
          error={error}
          onSubmit={handleOtpSubmit}
          onResend={handleResend}
          onBack={handleBack}
          onDirty={clearError}
        />
      )}
    </AuthLayout>
  )
}

export default LoginPage
