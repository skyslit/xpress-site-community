import { isStockFilter, type StockFilter } from '@/features/sites/lib/products'
import { useListUrlQuery, useListUrlState } from './useListUrlState'

const productsListOptions = {
  parseFilter: (raw: string | null): StockFilter =>
    raw !== null && isStockFilter(raw) ? raw : 'all',
  isDefaultFilter: (value: StockFilter) => value === 'all',
}

/** Search-box state: `q` draft plus stock `filter` / `page`. */
export function useProductsListUrlState() {
  const { filter, setFilter, ...rest } = useListUrlState<StockFilter>(productsListOptions)

  return {
    ...rest,
    stockFilter: filter,
    setStockFilter: setFilter,
  }
}

/** List query only — read `q` / `filter` / `page` without writing the search draft. */
export function useProductsListQuery() {
  const { filter, search, page, setFilter, setPage } = useListUrlQuery<StockFilter>(productsListOptions)

  return {
    search,
    page,
    stockFilter: filter,
    setStockFilter: setFilter,
    setPage,
  }
}
