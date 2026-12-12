import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchCategories, fetchCategoryProducts } from '@/features/sites/api/categories.api'
import { fetchInAppSaleProducts } from '@/features/sites/api/in-app-sale-catalog.api'
import { queryKeys } from '@/lib/query/keys'
import type { InAppSaleProduct } from '@/features/sites/lib/in-app-sale/in-app-sale-product'
import { UNCATEGORISED_CATEGORY_ID } from '../lib/in-app-sale/product-stock'

const CATALOG_STALE_TIME_MS = 5 * 60 * 1000
const CATEGORIES_PAGE_LIMIT = 100

async function fetchAllCategories(siteId: string) {
  const allCategories: Awaited<ReturnType<typeof fetchCategories>>['categories'] = []
  let page = 1
  let hasNextPage = true
  while (hasNextPage) {
    const response = await fetchCategories(siteId, { page, search: '', limit: CATEGORIES_PAGE_LIMIT })
    allCategories.push(...response.categories)
    hasNextPage = response.pagination.hasNextPage
    page++
  }
  return allCategories
}

async function loadCatalog(siteId: string) {
  const [products, categories] = await Promise.all([
    fetchInAppSaleProducts(siteId),
    fetchAllCategories(siteId),
  ])

  const productMap = new Map(products.map((product) => [product._id, product]))
  const productsByCategory: Record<string, InAppSaleProduct[]> = {}

  const categoryResults = await Promise.all(
    categories.map(async (category) => {
      const allEntries: { _id: string }[] = []
      let page = 1
      let hasNextPage = true
      while (hasNextPage) {
        const response = await fetchCategoryProducts(siteId, category._id, { page, limit: CATEGORIES_PAGE_LIMIT })
        allEntries.push(...response.products)
        hasNextPage = response.pagination.hasNextPage
        page++
      }
      const categoryProducts = allEntries
        .map((entry) => productMap.get(entry._id))
        .filter((product): product is InAppSaleProduct => Boolean(product))
      return { categoryId: category._id, products: categoryProducts }
    }),
  )

  categoryResults.forEach(({ categoryId, products: categoryProducts }) => {
    productsByCategory[categoryId] = categoryProducts
  })

  const productIdsInCategories = new Set(
    Object.values(productsByCategory).flatMap((list) => list.map((p) => p._id)),
  )
  productsByCategory[UNCATEGORISED_CATEGORY_ID] = products.filter(
    (product) => !productIdsInCategories.has(product._id),
  )

  return { products, categories, productsByCategory }
}

export function useInAppSaleCatalog(siteId: string | undefined) {
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())

  const catalogQuery = useQuery({
    queryKey: queryKeys.inAppSaleProducts.all(siteId ?? ''),
    queryFn: () => loadCatalog(siteId!),
    enabled: Boolean(siteId),
    staleTime: CATALOG_STALE_TIME_MS,
  })

  const products = catalogQuery.data?.products ?? []
  const categories = catalogQuery.data?.categories ?? []
  const productsByCategory = catalogQuery.data?.productsByCategory ?? {}

  useEffect(() => {
    if (categories.length > 0) {
      setExpandedCategories(
        new Set([...categories.map((c) => c._id), UNCATEGORISED_CATEGORY_ID]),
      )
    }
  }, [categories])

  const findProduct = useCallback(
    (productId: string) => products.find((product) => product._id === productId),
    [products],
  )

  const toggleCategory = useCallback((categoryId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(categoryId)) next.delete(categoryId)
      else next.add(categoryId)
      return next
    })
  }, [])

  const filterProducts = useCallback(
    (list: InAppSaleProduct[]) => {
      const q = searchQuery.trim().toLowerCase()
      if (!q) return list
      return list.filter(
        (product) =>
          product.name.toLowerCase().includes(q) ||
          product.productCode?.toLowerCase().includes(q),
      )
    },
    [searchQuery],
  )

  const getFilteredProductsForCategory = useCallback(
    (categoryId: string) => filterProducts(productsByCategory[categoryId] ?? []),
    [filterProducts, productsByCategory],
  )

  return {
    products,
    categories,
    expandedCategories,
    toggleCategory,
    searchQuery,
    setSearchQuery,
    findProduct,
    getFilteredProductsForCategory,
    isLoading: catalogQuery.isPending,
    isError: catalogQuery.isError,
    error: catalogQuery.error,
    refetch: catalogQuery.refetch,
  }
}
