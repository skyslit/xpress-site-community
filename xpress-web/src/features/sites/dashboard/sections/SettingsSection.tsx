import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  PATHS,
  discountCouponsListPath,
  siteSettingsPath,
} from '@/app/router/paths'
import { PageHeader } from '@/components/common/PageHeader'
import { useSession } from '@/features/auth/hooks/useSession'
import { useIsStandalone } from '@/features/auth/hooks/useStandaloneStatus'
import { sitesErrorMessage } from '@/features/sites/api/sites.messages'
import type { DeleteSiteBody } from '@/features/sites/api/sites.schemas'
import { useDeleteSite } from '@/features/sites/hooks/useSiteMutations'
import { getStoreUrl } from '@/features/sites/lib/site-url'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { DeleteSiteDialog } from '../components/settings/DeleteSiteDialog'
import { SettingsProfileHeader } from '../components/settings/SettingsProfileHeader'
import { SettingsSubscriptionPanel } from '../components/settings/SettingsSubscriptionPanel'
import { SettingsDomainsSection } from '../components/settings/SettingsDomainsSection'
import { SettingsNavListSection } from '../components/settings/SettingsNavListSection'
import {
  BROWSE_INTEGRATIONS_ITEM_ID,
  SettingsAdsMarketingSection,
} from '../components/settings/SettingsAdsMarketingSection'
import {
  ACCOUNT_ITEMS,
  EXTENDED_SETTINGS_ITEMS,
  HELP_SUPPORT_ITEMS,
  STORE_SETTINGS_ITEMS,
} from '../lib/settings.config'
import { isSiteIntegrationKey } from '@/features/sites/lib/site-integrations'
import { canSatisfySiteAccess } from '@/features/sites/lib/site-capabilities'
import { SUPPORT_WHATSAPP_URL } from '@/features/sites/lib/support'

const SettingsSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const { session } = useSession()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const deleteSite = useDeleteSite()
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const taxLabel = siteCountry.taxLabel

  usePageTitle(`Settings · ${site.name}`)

  const storeUrl = getStoreUrl(site)
  const roles = site.roles
  const canSettings = canSatisfySiteAccess(roles, 'settings')
  const canSubscription = canSatisfySiteAccess(roles, 'owner')
  const isStandalone = useIsStandalone()
  // Self-hosted: no hosted profile page or support desk to send people to.
  const helpSupportItems = isStandalone
    ? HELP_SUPPORT_ITEMS.filter((item) => item.id !== 'my-profile' && item.id !== 'contact-support')
    : HELP_SUPPORT_ITEMS
  const storeSettingsItems = STORE_SETTINGS_ITEMS.filter((item) =>
    canSatisfySiteAccess(roles, item.access),
  )
  const extendedSettingsItems = EXTENDED_SETTINGS_ITEMS.filter((item) =>
    canSatisfySiteAccess(roles, item.access),
  ).map((item) =>
    item.id === 'tax-gst'
      ? { ...item, label: `Tax & ${taxLabel} Settings` }
      : item,
  )
  const permittedAccountItems = ACCOUNT_ITEMS.filter((item) =>
    canSatisfySiteAccess(roles, item.access),
  )
  // Self-hosted: the single site and its owner account cannot be deleted from
  // here; only Store Maintenance applies.
  const accountItems = isStandalone
    ? permittedAccountItems.filter((item) => item.id === 'store-maintenance')
    : permittedAccountItems

  const handleDeleteSite = async (input: DeleteSiteBody) => {
    setDeleteError(null)
    try {
      await deleteSite.mutateAsync({ siteId: site.siteId, ...input })
      toast.success('Site deleted')
      setDeleteConfirmOpen(false)
      navigate(PATHS.root, { replace: true, state: { siteDeleted: true } })
    } catch (error) {
      setDeleteError(
        sitesErrorMessage(error, 'Failed to delete site. Please try again.'),
      )
    }
  }

  const handleItemClick = (id: string) => {
    if (id === 'domain-url') {
      navigate(siteSettingsPath(slug, 'domains'))
      return
    }
    if (id === 'payment-methods') {
      navigate(siteSettingsPath(slug, 'payment-methods'))
      return
    }
    if (id === 'discount-coupons') {
      navigate(discountCouponsListPath(slug))
      return
    }
    if (id === 'shipping-delivery') {
      navigate(siteSettingsPath(slug, 'shipping-delivery'))
      return
    }
    if (id === 'team') {
      navigate(siteSettingsPath(slug, 'team'))
      return
    }
    if (id === 'tax-gst') {
      navigate(siteSettingsPath(slug, 'tax-gst'))
      return
    }
    if (id === 'returns-policies') {
      navigate(siteSettingsPath(slug, 'returns-policies'))
      return
    }
    if (id === 'collections') {
      navigate(siteSettingsPath(slug, 'collections'))
      return
    }
    if (id === 'api-keys') {
      navigate(siteSettingsPath(slug, 'api-keys'))
      return
    }
    if (id === 'audit-logs') {
      navigate(siteSettingsPath(slug, 'audit-logs'))
      return
    }
    if (id === 'custom-templates') {
      navigate(siteSettingsPath(slug, 'custom-templates'))
      return
    }
    if (id === BROWSE_INTEGRATIONS_ITEM_ID) {
      navigate(siteSettingsPath(slug, 'integrations'))
      return
    }
    if (isSiteIntegrationKey(id)) {
      navigate(siteSettingsPath(slug, `integrations/${id}`))
      return
    }
    if (id === 'tips-tutorials') {
      navigate(siteSettingsPath(slug, 'tips-tutorials'))
      return
    }
    if (id === 'my-profile') {
      navigate(siteSettingsPath(slug, 'my-profile'))
      return
    }
    if (id === 'contact-support') {
      window.open(SUPPORT_WHATSAPP_URL, '_blank', 'noopener,noreferrer')
      return
    }
    if (id === 'store-maintenance') {
      navigate(siteSettingsPath(slug, 'store-maintenance'))
      return
    }
    if (id === 'delete-site') {
      setDeleteConfirmOpen(true)
      return
    }
    if (id === 'account-deletion') {
      navigate(siteSettingsPath(slug, 'account-deletion'))
      return
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width space-y-6 pt-4 sm:space-y-8 [&_button]:cursor-pointer">
        <div className="space-y-3">
          <PageHeader
            title="Settings"
            description="Manage your store, account, and preferences."
            className="[&_p]:text-black dark:[&_p]:text-foreground"
          />
          <div
            className="hidden border-t border-border lg:block"
            aria-hidden="true"
          />
        </div>
        <SettingsProfileHeader siteName={site.name} email={session?.email} />
        {/* Self-hosted installs have no billing and are served on their own URL. */}
        {canSubscription && !isStandalone ? (
          <SettingsSubscriptionPanel siteId={site.siteId} />
        ) : null}

        {canSettings && !isStandalone ? (
          <SettingsDomainsSection
            storeUrl={storeUrl}
            onItemClick={handleItemClick}
          />
        ) : null}

        {storeSettingsItems.length > 0 ? (
          <SettingsNavListSection
            title="Store Settings"
            items={storeSettingsItems}
            onItemClick={handleItemClick}
          />
        ) : null}

        {extendedSettingsItems.length > 0 ? (
          <SettingsNavListSection
            title="More Settings"
            items={extendedSettingsItems}
            onItemClick={handleItemClick}
          />
        ) : null}

        {canSettings ? (
          <SettingsAdsMarketingSection onItemClick={handleItemClick} />
        ) : null}

        <SettingsNavListSection
          title="Help & Support"
          items={helpSupportItems}
          onItemClick={handleItemClick}
        />

        {accountItems.length > 0 ? (
          <SettingsNavListSection
            title="Account"
            items={accountItems}
            onItemClick={handleItemClick}
          />
        ) : null}

        <DeleteSiteDialog
          open={deleteConfirmOpen}
          onOpenChange={(open) => {
            setDeleteConfirmOpen(open)
            if (open) setDeleteError(null)
          }}
          siteName={site.name}
          loading={deleteSite.isPending}
          error={deleteError}
          onConfirm={handleDeleteSite}
        />
      </div>
    </div>
  )
}

export default SettingsSection
