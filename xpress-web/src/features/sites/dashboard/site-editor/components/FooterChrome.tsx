import { ListIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBuilderNavbarFooter } from '../hooks/useBuilderNavbarFooter'
import { useSiteEditor } from '../context/SiteEditorContext'

export function FooterChrome() {
  const { siteId, openPanel } = useSiteEditor()
  const { data } = useBuilderNavbarFooter(siteId)
  const sections = data?.footerLinks ?? []

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border bg-muted px-3 py-1.5">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Footer
        </p>
      </div>
      {sections.length > 0 ? (
        <div className="flex gap-10 overflow-x-auto border-b border-border px-4 py-3.5">
          {sections.slice(0, 5).map((section) => (
            <span key={section.id} className="shrink-0 text-[15px] font-medium text-black">
              {section.title.trim() || 'Untitled section'}
            </span>
          ))}
          {sections.length > 5 ? (
            <span className="shrink-0 text-[15px] font-medium text-black">More</span>
          ) : null}
        </div>
      ) : null}
      <div className="p-4 pt-3">
        <Button
          type="button"
          variant="outline"
          className="h-auto w-full gap-1.5 border-border py-3 font-semibold shadow-none"
          onClick={() => openPanel({ kind: 'navbar-footer', initialTab: 'footer' })}
        >
          <ListIcon className="size-4" />
          Manage Footer
        </Button>
      </div>
    </div>
  )
}
