import type { QueryClient } from '@tanstack/react-query'
import {
  deleteProduct,
  duplicateProduct,
  fetchProduct,
  patchProduct,
  publishProduct,
  unpublishProduct,
  updateLinkedMapping,
  updateProductStock,
} from '@/features/sites/api/products.api'
import { syncCategoryProducts } from '@/features/sites/api/categories.api'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import type {
  ProductDeleteBlockedOffer,
  UpdateProductStockPayload,
} from '@/features/sites/api/products.schemas'
import { nextDuplicateProductName } from '@/features/sites/lib/duplicate-product-name'
import { queryKeys } from '@/lib/query/keys'
import { ApiError } from '@/lib/http/errors'
import { runWithConcurrency } from './run-with-concurrency'

const BULK_CONCURRENCY = 4

export type BulkProduct = {
  id: string
  name: string
  isDigital?: boolean
  hasProductOptions?: boolean
  productOptions?: Array<{
    slug: string
    title: string
    stock: number
    inStock: boolean
  }>
}

export function toBulkProduct(product: {
  _id: string
  name: string
  isDigital?: boolean
  hasProductOptions?: boolean
  productOptions?: BulkProduct['productOptions']
}): BulkProduct {
  return {
    id: product._id,
    name: product.name,
    isDigital: product.isDigital,
    hasProductOptions: product.hasProductOptions,
    productOptions: product.productOptions,
  }
}

export type BulkField =
  | 'price'
  | 'originalPrice'
  | 'stock'
  | 'category'
  | 'duplicate'
  | 'publish'
  | 'unpublish'
  | 'delete'
  | 'unlink'

export type BulkFieldFailure = {
  field: BulkField
  message: string
  skipped?: boolean
}

export type BulkItemResult = {
  id: string
  name: string
  success: boolean
  failedFields: BulkFieldFailure[]
  blockedOffers: ProductDeleteBlockedOffer[]
  uncertain?: boolean
}

export type BulkAction = 'edit' | 'duplicate' | 'publish' | 'unpublish' | 'delete' | 'unlink'

export type BulkBatchResult = {
  action: BulkAction
  successCount: number
  failureCount: number
  skippedCount: number
  items: BulkItemResult[]
  uncertain: boolean
}

export type BulkEditValues = {
  price?: number
  originalPrice?: number | null
  stock?: number
  categoryId?: string
  categoryMode?: 'add' | 'remove'
}

export type BulkUnlinkTarget = {
  key: string
  label: string
  productId: string
  match: Record<string, string>
}

export function hasOptionLevelInventory(product: BulkProduct): boolean {
  return product.hasProductOptions === true
}

function stockSkipReason(product: BulkProduct): string | null {
  if (product.isDigital) {
    return 'Stock cannot be updated for digital products'
  }
  if (hasOptionLevelInventory(product)) {
    return 'This product uses option-level inventory, so a product-level quantity cannot be applied'
  }
  if (
    product.hasProductOptions === undefined &&
    product.productOptions === undefined &&
    !product.isDigital
  ) {
    return 'Could not load product details to update stock'
  }
  return null
}

function buildSimpleStockPayload(
  product: BulkProduct,
  quantity: number,
  unpublished?: boolean,
): UpdateProductStockPayload {
  const stock = Math.max(0, Math.floor(quantity))
  const existingOptions = product.productOptions ?? []
  const updatedOptions =
    existingOptions.length > 0
      ? existingOptions.map((option, index) =>
          index === 0 ? { ...option, stock, inStock: stock > 0 } : option,
        )
      : [
          {
            slug: 'default',
            title: 'default',
            stock,
            inStock: stock > 0,
          },
        ]

  return {
    productId: product.id,
    productOptions: updatedOptions,
    inStock: stock > 0,
    ...(unpublished ? { unpublished: true } : {}),
  }
}

function summarizeBatch(action: BulkAction, items: BulkItemResult[]): BulkBatchResult {
  let successCount = 0
  let failureCount = 0
  let skippedCount = 0
  let uncertain = false

  for (const item of items) {
    if (item.uncertain) uncertain = true
    const skippedOnly =
      item.failedFields.length > 0 && item.failedFields.every((field) => field.skipped)
    if (skippedOnly) {
      skippedCount += 1
      continue
    }
    if (item.success && item.failedFields.length === 0 && item.blockedOffers.length === 0) {
      successCount += 1
      continue
    }
    failureCount += 1
  }

  return { action, successCount, failureCount, skippedCount, items, uncertain }
}

function emptyItem(product: Pick<BulkProduct, 'id' | 'name'>): BulkItemResult {
  return {
    id: product.id,
    name: product.name,
    success: true,
    failedFields: [],
    blockedOffers: [],
  }
}

