import type { ProductEditFormState } from './product-edit-form'

const DRAFT_KEY = (productId: string) => `product-edit-draft-${productId}`

export function productDraftStorage(productId: string) {
  const saveDraft = (state: ProductEditFormState) => {
    try {
      sessionStorage.setItem(DRAFT_KEY(productId), JSON.stringify(state))
    } catch {
      // Swallow QuotaExceededError — draft is best-effort
    }
  }

  const loadDraft = (): ProductEditFormState | null => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY(productId))
      return raw ? (JSON.parse(raw) as ProductEditFormState) : null
    } catch {
      // Swallow JSON parse errors from corrupted data
      return null
    }
  }

  const clearDraft = () => sessionStorage.removeItem(DRAFT_KEY(productId))

  return { saveDraft, loadDraft, clearDraft }
}
