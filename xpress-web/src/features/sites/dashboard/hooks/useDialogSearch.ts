import { useEffect, useState } from 'react'
import { useDebouncedValue } from './useDebouncedValue'

/** Local search input + debounced term for dialogs; clears when `open` becomes false. */
export const useDialogSearch = (open: boolean, delayMs = 300) => {
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(open ? searchQuery.trim() : '', delayMs)

  useEffect(() => {
    if (!open) setSearchQuery('')
  }, [open])

  return { searchQuery, setSearchQuery, debouncedSearch }
}
