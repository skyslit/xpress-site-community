import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tinykeys } from 'tinykeys'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useOptionalProductsExport } from '../components/products/ProductsExportContext'
import { BulkActionResultDialog } from '../components/products/bulk/BulkActionResultDialog'
import { BulkEditProductsDialog } from '../components/products/bulk/BulkEditProductsDialog'
import { ProductsBulkActionsBar } from '../components/products/bulk/ProductsBulkActionsBar'
import {
  invalidateAfterProductBulk,
  runBulkDelete,
  runBulkDuplicate,
  runBulkEdit,
  runBulkPublish,
  runBulkUnlink,
  runBulkUnpublish,
  type BulkBatchResult,
  type BulkEditValues,
  type BulkItemResult,
  type BulkProduct,
  type BulkUnlinkTarget,
} from '../lib/product-bulk'

type ConfirmKind = 'duplicate' | 'publish' | 'unpublish' | 'delete' | 'unlink'

function productLabel(count: number) {
  return `${count} ${count === 1 ? 'product' : 'products'}`
}

type UseProductBulkActionsOptions = {
  siteId: string
  slug: string
  unpublished?: boolean
  selectedProducts: BulkProduct[]
  pageSelectedCount?: number
  showDuplicate?: boolean
  showPublish?: boolean
  showUnpublish?: boolean
  showUnlink?: boolean
  showExport?: boolean
  unlinkTargets?: BulkUnlinkTarget[]
  hostProductId?: string
  collectionId?: string
  onClearSelection: () => void
  onRetainSelection: (ids: string[]) => void
  onSelectAllPage: () => void
  onHostRemoved?: () => void
  barPlacement?: 'header' | 'inline'
}

const confirmCopy: Record<
  ConfirmKind,
  (count: number, variants?: boolean) => { title: string; description: string; confirmLabel: string }
> = {
  duplicate: (count) => ({
    title: `Duplicate ${productLabel(count)}?`,
    description: 'A copy of each selected product is added to your catalog.',
    confirmLabel: 'Duplicate',
  }),
  publish: (count) => ({
    title: `Publish ${productLabel(count)}?`,
    description: 'These products will be visible on your store again.',
    confirmLabel: 'Publish',
  }),
  unpublish: (count, variants) => ({
    title: `Unpublish ${productLabel(count)}?`,
    description: variants
      ? 'These products will be removed from your store and kept as drafts. Combination mappings for the selected products will also be cleared.'
      : 'These products will be removed from your store but kept as drafts you can publish later.',
    confirmLabel: 'Unpublish',
  }),
  delete: (count, variants) => ({
    title: `Delete ${productLabel(count)} permanently?`,
    description: variants
      ? 'This permanently deletes the selected products and clears their combination mappings. This cannot be undone.'
      : 'This permanently deletes the selected products. This cannot be undone.',
    confirmLabel: 'Delete',
  }),
  unlink: (count) => ({
    title: `Unlink ${count} ${count === 1 ? 'combination' : 'combinations'}?`,
    description:
      'Unlinking keeps the product in the catalog. Only the combination mapping is removed.',
    confirmLabel: 'Unlink',
  }),
}

function itemNeedsRetry(item: BulkItemResult) {
  return (
    !item.success ||
    item.failedFields.length > 0 ||
    item.blockedOffers.length > 0 ||
    Boolean(item.uncertain)
  )
}

