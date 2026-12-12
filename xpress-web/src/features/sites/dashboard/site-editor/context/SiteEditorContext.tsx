import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  createBuilderPage,
  deleteBuilderPage,
  discardBuilderDrafts,
  fetchBuilderDrafts,
  fetchBuilderPage,
  fetchBuilderPages,
  updateBuilderPage,
} from '@/features/sites/api/site-builder.api'
import type { BuilderBlock, BuilderPage } from '@/features/sites/api/site-builder.schemas'
import { queryKeys } from '@/lib/query/keys'
import { getSocket } from '@/lib/socket'
import { useBuilderNavbarFooter } from '../hooks/useBuilderNavbarFooter'
import { useTemplate } from '../../hooks/useTemplate'
import { getButtonStyleInitials } from '../lib/button-style-template'
import { normalizeButtonAction } from '../lib/button-action'
import { getDefaultBlockData } from '../lib/block-registry'
import {
  editorPreviewRoom,
  clearEditorPreviewEmitTimers,
  emitEditorPreviewNavigate,
  emitEditorPreviewNudge,
  emitEditorPreviewScroll,
  emitEditorPreviewUpdate,
} from '../lib/editor-preview-socket'
import { findChangedBlockId } from '../lib/find-changed-block-id'
import type { ImageDeviceMode } from '../lib/image-device'
import { pickVisibleBlockIdFromCanvas } from '../lib/pick-visible-block-id'
import { createTemplatedAccessors, getTextStyleInitials } from '../lib/text-style'
import type {
  ButtonAction,
  EditorBlock,
  EditorPage,
  EditorPanel,
} from '../lib/types'

let idCounter = 0
export const createId = (prefix = 'id') => {
  idCounter += 1
  return `${prefix}-${Date.now()}-${idCounter}`
}

function toEditorBlocks(blocks: BuilderBlock[] | undefined): EditorBlock[] {
  return (blocks ?? []).map((block) => ({
    id: block.id,
    type: block.type,
    data: (block.data ?? {}) as Record<string, unknown>,
  }))
}

function toApiBlocks(blocks: EditorBlock[]): BuilderBlock[] {
  return blocks.map((block) => ({
    id: block.id,
    type: block.type,
    data: block.data,
  }))
}

function toEditorPage(page: BuilderPage, stagingIds: Set<string>): EditorPage {
  return {
    id: page._id,
    name: page.name,
    pageType: page.pageType,
    slug: page.slug === 'home' ? '' : page.slug,
    metaTitle: page.metaTitle ?? undefined,
    metaDescription: page.metaDescription ?? undefined,
    mappedCategoryId: page.mappedCategoryId ?? undefined,
    mappedProductId: page.mappedProductId ?? undefined,
    linkUrl: page.linkUrl ?? undefined,
    hasUnpublishedChanges: stagingIds.has(page._id) || Boolean(page.isDraft),
  }
}

type SiteEditorDocumentValue = {
  siteId: string
  templateId: string
  pages: EditorPage[]
  selectedPageId: string
  selectedPage: EditorPage | null
  blocks: EditorBlock[]
  imageDeviceMode: ImageDeviceMode
}

type SiteEditorSessionValue = {
  dirty: boolean
  saving: boolean
  loading: boolean
  loadError: string | null
  panel: EditorPanel | null
  panelStack: EditorPanel[]
  panelStackDepth: number
  previewConnected: boolean
  socketConnected: boolean
  needsRecenter: boolean
  navbarOverlayOpen: boolean
}

