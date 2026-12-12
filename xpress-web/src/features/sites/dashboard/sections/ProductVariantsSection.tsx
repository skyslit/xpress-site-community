import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Checkbox } from '@/components/ui/checkbox'
import {
  BoxIcon,
  MoreVerticalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  siteProductEditPath,
  siteProductsPath,
} from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import type {
  LinkedMapping,
  LinkedOption,
  UpdateLinkedOptionPayload,
} from '@/features/sites/api/products.schemas'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import addCircleIcon from '@/assets/icons/variants/add-circle-transparent.png'
import unlinkIcon from '@/assets/icons/variants/un-link.png'
import { selectionToggleProps, usePageSelection } from '../hooks/usePageSelection'
import { useProductBulkActions } from '../hooks/useProductBulkActions'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'
import {
  useCreateLinkedVariant,
  useDeleteLinkedOptionsDocument,
  useDeleteLinkedVariant,
  useProduct,
  useProductLinkedOptions,
  useUpdateLinkedMapping,
  useUpdateLinkedOption,
} from '../hooks/useProducts'
import {
  formatMappingLabel,
  getOptionKeys,
  getVariantAxisLabel,
  hasAttachedProducts,
  isMappingLinked,
  mappingSelectionKey,
} from '../lib/linked-variants'
import { AddVariantDialog } from '../components/products/variants/AddVariantDialog'
import { LinkProductDialog } from '../components/products/variants/LinkProductDialog'
import { VariantOptionEditorDialog } from '../components/products/variants/VariantOptionEditorDialog'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { cn } from '@/lib/utils'

const LINKED_OPTIONS_COLLECTION_PARAM = 'linkedOptionsCollectionId'

