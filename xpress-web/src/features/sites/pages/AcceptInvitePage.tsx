import { useEffect, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  INVITE_EMAIL_PARAM,
  INVITE_SITE_PARAM,
  invitePath,
  PATHS,
  REDIRECT_PARAM,
  sitePath,
} from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { useSession } from '@/features/auth/hooks/useSession'
import {
  acceptTeamInvitation,
  fetchInvitePreview,
} from '@/features/sites/api/site-team.api'
import { apiErrorMessage } from '@/lib/http/errors'
import { fetchSites } from '@/features/sites/api/sites.api'
import { requireUserId } from '@/lib/auth/token-store'
import { refreshAccessToken } from '@/lib/http/refresh'
import { queryKeys } from '@/lib/query/keys'

const AcceptInvitePage = () => {
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const logout = useLogout()
  const { session, isAuthenticated, isRestoring } = useSession()
  const acceptStartedRef = useRef(false)

  const previewQuery = useQuery({
    queryKey: queryKeys.team.invitePreview(token),
    queryFn: () => fetchInvitePreview(token),
    enabled: Boolean(token),
    retry: false,
  })

  const acceptMutation = useMutation({
    mutationFn: () => acceptTeamInvitation(token),
    onSuccess: async (result) => {
      await refreshAccessToken()
      queryClient.setQueryData(
        queryKeys.sites.all(requireUserId()),
        await fetchSites(),
      )
      toast.success(
        `You've joined ${previewQuery.data?.siteName ?? 'the store'}`,
      )
      navigate(result.siteSlug ? sitePath(result.siteSlug) : PATHS.root, {
        replace: true,
      })
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Failed to accept invitation'))
    },
  })
  const { mutate: acceptInvite } = acceptMutation

  const preview = previewQuery.data
  const emailMatches = Boolean(
    preview &&
      session?.email &&
      session.email.trim().toLowerCase() === preview.email.trim().toLowerCase(),
  )

  useEffect(() => {
    if (
      !preview ||
      isRestoring ||
      !isAuthenticated ||
      !emailMatches ||
      acceptStartedRef.current
    ) {
      return
    }

    acceptStartedRef.current = true
    acceptInvite()
  }, [preview, isRestoring, isAuthenticated, emailMatches, acceptInvite])

  usePageTitle(preview ? `Join ${preview.siteName}` : 'Accept invitation')

  if (!token) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background px-4">
        <ErrorState
          title="Invitation unavailable"
          description="This invitation link is invalid."
          retryLabel="Go home"
          onRetry={() => navigate(PATHS.root)}
        />
      </div>
    )
  }

  if (previewQuery.isPending) {
    return <ScreenLoader label="Loading invitation" />
  }

  if (previewQuery.isError || !preview) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background px-4">
        <ErrorState
          title="Invitation unavailable"
          description={apiErrorMessage(
            previewQuery.error,
            'This invitation link is invalid.',
          )}
          retryLabel="Go home"
          onRetry={() => navigate(PATHS.root)}
        />
      </div>
    )
  }

  const loginHref = `${PATHS.login}?${new URLSearchParams({
    [REDIRECT_PARAM]: invitePath(token),
    [INVITE_EMAIL_PARAM]: preview.email,
    [INVITE_SITE_PARAM]: preview.siteName,
  })}`

  if (isRestoring || (isAuthenticated && emailMatches && !acceptMutation.isError)) {
    return (
      <ScreenLoader
        label={
          isRestoring ? 'Checking session' : `Joining ${preview.siteName}`
        }
      />
    )
  }

  if (acceptMutation.isError) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background px-4">
        <ErrorState
          title="Could not join"
          description={apiErrorMessage(
            acceptMutation.error,
            'Failed to accept invitation',
          )}
          retryLabel="Go home"
          onRetry={() => navigate(PATHS.root)}
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-card p-6 shadow-sm">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            Join {preview.siteName}
          </h1>
          <p className="text-sm text-muted-foreground">
            You&apos;ve been invited.
          </p>
        </div>

        <div className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-3 text-sm">
          <p className="text-muted-foreground">Invitation for</p>
          <p className="font-medium text-foreground">{preview.email}</p>
        </div>

        {isAuthenticated ? (
          <>
            <div className="rounded-lg border border-border bg-background px-4 py-3 text-sm">
              <p className="text-muted-foreground">Signed in as</p>
              <p className="font-medium text-foreground">{session?.email}</p>
              <p className="mt-2 text-sm text-destructive">
                This invitation is for {preview.email}. Switch accounts to
                accept it.
              </p>
            </div>

            <Button
              type="button"
              className="w-full"
              loading={logout.isPending}
              onClick={() =>
                logout.mutate(undefined, {
                  onSettled: () => navigate(loginHref, { replace: true }),
                })
              }
            >
              Sign in as {preview.email}
            </Button>
          </>
        ) : (
          <Button type="button" className="w-full" asChild>
            <Link to={loginHref}>Continue with {preview.email}</Link>
          </Button>
        )}
      </div>
    </div>
  )
}

export default AcceptInvitePage