function failedItem(
  product: Pick<BulkProduct, 'id' | 'name'>,
  field: BulkField,
  error: unknown,
  fallback: string,
): BulkItemResult {
  return {
    ...emptyItem(product),
    success: false,
    failedFields: [{ field, message: productsErrorMessage(error, fallback) }],
    uncertain: isUncertainError(error),
  }
}

function itemsFromSettled(
  identities: Array<Pick<BulkProduct, 'id' | 'name'>>,
  results: PromiseSettledResult<BulkItemResult>[],
  field: BulkField,
  fallback: string,
) {
  return results.map((result, index) =>
    result.status === 'fulfilled'
      ? result.value
      : failedItem(identities[index], field, result.reason, fallback),
  )
}

function isUncertainError(error: unknown): boolean {
  return error instanceof ApiError && error.isNetworkError
}

async function hydrateBulkProductsForStock(
  siteId: string,
  products: BulkProduct[],
  unpublished: boolean,
): Promise<BulkProduct[]> {
  const missing = products.filter(
    (product) =>
      product.hasProductOptions === undefined &&
      product.productOptions === undefined &&
      !product.isDigital,
  )
  if (missing.length === 0) return products

  const fetched = await runWithConcurrency(missing, BULK_CONCURRENCY, async (product) => {
    const detail = await fetchProduct(siteId, product.id, { unpublished })
    return {
      id: product.id,
      name: detail.name || product.name,
      isDigital: detail.isDigital,
      hasProductOptions: detail.hasProductOptions,
      productOptions: detail.productOptions,
    } satisfies BulkProduct
  })

  const byId = new Map<string, BulkProduct>()
  fetched.forEach((result, index) => {
    if (result.status === 'fulfilled') byId.set(missing[index].id, result.value)
  })

  return products.map((product) => byId.get(product.id) ?? product)
}

export async function runBulkEdit(options: {
  siteId: string
  products: BulkProduct[]
  values: BulkEditValues
  unpublished: boolean
  onProgress?: (completed: number, total: number) => void
}): Promise<BulkBatchResult> {
  const { siteId, values, unpublished, onProgress } = options
  const products =
    values.stock != null
      ? await hydrateBulkProductsForStock(siteId, options.products, unpublished)
      : options.products

  const results = await runWithConcurrency(
    products,
    BULK_CONCURRENCY,
    async (product) => {
      const item = emptyItem(product)

      if (values.price != null || values.originalPrice !== undefined) {
        try {
          await patchProduct(siteId, {
            productId: product.id,
            ...(values.price != null ? { price: values.price } : {}),
            ...(values.originalPrice !== undefined
              ? { originalPrice: values.originalPrice }
              : {}),
            ...(unpublished ? { unpublished: true } : {}),
          })
        } catch (error) {
          item.success = false
          if (values.price != null) {
            item.failedFields.push({
              field: 'price',
              message: productsErrorMessage(error, 'Could not update price'),
            })
          }
          if (values.originalPrice !== undefined) {
            item.failedFields.push({
              field: 'originalPrice',
              message: productsErrorMessage(error, 'Could not update compare-at price'),
            })
          }
          if (isUncertainError(error)) item.uncertain = true
        }
      }

      if (values.stock != null) {
        const skip = stockSkipReason(product)
        if (skip) {
          item.failedFields.push({ field: 'stock', message: skip, skipped: true })
        } else {
          try {
            await updateProductStock(
              siteId,
              buildSimpleStockPayload(product, values.stock, unpublished),
            )
          } catch (error) {
            item.success = false
            item.failedFields.push({
              field: 'stock',
              message: productsErrorMessage(error, 'Could not update stock'),
            })
            if (isUncertainError(error)) item.uncertain = true
          }
        }
      }

      return item
    },
    onProgress,
  )

  const items = itemsFromSettled(products, results, 'price', 'Could not update product')

  if (values.categoryId && values.categoryMode) {
    try {
      const ids = products.map((product) => product.id)
      await syncCategoryProducts(siteId, values.categoryId, {
        productIdsToAdd: values.categoryMode === 'add' ? ids : [],
        productIdsToRemove: values.categoryMode === 'remove' ? ids : [],
      })
    } catch (error) {
      const message = productsErrorMessage(error, 'Could not update category membership')
      for (const item of items) {
        item.success = false
        item.failedFields.push({ field: 'category', message })
      }
    }
  }

  return summarizeBatch('edit', items)
}