type SiteEditorActionsValue = {
  setSelectedPageId: (id: string) => void
  addPage: (name: string) => Promise<void>
  updatePage: (id: string, patch: Partial<EditorPage>) => Promise<void>
  deletePage: (id: string) => Promise<void>
  insertBlock: (type: string, atIndex: number, data?: Record<string, unknown>) => void
  removeBlock: (blockId: string) => void
  reorderBlocks: (from: number, to: number) => void
  updateBlockData: (blockId: string, patch: Record<string, unknown>) => void
  setBlockData: (blockId: string, data: Record<string, unknown>) => void
  openPanel: (panel: EditorPanel) => void
  pushPanel: (panel: EditorPanel) => void
  closePanel: () => void
  dismissPanels: () => void
  openTextEdit: (
    blockId: string,
    field: string,
    label: string,
    value: string,
    opts?: { listKey?: string; itemIndex?: number; contextLabel?: string },
  ) => void
  openButtonEdit: (
    blockId: string,
    opts: {
      buttonText: string
      buttonAction: ButtonAction
      fieldPrefix?: string
      itemIndex?: number
      contextLabel?: string
    },
  ) => void
  flushPendingSave: () => Promise<void>
  discardChanges: () => Promise<void>
  refresh: () => Promise<void>
  trackNavbarPersist: (promise: Promise<unknown>) => void
  registerNavbarPersistHandlers: (
    handlers: { flush: () => Promise<void>; cancel: () => void } | null,
  ) => void
  setNavbarOverlayOpen: (open: boolean) => void
  recenterPreview: () => void
  nudgePreview: (velocityY: number) => void
  setPreviewCanvasElement: (el: HTMLElement | null) => void
  onPreviewCanvasScroll: (scrollTop: number) => void
  setImageDeviceMode: (mode: ImageDeviceMode) => void
}

type SiteEditorContextValue = SiteEditorDocumentValue &
  SiteEditorSessionValue &
  SiteEditorActionsValue

const DocumentContext = createContext<SiteEditorDocumentValue | null>(null)
const SessionContext = createContext<SiteEditorSessionValue | null>(null)
const ActionsContext = createContext<SiteEditorActionsValue | null>(null)

const SAVE_DEBOUNCE_MS = 700

