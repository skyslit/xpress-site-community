import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { MailIcon, PenLineIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { initials } from '@/features/auth/api/auth.types'
import { useSession } from '@/features/auth/hooks/useSession'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { ChangeEmailDialog } from '../../components/settings/help/ChangeEmailDialog'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const MyProfileSection = () => {
  const { site } = useSiteDashboardContext()
  const { session } = useSession()
  const { slug = '' } = useParams<{ slug: string }>()
  const [changeEmailOpen, setChangeEmailOpen] = useState(false)

  usePageTitle(`My Profile · ${site.name}`)

  const email = session?.email || ''
  const avatarLetter = session
    ? initials(session)
    : email.charAt(0).toUpperCase()

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'My Profile' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              My Profile
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              View and manage your account profile.
            </p>
          </div>
        </div>
        <SettingsCard divided={false}>
          <div className="flex flex-col items-center gap-3 px-4 py-8">
            <div
              className="flex size-20 items-center justify-center rounded-full bg-action/10 text-2xl font-semibold text-action"
              aria-hidden="true"
            >
              {avatarLetter || <MailIcon className="size-8" />}
            </div>
            <p className="max-w-full truncate text-sm text-muted-foreground">
              {email || 'No email on file'}
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-1 gap-1.5"
              disabled={!email}
              onClick={() => setChangeEmailOpen(true)}
            >
              <PenLineIcon className="size-4" aria-hidden="true" />
              Change Email
            </Button>
          </div>
        </SettingsCard>

        {email ? (
          <ChangeEmailDialog
            open={changeEmailOpen}
            onOpenChange={setChangeEmailOpen}
            currentEmail={email}
          />
        ) : null}
      </div>
    </div>
  )
}

export default MyProfileSection
