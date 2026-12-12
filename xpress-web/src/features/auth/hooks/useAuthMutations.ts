import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { applySession, refreshAccessToken, stopSessionTimers } from '@/lib/http/refresh'
import { clearNetworkRetryQueue } from '@/lib/http/network-retry-queue'
import { clearTokens } from '@/lib/auth/token-store'
import { markLoggingOut } from '@/lib/auth/logout-intent'
import { broadcastAuth } from '@/lib/auth/session-channel'
import {
  generateChangeEmailOtp,
  generateOtp,
  logout,
  submitDeleteRequest,
  verifyChangeEmailOtp,
  verifyOtp,
} from '../api/auth.api'
import {
  fetchRecoveryQuestions,
  resetPasswordWithAnswers,
  standaloneLogin,
  standaloneSetup,
} from '../api/standalone-auth.api'
import { toSessionFromLogin } from '../api/auth.types'
import type { VerifyOtpResponse } from '../api/auth.schemas'

export const useGenerateOtp = () =>
  useMutation({
    mutationFn: generateOtp,
  })

/** Every sign-in method ends here: store tokens, seed the session, tell other tabs. */
const useApplyLogin = () => {
  const queryClient = useQueryClient()

  return (data: VerifyOtpResponse) => {
    applySession(data.token, data.refreshToken)

    /**
     * Seeding the cache means login costs no extra /whoami round trip. It goes
     * through the normalizer so the cached object has the same shape a later
     * refetch will produce.
     */
    queryClient.setQueryData(queryKeys.session, toSessionFromLogin(data))
    broadcastAuth({ type: 'signed-in' })
  }
}

export const useVerifyOtp = () => {
  const applyLogin = useApplyLogin()

  return useMutation({
    mutationFn: verifyOtp,
    onSuccess: applyLogin,
  })
}

/** Standalone (self-hosted) password sign-in: first-account setup. */
export const useStandaloneSetup = () => {
  const applyLogin = useApplyLogin()
  return useMutation({ mutationFn: standaloneSetup, onSuccess: applyLogin })
}

/** Standalone (self-hosted) password sign-in. */
export const useStandaloneLogin = () => {
  const applyLogin = useApplyLogin()
  return useMutation({ mutationFn: standaloneLogin, onSuccess: applyLogin })
}

export const useRecoveryQuestions = () =>
  useMutation({ mutationFn: fetchRecoveryQuestions })

/** Resets the password with both security answers, then signs in. */
export const useResetPasswordWithAnswers = () => {
  const applyLogin = useApplyLogin()
  return useMutation({ mutationFn: resetPasswordWithAnswers, onSuccess: applyLogin })
}

export const useLogout = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: logout,
    /**
     * onSettled, not onSuccess: if the server call fails the user still expects
     * to be signed out locally. Leaving them logged in because a network blip
     * ate the revoke request would be the wrong outcome.
     */
    onSettled: () => {
      markLoggingOut()
      clearNetworkRetryQueue(new Error('Logged out'))
      clearTokens()
      stopSessionTimers()
      queryClient.clear()
      broadcastAuth({ type: 'signed-out' })
    },
  })
}

export const useGenerateChangeEmailOtp = () =>
  useMutation({
    mutationFn: generateChangeEmailOtp,
  })

export const useVerifyChangeEmailOtp = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: verifyChangeEmailOtp,
    onSuccess: async (data) => {
      if (data.purpose !== 'new') return
      // Refresh access token so JWT email matches the DB after the change.
      await refreshAccessToken()
      await queryClient.invalidateQueries({ queryKey: queryKeys.session })
    },
  })
}

export const useSubmitDeleteRequest = () =>
  useMutation({
    mutationFn: submitDeleteRequest,
  })
