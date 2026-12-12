import { ListIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBuilderNavbarFooter } from '../hooks/useBuilderNavbarFooter'
import { useSiteEditor } from '../context/SiteEditorContext'

function getLinkDisplayTitle(link: { label?: string; targetName?: string }): string {
  if (link.label?.trim()) return link.label.trim()
  if (link.targetName?.trim()) return link.targetName.trim()
  return 'Untitled link'
}

export function NavbarChrome() {
  const { siteId, openPanel } = useSiteEditor()
  const { data } = useBuilderNavbarFooter(siteId)
  const links = data?.navBarLinks ?? []

  return (
    <div className="mb-3 overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border bg-muted px-3 py-1.5">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Navbar
        </p>
      </div>
      {links.length > 0 ? (
        <div className="flex gap-10 overflow-x-auto border-b border-border px-4 py-3.5">
          {links.slice(0, 5).map((link) => (
            <span key={link.id} className="shrink-0 text-[15px] font-medium text-black">
              {getLinkDisplayTitle(link)}
            </span>
          ))}
          {links.length > 5 ? (
            <span className="shrink-0 text-[15px] font-medium text-black">More</span>
          ) : null}
        </div>
      ) : null}
      <div className="p-4 pt-3">
        <Button
          type="button"
          variant="outline"
          className="h-auto w-full gap-1.5 border-border py-3 font-semibold shadow-none"
          onClick={() => openPanel({ kind: 'navbar-footer', initialTab: 'navbar' })}
        >
          <ListIcon className="size-4" />
          Manage Navbar
        </Button>
      </div>
    </div>
  )
}
