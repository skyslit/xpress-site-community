import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EyeIcon, RotateCcwIcon, SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { isPolicyDocumentType } from '@/features/sites/api/policy-documents.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useFetchPolicyTemplate,
  usePolicyDocument,
  useUpdatePolicyDocument,
} from '../../hooks/usePolicyDocuments'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import {
  POLICY_DOCUMENT_ITEMS,
  type PolicyDocumentId,
} from '@/features/sites/lib/trade-policies'

type PolicyDocumentEditorFormProps = {
  documentType: PolicyDocumentId
  documentTitle: string
  slug: string
  siteId: string
  content: string
  isEnabled: boolean
}

const PolicyDocumentEditorForm = ({
  documentType,
  documentTitle,
  slug,
  siteId,
  content: initialContent,
  isEnabled: initialEnabled,
}: PolicyDocumentEditorFormProps) => {
  const updateDocument = useUpdatePolicyDocument(siteId, documentType)
  const fetchTemplate = useFetchPolicyTemplate(siteId, documentType)

  const [content, setContent] = useState(initialContent)
  const [isEnabled, setIsEnabled] = useState(initialEnabled)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)

  useEffect(() => {
    setContent(initialContent)
    setIsEnabled(initialEnabled)
  }, [initialContent, initialEnabled])

  const isDirty = content !== initialContent || isEnabled !== initialEnabled
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const saving = updateDocument.isPending
  const resetting = fetchTemplate.isPending
  const saveDisabled = !isDirty || saving
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const handleSave = async () => {
    try {
      await updateDocument.mutateAsync({ content, isEnabled })
      toast.success('Policy document saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save policy document'))
    }
  }

  const handleReset = async () => {
    try {
      const template = await fetchTemplate.mutateAsync()
      setContent(template)
      setResetConfirmOpen(false)
      toast.success('Template loaded. Save to apply.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load policy template'))
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            {
              label: 'Trade Settings',
              href: siteSettingsPath(slug, 'returns-policies'),
            },
            { label: documentTitle },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-2xl">
              {documentTitle}
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Edit Markdown policy content shown on your storefront.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={saving || resetting}
              onClick={() => setResetConfirmOpen(true)}
            >
              <RotateCcwIcon className="size-4" aria-hidden="true" />
              Reset
            </Button>
            <div ref={headerSaveRef} className="inline-flex">
              <Button
                className="gap-2"
                disabled={saveDisabled}
                loading={saving}
                onClick={() => void handleSave()}
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">Save Document</span>
              </Button>
            </div>
          </div>
        </div>
        <SettingsCard>
          <PaymentConfigToggleRow
            id="policy-show-storefront"
            icon={EyeIcon}
            title="Show on storefront"
            subtitle="When enabled, this policy appears in your store footer and pages"
            checked={isEnabled}
            disabled={saving}
            onCheckedChange={setIsEnabled}
          />
        </SettingsCard>

        <SettingsCard title="Document content" divided={false}>
          <div className="space-y-3 px-4 py-4">
            <Field>
              <FieldLabel htmlFor="policy-content">Markdown</FieldLabel>
              <Textarea
                id="policy-content"
                value={content}
                disabled={saving}
                onChange={(e) => setContent(e.target.value)}
                rows={18}
                className="min-h-72 font-mono text-sm"
                placeholder="Write your policy in Markdown…"
              />
              <FieldDescription>
                Supports Markdown and store placeholders like {'{{store.name}}'}{' '}
                and {'{{store.contactEmail}}'}.
              </FieldDescription>
            </Field>
          </div>
        </SettingsCard>

        <ConfirmDialog
          open={resetConfirmOpen}
          onOpenChange={setResetConfirmOpen}
          title="Reset to template?"
          description="This replaces the current editor content with the default template. You still need to save."
          confirmLabel="Reset"
          variant="destructive"
          loading={resetting}
          onConfirm={() => void handleReset()}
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

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saveDisabled}
        loading={saving}
        label="Save Document"
        onSave={() => void handleSave()}
      />
    </div>
  )
}

const PolicyDocumentEditorSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '', documentType: documentTypeParam = '' } = useParams<{
    slug: string
    documentType: string
  }>()

  const documentType = isPolicyDocumentType(documentTypeParam)
    ? documentTypeParam
    : undefined
  const meta = POLICY_DOCUMENT_ITEMS.find((item) => item.id === documentType)

  const { data, isPending, isError, error, refetch } = usePolicyDocument(
    site.siteId,
    documentType,
  )

  usePageTitle(
    meta ? `${meta.title} · ${site.name}` : `Policy Document · ${site.name}`,
  )

  if (!documentType || !meta) {
    return (
      <ErrorState
        title="Unknown policy document"
        description="Choose a valid policy document from Trade Settings."
      />
    )
  }

  if (isPending) {
    return <ScreenLoader label="Loading policy document" />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Couldn't load policy document"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <PolicyDocumentEditorForm
      documentType={documentType}
      documentTitle={meta.title}
      slug={slug}
      siteId={site.siteId}
      content={data.content ?? ''}
      isEnabled={data.isEnabled}
    />
  )
}

export default PolicyDocumentEditorSection