export function useProductBulkActions({
  siteId,
  slug,
  unpublished = false,
  selectedProducts,
  pageSelectedCount,
  showDuplicate = false,
  showPublish = false,
  showUnpublish = false,
  showUnlink = false,
  showExport = false,
  unlinkTargets = [],
  hostProductId,
  collectionId,
  onClearSelection,
  onRetainSelection,
  onSelectAllPage,
  onHostRemoved,
  barPlacement = 'inline',
}: UseProductBulkActionsOptions) {
  const queryClient = useQueryClient()
  const productExport = useOptionalProductsExport()
  const processingRef = useRef(false)
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null)
  const [bulkEditOpen, setBulkEditOpen] = useState(false)
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null)
  const [result, setResult] = useState<BulkBatchResult | null>(null)

  const isVariants = Boolean(hostProductId)
  const uniqueProducts = useMemo(() => {
    const seen = new Set<string>()
    const next: BulkProduct[] = []
    for (const product of selectedProducts) {
      if (seen.has(product.id)) continue
      seen.add(product.id)
      next.push(product)
    }
    return next
  }, [selectedProducts])

  const selectedCount = showUnlink ? unlinkTargets.length : uniqueProducts.length

  const finishBatch = async (batch: BulkBatchResult, options?: { category?: boolean }) => {
    await invalidateAfterProductBulk(queryClient, siteId, {
      hostProductId,
      category: options?.category,
    })

    const hostGone =
      Boolean(hostProductId) &&
      (batch.action === 'unpublish' || batch.action === 'delete') &&
      uniqueProducts.some(
        (product) =>
          product.id === hostProductId &&
          batch.items.some((item) => item.id === product.id && item.success && item.failedFields.length === 0),
      )

    const failedIds = batch.items.filter(itemNeedsRetry).map((item) => item.id)
    const keepIds =
      showUnlink && batch.action !== 'unlink'
        ? unlinkTargets
            .filter((target) => failedIds.includes(target.productId))
            .map((target) => target.key)
        : failedIds
    if (keepIds.length === 0) onClearSelection()
    else onRetainSelection(keepIds)

    setConfirmKind(null)
    setProgress(null)
    processingRef.current = false
    setProcessing(false)

    if (hostGone) {
      onHostRemoved?.()
      return
    }

    const allClean =
      batch.failureCount === 0 && batch.skippedCount === 0 && !batch.uncertain
    if (allClean) {
      const count = batch.successCount
      const labels = {
        edit: `Updated ${productLabel(count)}`,
        duplicate: `Duplicated ${productLabel(count)}`,
        publish: `Published ${productLabel(count)}`,
        unpublish: `Unpublished ${productLabel(count)}`,
        delete: `Deleted ${productLabel(count)}`,
        unlink: `Unlinked ${count} ${count === 1 ? 'combination' : 'combinations'}`,
      }
      toast.success(labels[batch.action])
      return
    }

    setResult(batch)
  }

  const runGuarded = async (
    fn: () => Promise<BulkBatchResult>,
    options?: { category?: boolean },
  ) => {
    if (processingRef.current) return
    processingRef.current = true
    setProcessing(true)
    setProgress({ completed: 0, total: uniqueProducts.length || unlinkTargets.length })
    try {
      const batch = await fn()
      await finishBatch(batch, options)
    } catch {
      await invalidateAfterProductBulk(queryClient, siteId, {
        hostProductId,
        category: options?.category,
      })
      processingRef.current = false
      setProcessing(false)
      setProgress(null)
      setConfirmKind(null)
      toast.error('Something went wrong. The list was refreshed. Try again.')
    }
  }

  const exportBusy = Boolean(productExport?.exporting)
  const busy = processing || (showExport && exportBusy)

  useEffect(() => {
    const dialogOpen = bulkEditOpen || confirmKind !== null || result !== null

    return tinykeys(window, {
      Escape: (event) => {
        if (busy || dialogOpen || selectedCount <= 0) return
        event.preventDefault()
        onClearSelection()
      },
      '$mod+a': (event) => {
        if (busy || dialogOpen) return
        event.preventDefault()
        onSelectAllPage()
      },
    })
  }, [
    bulkEditOpen,
    busy,
    confirmKind,
    onClearSelection,
    onSelectAllPage,
    result,
    selectedCount,
  ])

  const onProgress = (completed: number, total: number) => setProgress({ completed, total })

  const handleBulkEdit = (values: BulkEditValues) => {
    setBulkEditOpen(false)
    void runGuarded(
      () =>
        runBulkEdit({
          siteId,
          products: uniqueProducts,
          values,
          unpublished,
          onProgress,
        }),
      { category: Boolean(values.categoryId) },
    )
  }

  const handleConfirm = () => {
    const kind = confirmKind
    if (!kind) return

    if (kind === 'unlink') {
      if (hostProductId && collectionId) {
        void runGuarded(() =>
          runBulkUnlink({
            siteId,
            hostProductId,
            collectionId,
            targets: unlinkTargets,
            onProgress,
          }),
        )
      }
      return
    }

    const productRuns = {
      duplicate: () => runBulkDuplicate({ siteId, products: uniqueProducts, onProgress }),
      publish: () => runBulkPublish({ siteId, products: uniqueProducts, onProgress }),
      unpublish: () => runBulkUnpublish({ siteId, products: uniqueProducts, onProgress }),
      delete: () => runBulkDelete({ siteId, products: uniqueProducts, onProgress }),
    } as const

    void runGuarded(productRuns[kind])
  }

  const bulkProgressLabel = progress
    ? `Updating ${progress.completed} of ${progress.total}`
    : null
  const progressLabel =
    bulkProgressLabel ?? (showExport ? productExport?.progressLabel ?? null : null)

  const confirmCount =
    confirmKind === 'unlink' ? unlinkTargets.length : uniqueProducts.length
  const copy = confirmKind ? confirmCopy[confirmKind](confirmCount, isVariants) : null

  const handleExportSelected = () => {
    if (!productExport) return
    productExport.exportSelected(uniqueProducts.map((product) => product.id))
  }

  const bar = (
    <ProductsBulkActionsBar
      selectedCount={selectedCount}
      pageSelectedCount={pageSelectedCount}
      processing={busy}
      progressLabel={progressLabel}
      placement={barPlacement}
      showDuplicate={showDuplicate}
      showPublish={showPublish}
      showUnpublish={showUnpublish}
      showUnlink={showUnlink}
      showExport={showExport && Boolean(productExport)}
      onBulkEdit={() => setBulkEditOpen(true)}
      onExport={handleExportSelected}
      onDuplicate={() => setConfirmKind('duplicate')}
      onPublish={() => setConfirmKind('publish')}
      onUnpublish={() => setConfirmKind('unpublish')}
      onDelete={() => setConfirmKind('delete')}
      onUnlink={() => setConfirmKind('unlink')}
      onClear={onClearSelection}
    />
  )

  const dialogs = (
    <>
      <BulkEditProductsDialog
        key={bulkEditOpen ? 'open' : 'closed'}
        open={bulkEditOpen}
        onOpenChange={(open) => {
          if (!processing) setBulkEditOpen(open)
        }}
        siteId={siteId}
        products={uniqueProducts}
        unpublished={unpublished}
        submitting={processing}
        onSubmit={handleBulkEdit}
      />
      <ConfirmDialog
        open={confirmKind !== null}
        onOpenChange={(open) => {
          if (!open && !processing) setConfirmKind(null)
        }}
        title={copy?.title ?? ''}
        description={copy?.description}
        confirmLabel={copy?.confirmLabel}
        variant={confirmKind === 'delete' || confirmKind === 'unlink' ? 'destructive' : 'default'}
        loading={processing}
        onConfirm={handleConfirm}
      />
      <BulkActionResultDialog
        open={result !== null}
        onOpenChange={(open) => {
          if (!open) setResult(null)
        }}
        slug={slug}
        result={result}
      />
    </>
  )

  return { processing, bar, dialogs }
}
