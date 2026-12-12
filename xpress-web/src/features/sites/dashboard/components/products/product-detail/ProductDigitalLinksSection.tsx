import { ExternalLinkIcon, LinkIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SettingsCard } from '../../settings/SettingsCard'
import type { ProductDigitalLink } from '../../../lib/product-detail'

type ProductDigitalLinksSectionProps = {
  links: ProductDigitalLink[]
  onEdit: () => void
}

export const ProductDigitalLinksSection = ({
  links,
  onEdit,
}: ProductDigitalLinksSectionProps) => {
  const handleOpen = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <SettingsCard title="Digital downloads" divided={false}>
      <div className="divide-y divide-border">
        {links.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
            <LinkIcon className="size-8 text-muted-foreground/50" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">No download links added yet.</p>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onEdit}>
              <PlusIcon className="size-3.5" aria-hidden="true" />
              Add link
            </Button>
          </div>
        ) : (
          links.map((link) => (
            <div
              key={link.url}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{link.label}</p>
                <p className="truncate text-xs text-muted-foreground">{link.url}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleOpen(link.url)}
                  aria-label={`Open ${link.label}`}
                >
                  <ExternalLinkIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={onEdit}
                  aria-label={`Edit ${link.label}`}
                >
                  <PencilIcon className="size-4" />
                </Button>
              </div>
            </div>
          ))
        )}
        {links.length > 0 ? (
          <div className="px-4 py-3">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onEdit}>
              <PlusIcon className="size-3.5" aria-hidden="true" />
              Add link
            </Button>
          </div>
        ) : null}
      </div>
    </SettingsCard>
  )
}
