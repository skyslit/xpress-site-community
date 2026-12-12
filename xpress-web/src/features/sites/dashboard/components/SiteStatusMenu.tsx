import { toast } from 'sonner'
import {
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getStoreUrl } from '@/features/sites/lib/site-url'
import type { Site } from '../../api/sites.api'

type SiteStatusMenuProps = {
  activeSite: Site
}

export const SiteStatusMenu = ({ activeSite }: SiteStatusMenuProps) => {
  const storeUrl = getStoreUrl(activeSite)
  const displayUrl = storeUrl?.replace(/^https?:\/\//, '') ?? null
  const isTemporarilyClosed = activeSite.temporarilyClosed

  const handleVisitSite = () => {
    if (!storeUrl) {
      toast.error('Store URL is not available yet.')
      return
    }
    window.open(storeUrl, '_blank', 'noopener,noreferrer')
  }

  const handleCopyUrl = async () => {
    if (!storeUrl) {
      toast.error('Store URL is not available yet.')
      return
    }

    try {
      await navigator.clipboard.writeText(storeUrl)
      toast.success('Store link copied to clipboard.')
    } catch {
      toast.error('Could not copy store link.')
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="h-auto max-w-full min-w-0 gap-2 border-border bg-muted px-3 py-1.5 font-normal shadow-none transition-colors hover:bg-zinc-200/80 hover:text-foreground aria-expanded:bg-zinc-200/80 dark:hover:bg-zinc-700/50 dark:aria-expanded:bg-zinc-700/50"
          aria-label="Site status and actions"
        >
          <span
            className={`size-2 shrink-0 rounded-full ${isTemporarilyClosed ? 'bg-amber-500' : 'bg-success'}`}
            aria-hidden="true"
          />
          <span className="truncate text-sm text-foreground">
            {isTemporarilyClosed
              ? 'Store under maintenance — not accepting orders'
              : 'Your site is live and accepting orders'}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-72">
        <div className="flex items-center gap-2 px-1.5 py-1.5">
          <GlobeIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm text-foreground">
            {displayUrl ?? 'URL not available'}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={!storeUrl}
            aria-label="Copy URL"
            className="shrink-0"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => void handleCopyUrl()}
          >
            <CopyIcon aria-hidden="true" />
          </Button>
        </div>
        <DropdownMenuItem disabled={!storeUrl} onSelect={handleVisitSite}>
          <ExternalLinkIcon aria-hidden="true" />
          Visit site
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
