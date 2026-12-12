import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { format, isValid, parseISO } from 'date-fns'
import {
  CheckCircle2Icon,
  EyeIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GitBranchIcon,
  LayersIcon,
  Loader2Icon,
} from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type {
  TemplateListItem,
  TemplateTestStatus,
} from '@/features/sites/api/template.schemas'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useTemplates } from '../../hooks/useTemplate'

const TEST_STATUS_LABEL: Record<TemplateTestStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  running: 'Running',
  not_tested: 'Not tested',
}

function formatFileCount(count: number | null): string | null {
  if (count == null) return null
  return `${count} file${count === 1 ? '' : 's'}`
}

function shortSha(sha: string | null): string | null {
  if (!sha) return null
  return sha.slice(0, 7)
}

function formatUpdatedAt(value: string | null): string {
  if (!value) return 'Never updated'
  const parsed = parseISO(value)
  if (!isValid(parsed)) return 'Never updated'
  return format(parsed, 'dd MMM yyyy, h:mm a')
}

function statusBadgeClass(status: TemplateTestStatus | 'latest'): string {
  if (status === 'latest' || status === 'passed') {
    return 'border-transparent bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
  }
  if (status === 'failed') {
    return 'border-transparent bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
  }
  if (status === 'running') {
    return 'border-transparent bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400'
  }
  return 'border-transparent bg-muted text-muted-foreground'
}

function StatusBadge({
  status,
  label,
}: {
  status: TemplateTestStatus | 'latest'
  label: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium', statusBadgeClass(status))}
    >
      {label}
    </Badge>
  )
}

