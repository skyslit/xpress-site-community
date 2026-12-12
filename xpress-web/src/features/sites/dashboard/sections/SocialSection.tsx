import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSocialPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { cn } from '@/lib/utils'
import { apiBaseUrl } from '@/config/env'
import { apiErrorMessage } from '@/lib/http/errors'
import type { InstagramProfile } from '@/features/sites/api/instagram.schemas'
import { ConnectInstagram } from '../components/social/ConnectInstagram'
import {
  InstagramAccountChip,
  SocialProfileView,
  SocialRefreshButton,
  SocialSettingsButton,
} from '../components/social/SocialProfileView'
import {
  useInstagramAccount,
  useInstagramFeed,
  useSetLinkedProductsMutation,
} from '../hooks/useInstagram'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { toTrackerPostType, type SocialFeedItem, type SocialProfile } from '../lib/social/types'

const toSocialProfile = (profile: InstagramProfile): SocialProfile => ({
  profileId: profile.id,
  username: profile.username,
  name: profile.name || profile.username,
  profilePictureUrl: profile.profile_picture_url,
  followersCount: profile.followers_count,
  followsCount: profile.follows_count,
})

const SocialSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const siteId = site.siteId
  const [connectingReturn, setConnectingReturn] = useState(
    () => searchParams.get('oauth') === '1',
  )

  const accountQuery = useInstagramAccount(siteId)
  const profile = accountQuery.data
  const feed = useInstagramFeed(siteId, profile)
  const profileId = profile?.id ?? ''
  const setLinkedMutation = useSetLinkedProductsMutation(siteId, profileId)

  usePageTitle(`Social · ${site.name}`)

  const accountRefetch = accountQuery.refetch
  useEffect(() => {
    if (searchParams.get('oauth') !== '1') return

    const next = new URLSearchParams(searchParams)
    next.delete('oauth')
    setSearchParams(next, { replace: true })

    void accountRefetch().finally(() => {
      setConnectingReturn(false)
    })
  }, [searchParams, setSearchParams, accountRefetch])

  const handleConnect = () => {
    const returnUrl = `${window.location.origin}${siteSocialPath(slug)}?oauth=1`
    const params = new URLSearchParams({
      siteId,
      redirectUri: returnUrl,
    })
    window.location.assign(`${apiBaseUrl}/instagram/connect?${params.toString()}`)
  }

  const handleLinkProducts = async (item: SocialFeedItem, productIds: string[]) => {
    try {
      await setLinkedMutation.mutateAsync({
        postId: item.id,
        postType: toTrackerPostType(item.kind, item.mediaType),
        productIdsToLink: productIds,
      })
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update linked products'))
      throw error
    }
  }

  const handleRefresh = () => {
    void Promise.all([accountQuery.refetch(), feed.refetch()])
  }

  if (accountQuery.isPending || connectingReturn) {
    return (
      <ScreenLoader
        label={connectingReturn ? 'Connecting Instagram…' : 'Loading Social'}
      />
    )
  }

  if (accountQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load Social"
        description={apiErrorMessage(accountQuery.error, 'Check your connection and try again.')}
        onRetry={() => void accountQuery.refetch()}
      />
    )
  }

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-4xl pt-4 2xl:max-w-6xl',
        profile
          ? 'mb-[100px] space-y-6 sm:space-y-8 lg:mb-[200px]'
          : 'flex min-h-0 flex-1 flex-col gap-4',
      )}
    >
      {profile ? (
        <>
          <div className="lg:border-b lg:border-border lg:pb-4">
            {/* Compact: Social + IG chip | refresh + settings. Full PageHeader from lg. */}
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="shrink-0 text-2xl font-semibold tracking-tight text-foreground">
                  Social
                </h1>
                <InstagramAccountChip username={profile.username} className="min-w-0" />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <SocialRefreshButton
                  onClick={handleRefresh}
                  refreshing={feed.isRefreshing}
                />
                <SocialSettingsButton />
              </div>
            </div>

            <PageHeader
              title="Social"
              description="Track Instagram posts, link products, and measure sales."
              className="hidden flex-row items-center justify-between lg:flex [&_p]:text-black dark:[&_p]:text-foreground"
            />
          </div>
          {feed.isLoading ? (
            <ScreenLoader label="Loading Instagram feed" />
          ) : feed.isError ? (
            <ErrorState
              title="Couldn't load feed"
              description={apiErrorMessage(feed.error, 'Check your connection and try again.')}
              onRetry={() => void feed.refetch()}
            />
          ) : (
            <SocialProfileView
              siteId={siteId}
              profile={toSocialProfile(profile)}
              stories={feed.stories}
              posts={feed.posts}
              onLinkProducts={handleLinkProducts}
              linking={setLinkedMutation.isPending}
              hasNextPage={feed.hasNextPage}
              isFetchingNextPage={feed.isFetchingNextPage}
              onLoadMore={() => void feed.fetchNextPage()}
              onRefresh={handleRefresh}
              refreshing={feed.isRefreshing}
            />
          )}
        </>
      ) : (
        <ConnectInstagram onConnect={handleConnect} />
      )}
    </div>
  )
}

export default SocialSection
