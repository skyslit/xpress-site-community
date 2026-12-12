import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type ReactNode,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDropzone, type FileRejection } from 'react-dropzone'
import { tinykeys } from 'tinykeys'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UploadIcon,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteProductDetailPath, siteProductsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { ImportImageSrcCell } from '@/features/sites/dashboard/components/products/ImportImageSrcCell'
import { MediaPickerDialog } from '@/features/sites/dashboard/components/media/MediaPickerDialog'
import { ProductFormStickyFooter } from '@/features/sites/dashboard/components/products/product-form/ProductFormStickyFooter'
import { useDebouncedValue } from '@/features/sites/dashboard/hooks/useDebouncedValue'
import { useSiteDashboardContext } from '@/features/sites/dashboard/hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '@/features/sites/dashboard/hooks/useUnsavedChangesGuard'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import {
  downloadProductImportTemplate,
  fetchActiveProductImportJob,
  fetchProductImportJob,
  IMPORT_GRID_COLUMNS,
  MAX_PRODUCT_IMPORT_FILE_BYTES,
  MAX_PRODUCT_IMPORT_PRODUCTS,
  MAX_PRODUCT_IMPORT_ROWS,
  startProductImport,
  validateProductImport,
  validateProductImportRows,
} from '@/features/sites/api/product-import.api'
import type {
  ProductImportJob,
  ProductImportPreview,
} from '@/features/sites/api/product-import.schemas'
import { ApiError } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'

type Step = 'grid' | 'importing' | 'results'
type GridColumn = ProductImportPreview['columns'][number]
type GridRow = Record<string, string>