export const ProductVariantsSection = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { slug = '', productId = '' } = useParams<{
    slug: string
    productId: string
  }>()
  const isUnpublished = searchParams.get('unpublished') === 'true'
  const collectionIdFromUrl =
    searchParams.get(LINKED_OPTIONS_COLLECTION_PARAM) || undefined
  const siteId = site.siteId

  const {
    data: product,
    isPending: productPending,
    refetch: refetchProduct,
  } = useProduct(siteId, productId)
  const { data: linkedOptions, isLoading: optionsLoading } =
    useProductLinkedOptions(
      siteId,
      productId,
      Boolean(product) && !isUnpublished,
      collectionIdFromUrl
    )

  const createVariantMutation = useCreateLinkedVariant(siteId, productId)
  const updateOptionMutation = useUpdateLinkedOption(siteId, productId)
  const updateMappingMutation = useUpdateLinkedMapping(siteId, productId)
  const deleteVariantMutation = useDeleteLinkedVariant(siteId, productId)
  const deleteDocumentMutation = useDeleteLinkedOptionsDocument(
    siteId,
    productId
  )

  const document = linkedOptions?.document
  const options = useMemo(() => document?.options ?? [], [document?.options])
  const mappings = useMemo(() => document?.mappings ?? [], [document?.mappings])
  const collectionId = document?._id

  const setLinkedOptionsCollectionParam = (id: string | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id) next.set(LINKED_OPTIONS_COLLECTION_PARAM, id)
        else next.delete(LINKED_OPTIONS_COLLECTION_PARAM)
        return next
      },
      { replace: true }
    )
  }

  const [addVariantOpen, setAddVariantOpen] = useState(false)
  const [addVariantWarningOpen, setAddVariantWarningOpen] = useState(false)
  const [editingOption, setEditingOption] = useState<LinkedOption | null>(null)
  const [linkingMapping, setLinkingMapping] = useState<LinkedMapping | null>(
    null
  )
  const [unlinkingMapping, setUnlinkingMapping] =
    useState<LinkedMapping | null>(null)
  const [deleteOption, setDeleteOption] = useState<LinkedOption | null>(null)

  usePageTitle(
    product
      ? `Product Variants · ${product.name}`
      : `Product Variants · ${site.name}`
  )

  const optionKeys = useMemo(() => getOptionKeys(options), [options])

  const linkedMappings = useMemo(
    () =>
      mappings.filter(
        (mapping) => isMappingLinked(mapping) && Boolean(mapping.productId),
      ),
    [mappings],
  )
  const linkedKeys = useMemo(
    () => linkedMappings.map((mapping) => mappingSelectionKey(mapping)),
    [linkedMappings],
  )
  const selection = usePageSelection({
    itemIds: linkedKeys,
    resetKey: `${siteId}:${productId}:${collectionId ?? ''}`,
  })
  const selectedMappings = useMemo(
    () =>
      linkedMappings.filter((mapping) =>
        selection.selectedIds.has(mappingSelectionKey(mapping)),
      ),
    [linkedMappings, selection.selectedIds],
  )
  const selectedProducts = useMemo(
    () =>
      selectedMappings.flatMap((mapping) =>
        mapping.productId
          ? [
              {
                id: mapping.productId,
                name: mapping.productTitle || 'Linked product',
              },
            ]
          : [],
      ),
    [selectedMappings],
  )
  const unlinkTargets = useMemo(
    () =>
      selectedMappings.map((mapping) => ({
        key: mappingSelectionKey(mapping),
        label: formatMappingLabel(mapping, optionKeys) || 'Unnamed combination',
        productId: mapping.productId ?? '',
        match: mapping.match ?? {},
      })),
    [optionKeys, selectedMappings],
  )
  const bulk = useProductBulkActions({
    siteId,
    slug,
    selectedProducts,
    showDuplicate: true,
    showUnpublish: true,
    showUnlink: true,
    unlinkTargets,
    hostProductId: productId,
    collectionId,
    onClearSelection: selection.clearSelection,
    onRetainSelection: selection.retainIds,
    onSelectAllPage: () => selection.setAllOnPage(true),
    onHostRemoved: () => navigate(siteProductsPath(slug)),
  })

  const excludeProductIds = useMemo(() => {
    const ids = new Set<string>()
    for (const mapping of mappings) {
      if (mapping.productId) ids.add(mapping.productId)
    }
    return ids
  }, [mappings])

  const shouldDeleteGroupOnLeave =
    Boolean(collectionId) && !hasAttachedProducts(mappings)

  const { confirmOpen, confirmLeave, cancelLeave } = useUnsavedChangesGuard(
    shouldDeleteGroupOnLeave
  )

  if (isUnpublished) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Unavailable"
          description="Only published products can update variants."
        />
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              navigate(siteProductEditPath(slug, productId, true))
            }
          >
            Back to product
          </Button>
        </div>
      </div>
    )
  }

  const canShowMappings = options.some(
    (option) => Array.isArray(option.items) && option.items.length > 0
  )

  const openAddVariantDialog = () => {
    if (hasAttachedProducts(mappings)) {
      setAddVariantWarningOpen(true)
      return
    }
    setAddVariantOpen(true)
  }

  const handleCreateVariant = async (variantName: string) => {
    try {
      const result = await createVariantMutation.mutateAsync({
        variantName,
        linkedOptionsCollectionId: collectionId,
      })
      const nextId = result.document?._id
      if (nextId && nextId !== collectionIdFromUrl) {
        setLinkedOptionsCollectionParam(nextId)
      }
      toast.success('Variant added')
      setAddVariantOpen(false)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not add variant'))
    }
  }

  const handleSaveOption = async (
    payload: UpdateLinkedOptionPayload['newOption']
  ) => {
    if (!collectionId || !editingOption?.optionId) return
    try {
      await updateOptionMutation.mutateAsync({
        linkedOptionsCollectionId: collectionId,
        optionId: editingOption.optionId,
        newOption: payload,
      })
      toast.success('Variant updated')
      setEditingOption(null)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not update variant'))
    }
  }

  const handleLinkProduct = async (linkedProductId: string) => {
    if (!collectionId || !linkingMapping?.match) return
    try {
      await updateMappingMutation.mutateAsync({
        linkedOptionsCollectionId: collectionId,
        match: linkingMapping.match,
        productId: linkedProductId,
      })
      toast.success('Product linked')
      setLinkingMapping(null)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not link product'))
    }
  }

  const handleUnlink = async () => {
    if (!collectionId || !unlinkingMapping?.match) return
    try {
      await updateMappingMutation.mutateAsync({
        linkedOptionsCollectionId: collectionId,
        match: unlinkingMapping.match,
        productId: null,
      })
      toast.success('Product unlinked')
      setUnlinkingMapping(null)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not unlink product'))
    }
  }

  const handleDeleteOption = async () => {
    if (!collectionId || !deleteOption?.optionId) return
    try {
      await deleteVariantMutation.mutateAsync({
        linkedOptionsCollectionId: collectionId,
        optionId: deleteOption.optionId,
      })
      toast.success('Variant deleted')
      setDeleteOption(null)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not delete variant'))
    }
  }

  const handleConfirmLeaveAndDeleteGroup = async () => {
    if (!collectionId) return
    try {
      await deleteDocumentMutation.mutateAsync(collectionId)
      setLinkedOptionsCollectionParam(null)
      toast.success('Variant group deleted')
      confirmLeave()
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not delete variant group'))
      cancelLeave()
    }
  }

  if (productPending || optionsLoading) {
    return <ScreenLoader label="Loading..." />
  }

  if (!product) {
    return (
      <ErrorState
        title="Couldn't load product"
        description="This product may have been removed or the link is invalid."
        onRetry={() => void refetchProduct()}
      />
    )
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-4xl flex-col space-y-6 pt-4 max-md:space-y-4 2xl:max-w-6xl">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <AppBreadcrumbs
            items={[
              { label: 'Products', href: siteProductsPath(slug) },
              {
                label: product.name,
                href: siteProductEditPath(slug, productId),
              },
              { label: 'Product Variants' },
            ]}
          />
        </div>
        <div className="mx-auto w-full space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="font-plex text-lg font-semibold tracking-tight text-black sm:text-2xl dark:text-foreground">
                Product Variants
              </h1>
              <p className="font-plex text-sm font-normal text-[#666666] max-lg:hidden dark:text-foreground">
                Link similar products of different colour, storage, etc.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={openAddVariantDialog}
                loading={createVariantMutation.isPending}
                aria-label="Add New Variant"
              >
                <PlusIcon aria-hidden="true" />
                Add<span className="hidden sm:inline"> New Variant</span>
              </Button>
            </div>
          </div>
          <div className="space-y-5 pb-20">
            {options.length === 0 ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#B4B4B4] bg-white px-5 py-8 text-center shadow-sm dark:bg-card">
                <div className="w-full max-w-[280px] space-y-2">
                  <p className="font-plex text-base font-semibold text-black dark:text-foreground">
                    Add Color/Storage Variants
                  </p>
                  <p className="font-plex text-sm font-normal leading-5 text-[#666666]">
                    Add a variant like color or storage, and connect similar
                    products. Each variant has its own page, price, and stock.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
                {options.map((option) => {
                  const axisLabel = getVariantAxisLabel(option)
                  const itemCount = option.items?.length ?? 0
                  const hasItems = itemCount > 0

                  return (
                    <div
                      key={option.optionId ?? axisLabel}
                      className="relative rounded-lg border border-[#E8E8E8] bg-white px-[18px] py-3.5 shadow-sm transition-colors hover:border-[#D4D4D4] hover:bg-[#F7F7F7] lg:h-full dark:bg-card dark:hover:bg-muted/40"
                    >
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setEditingOption(option)}
                          className="h-auto min-w-0 flex-1 justify-start px-0 py-0 font-normal hover:bg-transparent hover:text-inherit"
                        >
                          <p className="truncate font-plex text-base font-semibold text-black md:text-lg dark:text-foreground">
                            {axisLabel}
                          </p>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="text-black hover:bg-muted"
                              aria-label={`${axisLabel} options`}
                            >
                              <MoreVerticalIcon
                                className="size-5"
                                aria-hidden="true"
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="min-w-[140px]"
                          >
                            <DropdownMenuItem
                              onClick={() => setEditingOption(option)}
                              className="gap-2.5 font-plex text-[15px] font-normal text-black"
                            >
                              <PencilIcon
                                className="size-[18px]"
                                aria-hidden="true"
                              />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => setDeleteOption(option)}
                              className="gap-2.5 font-plex text-[15px] font-normal text-black"
                            >
                              <Trash2Icon
                                className="size-[18px]"
                                aria-hidden="true"
                              />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setEditingOption(option)}
                        className="h-auto w-full justify-start gap-1.5 px-0 py-1 font-normal hover:bg-transparent hover:text-inherit"
                      >
                        {!hasItems ? (
                          <>
                            <img
                              src={addCircleIcon}
                              alt=""
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-plex text-sm font-semibold text-[#4482E3] md:text-[15px]">
                              Add Options
                            </span>
                          </>
                        ) : (
                          <span className="font-plex text-xs font-normal text-[#666666] md:text-sm">
                            {itemCount} {axisLabel.toLowerCase()} option(s)
                            added.
                          </span>
                        )}
                      </Button>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                {linkedMappings.length > 0 ? (
                  <Checkbox
                    className="lg:hidden"
                    checked={selection.headerChecked}
                    disabled={bulk.processing}
                    aria-label="Select all on this page"
                    onCheckedChange={(value) =>
                      selection.setAllOnPage(value === true)
                    }
                  />
                ) : null}
                <p className="font-plex text-sm font-semibold leading-6 text-[#525252] sm:text-base">
                  Product Combinations ({mappings.length})
                </p>
              </div>
              {bulk.bar}

              {!canShowMappings || mappings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#B4B4B4] bg-[#F2F2F2] px-5 py-5 text-center dark:bg-muted/40">
                  <p className="mx-auto max-w-[250px] font-plex text-sm font-normal leading-5 text-[#666666]">
                    Add enough variant options to view and configure multiple
                    product combinations.
                  </p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-[#E5E5E5] overflow-hidden rounded-xl border border-[#E8E8E8] bg-white lg:hidden dark:bg-card">
                    {mappings.map((mapping, index) => {
                      const label =
                        formatMappingLabel(mapping, optionKeys) ||
                        'Unnamed combination'
                      const isLinked = isMappingLinked(mapping)
                      const mappingKey = mappingSelectionKey(mapping)
                      const selected = selection.selectedIds.has(mappingKey)
                      const imageUrl = mapping.productImageId
                        ? getSiteAssetUrl(siteId, mapping.productImageId)
                        : null

                      return (
                        <div
                          key={`${label}-${index}`}
                          className="flex items-start gap-3 px-4 py-3.5"
                        >
                          {isLinked ? (
                            <Checkbox
                              checked={selected}
                              disabled={bulk.processing}
                              aria-label={`Select ${label}`}
                              className="mt-1"
                              {...selectionToggleProps(bulk.processing, (shiftKey) =>
                                selection.toggle(mappingKey, shiftKey),
                              )}
                            />
                          ) : (
                            <span className="size-4 shrink-0" aria-hidden="true" />
                          )}
                          <div className="min-w-0 flex-1 space-y-2.5">
                          <p className="truncate font-plex text-sm font-medium text-[#4A4A4A] md:text-[15.5px]">
                            {label}
                          </p>

                          {isLinked ? (
                            <div className="flex items-center gap-3 rounded-xl border border-[#E8E8E8] bg-white px-3 py-2.5 dark:bg-card">
                              {imageUrl ? (
                                <img
                                  src={imageUrl}
                                  alt=""
                                  className="size-14 shrink-0 rounded-lg object-cover"
                                />
                              ) : (
                                <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-[#E5E5E5]">
                                  <BoxIcon
                                    className="size-7 text-[#8E8E93]"
                                    aria-hidden="true"
                                  />
                                </span>
                              )}
                              <p className="min-w-0 flex-1 font-plex text-xs font-semibold text-black md:text-sm dark:text-foreground">
                                {mapping.productTitle || 'Linked product'}
                                {typeof mapping.price === 'number'
                                  ? ` · ${currencySymbol}${mapping.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
                                  : ''}
                              </p>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setUnlinkingMapping(mapping)}
                                disabled={
                                  updateMappingMutation.isPending ||
                                  bulk.processing
                                }
                                aria-label={`Unlink ${label}`}
                                className="size-9 shrink-0 p-0 hover:bg-transparent md:size-[46px]"
                              >
                                <img
                                  src={unlinkIcon}
                                  alt=""
                                  className="size-9 md:size-[46px]"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setLinkingMapping(mapping)}
                              disabled={bulk.processing}
                              className="h-auto w-full gap-1.5 rounded-xl border-dashed border-[#B4B4B4] bg-[#FBFBFB] px-4 py-3 font-plex text-xs font-semibold text-[#4482E3] hover:border-[#4482E3]/40 hover:bg-[#EEF4FC] hover:text-[#4482E3] md:text-sm"
                            >
                              <img
                                src={addCircleIcon}
                                alt=""
                                className="size-4 shrink-0"
                                aria-hidden="true"
                              />
                              Link a product
                            </Button>
                          )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="hidden overflow-hidden rounded-xl border border-[#E8E8E8] bg-white lg:block dark:bg-card">
                    <div className="grid grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_auto] gap-4 border-b border-[#E8E8E8] bg-[#FAFAFA] px-5 py-3.5 dark:bg-muted/40">
                      <span className="flex w-8 items-center">
                        {linkedMappings.length > 0 ? (
                          <Checkbox
                            checked={selection.headerChecked}
                            disabled={bulk.processing}
                            aria-label="Select all on this page"
                            onCheckedChange={(value) =>
                              selection.setAllOnPage(value === true)
                            }
                          />
                        ) : null}
                      </span>
                      <span className="font-plex text-sm font-semibold text-[#525252]">
                        Combination
                      </span>
                      <span className="font-plex text-sm font-semibold text-[#525252]">
                        Product
                      </span>
                      <span className="min-w-[11.5rem] text-right font-plex text-sm font-semibold text-[#525252]">
                        Action
                      </span>
                    </div>

                    <div className="divide-y divide-[#E5E5E5]">
                      {mappings.map((mapping, index) => {
                        const label =
                          formatMappingLabel(mapping, optionKeys) ||
                          'Unnamed combination'
                        const isLinked = isMappingLinked(mapping)
                        const mappingKey = mappingSelectionKey(mapping)
                        const selected = selection.selectedIds.has(mappingKey)
                        const imageUrl = mapping.productImageId
                          ? getSiteAssetUrl(siteId, mapping.productImageId)
                          : null

                        return (
                          <div
                            key={`${label}-${index}`}
                            className={cn(
                              'grid grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-center gap-4 px-5 py-4',
                              selected && 'bg-muted/30',
                            )}
                          >
                            <span className="flex w-8 items-center">
                              {isLinked ? (
                                <Checkbox
                                  checked={selected}
                                  disabled={bulk.processing}
                                  aria-label={`Select ${label}`}
                                  {...selectionToggleProps(bulk.processing, (shiftKey) =>
                                    selection.toggle(mappingKey, shiftKey),
                                  )}
                                />
                              ) : null}
                            </span>
                            <p className="min-w-0 truncate font-plex text-base font-medium text-[#4A4A4A]">
                              {label}
                            </p>

                            {isLinked ? (
                              <div className="flex min-w-0 items-center gap-3">
                                {imageUrl ? (
                                  <img
                                    src={imageUrl}
                                    alt=""
                                    className="size-12 shrink-0 rounded-lg object-cover"
                                  />
                                ) : (
                                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-[#E5E5E5]">
                                    <BoxIcon
                                      className="size-6 text-[#8E8E93]"
                                      aria-hidden="true"
                                    />
                                  </span>
                                )}
                                <p className="min-w-0 truncate font-plex text-[15px] font-semibold text-black dark:text-foreground">
                                  {mapping.productTitle || 'Linked product'}
                                  {typeof mapping.price === 'number'
                                    ? ` · ${currencySymbol}${mapping.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
                                    : ''}
                                </p>
                              </div>
                            ) : (
                              <div />
                            )}

                            <div className="flex min-w-[11.5rem] justify-end">
                              {isLinked ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setUnlinkingMapping(mapping)}
                                  disabled={
                                    updateMappingMutation.isPending ||
                                    bulk.processing
                                  }
                                  aria-label={`Unlink ${label}`}
                                  className="h-auto gap-1.5 rounded-xl border-[#E8E8E8] bg-white px-4 py-2.5 font-plex text-sm font-semibold text-[#4A4A4A] hover:bg-[#F7F7F7] hover:text-[#4A4A4A]"
                                >
                                  <img
                                    src={unlinkIcon}
                                    alt=""
                                    className="size-7 shrink-0"
                                    aria-hidden="true"
                                  />
                                  Unlink Product
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setLinkingMapping(mapping)}
                                  disabled={bulk.processing}
                                  className="h-auto gap-1.5 rounded-xl border-dashed border-[#B4B4B4] bg-[#FBFBFB] px-4 py-2.5 font-plex text-sm font-semibold text-[#4482E3] hover:border-[#4482E3]/40 hover:bg-[#EEF4FC] hover:text-[#4482E3]"
                                >
                                  <img
                                    src={addCircleIcon}
                                    alt=""
                                    className="size-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  Link a product
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {bulk.dialogs}

      <AddVariantDialog
        open={addVariantOpen}
        onOpenChange={setAddVariantOpen}
        loading={createVariantMutation.isPending}
        onConfirm={(name) => void handleCreateVariant(name)}
      />

      <ConfirmDialog
        open={addVariantWarningOpen}
        onOpenChange={setAddVariantWarningOpen}
        title="Creating a new variant will reset existing combinations. Do you want to continue?"
        description="When you add a new variant group, all existing combinations will be reset and replaced with new ones. Any previous configurations you made will be lost."
        confirmLabel="Yes, create a new variant"
        onConfirm={() => {
          setAddVariantWarningOpen(false)
          setAddVariantOpen(true)
        }}
      />

      <VariantOptionEditorDialog
        open={editingOption !== null}
        onOpenChange={(open) => {
          if (!open) setEditingOption(null)
        }}
        option={editingOption}
        loading={updateOptionMutation.isPending}
        onSave={(payload) => void handleSaveOption(payload)}
      />

      <LinkProductDialog
        open={linkingMapping !== null}
        onOpenChange={(open) => {
          if (!open) setLinkingMapping(null)
        }}
        siteId={siteId}
        currentProductId={productId}
        excludeProductIds={excludeProductIds}
        loading={updateMappingMutation.isPending}
        mappingLabel={
          linkingMapping
            ? formatMappingLabel(linkingMapping, optionKeys)
            : undefined
        }
        onConfirm={(linkedProductId) => void handleLinkProduct(linkedProductId)}
      />

      <ConfirmDialog
        open={unlinkingMapping !== null}
        onOpenChange={(open) => {
          if (!open && !updateMappingMutation.isPending)
            setUnlinkingMapping(null)
        }}
        title="Unlink product"
        description={
          unlinkingMapping
            ? `Unlink "${unlinkingMapping.productTitle || 'this product'}" from ${
                formatMappingLabel(unlinkingMapping, optionKeys) ||
                'this combination'
              }?`
            : 'Unlink this product from the combination?'
        }
        confirmLabel="Unlink"
        variant="destructive"
        loading={updateMappingMutation.isPending}
        onConfirm={() => void handleUnlink()}
      />

      <ConfirmDialog
        open={deleteOption !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteOption(null)
        }}
        title="Delete variant"
        description={
          deleteOption
            ? `Delete "${getVariantAxisLabel(deleteOption)}" and all its options? This cannot be undone.`
            : 'This cannot be undone.'
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteVariantMutation.isPending}
        onConfirm={() => void handleDeleteOption()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Delete variant group?"
        description="No products are linked. Discarding will delete this variant group."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteDocumentMutation.isPending}
        onConfirm={() => void handleConfirmLeaveAndDeleteGroup()}
      />
    </>
  )
}
