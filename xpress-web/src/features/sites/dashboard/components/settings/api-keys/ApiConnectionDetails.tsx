import { useState } from 'react'
import { CheckIcon, CopyIcon, ExternalLinkIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { apiBaseUrl } from '@/config/env'

const API_DOCS_URL = 'https://docs.xpress.site/api'

const CopyRow = ({ label, value }: { label: string; value: string }) => {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy. Select the text and copy it manually.')
    }
  }

  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <code className="block truncate font-mono text-sm">{value}</code>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0 cursor-pointer"
        aria-label={`Copy ${label}`}
        onClick={() => void copy()}
      >
        {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
      </Button>
    </div>
  )
}

/** What a developer needs next to a key: the site to name in requests and where to send them. */
export const ApiConnectionDetails = ({ siteId }: { siteId: string }) => (
  <div className="grid gap-4 rounded-lg border border-border bg-white p-4 dark:bg-card sm:grid-cols-[1fr_1fr_auto] sm:items-center">
    <CopyRow label="Site ID" value={siteId} />
    <CopyRow label="API base URL" value={`${apiBaseUrl}/v1`} />
    <Button asChild variant="outline" size="sm" className="gap-1.5">
      <a href={API_DOCS_URL} target="_blank" rel="noopener noreferrer">
        API docs
        <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
      </a>
    </Button>
  </div>
)
