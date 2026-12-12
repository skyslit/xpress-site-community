import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  downloadProductExportCsv,
  fetchActiveProductExportJob,
  fetchProductExportJob,
  MAX_PRODUCT_EXPORT_SELECTED,
  startProductExport,
  type ProductExportSource,
} from '@/features/sites/api/product-export.api'
import type { ProductExportJob } from '@/features/sites/api/product-export.schemas'
import { productsErrorMessage } from '@/features/sites/api/products.messages'

const POLL_MS = 1500

function isInFlight(job: ProductExportJob | null | undefined) {
  return job?.status === 'pending' || job?.status === 'processing'
}

function downloadedKey(jobId: string) {
  return `product-export-downloaded:${jobId}`
}

function wasDownloaded(jobId: string) {
  try {
    return sessionStorage.getItem(downloadedKey(jobId)) === '1'
  } catch {
    return false
  }
}

function markDownloaded(jobId: string) {
  try {
    sessionStorage.setItem(downloadedKey(jobId), '1')
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function useProductExport(siteId: string, source: ProductExportSource) {
  const [job, setJob] = useState<ProductExportJob | null>(null)
  const [starting, setStarting] = useState(false)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const downloadingRef = useRef(false)
  const siteIdRef = useRef(siteId)
  siteIdRef.current = siteId

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const finishDownload = useCallback(async (ready: ProductExportJob) => {
    if (downloadingRef.current) return
    if (wasDownloaded(ready.jobId)) {
      setJob(null)
      return
    }
    downloadingRef.current = true
    try {
      await downloadProductExportCsv(siteIdRef.current, ready.jobId)
      markDownloaded(ready.jobId)
      const count = ready.totals.productsExported || ready.totals.productsPlanned
      toast.success(`Exported ${count} ${count === 1 ? 'product' : 'products'}`)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not download export CSV.'))
    } finally {
      downloadingRef.current = false
      setJob(null)
    }
  }, [])

  const pollJob = useCallback(
    async (jobId: string) => {
      clearPoll()
      try {
        const next = await fetchProductExportJob(siteIdRef.current, jobId)
        setJob(next)
        if (isInFlight(next)) {
          pollTimerRef.current = setTimeout(() => {
            void pollJob(jobId)
          }, POLL_MS)
          return
        }
        if (next.status === 'completed' && next.downloadReady) {
          await finishDownload(next)
          return
        }
        if (next.status === 'failed') {
          toast.error(next.errorMessage || 'Export failed.')
          setJob(null)
        }
      } catch (error) {
        toast.error(productsErrorMessage(error, 'Could not check export progress.'))
        setJob(null)
      }
    },
    [clearPoll, finishDownload],
  )

  useEffect(() => {
    let cancelled = false
    const resume = async () => {
      try {
        const active = await fetchActiveProductExportJob(siteId)
        if (cancelled || !active) return
        if (isInFlight(active)) {
          setJob(active)
          void pollJob(active.jobId)
          return
        }
        if (active.status === 'completed' && active.downloadReady) {
          await finishDownload(active)
        }
      } catch {
        // Ignore resume errors; merchant can start a new export.
      }
    }
    void resume()
    return () => {
      cancelled = true
      clearPoll()
    }
  }, [clearPoll, finishDownload, pollJob, siteId])

  const beginExport = useCallback(
    async (input: { mode: 'all' | 'selected'; productIds?: string[] }) => {
      if (starting || isInFlight(job)) {
        toast.error('An export is already in progress for this store.')
        return
      }
      if (input.mode === 'selected') {
        const ids = input.productIds ?? []
        if (ids.length === 0) {
          toast.error('Select at least one product to export.')
          return
        }
        if (ids.length > MAX_PRODUCT_EXPORT_SELECTED) {
          toast.error(
            `Too many products selected (max ${MAX_PRODUCT_EXPORT_SELECTED}). Clear some and try again.`,
          )
          return
        }
      }

      setStarting(true)
      try {
        const started = await startProductExport(siteId, {
          source,
          mode: input.mode,
          productIds: input.productIds,
        })
        setJob(started)
        toast.message('Export started…')
        void pollJob(started.jobId)
      } catch (error) {
        toast.error(productsErrorMessage(error, 'Could not start export.'))
      } finally {
        setStarting(false)
      }
    },
    [job, pollJob, siteId, source, starting],
  )

  const exportAll = useCallback(() => beginExport({ mode: 'all' }), [beginExport])

  const exportSelected = useCallback(
    (productIds: string[]) => beginExport({ mode: 'selected', productIds }),
    [beginExport],
  )

  const exporting = starting || isInFlight(job)
  const progressLabel = exporting
    ? job
      ? `Exporting ${job.totals.productsExported} of ${job.totals.productsPlanned}`
      : 'Starting export…'
    : null

  return {
    exporting,
    progressLabel,
    exportAll,
    exportSelected,
  }
}
