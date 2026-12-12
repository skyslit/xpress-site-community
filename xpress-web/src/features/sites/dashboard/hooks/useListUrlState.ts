import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDebouncedValue } from './useDebouncedValue'

function parsePage(value: string | null): number {
  if (!value) return 1
  const n = Number.parseInt(value, 10)
  return n >= 1 ? n : 1
}

export type UseListUrlStateOptions<TFilter extends string> = {
  parseFilter: (raw: string | null) => TFilter
  isDefaultFilter: (filter: TFilter) => boolean
}

function useListParams() {
  const [searchParams, setSearchParams] = useSearchParams()

  const patchParams = useCallback((apply: (next: URLSearchParams) => void) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        apply(next)
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  return { searchParams, patchParams }
}

/** URL-driven list query: `filter`, `q`, `page`. Does not own the search draft. */
export function useListUrlQuery<TFilter extends string>({
  parseFilter,
  isDefaultFilter,
}: UseListUrlStateOptions<TFilter>) {
  const { searchParams, patchParams } = useListParams()

  const filter = parseFilter(searchParams.get('filter'))
  const search = searchParams.get('q')?.trim() ?? ''
  const page = parsePage(searchParams.get('page'))

  const setFilter = (nextFilter: TFilter) => {
    patchParams((next) => {
      if (isDefaultFilter(nextFilter)) next.delete('filter')
      else next.set('filter', nextFilter)
      next.delete('page')
    })
  }

  const setPage = (nextPage: number) => {
    patchParams((next) => {
      if (nextPage <= 1) next.delete('page')
      else next.set('page', String(nextPage))
    })
  }

  return { filter, search, page, setFilter, setPage, patchParams }
}

/** List URL state plus a debounced search draft. Use in the screen that owns the search field. */
export function useListUrlState<TFilter extends string>(options: UseListUrlStateOptions<TFilter>) {
  const { filter, search, page, setFilter, setPage, patchParams } = useListUrlQuery(options)
  const [draftSearch, setDraftSearch] = useState(search)
  const debouncedDraft = useDebouncedValue(draftSearch.trim(), 400)

  useEffect(() => {
    setDraftSearch(search)
  }, [search])

  useEffect(() => {
    if (draftSearch.trim() !== debouncedDraft) return
    if (debouncedDraft === search) return
    patchParams((next) => {
      if (debouncedDraft) next.set('q', debouncedDraft)
      else next.delete('q')
      next.delete('page')
    })
  }, [debouncedDraft, draftSearch, search, patchParams])

  const clearSearch = () => {
    setDraftSearch('')
    patchParams((next) => {
      next.delete('q')
      next.delete('page')
    })
  }

  return {
    filter,
    search,
    page,
    draftSearch,
    setDraftSearch,
    setFilter,
    setPage,
    clearSearch,
  }
}
