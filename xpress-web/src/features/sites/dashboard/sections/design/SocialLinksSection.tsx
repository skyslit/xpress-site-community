import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deepEqual } from '@/lib/deep-equal'
import { apiErrorMessage } from '@/lib/http/errors'
import type { SocialLinks } from '@/features/sites/api/social-links.schemas'
import { DesignField } from '../../components/design/DesignField'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useSocialLinks,
  useUpdateSocialLinks,
} from '../../hooks/useSocialLinks'

const SocialLinksSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: socialLinks,
    isPending,
    isError,
    refetch,
  } = useSocialLinks(siteId)
  const updateSocialLinks = useUpdateSocialLinks(siteId)

  usePageTitle(`Social Links · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading social links" />
  }

  if (isError || !socialLinks) {
    return (
      <ErrorState
        title="Couldn't load social links"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <SocialLinksForm
      key={siteId}
      slug={slug}
      initial={socialLinks}
      saving={updateSocialLinks.isPending}
      onSave={updateSocialLinks.mutateAsync}
    />
  )
}

type SocialLinksFormProps = {
  slug: string
  initial: SocialLinks
  saving: boolean
  onSave: (next: SocialLinks) => Promise<SocialLinks>
}

const SocialLinksForm = ({
  slug,
  initial,
  saving,
  onSave,
}: SocialLinksFormProps) => {
  const [baseline, setBaseline] = useState(initial)
  const [form, setForm] = useState<SocialLinks>(initial)

  const isDirty = !deepEqual(form, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const handleSave = async () => {
    try {
      const saved = await onSave(form)
      setBaseline(saved)
      setForm(saved)
      toast.success('Social links saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save social links'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Social Links' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Social Links
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Profiles linked from your storefront and announcement bar.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              className="gap-2"
              disabled={saving || !isDirty}
              loading={saving}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>
          <SettingsCard title="Profiles">
            <DesignField
              id="facebook"
              label="Facebook"
              description="Full profile or page URL"
            >
              <Input
                id="facebook"
                value={form.facebook}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, facebook: e.target.value }))
                }
                placeholder="https://facebook.com/…"
              />
            </DesignField>
            <DesignField
              id="instagram"
              label="Instagram"
              description="Full profile URL"
            >
              <Input
                id="instagram"
                value={form.instagram}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, instagram: e.target.value }))
                }
                placeholder="https://instagram.com/…"
              />
            </DesignField>
            <DesignField
              id="whatsapp"
              label="WhatsApp"
              description="Digits only: country code + phone (e.g. 9198…)"
            >
              <Input
                id="whatsapp"
                value={form.whatsapp}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    whatsapp: e.target.value.replace(/\D/g, ''),
                  }))
                }
                placeholder="919876543210"
                inputMode="tel"
              />
            </DesignField>
            <DesignField id="twitter" label="Twitter / X">
              <Input
                id="twitter"
                value={form.twitter}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, twitter: e.target.value }))
                }
                placeholder="https://x.com/…"
              />
            </DesignField>
            <DesignField id="linkedin" label="LinkedIn">
              <Input
                id="linkedin"
                value={form.linkedin}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, linkedin: e.target.value }))
                }
                placeholder="https://linkedin.com/…"
              />
            </DesignField>
            <DesignField id="youtube" label="YouTube">
              <Input
                id="youtube"
                value={form.youtube}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, youtube: e.target.value }))
                }
                placeholder="https://youtube.com/…"
              />
            </DesignField>
          </SettingsCard>
      </div>
      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saving || !isDirty}
        loading={saving}
        onSave={() => void handleSave()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </div>
  )
}

export default SocialLinksSection