async function runProductAction(
  action: Extract<BulkField, 'duplicate' | 'publish'>,
  fallback: string,
  mutate: (product: BulkProduct) => Promise<unknown>,
  options: {
    products: BulkProduct[]
    onProgress?: (completed: number, total: number) => void
  },
): Promise<BulkBatchResult> {
  const results = await runWithConcurrency(
    options.products,
    BULK_CONCURRENCY,
    async (product) => {
      const item = emptyItem(product)
      try {
        await mutate(product)
      } catch (error) {
        item.success = false
        item.failedFields.push({
          field: action,
          message: productsErrorMessage(error, fallback),
        })
        item.uncertain = isUncertainError(error)
      }
      return item
    },
    options.onProgress,
  )

  return summarizeBatch(action, itemsFromSettled(options.products, results, action, fallback))
}

export const runBulkDuplicate = (options: {
  siteId: string
  products: BulkProduct[]
  onProgress?: (completed: number, total: number) => void
}) =>
  runProductAction(
    'duplicate',
    'Could not duplicate product',
    (product) => duplicateProduct(options.siteId, product.id, nextDuplicateProductName(product.name)),
    options,
  )

export const runBulkPublish = (options: {
  siteId: string
  products: BulkProduct[]
  onProgress?: (completed: number, total: number) => void
}) =>
  runProductAction(
    'publish',
    'Could not publish product',
    (product) => publishProduct(options.siteId, product.id),
    options,
  )

async function runBlockedMutation(
  action: 'unpublish' | 'delete',
  options: {
    siteId: string
    products: BulkProduct[]
    onProgress?: (completed: number, total: number) => void
  },
): Promise<BulkBatchResult> {
  const mutate =
    action === 'unpublish'
      ? (productId: string) => unpublishProduct(options.siteId, productId)
      : (productId: string) => deleteProduct(options.siteId, productId)
  const fallback = action === 'unpublish' ? 'Could not unpublish product' : 'Could not delete product'

  const results = await runWithConcurrency(
    options.products,
    BULK_CONCURRENCY,
    async (product) => {
      const item = emptyItem(product)
      try {
        const result = await mutate(product.id)
        if (!result.success && result.blockedByOffers) {
          item.success = false
          item.blockedOffers = result.offers
          item.failedFields.push({
            field: action,
            message:
              result.offers.length === 1
                ? `Blocked by offer “${result.offers[0]?.name ?? 'Offer'}”`
                : `Blocked by ${result.offers.length} offers`,
          })
        }
      } catch (error) {
        item.success = false
        item.failedFields.push({
          field: action,
          message: productsErrorMessage(error, fallback),
        })
        item.uncertain = isUncertainError(error)
      }
      return item
    },
    options.onProgress,
  )

  return summarizeBatch(action, itemsFromSettled(options.products, results, action, fallback))
}

export const runBulkUnpublish = (options: {
  siteId: string
  products: BulkProduct[]
  onProgress?: (completed: number, total: number) => void
}) => runBlockedMutation('unpublish', options)

export const runBulkDelete = (options: {
  siteId: string
  products: BulkProduct[]
  onProgress?: (completed: number, total: number) => void
}) => runBlockedMutation('delete', options)

export async function runBulkUnlink(options: {
  siteId: string
  hostProductId: string
  collectionId: string
  targets: BulkUnlinkTarget[]
  onProgress?: (completed: number, total: number) => void
}): Promise<BulkBatchResult> {
  const results = await runWithConcurrency(
    options.targets,
    BULK_CONCURRENCY,
    async (target) => {
      const item = emptyItem({ id: target.key, name: target.label })
      try {
        await updateLinkedMapping(options.siteId, options.hostProductId, {
          linkedOptionsCollectionId: options.collectionId,
          match: target.match,
          productId: null,
        })
      } catch (error) {
        item.success = false
        item.failedFields.push({
          field: 'unlink',
          message: productsErrorMessage(error, 'Could not unlink product'),
        })
        item.uncertain = isUncertainError(error)
      }
      return item
    },
    options.onProgress,
  )

  return summarizeBatch(
    'unlink',
    itemsFromSettled(
      options.targets.map((target) => ({ id: target.key, name: target.label })),
      results,
      'unlink',
      'Could not unlink product',
    ),
  )
}

export async function invalidateAfterProductBulk(
  queryClient: QueryClient,
  siteId: string,
  options?: { hostProductId?: string; category?: boolean },
) {
  const tasks: Array<Promise<unknown>> = [
    queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.products.unpublishedAll(siteId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) }),
  ]

  if (options?.category) {
    tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) }))
  }

  if (options?.hostProductId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: ['product-linked-options', siteId, options.hostProductId],
      }),
    )
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: queryKeys.products.detailAll(siteId, options.hostProductId),
      }),
    )
  }

  await Promise.all(tasks)
}
