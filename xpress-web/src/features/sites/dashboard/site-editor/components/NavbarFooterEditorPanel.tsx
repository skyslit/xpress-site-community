import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { saveBuilderNavbarFooter } from '@/features/sites/api/site-builder.api'
import type {
  FooterLinkSection,
  NavbarFooter,
  SiteNavLink,
  SiteNavLinkType,
} from '@/features/sites/api/navbar-footer.schemas'
import type { BuilderDrafts } from '@/features/sites/api/site-builder.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { useBuilderNavbarFooter } from '../hooks/useBuilderNavbarFooter'
import { useSiteEditor } from '../context/SiteEditorContext'
import { emitEditorPreviewUpdate } from '../lib/editor-preview-socket'
import { EditorOverlayChrome } from './EditorOverlayChrome'
import { NavbarLinkEditorDialog } from './NavbarLinkEditorDialog'

const NAVBAR_SAVE_DEBOUNCE_MS = 300
const createSectionId = () => `section-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const NAV_LINK_TYPE_LABELS: Record<SiteNavLinkType, string> = {
  page: 'Page',
  product: 'Product',
  category: 'Category',
  collection: 'Collection',
  'custom-link': 'Custom Link',
}

function getLinkDisplayTitle(link: SiteNavLink): string {
  if (link.label?.trim()) return link.label.trim()
  if (link.targetName?.trim()) return link.targetName.trim()
  return 'Untitled link'
}

function getLinkTypeSubtitle(link: SiteNavLink): string | null {
  if (link.type === 'page') return null
  return NAV_LINK_TYPE_LABELS[link.type]
}

function moveInList<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(index + direction, 0, item)
  return next
}

type LinkEditorContext =
  | { scope: 'navbar'; link?: SiteNavLink }
  | { scope: 'footer'; sectionId: string; link?: SiteNavLink }

type PendingDelete =
  | { kind: 'navbar-link'; linkId: string }
  | { kind: 'footer-link'; sectionId: string; linkId: string }
  | { kind: 'footer-section'; sectionId: string }

type NavbarFooterEditorPanelProps = {
  initialTab: 'navbar' | 'footer'
  onClose: () => void
}

export function NavbarFooterEditorPanel({
  initialTab,
  onClose,
}: NavbarFooterEditorPanelProps) {
  const {
    siteId,
    pages,
    selectedPageId,
    trackNavbarPersist,
    registerNavbarPersistHandlers,
    setNavbarOverlayOpen,
  } = useSiteEditor()
  const queryClient = useQueryClient()
  const { data, isLoading, isError, error } = useBuilderNavbarFooter(siteId)
  const navBarLinks = data?.navBarLinks ?? []
  const footerSections = data?.footerLinks ?? []
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState(initialTab)
  const [linkEditor, setLinkEditor] = useState<LinkEditorContext | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [sectionEditorOpen, setSectionEditorOpen] = useState(false)
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null)
  const [draftSectionTitle, setDraftSectionTitle] = useState('')
  const writeIdRef = useRef(0)
  const pendingPayloadRef = useRef<NavbarFooter | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const skipUnmountFlushRef = useRef(false)
  const flushPendingSaveRef = useRef<() => Promise<void>>(async () => {})
  const cancelPendingSaveRef = useRef<() => void>(() => {})

  useEffect(() => {
    const open = linkEditor !== null || pendingDelete !== null || sectionEditorOpen
    setNavbarOverlayOpen(open)
    return () => setNavbarOverlayOpen(false)
  }, [linkEditor, pendingDelete, sectionEditorOpen, setNavbarOverlayOpen])

  useEffect(() => {
    if (isError) {
      toast.error(apiErrorMessage(error, 'Failed to load navbar & footer'))
    }
  }, [isError, error])

  const clearDebounceTimer = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
  }

  const runSave = (next: NavbarFooter) => {
    const writeId = ++writeIdRef.current
    setSaving(true)
    const work = saveBuilderNavbarFooter(siteId, next)
      .then((saved) => {
        if (writeId !== writeIdRef.current) return
        queryClient.setQueryData(queryKeys.builder.navbarFooter(siteId), saved)
        void queryClient.invalidateQueries({ queryKey: queryKeys.builder.drafts(siteId) })
        if (selectedPageId) emitEditorPreviewUpdate(siteId, selectedPageId)
      })
      .catch((saveError) => {
        if (writeId !== writeIdRef.current) return
        toast.error(apiErrorMessage(saveError, 'Failed to save navbar & footer'))
        void queryClient.invalidateQueries({
          queryKey: queryKeys.builder.navbarFooter(siteId),
        })
        void queryClient.invalidateQueries({
          queryKey: queryKeys.builder.drafts(siteId),
        })
      })
      .finally(() => {
        if (writeId === writeIdRef.current) setSaving(false)
      })

    trackNavbarPersist(work)
    return work
  }

  flushPendingSaveRef.current = async () => {
    clearDebounceTimer()
    const pending = pendingPayloadRef.current
    if (!pending) return
    pendingPayloadRef.current = null
    await runSave(pending)
  }

  cancelPendingSaveRef.current = () => {
    skipUnmountFlushRef.current = true
    clearDebounceTimer()
    pendingPayloadRef.current = null
    writeIdRef.current += 1
    setSaving(false)
  }

  useEffect(() => {
    skipUnmountFlushRef.current = false
    registerNavbarPersistHandlers({
      flush: () => flushPendingSaveRef.current(),
      cancel: () => cancelPendingSaveRef.current(),
    })
    return () => {
      registerNavbarPersistHandlers(null)
      if (!skipUnmountFlushRef.current) {
        void flushPendingSaveRef.current()
      }
    }
  }, [siteId, registerNavbarPersistHandlers])

  const persist = (next: NavbarFooter) => {
    queryClient.setQueryData(queryKeys.builder.navbarFooter(siteId), {
      ...next,
      isDraft: true,
    })
    queryClient.setQueryData<BuilderDrafts>(queryKeys.builder.drafts(siteId), (prev) => {
      if (!prev) return prev
      return {
        ...prev,
        navbarFooter: {
          isDraft: true,
          updatedAt: prev.navbarFooter?.updatedAt,
        },
      }
    })

    pendingPayloadRef.current = next
    clearDebounceTimer()
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null
      const payload = pendingPayloadRef.current
      if (!payload) return
      pendingPayloadRef.current = null
      void runSave(payload)
    }, NAVBAR_SAVE_DEBOUNCE_MS)
  }

  const loading = isLoading && !data
  const pageOptions = pages.map((page) => ({
    id: page.id,
    name: page.name,
    slug: page.slug,
    pageType: page.pageType,
  }))

  const handleSaveLink = (nextLink: SiteNavLink) => {
    if (!linkEditor) return

    if (linkEditor.scope === 'navbar') {
      const exists = navBarLinks.some((item) => item.id === nextLink.id)
      const nextLinks = exists
        ? navBarLinks.map((item) => (item.id === nextLink.id ? nextLink : item))
        : [...navBarLinks, nextLink]
      persist({ navBarLinks: nextLinks, footerLinks: footerSections })
      return
    }

    const nextSections = footerSections.map((section) => {
      if (section.id !== linkEditor.sectionId) return section
      const exists = section.links.some((item) => item.id === nextLink.id)
      return {
        ...section,
        links: exists
          ? section.links.map((item) => (item.id === nextLink.id ? nextLink : item))
          : [...section.links, nextLink],
      }
    })
    persist({ navBarLinks, footerLinks: nextSections })
  }

  const openSectionEditor = (section?: FooterLinkSection) => {
    setEditingSectionId(section?.id ?? null)
    setDraftSectionTitle(section?.title ?? '')
    setSectionEditorOpen(true)
  }

  const saveSection = () => {
    const title = draftSectionTitle.trim()
    if (!title) {
      toast.error('Section title is required')
      return
    }
    const nextSections = editingSectionId
      ? footerSections.map((section) =>
          section.id === editingSectionId ? { ...section, title } : section,
        )
      : [...footerSections, { id: createSectionId(), title, links: [] }]
    setSectionEditorOpen(false)
    persist({ navBarLinks, footerLinks: nextSections })
  }

  const confirmPendingDelete = () => {
    if (!pendingDelete) return

    if (pendingDelete.kind === 'navbar-link') {
      persist({
        navBarLinks: navBarLinks.filter((l) => l.id !== pendingDelete.linkId),
        footerLinks: footerSections,
      })
    } else if (pendingDelete.kind === 'footer-link') {
      persist({
        navBarLinks,
        footerLinks: footerSections.map((s) =>
          s.id === pendingDelete.sectionId
            ? { ...s, links: s.links.filter((l) => l.id !== pendingDelete.linkId) }
            : s,
        ),
      })
    } else {
      persist({
        navBarLinks,
        footerLinks: footerSections.filter((s) => s.id !== pendingDelete.sectionId),
      })
    }

    setPendingDelete(null)
  }

  const deleteConfirmCopy =
    pendingDelete?.kind === 'footer-section'
      ? {
          title: 'Remove section',
          description: 'Remove this footer section and all its links?',
        }
      : pendingDelete?.kind === 'footer-link'
        ? {
            title: 'Remove link',
            description: 'Remove this link from the section?',
          }
        : {
            title: 'Remove link',
            description: 'Remove this link from the navbar?',
          }

  const renderLinkRow = (
    link: SiteNavLink,
    index: number,
    total: number,
    onEdit: () => void,
    onRemove: () => void,
    onMove: (direction: -1 | 1) => void,
  ) => {
    const subtitle = getLinkTypeSubtitle(link)
    return (
      <div key={link.id} className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{getLinkDisplayTitle(link)}</p>
          {subtitle ? (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
          {link.type === 'custom-link' && link.href ? (
            <p className="truncate text-xs text-muted-foreground">{link.href}</p>
          ) : link.targetName && link.targetName !== link.label ? (
            <p className="truncate text-xs text-muted-foreground">{link.targetName}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={saving || index === 0}
            onClick={() => onMove(-1)}
            aria-label="Move up"
          >
            <ArrowUpIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={saving || index === total - 1}
            onClick={() => onMove(1)}
            aria-label="Move down"
          >
            <ArrowDownIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={saving}
            onClick={onEdit}
            aria-label="Edit link"
          >
            <PencilIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={saving}
            onClick={onRemove}
            aria-label="Remove link"
          >
            <Trash2Icon />
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <EditorOverlayChrome
        title="Navbar & Footer"
        description="Edits save as drafts until you publish."
        onClose={onClose}
        closeLabel="Done"
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Loading…
          </div>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as 'navbar' | 'footer')}
            className="gap-4"
          >
            <TabsList className="w-full">
              <TabsTrigger value="navbar" disabled={saving}>
                Navbar
              </TabsTrigger>
              <TabsTrigger value="footer" disabled={saving}>
                Footer
              </TabsTrigger>
            </TabsList>

            <TabsContent value="navbar" className="space-y-3">
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setLinkEditor({ scope: 'navbar' })}
                >
                  <PlusIcon aria-hidden="true" />
                  Add link
                </Button>
              </div>
              <SettingsCard>
                {navBarLinks.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No navbar items yet.
                  </p>
                ) : (
                  navBarLinks.map((link, index) =>
                    renderLinkRow(
                      link,
                      index,
                      navBarLinks.length,
                      () => setLinkEditor({ scope: 'navbar', link }),
                      () => setPendingDelete({ kind: 'navbar-link', linkId: link.id }),
                      (direction) => {
                        const nextLinks = moveInList(navBarLinks, index, direction)
                        persist({ navBarLinks: nextLinks, footerLinks: footerSections })
                      },
                    ),
                  )
                )}
              </SettingsCard>
            </TabsContent>

            <TabsContent value="footer" className="space-y-4">
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => openSectionEditor()}
                >
                  <PlusIcon aria-hidden="true" />
                  Add section
                </Button>
              </div>

              {footerSections.length === 0 ? (
                <SettingsCard divided={false}>
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No footer sections yet.
                  </p>
                </SettingsCard>
              ) : (
                footerSections.map((section, sectionIndex) => (
                  <SettingsCard key={section.id} title={section.title}>
                    <div className="flex items-center justify-between gap-2 px-4 py-2">
                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={saving || sectionIndex === 0}
                          onClick={() => {
                            const nextSections = moveInList(
                              footerSections,
                              sectionIndex,
                              -1,
                            )
                            persist({
                              navBarLinks,
                              footerLinks: nextSections,
                            })
                          }}
                          aria-label="Move section up"
                        >
                          <ArrowUpIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={saving || sectionIndex === footerSections.length - 1}
                          onClick={() => {
                            const nextSections = moveInList(
                              footerSections,
                              sectionIndex,
                              1,
                            )
                            persist({
                              navBarLinks,
                              footerLinks: nextSections,
                            })
                          }}
                          aria-label="Move section down"
                        >
                          <ArrowDownIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={saving}
                          onClick={() => openSectionEditor(section)}
                          aria-label="Edit section title"
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={saving}
                          onClick={() =>
                            setPendingDelete({
                              kind: 'footer-section',
                              sectionId: section.id,
                            })
                          }
                          aria-label="Remove section"
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() =>
                          setLinkEditor({ scope: 'footer', sectionId: section.id })
                        }
                      >
                        <PlusIcon aria-hidden="true" />
                        Add link
                      </Button>
                    </div>
                    {section.links.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                        No links in this section.
                      </p>
                    ) : (
                      section.links.map((link, index) =>
                        renderLinkRow(
                          link,
                          index,
                          section.links.length,
                          () =>
                            setLinkEditor({
                              scope: 'footer',
                              sectionId: section.id,
                              link,
                            }),
                          () =>
                            setPendingDelete({
                              kind: 'footer-link',
                              sectionId: section.id,
                              linkId: link.id,
                            }),
                          (direction) => {
                            const nextSections = footerSections.map((s) =>
                              s.id === section.id
                                ? {
                                    ...s,
                                    links: moveInList(s.links, index, direction),
                                  }
                                : s,
                            )
                            persist({
                              navBarLinks,
                              footerLinks: nextSections,
                            })
                          },
                        ),
                      )
                    )}
                  </SettingsCard>
                ))
              )}
            </TabsContent>
          </Tabs>
        )}
        {saving ? (
          <p className="mt-3 text-xs text-muted-foreground">Saving draft…</p>
        ) : null}
      </EditorOverlayChrome>

      <NavbarLinkEditorDialog
        open={linkEditor !== null}
        onOpenChange={(open) => {
          if (!open) setLinkEditor(null)
        }}
        siteId={siteId}
        pages={pageOptions}
        link={linkEditor?.link}
        onSave={handleSaveLink}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={deleteConfirmCopy.title}
        description={deleteConfirmCopy.description}
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={confirmPendingDelete}
      />

      <Dialog open={sectionEditorOpen} onOpenChange={setSectionEditorOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingSectionId ? 'Edit section' : 'Add section'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="footer-section-title">Title</Label>
            <Input
              id="footer-section-title"
              value={draftSectionTitle}
              onChange={(e) => setDraftSectionTitle(e.target.value)}
              placeholder="Section title"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSectionEditorOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveSection}>Save section</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
