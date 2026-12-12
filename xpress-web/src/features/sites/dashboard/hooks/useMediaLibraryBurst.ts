import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { toast } from 'sonner'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  type MediaDeleteRequest,
  type MediaSelection,
} from '../components/media/MediaDeleteConfirm'
import type { LibraryFile } from '../components/media/MediaLibraryThumbs'
import { useDeleteSiteFiles, useSiteFileCrops } from './useSiteFiles'
import { useDeleteSiteVideo } from './useSiteVideos'

type UseMediaLibraryBurstOptions = {
  siteId: string
  files: LibraryFile[]
  isBusy: boolean
  /** Dialog-owned one-shot offset; consumed on mount after returning from crop. */
  scrollRestoreRef: RefObject<number | null>
}

function sameSelection(a: MediaSelection, b: MediaSelection) {
  return a.kind === b.kind && a.id === b.id
}

function selectionKey(item: MediaSelection) {
  return `${item.kind}:${item.id}`
}

export function useMediaLibraryBurst({
  siteId,
  files,
  isBusy,
  scrollRestoreRef,
}: UseMediaLibraryBurstOptions) {
  const deleteFiles = useDeleteSiteFiles(siteId)
  const deleteVideo = useDeleteSiteVideo(siteId)
  const [expandedFileId, setExpandedFileId] = useState<string | null>(null)
  const [selected, setSelected] = useState<MediaSelection[]>([])
  const [pendingDelete, setPendingDelete] = useState<MediaDeleteRequest | null>(
    null,
  )
  const [isDeleting, setIsDeleting] = useState(false)
  const scrollParentRef = useRef<HTMLDivElement>(null)
  const gridScrollTopRef = useRef(0)
  const wasExpandedRef = useRef(false)

  const expandedFile = expandedFileId
    ? files.find((file) => file.id === expandedFileId)
    : undefined
  const cropsQuery = useSiteFileCrops(
    siteId,
    expandedFile ? expandedFileId : null,
  )
  const controlsDisabled =
    isBusy || deleteFiles.isPending || deleteVideo.isPending || isDeleting
  const selectedIdSet = useMemo(
    () => new Set(selected.map(selectionKey)),
    [selected],
  )

  useEffect(() => {
    if (expandedFileId && !expandedFile) {
      setExpandedFileId(null)
      setSelected([])
    }
  }, [expandedFileId, expandedFile])

  useLayoutEffect(() => {
    const scroller = scrollParentRef.current
    if (!scroller) return
    if (expandedFileId && expandedFile) {
      wasExpandedRef.current = true
      scroller.scrollTop = 0
      return
    }
    if (!wasExpandedRef.current) return
    wasExpandedRef.current = false
    scroller.scrollTop = gridScrollTopRef.current
  }, [expandedFileId, expandedFile])

  useLayoutEffect(() => {
    const top = scrollRestoreRef.current
    if (top == null) return
    scrollRestoreRef.current = null
    const scroller = scrollParentRef.current
    if (scroller) scroller.scrollTop = top
  }, [scrollRestoreRef])

  useEffect(() => {
    if (selected.length === 0) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setSelected([])
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [selected.length])

  const getScrollTop = () => scrollParentRef.current?.scrollTop ?? 0

  const expandFile = (fileId: string) => {
    if (selected.length > 0) return
    gridScrollTopRef.current = getScrollTop()
    setExpandedFileId(fileId)
  }

  const collapseBurst = () => {
    setSelected([])
    setExpandedFileId(null)
  }

  const toggleSelected = (item: MediaSelection) => {
    setSelected((prev) =>
      prev.some((entry) => sameSelection(entry, item))
        ? prev.filter((entry) => !sameSelection(entry, item))
        : [...prev, item],
    )
  }

  const isSelected = (item: MediaSelection) =>
    selectedIdSet.has(selectionKey(item))

  const runDelete = async () => {
    if (!pendingDelete) return
    const { fileIds, videoIds, includeCrops } = pendingDelete
    setIsDeleting(true)
    try {
      if (fileIds.length > 0) {
        await deleteFiles.mutateAsync({ fileIds, includeCrops })
      }
      if (videoIds.length > 0) {
        await Promise.all(
          videoIds.map((videoId) => deleteVideo.mutateAsync(videoId)),
        )
      }
      setPendingDelete(null)
      setSelected([])
      if (expandedFileId && fileIds.includes(expandedFileId)) {
        setExpandedFileId(null)
      }

      const total = fileIds.length + videoIds.length
      if (fileIds.length > 0 && videoIds.length === 0) {
        toast.success(fileIds.length === 1 ? 'Image deleted' : 'Images deleted')
      } else if (videoIds.length > 0 && fileIds.length === 0) {
        toast.success(videoIds.length === 1 ? 'Video deleted' : 'Videos deleted')
      } else {
        toast.success(total === 1 ? 'Item deleted' : 'Items deleted')
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to delete selected media'))
    } finally {
      setIsDeleting(false)
    }
  }

  return {
    scrollParentRef,
    expandedFile,
    cropsQuery,
    selected,
    selectedCount: selected.length,
    pendingDelete,
    setPendingDelete,
    controlsDisabled,
    isDeleting,
    clearSelection: () => setSelected([]),
    getScrollTop,
    expandFile,
    collapseBurst,
    toggleSelected,
    isSelected,
    runDelete,
  }
}
