import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const ProductsListingHeaderContext = createContext<HTMLDivElement | null>(null)

export const ProductsListingHeaderProvider = ProductsListingHeaderContext.Provider

export const useProductsListingCommandBar = (bar: ReactNode) => {
  const slot = useContext(ProductsListingHeaderContext)
  if (!slot) return null
  return createPortal(bar, slot)
}
