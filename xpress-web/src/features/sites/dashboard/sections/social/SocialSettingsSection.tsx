import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2Icon, PlusIcon, RefreshCwIcon, SaveIcon, UserIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSocialPath } from '@/app/router/paths'
import closeIcon from '@/assets/images/social/close.png'
import instagramLogo from '@/assets/images/social/instagram-logo.png'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/http/errors'
import { RequireSocialConnected } from '../../components/social/RequireSocialConnected'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import {
  useDisconnectInstagram,
  useInstagramAccount,
} from '../../hooks/useInstagram'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useSocialSettings,
  useSocialSettingsDefaults,
  useUpdateSocialSettings,
} from '../../hooks/useSocialSettings'
import { formatCompactMetric } from '../../lib/social/format-compact-metric'

const ensureMinOne = (items: string[]) => (items.length > 0 ? items : [''])

const sameReplies = (a: string[], b: string[]) => {
  const norm = (arr: string[]) => arr.map((s) => s.trim()).filter(Boolean)
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b))
}

const ReplyListEditor = ({
  label,
  description,
  values,
  onChange,
  onReset,
  placeholder,
  resetting,
}: {
  label: string
  description: string
  values: string[]
  onChange: (next: string[]) => void
  onReset: () => void
  placeholder: string
  resetting?: boolean
}) => (
  <section className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h3 className="min-w-0 flex-1 font-inter text-[17px] font-semibold text-black dark:text-foreground">
        {label}
      </h3>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReset}
          disabled={resetting}
          className="h-auto gap-1.5 rounded-full border-[#E5E7EB] bg-white px-2 py-1.5 font-inter text-sm font-medium text-[#2A6FCC] shadow-none hover:bg-muted dark:border-border dark:bg-background"
        >
          {resetting ? (
            <Loader2Icon className="size-4 animate-spin text-[#407BFF]" aria-hidden="true" />
          ) : (
            <RefreshCwIcon className="size-4 text-[#407BFF]" aria-hidden="true" />
          )}
          Reset
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...values, ''])}
          className="h-auto gap-1 rounded-full border-dashed border-[#407BFF] bg-[#C1E0FF2F] px-2.5 py-1.5 font-inter text-xs font-medium text-[#264CDE] shadow-none hover:bg-[#C1E0FF4D]"
        >
          <PlusIcon className="size-3.5" aria-hidden="true" />
          Add Another Reply
        </Button>
      </div>
    </div>
    <p className="font-inter text-[13px] leading-snug text-[#6A6A6A] dark:text-muted-foreground">
      {description}
    </p>
    <div className="space-y-2.5">
      {values.map((value, index) => (
        <div key={index} className="flex items-start gap-2">
          <Input
            value={value}
            onChange={(e) => {
              const next = [...values]
              next[index] = e.target.value
              onChange(next)
            }}
            placeholder={placeholder}
            className="h-10 min-h-10 flex-1 rounded-lg border-[#E5E5E5] bg-white px-3 py-2 font-inter text-sm shadow-none dark:bg-background"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={values.length <= 1}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
            aria-label="Remove reply"
            className="h-10 w-7 shrink-0 rounded-none"
          >
            <img src={closeIcon} alt="" className="size-3 object-contain" />
          </Button>
        </div>
      ))}
    </div>
  </section>
)