function TemplateCard({
  item,
  onViewLogs,
}: {
  item: TemplateListItem
  onViewLogs: (template: TemplateListItem) => void
}) {
  const showLogsButton = item.testStatus === 'failed' || item.errorLogs.length > 0
  const showSplit =
    item.testStatus === 'failed' ||
    (Boolean(item.productionSha) && !item.isInSync)
  const isLatestDeployed = item.isInSync && item.testStatus === 'passed'
  const testFileLabel = formatFileCount(item.testFileCount)
  const productionFileLabel = formatFileCount(item.productionFileCount)
  const previewFileLabel = formatFileCount(item.previewFileCount)
  const testShaLabel = shortSha(item.testSha)
  const productionShaLabel = shortSha(item.productionSha)

  const testActions =
    item.reportUrl || showLogsButton ? (
      <div className="mt-2 flex flex-wrap gap-2">
        {item.reportUrl ? (
          <Button
            type="button"
            variant="link"
            className="h-auto gap-1.5 px-0 text-sm text-blue-600"
            onClick={() =>
              window.open(item.reportUrl!, '_blank', 'noopener,noreferrer')
            }
          >
            <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
            View Test Result
          </Button>
        ) : null}
        {showLogsButton ? (
          <Button
            type="button"
            variant="link"
            className="h-auto gap-1.5 px-0 text-sm text-blue-600"
            onClick={() => onViewLogs(item)}
          >
            <FileTextIcon className="size-3.5" aria-hidden="true" />
            View logs
          </Button>
        ) : null}
      </div>
    ) : null

  return (
    <article className="flex gap-3 rounded-xl border border-border bg-muted/30 p-4">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        <LayersIcon className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-foreground">
              {item.name}
            </h2>
            <p className="truncate text-sm text-muted-foreground">
              {item.slug || 'No slug'}
            </p>
          </div>
          <StatusBadge
            status={isLatestDeployed ? 'latest' : item.testStatus}
            label={
              isLatestDeployed
                ? 'Latest deployed'
                : TEST_STATUS_LABEL[item.testStatus]
            }
          />
        </div>

        {isLatestDeployed ? (
          <>
            <div className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Test and production are the same</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatUpdatedAt(item.updatedAt)}
            </p>
            {productionFileLabel ? (
              <p className="text-sm text-muted-foreground">{productionFileLabel}</p>
            ) : null}
            {previewFileLabel ? (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <EyeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Preview: {previewFileLabel}</span>
              </div>
            ) : null}
            {item.reportUrl ? (
              <Button
                type="button"
                variant="link"
                className="h-auto gap-1.5 px-0 text-sm text-blue-600"
                onClick={() =>
                  window.open(item.reportUrl!, '_blank', 'noopener,noreferrer')
                }
              >
                <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                View Test Result
              </Button>
            ) : null}
          </>
        ) : showSplit ? (
          <>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Production
              </p>
              <p className="mt-1 text-sm text-foreground">
                {item.productionSha
                  ? `Live${productionFileLabel ? ` · ${productionFileLabel}` : ''}${productionShaLabel ? ` · ${productionShaLabel}` : ''}`
                  : 'Not deployed yet'}
              </p>
            </div>
            <div
              className={cn(
                'rounded-lg border px-3 py-2',
                item.testStatus === 'failed'
                  ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30'
                  : item.testStatus === 'running'
                    ? 'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30'
                    : 'border-border bg-background',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className={cn(
                    'text-xs font-medium uppercase tracking-wide',
                    item.testStatus === 'failed'
                      ? 'text-red-600 dark:text-red-400'
                      : item.testStatus === 'running'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-muted-foreground',
                  )}
                >
                  Test
                </p>
                <StatusBadge
                  status={item.testStatus}
                  label={TEST_STATUS_LABEL[item.testStatus]}
                />
              </div>
              <p
                className={cn(
                  'mt-1 text-sm',
                  item.testStatus === 'failed'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-foreground',
                )}
              >
                {testFileLabel || 'No files'}
                {testShaLabel ? ` · ${testShaLabel}` : ''}
              </p>
              {item.testStatus === 'failed' ? (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  Check the test result or logs before deploying again
                </p>
              ) : null}
              {testActions}
            </div>
            {previewFileLabel ? (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <EyeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Preview: {previewFileLabel}</span>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <GitBranchIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{item.lastDeployedBranch || 'Not deployed'}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatUpdatedAt(item.updatedAt)}
            </p>
            {testFileLabel ? (
              <p className="text-sm text-muted-foreground">Test: {testFileLabel}</p>
            ) : null}
            {previewFileLabel ? (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <EyeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Preview: {previewFileLabel}</span>
              </div>
            ) : null}
            {testActions}
          </>
        )}
      </div>
    </article>
  )
}

const CustomTemplatesSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const {
    data: templates = [],
    isPending,
    isError,
    refetch,
    isFetching,
  } = useTemplates(site.siteId)
  const [logsTemplate, setLogsTemplate] = useState<TemplateListItem | null>(null)

  usePageTitle(`Custom Templates · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading templates" />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load templates"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="page-width space-y-6 pt-4 max-md:space-y-4">
      <AppBreadcrumbs
        items={[
          { label: 'Settings', href: siteSettingsPath(slug) },
          { label: 'Custom Templates' },
        ]}
      />

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Custom Templates
          </h1>
          <p className="text-sm text-muted-foreground">
            Deploy status and test results for templates on this site.
          </p>
        </div>
        {isFetching ? (
          <Loader2Icon
            className="size-4 shrink-0 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {templates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted">
            <LayersIcon className="size-7 text-muted-foreground" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-foreground">
            No custom templates
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Templates created for this site will show up here
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {templates.length} template{templates.length === 1 ? '' : 's'}
          </p>
          {templates.map((item) => (
            <TemplateCard
              key={item.id}
              item={item}
              onViewLogs={setLogsTemplate}
            />
          ))}
        </div>
      )}

      <Dialog
        open={logsTemplate != null}
        onOpenChange={(open) => {
          if (!open) setLogsTemplate(null)
        }}
      >
        <DialogContent className="max-h-[80vh] overflow-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="truncate">
              {logsTemplate ? `${logsTemplate.name} logs` : 'Logs'}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto rounded-lg bg-muted/40 p-3">
            {logsTemplate?.errorLogs.length ? (
              <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
                {logsTemplate.errorLogs.join('\n')}
              </pre>
            ) : (
              <p className="text-sm text-muted-foreground">No logs available</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default CustomTemplatesSection
