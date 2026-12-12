import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'

export function selectionToggleProps(
  disabled: boolean,
  onToggle: (shiftKey: boolean) => void,
) {
  return {
    onClick: (event: MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (disabled) return
      onToggle(event.shiftKey)
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      if (disabled) return
      onToggle(false)
    },
  }
}

const EMPTY_IDS = new Set<string>()

type UsePageSelectionOptions<T> = {
  itemIds: string[]
  resetKey: string
  recordsById?: Map<string, T>
  /** Soft cap across pages. Extra ids are not added; `onMaxSelectionReached` fires once per blocked add. */
  maxSelection?: number
  onMaxSelectionReached?: () => void
}

type SelectionState<T> = {
  resetKey: string
  ids: Set<string>
  records: Map<string, T>
  lastId: string | null
}

function cloneActiveSelection<T>(prev: SelectionState<T>, resetKey: string) {
  const active = prev.resetKey === resetKey
  return {
    ids: new Set(active ? prev.ids : []),
    records: new Map(active ? prev.records : []),
    lastId: active ? prev.lastId : null,
  }
}

export function usePageSelection<T = unknown>({
  itemIds,
  resetKey,
  recordsById,
  maxSelection,
  onMaxSelectionReached,
}: UsePageSelectionOptions<T>) {
  const [state, setState] = useState<SelectionState<T>>(() => ({
    resetKey,
    ids: new Set(),
    records: new Map(),
    lastId: null,
  }))

  if (state.resetKey !== resetKey) {
    setState({
      resetKey,
      ids: new Set(),
      records: new Map(),
      lastId: null,
    })
  }

  const selectedIds = state.resetKey === resetKey ? state.ids : EMPTY_IDS
  const storedRecords = state.resetKey === resetKey ? state.records : null
  const maxHitRef = useRef(false)

  const select = (id: string, modifiers: { shiftKey?: boolean; metaKey?: boolean } = {}) => {
    maxHitRef.current = false

    setState((prev) => {
      const addTo = (ids: Set<string>, records: Map<string, T>, addId: string) => {
        if (ids.has(addId)) return
        if (maxSelection != null && ids.size >= maxSelection) {
          maxHitRef.current = true
          return
        }
        ids.add(addId)
        const record = recordsById?.get(addId)
        if (record !== undefined) records.set(addId, record)
      }

      const lastIndex = prev.lastId && prev.resetKey === resetKey ? itemIds.indexOf(prev.lastId) : -1
      const currentIndex = itemIds.indexOf(id)

      if (modifiers.shiftKey && lastIndex !== -1 && currentIndex !== -1) {
        const { ids, records, lastId } = cloneActiveSelection(prev, resetKey)
        const start = Math.min(lastIndex, currentIndex)
        const end = Math.max(lastIndex, currentIndex)
        for (const rangeId of itemIds.slice(start, end + 1)) addTo(ids, records, rangeId)
        return { resetKey, ids, records, lastId }
      }

      if (modifiers.metaKey) {
        const { ids, records } = cloneActiveSelection(prev, resetKey)
        if (ids.has(id)) {
          ids.delete(id)
          records.delete(id)
        } else {
          addTo(ids, records, id)
        }
        return { resetKey, ids, records, lastId: id }
      }

      const ids = new Set<string>()
      const records = new Map<string, T>()
      addTo(ids, records, id)
      return { resetKey, ids, records, lastId: id }
    })

    if (maxHitRef.current) onMaxSelectionReached?.()
  }

  const toggle = (id: string, shiftKey = false) => select(id, { shiftKey, metaKey: true })

  const setAllOnPage = (checked: boolean) => {
    maxHitRef.current = false

    setState((prev) => {
      const { ids, records } = cloneActiveSelection(prev, resetKey)
      for (const id of itemIds) {
        if (checked) {
          if (ids.has(id)) continue
          if (maxSelection != null && ids.size >= maxSelection) {
            maxHitRef.current = true
            break
          }
          ids.add(id)
          const record = recordsById?.get(id)
          if (record !== undefined) records.set(id, record)
        } else {
          ids.delete(id)
          records.delete(id)
        }
      }
      return { resetKey, ids, records, lastId: null }
    })

    if (maxHitRef.current) onMaxSelectionReached?.()
  }

  const clearSelection = () => {
    setState({
      resetKey,
      ids: new Set(),
      records: new Map(),
      lastId: null,
    })
  }

  const retainIds = (idsToKeep: Iterable<string>) => {
    const keep = new Set(idsToKeep)
    setState((prev) => {
      const { ids: sourceIds, records: sourceRecords } = cloneActiveSelection(prev, resetKey)
      const ids = new Set<string>()
      const records = new Map<string, T>()
      for (const id of sourceIds) {
        if (!keep.has(id)) continue
        ids.add(id)
        const record = sourceRecords.get(id)
        if (record !== undefined) records.set(id, record)
      }
      return { resetKey, ids, records, lastId: null }
    })
  }

  const pageSelectedCount = itemIds.filter((id) => selectedIds.has(id)).length
  const allSelected = itemIds.length > 0 && pageSelectedCount === itemIds.length
  const someSelected = pageSelectedCount > 0 && !allSelected
  const headerChecked: boolean | 'indeterminate' = allSelected
    ? true
    : someSelected
      ? 'indeterminate'
      : false

  const selectedItems = useMemo(() => {
    const items: T[] = []
    for (const id of selectedIds) {
      const live = recordsById?.get(id)
      const cached = storedRecords?.get(id)
      if (live !== undefined) items.push(live)
      else if (cached !== undefined) items.push(cached)
    }
    return items
  }, [recordsById, selectedIds, storedRecords])

  return {
    selectedIds,
    selectedItems,
    pageSelectedCount,
    headerChecked,
    select,
    toggle,
    setAllOnPage,
    clearSelection,
    retainIds,
  }
}