const SocialSettingsSectionInner = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const siteId = site.siteId

  const accountQuery = useInstagramAccount(siteId)
  const settingsQuery = useSocialSettings(siteId)
  const defaultsQuery = useSocialSettingsDefaults(siteId)
  const updateSettings = useUpdateSocialSettings(siteId)
  const disconnectMutation = useDisconnectInstagram(siteId)

  const profile = accountQuery.data
  const profileId = profile?.id ?? ''

  const savedSettings = settingsQuery.data
  const defaults = defaultsQuery.data?.defaults

  const [autoReplyDms, setAutoReplyDms] = useState<string[]>([''])
  const [autoReplyComments, setAutoReplyComments] = useState<string[]>([''])
  const [hydrated, setHydrated] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [resettingDms, setResettingDms] = useState(false)
  const [resettingComments, setResettingComments] = useState(false)

  usePageTitle(`Social settings · ${site.name}`)

  useEffect(() => {
    if (hydrated) return
    if (settingsQuery.isPending || defaultsQuery.isPending) return
    const source = savedSettings ?? defaults
    if (!source) return
    setAutoReplyDms(ensureMinOne(source.autoReplyDms))
    setAutoReplyComments(ensureMinOne(source.autoReplyComments))
    setHydrated(true)
  }, [
    hydrated,
    settingsQuery.isPending,
    defaultsQuery.isPending,
    savedSettings,
    defaults,
  ])

  const baseline = savedSettings ??
    defaults ?? { autoReplyDms: [''], autoReplyComments: [''] }
  const dirty =
    hydrated &&
    (!sameReplies(autoReplyDms, baseline.autoReplyDms) ||
      !sameReplies(autoReplyComments, baseline.autoReplyComments))

  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(dirty)

  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const validateLists = (): boolean => {
    const validDms = autoReplyDms.map((s) => s.trim()).filter(Boolean)
    const validComments = autoReplyComments.map((s) => s.trim()).filter(Boolean)
    if (validDms.length === 0) {
      toast.error('At least one auto reply DM is required')
      return false
    }
    if (validComments.length === 0) {
      toast.error('At least one auto reply comment is required')
      return false
    }
    return true
  }

  const handleResetDms = async () => {
    setResettingDms(true)
    try {
      const result = await defaultsQuery.refetch()
      const next = result.data?.defaults?.autoReplyDms ?? baseline.autoReplyDms
      setAutoReplyDms(ensureMinOne(next))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to fetch default messages'))
    } finally {
      setResettingDms(false)
    }
  }

  const handleResetComments = async () => {
    setResettingComments(true)
    try {
      const result = await defaultsQuery.refetch()
      const next = result.data?.defaults?.autoReplyComments ?? baseline.autoReplyComments
      setAutoReplyComments(ensureMinOne(next))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to fetch default messages'))
    } finally {
      setResettingComments(false)
    }
  }

  if (
    accountQuery.isPending ||
    settingsQuery.isPending ||
    defaultsQuery.isPending ||
    !hydrated
  ) {
    return <ScreenLoader label="Loading social settings" />
  }

  if (
    accountQuery.isError ||
    settingsQuery.isError ||
    defaultsQuery.isError ||
    !profile
  ) {
    return (
      <ErrorState
        title="Couldn't load social settings"
        description={apiErrorMessage(
          accountQuery.error || settingsQuery.error || defaultsQuery.error,
          'Check your connection and try again.'
        )}
        onRetry={() => {
          void accountQuery.refetch()
          void settingsQuery.refetch()
          void defaultsQuery.refetch()
        }}
      />
    )
  }

  const accountName = profile.name || profile.username

  const handleSave = () => {
    if (!validateLists()) return
    updateSettings.mutate(
      {
        autoReplyDms: autoReplyDms.map((s) => s.trim()).filter(Boolean),
        autoReplyComments: autoReplyComments.map((s) => s.trim()).filter(Boolean),
      },
      {
        onSuccess: () => toast.success('Social settings saved'),
        onError: (error) =>
          toast.error(apiErrorMessage(error, 'Failed to save social settings')),
      },
    )
  }

  return (
    <>
      <div className="flex min-h-full w-full flex-1 flex-col">
        <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <AppBreadcrumbs
              items={[
                { label: 'Social', href: siteSocialPath(slug) },
                { label: 'Settings' },
              ]}
            />
          </div>

          <div className="space-y-6 max-md:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h1 className="font-bricolage text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  Social Settings
                </h1>
                <p className="font-plex text-sm text-black max-lg:hidden dark:text-foreground">
                  Manage your connected Instagram account and auto-replies.
                </p>
              </div>
              <div ref={headerSaveRef} className="inline-flex shrink-0">
                <Button
                  className="gap-2"
                  disabled={!dirty || updateSettings.isPending}
                  loading={updateSettings.isPending}
                  onClick={handleSave}
                >
                  <SaveIcon className="size-4" aria-hidden="true" />
                  <span className="sm:hidden">Save</span>
                  <span className="hidden sm:inline">Save Changes</span>
                </Button>
              </div>
            </div>

            <div className="space-y-8">
              <section>
                <h2 className="mb-[18px] font-inter text-[17px] font-semibold text-black dark:text-foreground">
                  Connected Account
                </h2>
                <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.1)] dark:border-border dark:bg-background dark:shadow-none">
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F4] px-[11px] py-1.5 dark:bg-muted">
                      <img
                        src={instagramLogo}
                        alt=""
                        className="size-4 object-contain"
                      />
                      <span className="font-inter text-sm font-medium text-black dark:text-foreground">
                        Instagram
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-inter text-sm font-medium text-[#606060]">
                      <span className="size-1.5 rounded-full bg-[#55AC41]" aria-hidden="true" />
                      Connected
                    </span>
                  </div>

                  <div className="h-px w-full bg-[#E5E7EB] dark:bg-border" />

                  <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      {profile.profile_picture_url ? (
                        <img
                          src={profile.profile_picture_url}
                          alt=""
                          className="size-14 shrink-0 rounded-full bg-[#E5E7EB] object-cover"
                        />
                      ) : (
                        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6]">
                          <UserIcon className="size-[22px] text-[#9CA3AF]" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bricolage text-base font-semibold text-[#111827] dark:text-foreground">
                          {accountName}
                        </p>
                        <div className="mt-1 flex items-center gap-2 font-inter text-[13px] font-medium text-[#6B7280]">
                          <span>
                            {formatCompactMetric(profile.followers_count)} followers
                          </span>
                          <span className="text-[#D9D9D9]" aria-hidden="true">
                            |
                          </span>
                          <span>
                            {formatCompactMetric(profile.follows_count)} following
                          </span>
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 shrink-0 self-start rounded-md border-[#D3D7E5] px-3 font-inter text-xs font-medium text-[#A81B1B] hover:bg-[#A81B1B]/5 hover:text-[#A81B1B] sm:self-center"
                      onClick={() => setDisconnectOpen(true)}
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              </section>

              <ReplyListEditor
                label="Auto Reply DMs"
                description="Add messages that you want to send automatically when someone engages with your connected story."
                values={autoReplyDms}
                onChange={setAutoReplyDms}
                onReset={() => void handleResetDms()}
                placeholder="Enter auto reply DM message"
                resetting={resettingDms}
              />

              <ReplyListEditor
                label="Auto Reply Comments"
                description="Add comments that you want to send automatically when someone engages with your connected post."
                values={autoReplyComments}
                onChange={setAutoReplyComments}
                onReset={() => void handleResetComments()}
                placeholder="Enter auto reply comment"
                resetting={resettingComments}
              />
            </div>
          </div>
        </div>

        <StickySaveFooter
          visible={!headerSaveInView}
          disabled={!dirty || updateSettings.isPending}
          loading={updateSettings.isPending}
          onSave={handleSave}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard unsaved changes?"
        description="You have unsaved auto-reply changes. Leaving now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />

      <ConfirmDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        title="Disconnect Instagram?"
        description="You will need to connect again to see posts and tracking."
        confirmLabel="Disconnect"
        variant="destructive"
        onConfirm={() => {
          disconnectMutation.mutate(profileId, {
            onSuccess: () => {
              setDisconnectOpen(false)
              allowLeave()
              toast.success('Instagram disconnected')
              navigate(siteSocialPath(slug))
            },
            onError: (error) =>
              toast.error(
                apiErrorMessage(error, 'Failed to disconnect Instagram')
              ),
          })
        }}
      />
    </>
  )
}

const SocialSettingsSection = () => (
  <RequireSocialConnected>
    <SocialSettingsSectionInner />
  </RequireSocialConnected>
)

export default SocialSettingsSection
