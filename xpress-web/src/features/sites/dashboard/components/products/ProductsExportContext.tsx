import { createContext, useContext, type ReactNode } from 'react'
import {
  useProductExport,
} from '../../hooks/useProductExport'
import type { ProductExportSource } from '@/features/sites/api/product-export.api'

type ProductsExportContextValue = ReturnType<typeof useProductExport>

const ProductsExportContext = createContext<ProductsExportContextValue | null>(null)

export function ProductsExportProvider({
  siteId,
  source,
  children,
}: {
  siteId: string
  source: ProductExportSource
  children: ReactNode
}) {
  const value = useProductExport(siteId, source)
  return (
    <ProductsExportContext.Provider value={value}>{children}</ProductsExportContext.Provider>
  )
}

export function useProductsExportContext() {
  const value = useContext(ProductsExportContext)
  if (!value) {
    throw new Error('useProductsExportContext must be used within ProductsExportProvider')
  }
  return value
}

/** Optional for surfaces outside the products list (e.g. combinations). */
export function useOptionalProductsExport() {
  return useContext(ProductsExportContext)
}