const IMPORT_ACCEPT = {
  'text/csv': ['.csv'],
  'text/plain': ['.txt'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
}

const emptyRow = (columns: GridColumn[]): GridRow => {
  const cells: GridRow = {}
  for (const column of columns) cells[column.key] = ''
  return cells
}

const blankPreview = (): ProductImportPreview => ({
  rowCount: 1,
  productCount: 0,
  columns: IMPORT_GRID_COLUMNS,
  rows: [{ cells: emptyRow(IMPORT_GRID_COLUMNS) }],
  errors: [],
  warnings: [],
  canImport: false,
})

const estimateProductCount = (rows: GridRow[]): number => {
  const keys = new Set<string>()
  for (const row of rows) {
    const handle = (row.handle ?? '').trim().toLowerCase()
    const title = (row.title ?? '').trim().toLowerCase()
    if (!handle && !title) continue
    keys.add(handle ? `h:${handle}` : `t:${title}`)
  }
  return keys.size
}

const hasAnyTitle = (rows: GridRow[]) =>
  rows.some((row) => Boolean((row.title ?? '').trim()))

const ProductImportSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const siteId = site.siteId
  const fileInputRef = useRef<HTMLInputElement>(null)

  usePageTitle(`Import products · ${site.name}`)

  const [step, setStep] = useState<Step>('grid')
  const [fileName, setFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<ProductImportPreview>(blankPreview)
  const [gridRows, setGridRows] = useState<GridRow[]>(() =>
    blankPreview().rows.map((row) => ({ ...row.cells })),
  )
  const [edited, setEdited] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const [job, setJob] = useState<ProductImportJob | null>(null)
  const revalidateSeq = useRef(0)

  const isDirty = step === 'grid' && (edited || Boolean(fileName))
  const { confirmOpen, requestLeave, confirmLeave, cancelLeave } = useUnsavedChangesGuard(isDirty)

  const resetFlow = () => {
    revalidateSeq.current += 1
    const next = blankPreview()
    setStep('grid')
    setFileName(null)
    setPreview(next)
    setGridRows(next.rows.map((row) => ({ ...row.cells })))
    setEdited(false)
    setJob(null)
    setJobId(null)
  }

  const invalidateAfterImport = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
    void queryClient.invalidateQueries({
      queryKey: queryKeys.products.unpublishedAll(siteId),
    })
    void queryClient.invalidateQueries({
      queryKey: queryKeys.products.importActive(siteId),
    })
  }

  const attachJob = (next: ProductImportJob) => {
    setJobId(next.jobId)
    setJob(next)
    if (next.status === 'completed' || next.status === 'failed') {
      setStep('results')
      invalidateAfterImport()
      return
    }
    setStep('importing')
  }

  const activeJobQuery = useQuery({
    queryKey: queryKeys.products.importActive(siteId),
    queryFn: () => fetchActiveProductImportJob(siteId),
    staleTime: 0,
    refetchOnMount: 'always',
  })

  useEffect(() => {
    const active = activeJobQuery.data
    if (!active) return
    attachJob(active)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- attach when an active job is found
  }, [activeJobQuery.data])

  const validateMutation = useMutation({
    mutationFn: (selected: File) => validateProductImport(siteId, selected),
    onSuccess: (data, selected) => {
      const nextRows = data.rows.map((row) => ({ ...row.cells }))
      setPreview(data)
      setGridRows(nextRows.length > 0 ? nextRows : [emptyRow(data.columns)])
      setEdited(false)
      setFileName(selected.name)
      setJob(null)
      setJobId(null)
    },
    onError: (error) => {
      toast.error(productsErrorMessage(error, 'Could not validate file.'))
    },
  })

  const revalidateMutation = useMutation({
    mutationFn: async (rows: GridRow[]) => {
      const seq = ++revalidateSeq.current
      const next = await validateProductImportRows(siteId, rows)
      return { next, seq }
    },
    onSuccess: ({ next, seq }) => {
      if (seq !== revalidateSeq.current) return
      setPreview((current) => ({
        ...current,
        rowCount: next.rowCount,
        productCount: next.productCount,
        errors: next.errors,
        warnings: next.warnings,
        canImport: next.canImport,
      }))
    },
  })
  const revalidateRows = revalidateMutation.mutate

  const debouncedGridRows = useDebouncedValue(gridRows, 400)

  useEffect(() => {
    if (step !== 'grid' || !edited) return
    if (debouncedGridRows !== gridRows) return
    revalidateRows(debouncedGridRows)
  }, [debouncedGridRows, gridRows, step, edited, siteId, revalidateRows])

  const importMutation = useMutation({
    mutationFn: (rows: GridRow[]) => startProductImport(siteId, rows),
    onSuccess: (started) => {
      attachJob(started)
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const active = await queryClient.fetchQuery({
            queryKey: queryKeys.products.importActive(siteId),
            queryFn: () => fetchActiveProductImportJob(siteId),
          })
          if (active) {
            attachJob(active)
            toast.message('An import is already running. Showing its progress.')
            return
          }
        } catch {
          // Fall through to the generic start error.
        }
      }
      toast.error(productsErrorMessage(error, 'Could not start import.'))
      setStep('grid')
    },
  })

  const jobQuery = useQuery({
    queryKey: queryKeys.products.importJob(siteId, jobId ?? ''),
    enabled: Boolean(jobId) && step === 'importing',
    queryFn: () => fetchProductImportJob(siteId, jobId!),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'completed' || status === 'failed') return false
      return 1500
    },
  })

  useEffect(() => {
    if (!jobQuery.data) return
    setJob(jobQuery.data)
    if (jobQuery.data.status === 'completed' || jobQuery.data.status === 'failed') {
      setStep('results')
      invalidateAfterImport()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- list invalidation is stable per siteId
  }, [jobQuery.data, siteId])

  const productEstimate = useMemo(() => estimateProductCount(gridRows), [gridRows])
  const importCount = preview.canImport ? preview.productCount : 0
  const localOk =
    hasAnyTitle(gridRows) &&
    productEstimate > 0 &&
    productEstimate <= MAX_PRODUCT_IMPORT_PRODUCTS
  const confirmEnabled = localOk && importCount > 0
  const isBusy = validateMutation.isPending || importMutation.isPending || step === 'importing'
  const gridSettled = debouncedGridRows === gridRows
  const errorRowIndexes = useMemo(() => {
    const indexes = new Set<number>()
    if (edited && !gridSettled) return indexes
    for (const issue of preview.errors) {
      for (const rowNumber of issue.rowNumbers) {
        const index = rowNumber - 2
        if (index >= 0) indexes.add(index)
      }
    }
    return indexes
  }, [preview, edited, gridSettled])
  const importProgress = job?.totals.productsPlanned
    ? Math.round(((job.totals.created + job.totals.failed) / job.totals.productsPlanned) * 100)
    : 0

  const maxMb = Math.round(MAX_PRODUCT_IMPORT_FILE_BYTES / (1024 * 1024))
  const { getRootProps, isDragActive } = useDropzone({
    noClick: true,
    noKeyboard: true,
    disabled: isBusy || step !== 'grid',
    multiple: false,
    maxSize: MAX_PRODUCT_IMPORT_FILE_BYTES,
    accept: IMPORT_ACCEPT,
    onDrop: (accepted: File[], rejected: FileRejection[]) => {
      if (rejected.length > 0) {
        const code = rejected[0]?.errors[0]?.code
        toast.error(
          code === 'file-too-large'
            ? `File is too large (max ${maxMb}MB)`
            : code === 'file-invalid-type'
              ? 'Only .csv, .txt, .xls, and .xlsx files are supported.'
              : 'Could not accept that file',
        )
        return
      }
      const file = accepted[0]
      if (file) validateMutation.mutate(file)
    },
  })

  const downloadSample = () => {
    void downloadProductImportTemplate(siteId).catch((error) => {
      toast.error(productsErrorMessage(error, 'Could not download sample CSV.'))
    })
  }

  const updateCell = (rowIndex: number, key: string, value: string) => {
    setGridRows((current) =>
      current.map((row, index) => (index === rowIndex ? { ...row, [key]: value } : row)),
    )
    setEdited(true)
  }

  const addRow = () => {
    if (gridRows.length >= MAX_PRODUCT_IMPORT_ROWS) {
      toast.error(`This spreadsheet can have at most ${MAX_PRODUCT_IMPORT_ROWS} rows.`)
      return
    }
    setGridRows((current) =>
      current.length >= MAX_PRODUCT_IMPORT_ROWS
        ? current
        : [...current, emptyRow(preview.columns)],
    )
    setEdited(true)
  }

  const patchRows = (next: GridRow[]) => {
    setGridRows(next)
    setEdited(true)
  }

  const deleteRow = (rowIndex: number) => {
    setGridRows((current) => current.filter((_, index) => index !== rowIndex))
    setEdited(true)
  }

  const startImport = () => {
    if (!confirmEnabled) return
    setStep('importing')
    importMutation.mutate(gridRows)
  }

  return (
    <>
      <div
        className={cn(
          'mx-auto flex w-full max-w-4xl flex-col space-y-6 pt-4 max-md:space-y-4 xl:max-w-5xl 2xl:max-w-7xl',
          step === 'grid' || step === 'results' ? 'pb-24' : 'pb-8',
        )}
      >
        <AppBreadcrumbs
          items={[
            { label: 'Products', href: siteProductsPath(slug) },
            { label: 'Import' },
          ]}
        />

        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-foreground md:text-2xl">
            Import products
          </h1>
          <p className="hidden text-sm text-black md:block dark:text-foreground">
            Create up to 50 products at once. Existing products are never updated.
          </p>
        </div>

        {step === 'grid' ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <FileSpreadsheetIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="truncate text-sm font-semibold text-foreground">
                  {fileName ?? 'Untitled spreadsheet'}
                </h2>
                {edited ? <Badge variant="secondary">Edited</Badge> : null}
                {revalidateMutation.isPending || validateMutation.isPending ? (
                  <Badge variant="outline" className="gap-1">
                    <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
                    {validateMutation.isPending ? 'Uploading' : 'Checking'}
                  </Badge>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.xls,.xlsx"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) validateMutation.mutate(file)
                    event.target.value = ''
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  loading={validateMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon aria-hidden="true" />
                  Upload<span className="hidden sm:inline"> CSV</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={downloadSample}
                  aria-label="Download sample CSV"
                >
                  <DownloadIcon aria-hidden="true" />
                  Sample<span className="hidden sm:inline"> CSV</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={addRow} disabled={isBusy}>
                  <PlusIcon aria-hidden="true" />
                  Add<span className="hidden sm:inline"> row</span>
                </Button>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {gridRows.length} {gridRows.length === 1 ? 'row' : 'rows'} · {importCount}{' '}
              {importCount === 1 ? 'product' : 'products'} ready
            </p>

            {preview.errors.length > 0 ? (
              <IssueAlert
                variant="destructive"
                title={`${preview.errors.length} error${preview.errors.length === 1 ? '' : 's'}`}
                items={preview.errors}
                icon={<AlertCircleIcon aria-hidden="true" />}
              />
            ) : null}
            {preview.warnings.length > 0 ? (
              <IssueAlert
                variant="warning"
                title={`${preview.warnings.length} warning${preview.warnings.length === 1 ? '' : 's'}`}
                items={preview.warnings}
                icon={<TriangleAlertIcon aria-hidden="true" />}
              />
            ) : null}
            {productEstimate > MAX_PRODUCT_IMPORT_PRODUCTS ? (
              <Alert variant="destructive">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>Too many products</AlertTitle>
                <AlertDescription>
                  Import at most {MAX_PRODUCT_IMPORT_PRODUCTS} products at a time. Remove rows or
                  split the file.
                </AlertDescription>
              </Alert>
            ) : null}

            <div
              {...getRootProps()}
              className={cn(
                'rounded-lg',
                isDragActive && 'ring-2 ring-action ring-offset-2 ring-offset-background',
              )}
            >
              {gridRows.length === 0 ? (
                <EmptyState
                  icon={FileSpreadsheetIcon}
                  title="No rows in this spreadsheet"
                  description="Add a row to enter product details, or upload a CSV."
                />
              ) : (
                <ImportGrid
                  siteId={siteId}
                  columns={preview.columns}
                  rows={gridRows}
                  disabled={isBusy}
                  errorRowIndexes={errorRowIndexes}
                  onChange={updateCell}
                  onDelete={deleteRow}
                  onAddRow={addRow}
                  onPatchRows={patchRows}
                />
              )}
            </div>
          </section>
        ) : null}

        {step === 'importing' ? (
          jobQuery.isError ? (
            <ErrorState
              title="Couldn't load import progress"
              description={productsErrorMessage(
                jobQuery.error,
                'Please try again in a moment.',
              )}
              onRetry={() => void jobQuery.refetch()}
            />
          ) : (
            <section
              role="status"
              aria-live="polite"
              className="dashboard-panel mx-auto flex w-full max-w-md flex-col items-center gap-4 p-8 text-center"
            >
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">Importing products</h2>
                <p className="text-sm text-muted-foreground">
                  {job?.totals.productsPlanned
                    ? `${job.totals.created + job.totals.failed} of ${job.totals.productsPlanned} processed`
                    : 'Starting…'}
                </p>
              </div>
              <Progress value={importProgress} className="h-2 w-full" />
            </section>
          )
        ) : null}

        {step === 'results' && job ? (
          <section className="space-y-4">
            <div className="flex items-start gap-3">
              {job.status === 'completed' && job.totals.failed === 0 ? (
                <CheckCircle2Icon className="mt-0.5 size-5 text-success" aria-hidden="true" />
              ) : (
                <AlertCircleIcon className="mt-0.5 size-5 text-warning" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-semibold text-foreground">
                  {job.status === 'failed' ? 'Import failed' : 'Import finished'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {job.totals.created} created · {job.totals.failed} failed
                </p>
                {job.errorMessage ? (
                  <p className="text-sm text-destructive" role="alert">
                    {job.errorMessage}
                  </p>
                ) : null}
              </div>
            </div>

            {job.results.length > 0 ? (
              <div className="dashboard-panel overflow-hidden !p-0">
                <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <span>Product</span>
                  <span>Status</span>
                </div>
                <ul className="divide-y divide-border">
                  {job.results.map((row) => (
                    <li
                      key={`${row.groupKey}-${row.status}-${row.productId ?? ''}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        {row.productId ? (
                          <Link
                            to={siteProductDetailPath(slug, row.productId)}
                            className="block truncate text-sm font-medium text-foreground underline-offset-4 hover:underline"
                            title={row.name}
                          >
                            {row.name}
                          </Link>
                        ) : (
                          <p
                            className="truncate text-sm font-medium text-foreground"
                            title={row.name}
                          >
                            {row.name}
                          </p>
                        )}
                        <p
                          className="truncate text-xs text-muted-foreground"
                          title={[row.productCode || 'No SKU', row.message]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          {[row.productCode || 'No SKU', row.message].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <StatusBadge status={row.status} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState
                icon={FileSpreadsheetIcon}
                title="No products were imported"
                description={job.errorMessage ?? 'Nothing in this file could be created.'}
              />
            )}
          </section>
        ) : null}
      </div>

      {step === 'grid' ? (
        <ProductFormStickyFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => requestLeave(() => navigate(siteProductsPath(slug)))}
            disabled={isBusy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            loading={importMutation.isPending}
            disabled={!confirmEnabled || isBusy}
            onClick={startImport}
          >
            {importCount > 0
              ? `Import ${importCount} ${importCount === 1 ? 'product' : 'products'}`
              : 'Import'}
          </Button>
        </ProductFormStickyFooter>
      ) : null}

      {step === 'results' ? (
        <ProductFormStickyFooter>
          <Button type="button" variant="outline" onClick={resetFlow}>
            Import again
          </Button>
          <Button type="button" onClick={() => navigate(siteProductsPath(slug))}>
            Back to products
          </Button>
        </ProductFormStickyFooter>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </>
  )
}

const parseTsvMatrix = (text: string): string[][] => {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const lines = normalized.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines.map((line) => line.split('\t'))
}

const isMultiCellTsv = (matrix: string[][]): boolean =>
  matrix.length > 1 || matrix.some((line) => line.length > 1)

const readImportCell = (target: EventTarget | null) => {
  const node =
    target instanceof Element ? target.closest('[data-import-row][data-import-col]') : null
  if (!node) return null
  const row = Number(node.getAttribute('data-import-row'))
  const col = node.getAttribute('data-import-col')
  if (!Number.isInteger(row) || row < 0 || !col) return null
  return { row, col }
}

const caretAtStart = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLInputElement)) return true
  return target.selectionStart === 0 && target.selectionEnd === 0
}

const caretAtEnd = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLInputElement)) return true
  const length = target.value.length
  return target.selectionStart === length && target.selectionEnd === length
}

const focusImportCell = (root: HTMLElement, row: number, col: string) => {
  const selector = `[data-import-row="${row}"][data-import-col="${col}"]`
  const el =
    root.querySelector<HTMLElement>(`input${selector}`) ??
    root.querySelector<HTMLElement>(selector)
  if (!el) return
  el.focus()
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const ImportGrid = ({
  siteId,
  columns,
  rows,
  disabled,
  errorRowIndexes,
  onChange,
  onDelete,
  onAddRow,
  onPatchRows,
}: {
  siteId: string
  columns: GridColumn[]
  rows: GridRow[]
  disabled: boolean
  errorRowIndexes: Set<number>
  onChange: (rowIndex: number, key: string, value: string) => void
  onDelete: (rowIndex: number) => void
  onAddRow: () => void
  onPatchRows: (next: GridRow[]) => void
}) => {
  const [pickerRow, setPickerRow] = useState<number | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocusRef = useRef<{ row: number; col: string } | null>(null)
  const ctxRef = useRef({
    columns,
    rows,
    disabled,
    onAddRow,
    onChange,
    onPatchRows,
  })
  ctxRef.current = { columns, rows, disabled, onAddRow, onChange, onPatchRows }

  useEffect(() => {
    const pending = pendingFocusRef.current
    const root = gridRef.current
    if (!pending || !root) return
    if (pending.row >= rows.length) {
      pendingFocusRef.current = null
      return
    }
    pendingFocusRef.current = null
    focusImportCell(root, pending.row, pending.col)
  }, [rows.length])

  useEffect(() => {
    const root = gridRef.current
    if (!root) return

    const moveTab = (event: KeyboardEvent, delta: -1 | 1) => {
      const ctx = ctxRef.current
      if (ctx.disabled) return
      const cell = readImportCell(event.target)
      if (!cell) return
      event.preventDefault()
      const colIndex = ctx.columns.findIndex((column) => column.key === cell.col)
      if (colIndex < 0) return
      let nextCol = colIndex + delta
      let nextRow = cell.row
      if (nextCol >= ctx.columns.length) {
        nextCol = 0
        nextRow += 1
        if (nextRow >= ctx.rows.length) {
          pendingFocusRef.current = { row: ctx.rows.length, col: ctx.columns[0]!.key }
          ctx.onAddRow()
          return
        }
      } else if (nextCol < 0) {
        nextCol = ctx.columns.length - 1
        nextRow -= 1
        if (nextRow < 0) return
      }
      focusImportCell(root, nextRow, ctx.columns[nextCol]!.key)
    }

    const moveRow = (event: KeyboardEvent, delta: -1 | 1, addIfLast: boolean) => {
      const ctx = ctxRef.current
      if (ctx.disabled) return
      const cell = readImportCell(event.target)
      if (!cell) return
      event.preventDefault()
      const nextRow = cell.row + delta
      if (nextRow < 0) return
      if (nextRow >= ctx.rows.length) {
        if (addIfLast) {
          pendingFocusRef.current = { row: ctx.rows.length, col: cell.col }
          ctx.onAddRow()
        }
        return
      }
      focusImportCell(root, nextRow, cell.col)
    }

    const moveCol = (event: KeyboardEvent, delta: -1 | 1) => {
      const ctx = ctxRef.current
      if (ctx.disabled) return
      const cell = readImportCell(event.target)
      if (!cell) return
      if (delta < 0 && !caretAtStart(event.target)) return
      if (delta > 0 && !caretAtEnd(event.target)) return
      event.preventDefault()
      const colIndex = ctx.columns.findIndex((column) => column.key === cell.col)
      if (colIndex < 0) return
      const nextCol = colIndex + delta
      if (nextCol < 0 || nextCol >= ctx.columns.length) return
      focusImportCell(root, cell.row, ctx.columns[nextCol]!.key)
    }

    const clearPhotoControl = (event: KeyboardEvent) => {
      const ctx = ctxRef.current
      if (ctx.disabled) return
      if (event.target instanceof HTMLInputElement) return
      const cell = readImportCell(event.target)
      if (!cell) return
      event.preventDefault()
      ctx.onChange(cell.row, cell.col, '')
    }

    return tinykeys(root, {
      Tab: (event) => moveTab(event, 1),
      'Shift+Tab': (event) => moveTab(event, -1),
      Enter: (event) => moveRow(event, 1, true),
      'Shift+Enter': (event) => moveRow(event, -1, false),
      ArrowUp: (event) => moveRow(event, -1, false),
      ArrowDown: (event) => moveRow(event, 1, false),
      ArrowLeft: (event) => moveCol(event, -1),
      ArrowRight: (event) => moveCol(event, 1),
      Escape: (event) => {
        const ctx = ctxRef.current
        if (ctx.disabled) return
        if (!readImportCell(event.target)) return
        if (event.target instanceof HTMLElement) event.target.blur()
      },
      Backspace: clearPhotoControl,
      Delete: clearPhotoControl,
    }, {
      // Default ignore skips keys from <input>; this grid is the inputs.
      ignore: (event) => event.repeat || event.isComposing,
    })
  }, [])

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const ctx = ctxRef.current
    if (ctx.disabled) return
    const cell = readImportCell(event.target)
    if (!cell) return
    const text = event.clipboardData.getData('text/plain')
    if (!text) return
    const matrix = parseTsvMatrix(text)
    if (!isMultiCellTsv(matrix)) return
    event.preventDefault()

    const startCol = ctx.columns.findIndex((column) => column.key === cell.col)
    if (startCol < 0) return

    let truncated = false
    const next = ctx.rows.map((row) => ({ ...row }))
    for (let i = 0; i < matrix.length; i += 1) {
      const destRow = cell.row + i
      if (destRow >= MAX_PRODUCT_IMPORT_ROWS) {
        truncated = true
        break
      }
      while (next.length <= destRow) next.push(emptyRow(ctx.columns))
      const line = matrix[i]!
      const row = { ...next[destRow]! }
      for (let j = 0; j < line.length; j += 1) {
        const column = ctx.columns[startCol + j]
        if (!column) break
        row[column.key] = line[j]!
      }
      next[destRow] = row
    }
    ctx.onPatchRows(next)
    if (truncated) {
      toast.error(`Paste limited to ${MAX_PRODUCT_IMPORT_ROWS} rows.`)
    }
  }

  return (
    <>
      <div
        ref={gridRef}
        onPaste={handlePaste}
        className="max-h-[min(36rem,calc(100dvh-20rem))] overflow-auto rounded-lg border border-border"
      >
        <table className="min-w-max border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-30 border-b border-border bg-muted px-2 py-2 text-left text-xs font-medium text-muted-foreground shadow-[6px_0_6px_-6px_rgba(0,0,0,0.12)]">
                #
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="sticky top-0 z-20 whitespace-nowrap border-b border-border bg-muted px-2 py-2 text-left text-xs font-medium text-muted-foreground"
                >
                  {column.label}
                </th>
              ))}
              <th className="sticky top-0 right-0 z-30 w-10 border-b border-border bg-muted px-1 py-2">
                <span className="sr-only">Delete row</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const hasError = errorRowIndexes.has(rowIndex)
              const stickyBg = hasError ? 'bg-destructive/5' : 'bg-background'
              return (
                <tr
                  key={rowIndex}
                  className={cn(
                    'group',
                    hasError ? 'bg-destructive/5' : 'hover:bg-muted/30',
                  )}
                >
                  <td
                    className={cn(
                      'sticky left-0 z-10 border-b border-border px-2 py-0.5 text-xs tabular-nums text-muted-foreground shadow-[6px_0_6px_-6px_rgba(0,0,0,0.12)] group-last:border-b-0',
                      stickyBg,
                      !hasError && 'group-hover:bg-muted/30',
                      hasError && 'shadow-[inset_2px_0_0_var(--destructive)]',
                    )}
                  >
                    {rowIndex + 1}
                  </td>
                  {columns.map((column) => (
                    <td key={column.key} className="border-b border-border p-0 group-last:border-b-0">
                      {column.key === 'imageSrc' ? (
                        <ImportImageSrcCell
                          siteId={siteId}
                          value={row[column.key] ?? ''}
                          disabled={disabled}
                          hasError={hasError}
                          ariaLabel={`${column.label}, row ${rowIndex + 1}`}
                          rowIndex={rowIndex}
                          columnKey={column.key}
                          onChange={(next) => onChange(rowIndex, column.key, next)}
                          onPick={() => setPickerRow(rowIndex)}
                        />
                      ) : (
                        <input
                          value={row[column.key] ?? ''}
                          disabled={disabled}
                          data-import-row={rowIndex}
                          data-import-col={column.key}
                          onChange={(event) => onChange(rowIndex, column.key, event.target.value)}
                          aria-invalid={hasError || undefined}
                          aria-label={`${column.label}, row ${rowIndex + 1}`}
                          className={cn(
                            'h-8 w-full min-w-32 border-0 bg-transparent px-2 text-sm outline-none focus-visible:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring/40 disabled:opacity-50',
                            column.key === 'description' ? 'min-w-56' : 'min-w-32',
                          )}
                        />
                      )}
                    </td>
                  ))}
                  <td
                    className={cn(
                      'sticky right-0 z-10 border-b border-border px-0.5 shadow-[-6px_0_6px_-6px_rgba(0,0,0,0.12)] group-last:border-b-0',
                      stickyBg,
                      !hasError && 'group-hover:bg-muted/30',
                    )}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      tabIndex={-1}
                      disabled={disabled}
                      aria-label={`Delete row ${rowIndex + 1}`}
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(rowIndex)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <MediaPickerDialog
        open={pickerRow !== null}
        siteId={siteId}
        cropType="product"
        onComplete={(result) => {
          const row = pickerRow
          if (row !== null) onChange(row, 'imageSrc', result.croppedImageId)
          window.setTimeout(() => setPickerRow(null), 0)
        }}
        onCancel={() => setPickerRow(null)}
      />
    </>
  )
}

const IssueAlert = ({
  title,
  items,
  variant,
  icon,
}: {
  title: string
  items: ProductImportPreview['errors']
  variant: 'destructive' | 'warning'
  icon: ReactNode
}) => (
  <Alert variant={variant}>
    {icon}
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription className="col-start-2">
      <ul className="mt-1 max-h-28 list-disc space-y-1 overflow-y-auto pl-4 text-xs [overflow-wrap:anywhere]">
        {items.slice(0, 40).map((issue, index) => (
          <li key={`${issue.message}-${index}`}>
            {issue.rowNumbers.length > 0
              ? `Row ${issue.rowNumbers.slice(0, 5).join(', ')}${
                  issue.rowNumbers.length > 5 ? '…' : ''
                }: `
              : ''}
            {issue.message}
          </li>
        ))}
        {items.length > 40 ? <li>…and {items.length - 40} more</li> : null}
      </ul>
    </AlertDescription>
  </Alert>
)

const StatusBadge = ({ status }: { status: 'created' | 'failed' }) => {
  if (status === 'created') {
    return (
      <Badge variant="outline" className="border-success/30 bg-success/10 text-success">
        Created
      </Badge>
    )
  }
  return <Badge variant="destructive">Failed</Badge>
}

export default ProductImportSection