export function SiteEditorProvider({
  siteId,
  children,
}: {
  siteId: string
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const { data: template } = useTemplate(siteId)
  const { data: navbarFooter } = useBuilderNavbarFooter(siteId)
  const templateId = template?.templateId?.trim() || 'default'
  const templateIdRef = useRef(templateId)
  templateIdRef.current = templateId

  const [pages, setPages] = useState<EditorPage[]>([])
  const [selectedPageId, setSelectedPageIdState] = useState('')
  const [blocks, setBlocks] = useState<EditorBlock[]>([])
  const [localDirty, setLocalDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [panelStack, setPanelStack] = useState<EditorPanel[]>([])
  const [stagingIds, setStagingIds] = useState<Set<string>>(new Set())
  const [navbarOverlayOpen, setNavbarOverlayOpenState] = useState(false)
  const [previewConnected, setPreviewConnected] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [needsRecenter, setNeedsRecenter] = useState(false)
  const [imageDeviceMode, setImageDeviceMode] = useState<ImageDeviceMode>('desktop')

  const panel = panelStack[panelStack.length - 1] ?? null
  const panelStackDepth = panelStack.length

  const clearPanels = () => {
    setPanelStack([])
  }

  const blocksRef = useRef(blocks)
  blocksRef.current = blocks
  const pagesRef = useRef(pages)
  pagesRef.current = pages
  const selectedPageIdRef = useRef(selectedPageId)
  selectedPageIdRef.current = selectedPageId
  const stagingIdsRef = useRef(stagingIds)
  stagingIdsRef.current = stagingIds
  const localDirtyRef = useRef(localDirty)
  localDirtyRef.current = localDirty
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savePromiseRef = useRef<Promise<void> | null>(null)
  const skipNextPageLoadRef = useRef(false)
  const lastPersistedBlocksRef = useRef<EditorBlock[]>([])
  const previewCanvasElRef = useRef<HTMLElement | null>(null)
  const canvasScrollOffsetRef = useRef(0)
  const previewConnectedRef = useRef(previewConnected)
  previewConnectedRef.current = previewConnected
  const lastNavigatedPathRef = useRef<string | null>(null)
  const navbarPersistPromiseRef = useRef<Promise<unknown> | null>(null)
  const navbarPersistHandlersRef = useRef<{
    flush: () => Promise<void>
    cancel: () => void
  } | null>(null)

  const selectedPage = pages.find((p) => p.id === selectedPageId) ?? null

  const clearSaveTimer = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
  }

  const markPageDirty = (pageId: string) => {
    setLocalDirty(true)
    setStagingIds((prev) => {
      if (prev.has(pageId)) return prev
      const next = new Set(prev)
      next.add(pageId)
      return next
    })
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, hasUnpublishedChanges: true } : p)),
    )
  }

  const persistBlocks = async (pageId: string, nextBlocks: EditorBlock[]) => {
    const focusBlockId = findChangedBlockId(lastPersistedBlocksRef.current, nextBlocks)
    setSaving(true)
    try {
      await updateBuilderPage(siteId, pageId, { blocks: toApiBlocks(nextBlocks) })
      lastPersistedBlocksRef.current = nextBlocks
      setLocalDirty(false)
      void queryClient.invalidateQueries({ queryKey: queryKeys.builder.drafts(siteId) })
      emitEditorPreviewUpdate(siteId, pageId)
      if (focusBlockId) {
        emitEditorPreviewScroll(siteId, pageId, focusBlockId, { follow: true })
      }
    } catch (error) {
      console.error(error)
      toast.error(error instanceof Error ? error.message : 'Failed to save')
      throw error
    } finally {
      setSaving(false)
    }
  }

  const scheduleSave = (pageId: string, nextBlocks: EditorBlock[]) => {
    clearSaveTimer()
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      savePromiseRef.current = persistBlocks(pageId, nextBlocks).finally(() => {
        savePromiseRef.current = null
      })
    }, SAVE_DEBOUNCE_MS)
  }

  const mutateBlocks = (updater: (prev: EditorBlock[]) => EditorBlock[]) => {
    const pageId = selectedPageIdRef.current
    if (!pageId) return
    const page = pagesRef.current.find((p) => p.id === pageId)
    if (!page || (page.pageType !== 'home' && page.pageType !== 'custom')) return

    setBlocks((prev) => {
      const next = updater(prev)
      markPageDirty(pageId)
      scheduleSave(pageId, next)
      return next
    })
  }

  const flushPendingSaveInternal = async () => {
    clearSaveTimer()
    if (savePromiseRef.current) await savePromiseRef.current
    const pageId = selectedPageIdRef.current
    if (pageId && localDirtyRef.current) {
      await persistBlocks(pageId, blocksRef.current)
    }
    await flushNavbarPersist()
  }

  const awaitNavbarPersist = async () => {
    try {
      await navbarPersistPromiseRef.current
    } catch {
      // ignore failed in-flight navbar save
    }
  }

  const flushNavbarPersist = async () => {
    await navbarPersistHandlersRef.current?.flush()
    await awaitNavbarPersist()
  }

  const cancelNavbarPersist = async () => {
    navbarPersistHandlersRef.current?.cancel()
    await awaitNavbarPersist()
  }

  const loadAll = async (preferPageId?: string) => {
    setLoading(true)
    setLoadError(null)
    try {
      const [pagesRes, drafts] = await Promise.all([
        fetchBuilderPages(siteId),
        fetchBuilderDrafts(siteId),
      ])
      void queryClient.invalidateQueries({
        queryKey: queryKeys.builder.navbarFooter(siteId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.builder.drafts(siteId),
      })
      const nextStaging = new Set(drafts.pages.map((p) => p._id))
      setStagingIds(nextStaging)

      const targetId =
        preferPageId && pagesRes.some((p) => p._id === preferPageId)
          ? preferPageId
          : pagesRes.find((p) => p.pageType === 'home')?._id ??
            pagesRes[0]?._id ??
            ''

      if (!targetId) {
        setSelectedPageIdState('')
        lastPersistedBlocksRef.current = []
        setBlocks([])
        setPages([])
        return
      }

      const detail = await fetchBuilderPage(siteId, targetId)
      const nextBlocks = toEditorBlocks(detail.blocks)
      lastPersistedBlocksRef.current = nextBlocks
      setBlocks(nextBlocks)
      setPages(
        pagesRes.map((p) =>
          p._id === targetId
            ? toEditorPage(detail, nextStaging)
            : toEditorPage(p, nextStaging),
        ),
      )
      if (targetId !== selectedPageIdRef.current) {
        skipNextPageLoadRef.current = true
        setSelectedPageIdState(targetId)
      }
    } catch (error) {
      console.error(error)
      setLoadError(error instanceof Error ? error.message : 'Failed to load editor')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
    return () => clearSaveTimer()
  }, [siteId])

  useEffect(() => {
    if (!selectedPageId) return
    if (skipNextPageLoadRef.current) {
      skipNextPageLoadRef.current = false
      return
    }

    clearPanels()

    let cancelled = false
    ;(async () => {
      try {
        await flushPendingSaveInternal()
        if (cancelled) return
        const detail = await fetchBuilderPage(siteId, selectedPageId)
        if (cancelled) return
        const nextBlocks = toEditorBlocks(detail.blocks)
        lastPersistedBlocksRef.current = nextBlocks
        setBlocks(nextBlocks)
        setPages((prev) =>
          prev.map((p) =>
            p.id === selectedPageId
              ? toEditorPage(detail, stagingIdsRef.current)
              : p,
          ),
        )
      } catch (error) {
        if (!cancelled) {
          console.error(error)
          toast.error('Failed to load page')
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [selectedPageId, siteId])

  // Flush pending draft when the tab is hidden
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSaveInternal()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [siteId])

  useEffect(() => {
    if (!siteId) {
      setPreviewConnected(false)
      setSocketConnected(false)
      return
    }

    const socket = getSocket()
    const room = editorPreviewRoom(siteId)
    const joinRoom = () => {
      socket.emit('join', { room, role: 'editor' })
    }
    const onConnect = () => {
      setSocketConnected(true)
      joinRoom()
    }
    const onDisconnect = () => {
      setSocketConnected(false)
      setPreviewConnected(false)
    }
    const onFollowLock = (data: { siteId?: string; locked?: boolean }) => {
      if (data?.siteId !== siteId) return
      setNeedsRecenter(!!data.locked)
    }
    const onPresence = (data: { siteId?: string; previewCount?: number }) => {
      if (data?.siteId !== siteId) return
      setPreviewConnected((data.previewCount || 0) > 0)
    }

    setSocketConnected(socket.connected)
    if (socket.connected) joinRoom()
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('editor-preview-follow-lock', onFollowLock)
    socket.on('editor-preview-presence', onPresence)

    return () => {
      socket.emit('leave', { room, role: 'editor' })
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('editor-preview-follow-lock', onFollowLock)
      socket.off('editor-preview-presence', onPresence)
      clearEditorPreviewEmitTimers()
      setPreviewConnected(false)
      setSocketConnected(false)
      setNeedsRecenter(false)
    }
  }, [siteId])

  useEffect(() => {
    if (!previewConnected || !siteId || !selectedPageId) {
      if (!previewConnected) lastNavigatedPathRef.current = null
      return
    }
    const path = selectedPage?.slug ? `/${selectedPage.slug}` : '/'
    if (lastNavigatedPathRef.current === path) return
    lastNavigatedPathRef.current = path
    emitEditorPreviewNavigate(siteId, path)
  }, [selectedPageId, selectedPage?.slug, siteId, previewConnected])

  const documentValue = useMemo<SiteEditorDocumentValue>(
    () => ({
      siteId,
      templateId,
      pages,
      selectedPageId,
      selectedPage,
      blocks,
      imageDeviceMode,
    }),
    [siteId, templateId, pages, selectedPageId, selectedPage, blocks, imageDeviceMode],
  )

  const sessionValue = useMemo<SiteEditorSessionValue>(
    () => ({
      dirty: localDirty || stagingIds.size > 0 || Boolean(navbarFooter?.isDraft),
      saving,
      loading,
      loadError,
      panel,
      panelStack,
      panelStackDepth,
      previewConnected,
      socketConnected,
      needsRecenter,
      navbarOverlayOpen,
    }),
    [
      localDirty,
      stagingIds,
      navbarFooter?.isDraft,
      saving,
      loading,
      loadError,
      panel,
      panelStack,
      panelStackDepth,
      previewConnected,
      socketConnected,
      needsRecenter,
      navbarOverlayOpen,
    ],
  )

  const actionsRef = useRef<SiteEditorActionsValue>(null!)
  actionsRef.current = {
    setSelectedPageId: (id) => {
      setSelectedPageIdState(id)
    },
    addPage: async (name) => {
      const trimmed = name.trim() || 'New Page'
      const slug = trimmed.toLowerCase().replace(/\s+/g, '-')
      try {
        await flushPendingSaveInternal()
        const page = await createBuilderPage(siteId, {
          pageType: 'custom',
          slug,
          name: trimmed,
          blocks: [],
        })
        await loadAll(page._id)
        toast.success('Page created')
      } catch (error) {
        console.error(error)
        toast.error(error instanceof Error ? error.message : 'Failed to create page')
      }
    },
    updatePage: async (id, patch) => {
      try {
        await flushPendingSaveInternal()
        const payload: Parameters<typeof updateBuilderPage>[2] = {}
        if (patch.name !== undefined) payload.name = patch.name
        if (patch.slug !== undefined) payload.slug = patch.slug || 'home'
        if (patch.metaTitle !== undefined) payload.metaTitle = patch.metaTitle ?? null
        if (patch.metaDescription !== undefined) {
          payload.metaDescription = patch.metaDescription ?? null
        }
        if (patch.mappedCategoryId !== undefined) {
          payload.mappedCategoryId = patch.mappedCategoryId ?? null
        }
        if (patch.mappedProductId !== undefined) {
          payload.mappedProductId = patch.mappedProductId ?? null
        }
        if (patch.linkUrl !== undefined) payload.linkUrl = patch.linkUrl ?? null
        if (patch.pageType !== undefined) payload.pageType = patch.pageType

        const updated = await updateBuilderPage(siteId, id, payload)
        // Metadata updates publish live — do not mark local block draft dirty.
        setPages((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...toEditorPage(updated, stagingIdsRef.current),
                  hasUnpublishedChanges: p.hasUnpublishedChanges,
                }
              : p,
          ),
        )
      } catch (error) {
        console.error(error)
        toast.error(error instanceof Error ? error.message : 'Failed to update page')
      }
    },
    deletePage: async (id) => {
      const page = pagesRef.current.find((p) => p.id === id)
      if (!page || page.pageType === 'home') return
      try {
        await flushPendingSaveInternal()
        await deleteBuilderPage(siteId, id)
        clearPanels()
        await loadAll()
        toast.success('Page deleted')
      } catch (error) {
        console.error(error)
        toast.error(error instanceof Error ? error.message : 'Failed to delete page')
      }
    },
    insertBlock: (type, atIndex, data) => {
      mutateBlocks((prev) => {
        const next = [...prev]
        next.splice(Math.max(0, Math.min(atIndex, next.length)), 0, {
          id: createId('block'),
          type,
          data: data ?? getDefaultBlockData(type),
        })
        return next
      })
    },
    removeBlock: (blockId) => {
      mutateBlocks((prev) => prev.filter((b) => b.id !== blockId))
      setPanelStack((prev) =>
        prev.filter((p) => !('blockId' in p) || p.blockId !== blockId),
      )
    },
    reorderBlocks: (from, to) => {
      mutateBlocks((prev) => {
        if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) {
          return prev
        }
        const next = [...prev]
        const [item] = next.splice(from, 1)
        next.splice(to, 0, item)
        return next
      })
    },
    updateBlockData: (blockId, patch) => {
      mutateBlocks((prev) =>
        prev.map((b) =>
          b.id === blockId ? { ...b, data: { ...b.data, ...patch } } : b,
        ),
      )
    },
    setBlockData: (blockId, data) => {
      mutateBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, data } : b)),
      )
    },
    openPanel: (next) => {
      setPanelStack([next])
    },
    pushPanel: (next) => {
      setPanelStack((prev) => [...prev, next])
    },
    closePanel: () => {
      setPanelStack((prev) => prev.slice(0, -1))
    },
    dismissPanels: () => setPanelStack([]),
    openTextEdit: (blockId, field, label, value, opts) => {
      const block = blocksRef.current.find((b) => b.id === blockId)
      const { getTemplatedValue } = createTemplatedAccessors(templateIdRef.current)
      let style: ReturnType<typeof getTextStyleInitials> | undefined
      if (block) {
        if (opts?.listKey != null && opts.itemIndex != null) {
          const list = (block.data[opts.listKey] as Record<string, unknown>[]) ?? []
          const item = list[opts.itemIndex] ?? {}
          style = getTextStyleInitials(item, field, getTemplatedValue)
        } else {
          style = getTextStyleInitials(block.data, field, getTemplatedValue)
        }
      }

      const next: EditorPanel = {
        kind: 'text-edit',
        blockId,
        field,
        label,
        value,
        style,
        listKey: opts?.listKey,
        itemIndex: opts?.itemIndex,
        contextLabel: opts?.contextLabel,
      }
      setPanelStack((prev) => (prev.length > 0 ? [...prev, next] : [next]))
    },
    openButtonEdit: (blockId, opts) => {
      const block = blocksRef.current.find((b) => b.id === blockId)
      const { getTemplatedValue } = createTemplatedAccessors(templateIdRef.current)
      const styleSource =
        opts.fieldPrefix != null && opts.itemIndex != null
          ? ((block?.data[opts.fieldPrefix] as Record<string, unknown>[]) ?? [])[opts.itemIndex]
          : block?.data
      const buttonStyle = getButtonStyleInitials(
        styleSource as Record<string, unknown> | undefined,
        getTemplatedValue,
      )
      const next: EditorPanel = {
        kind: 'button-edit',
        blockId,
        buttonText: opts.buttonText,
        buttonAction: normalizeButtonAction(opts.buttonAction),
        fieldPrefix: opts.fieldPrefix,
        itemIndex: opts.itemIndex,
        buttonStyle,
        contextLabel: opts.contextLabel,
      }
      setPanelStack((prev) => (prev.length > 0 ? [...prev, next] : [next]))
    },
    flushPendingSave: flushPendingSaveInternal,
    discardChanges: async () => {
      clearSaveTimer()
      await cancelNavbarPersist()
      await discardBuilderDrafts(siteId)
      setNavbarOverlayOpenState(false)
      clearPanels()
      await loadAll(selectedPageIdRef.current)
    },
    refresh: () => loadAll(selectedPageIdRef.current),
    trackNavbarPersist: (promise) => {
      navbarPersistPromiseRef.current = promise.finally(() => {
        if (navbarPersistPromiseRef.current === promise) {
          navbarPersistPromiseRef.current = null
        }
      })
    },
    registerNavbarPersistHandlers: (handlers) => {
      navbarPersistHandlersRef.current = handlers
    },
    setNavbarOverlayOpen: (open) => {
      setNavbarOverlayOpenState(open)
    },
    setPreviewCanvasElement: (el) => {
      previewCanvasElRef.current = el
      if (el) canvasScrollOffsetRef.current = el.scrollTop
    },
    onPreviewCanvasScroll: (scrollTop) => {
      if (
        previewConnectedRef.current &&
        Math.abs(scrollTop - canvasScrollOffsetRef.current) > 4
      ) {
        setNeedsRecenter(true)
      }
      canvasScrollOffsetRef.current = scrollTop
    },
    recenterPreview: () => {
      const pageId = selectedPageIdRef.current
      const scrollEl = previewCanvasElRef.current
      if (!siteId || !pageId || !scrollEl) return
      const blockId = pickVisibleBlockIdFromCanvas(
        scrollEl,
        blocksRef.current.map((block) => block.id),
      )
      if (blockId === null) return
      setNeedsRecenter(false)
      emitEditorPreviewScroll(siteId, pageId, blockId || null)
    },
    nudgePreview: (velocityY) => {
      if (!siteId) return
      if (velocityY !== 0) setNeedsRecenter(true)
      emitEditorPreviewNudge(siteId, velocityY)
    },
    setImageDeviceMode,
  }

  const actionsValue = useMemo<SiteEditorActionsValue>(() => {
    const wrap = <T extends keyof SiteEditorActionsValue>(key: T) =>
      ((...args: never[]) =>
        (actionsRef.current[key] as (...a: never[]) => unknown)(...args)) as SiteEditorActionsValue[T]

    return {
      setSelectedPageId: wrap('setSelectedPageId'),
      addPage: wrap('addPage'),
      updatePage: wrap('updatePage'),
      deletePage: wrap('deletePage'),
      insertBlock: wrap('insertBlock'),
      removeBlock: wrap('removeBlock'),
      reorderBlocks: wrap('reorderBlocks'),
      updateBlockData: wrap('updateBlockData'),
      setBlockData: wrap('setBlockData'),
      openPanel: wrap('openPanel'),
      pushPanel: wrap('pushPanel'),
      closePanel: wrap('closePanel'),
      dismissPanels: wrap('dismissPanels'),
      openTextEdit: wrap('openTextEdit'),
      openButtonEdit: wrap('openButtonEdit'),
      flushPendingSave: wrap('flushPendingSave'),
      discardChanges: wrap('discardChanges'),
      refresh: wrap('refresh'),
      trackNavbarPersist: wrap('trackNavbarPersist'),
      registerNavbarPersistHandlers: wrap('registerNavbarPersistHandlers'),
      setNavbarOverlayOpen: wrap('setNavbarOverlayOpen'),
      recenterPreview: wrap('recenterPreview'),
      nudgePreview: wrap('nudgePreview'),
      setPreviewCanvasElement: wrap('setPreviewCanvasElement'),
      onPreviewCanvasScroll: wrap('onPreviewCanvasScroll'),
      setImageDeviceMode: wrap('setImageDeviceMode'),
    }
  }, [])

  return (
    <ActionsContext.Provider value={actionsValue}>
      <DocumentContext.Provider value={documentValue}>
        <SessionContext.Provider value={sessionValue}>{children}</SessionContext.Provider>
      </DocumentContext.Provider>
    </ActionsContext.Provider>
  )
}

/** Document + actions — for block cards (skips dirty/saving re-renders). */
export function useSiteEditorCanvas() {
  const document = useContext(DocumentContext)
  const actions = useContext(ActionsContext)
  if (!document || !actions) {
    throw new Error('useSiteEditorCanvas must be used within SiteEditorProvider')
  }
  return { ...document, ...actions }
}

export function useSiteEditor(): SiteEditorContextValue {
  const document = useContext(DocumentContext)
  const session = useContext(SessionContext)
  const actions = useContext(ActionsContext)
  if (!document || !session || !actions) {
    throw new Error('useSiteEditor must be used within SiteEditorProvider')
  }
  return { ...document, ...session, ...actions }
}