import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  CheckCircle2Icon,
  CircleXIcon,
  Loader2Icon,
  SaveIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import { cn } from '@/lib/utils'
import {
  BUILTIN_TEMPLATE_IDS,
  BUILTIN_TEMPLATES,
  isBuiltinTemplateId,
  templateDisplayName,
  type TemplateListItem,
} from '@/features/sites/api/template.schemas'
import { getPlatformStoreUrl } from '@/features/sites/lib/site-url'
import { StorefrontBrowserPreview } from '../../components/design/StorefrontBrowserPreview'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useTemplate,
  useTemplates,
  useUpdateTemplate,
} from '../../hooks/useTemplate'

function themePreviewUrl(
  storeUrl: string | null,
  themeId: string,
): string | null {
  if (!storeUrl) return null
  const url = new URL(storeUrl)
  url.searchParams.set('themePreview', themeId)
  return url.toString()
}

function themeDescription(
  selectedTheme: string,
  customTemplates: TemplateListItem[],
  siteId: string,
): string {
  if (isBuiltinTemplateId(selectedTheme)) {
    return BUILTIN_TEMPLATES[selectedTheme].description
  }
  const custom = customTemplates.find(
    (template) => template.slug === selectedTheme,
  )
  if (custom) {
    if (custom.siteId && custom.siteId !== siteId) {
      return `${custom.name} is a public template. Choosing it will apply this live production version to your site.`
    }
    return `${custom.name} is one of your custom templates. Choosing it will apply this live production version to your site.`
  }
  return 'This custom template will be applied to your site.'
}

const ChangeTemplateSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const { data: template, isPending, isError, refetch } = useTemplate(siteId)

  usePageTitle(`Change Template · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading template" fill="parent" />
  }

  if (isError || !template) {
    return (
      <ErrorState
        title="Couldn't load template"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <ChangeTemplateForm
      key={`${siteId}-${template.templateId}`}
      slug={slug}
      storeUrl={getPlatformStoreUrl(site)}
      siteId={siteId}
      initialTemplateId={template.templateId}
    />
  )
}

type ChangeTemplateFormProps = {
  slug: string
  storeUrl: string | null
  siteId: string
  initialTemplateId: string
}

const ChangeTemplateForm = ({
  slug,
  storeUrl,
  siteId,
  initialTemplateId,
}: ChangeTemplateFormProps) => {
  const navigate = useNavigate()
  const updateTemplate = useUpdateTemplate(siteId)
  const {
    data: customTemplates = [],
    isPending: isLoadingCustoms,
    isError: isCustomsError,
    refetch: refetchCustoms,
  } = useTemplates(siteId, { includePublic: true })
  const {
    data: entitlementCatalog = [],
    isError: isEntitlementsError,
    refetch: refetchEntitlements,
  } = useEntitlements()

  const [selectedTheme, setSelectedTheme] = useState(initialTemplateId)
  const saving = updateTemplate.isPending
  const isDirty = selectedTheme !== initialTemplateId
  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const previewUrl = themePreviewUrl(storeUrl, selectedTheme)
  const description = themeDescription(selectedTheme, customTemplates, siteId)

  const deployedTemplates = useMemo(
    () =>
      customTemplates.filter(
        (template): template is TemplateListItem & { slug: string } =>
          template.hasProduction && Boolean(template.slug),
      ),
    [customTemplates],
  )

  const selectedEntitlementKeys = useMemo(() => {
    if (isBuiltinTemplateId(selectedTheme)) {
      return new Set(entitlementCatalog.map((item) => item.key))
    }
    const custom = customTemplates.find(
      (template) => template.slug === selectedTheme,
    )
    return new Set(custom?.entitlements ?? [])
  }, [customTemplates, entitlementCatalog, selectedTheme])

  const featuresReady =
    (isBuiltinTemplateId(selectedTheme) || !isCustomsError) &&
    !isEntitlementsError &&
    entitlementCatalog.length > 0

  const handleChooseTemplate = async () => {
    try {
      await updateTemplate.mutateAsync({ templateId: selectedTheme })
      toast.success(
        `Template updated to ${templateDisplayName(selectedTheme, customTemplates)}`,
      )
      allowLeave()
      navigate(siteDesignPath(slug))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save template'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width w-full flex-1 space-y-6 pt-4 pb-[100px] max-md:space-y-4 lg:pb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Change Template' },
          ]}
        />
        <div className="space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Change Site Template
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                Preview a theme, then choose it for your storefront.
              </p>
            </div>
            <div ref={headerSaveRef} className="inline-flex shrink-0">
              <Button
                className="gap-2"
                disabled={!isDirty || saving}
                loading={saving}
                onClick={() => void handleChooseTemplate()}
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">Choose Template</span>
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-dashed border-muted-foreground/40 bg-muted/40 p-5">
            <StorefrontBrowserPreview previewUrl={previewUrl} />
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Site template"
          >
            {BUILTIN_TEMPLATE_IDS.map((id) => {
              const isSelected = selectedTheme === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={cn(
                    'min-w-[7.5rem] cursor-pointer rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40',
                    isSelected &&
                      'border-action bg-action/10 hover:bg-action/15',
                  )}
                  onClick={() => setSelectedTheme(id)}
                >
                  <span
                    className={cn(
                      'block truncate text-sm font-medium text-foreground',
                      isSelected && 'text-action',
                    )}
                  >
                    {BUILTIN_TEMPLATES[id].label}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    Built-in
                  </span>
                </button>
              )
            })}
            {isLoadingCustoms ? (
              <div className="flex items-center px-2">
                <Loader2Icon
                  className="size-4 animate-spin text-action"
                  aria-hidden="true"
                />
                <span className="sr-only">Loading templates</span>
              </div>
            ) : (
              deployedTemplates.map((template) => {
                const isSelected = selectedTheme === template.slug
                return (
                  <button
                    key={template.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={cn(
                      'min-w-[7.5rem] cursor-pointer rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40',
                      isSelected &&
                        'border-action bg-action/10 hover:bg-action/15',
                    )}
                    onClick={() => setSelectedTheme(template.slug)}
                  >
                    <span
                      className={cn(
                        'block truncate text-sm font-medium text-foreground',
                        isSelected && 'text-action',
                      )}
                    >
                      {template.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {template.slug}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          {isCustomsError ? (
            <p className="text-sm text-muted-foreground">
              Couldn&apos;t load custom templates.{' '}
              <button
                type="button"
                className="cursor-pointer font-medium text-action underline-offset-2 hover:underline"
                onClick={() => void refetchCustoms()}
              >
                Retry
              </button>
            </p>
          ) : null}

          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>

          {isEntitlementsError ? (
            <p className="text-sm text-muted-foreground">
              Couldn&apos;t load features.{' '}
              <button
                type="button"
                className="cursor-pointer font-medium text-action underline-offset-2 hover:underline"
                onClick={() => void refetchEntitlements()}
              >
                Retry
              </button>
            </p>
          ) : null}

          {featuresReady ? (
            <section className="space-y-2" aria-label="Template features">
              <h2 className="text-sm font-semibold text-foreground">Features</h2>
              <ul className="space-y-2">
                {entitlementCatalog.map((entitlement) => {
                  const isSupported = selectedEntitlementKeys.has(
                    entitlement.key,
                  )
                  return (
                    <li
                      key={entitlement.key}
                      className="flex items-center gap-2"
                      aria-label={`${isSupported ? 'Supported' : 'Not supported'}: ${entitlement.label}`}
                    >
                      {isSupported ? (
                        <CheckCircle2Icon
                          className="size-4 shrink-0 text-green-700 dark:text-green-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <CircleXIcon
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={cn(
                          'truncate text-sm',
                          isSupported
                            ? 'text-foreground'
                            : 'text-muted-foreground',
                        )}
                        aria-hidden="true"
                      >
                        {entitlement.label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={!isDirty || saving}
        loading={saving}
        onSave={() => void handleChooseTemplate()}
        label="Choose Template"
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

export default ChangeTemplateSection
