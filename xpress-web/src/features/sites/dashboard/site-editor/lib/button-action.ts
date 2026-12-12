import type { ButtonAction, ButtonLinkType } from './types'

export const BUTTON_LINK_TYPE_OPTIONS: ButtonLinkType[] = [
  'no-link',
  'product',
  'category',
  'page',
  'external',
]

/** Types used by navbar/footer link editing (no "no-link"). */
export const NAV_LINK_ACTION_TYPE_OPTIONS: ButtonLinkType[] = [
  'page',
  'product',
  'category',
  'collection',
  'external',
]

export const BUTTON_LINK_TYPE_LABELS: Record<ButtonLinkType, string> = {
  'no-link': 'No Link',
  product: 'Product',
  category: 'Category',
  page: 'Page',
  collection: 'Collection',
  external: 'External Link',
}

/** Normalize stored/null action into the editor shape. Always returns a concrete action. */
export function normalizeButtonAction(action: unknown): NonNullable<ButtonAction> {
  if (!action || typeof action !== 'object') return { type: 'no-link' }
  const a = action as Record<string, unknown>
  const type = String(a.type ?? 'no-link')

  if (type === 'no-link') return { type: 'no-link' }

  if (type === 'product') {
    return {
      type: 'product',
      productId: typeof a.productId === 'string' ? a.productId : '',
      productName: typeof a.productName === 'string' ? a.productName : '',
      ...(typeof a.openInNewTab === 'boolean' ? { openInNewTab: a.openInNewTab } : {}),
    }
  }
  if (type === 'category') {
    return {
      type: 'category',
      categoryId: typeof a.categoryId === 'string' ? a.categoryId : '',
      categoryTitle: typeof a.categoryTitle === 'string' ? a.categoryTitle : '',
      ...(typeof a.openInNewTab === 'boolean' ? { openInNewTab: a.openInNewTab } : {}),
    }
  }
  if (type === 'page') {
    return {
      type: 'page',
      pageId: typeof a.pageId === 'string' ? a.pageId : '',
      pageName: typeof a.pageName === 'string' ? a.pageName : '',
      ...(typeof a.openInNewTab === 'boolean' ? { openInNewTab: a.openInNewTab } : {}),
    }
  }
  if (type === 'collection') {
    return {
      type: 'collection',
      collectionId: typeof a.collectionId === 'string' ? a.collectionId : '',
      collectionTitle: typeof a.collectionTitle === 'string' ? a.collectionTitle : '',
      ...(typeof a.openInNewTab === 'boolean' ? { openInNewTab: a.openInNewTab } : {}),
    }
  }
  if (type === 'external') {
    return {
      type: 'external',
      linkUrl: typeof a.linkUrl === 'string' ? a.linkUrl : '',
      ...(typeof a.openInNewTab === 'boolean' ? { openInNewTab: a.openInNewTab } : {}),
    }
  }
  return { type: 'no-link' }
}

export function actionToLinkType(action: unknown): ButtonLinkType {
  const type = normalizeButtonAction(action).type
  if (
    type === 'product' ||
    type === 'category' ||
    type === 'page' ||
    type === 'collection' ||
    type === 'external'
  ) {
    return type
  }
  return 'no-link'
}

export function getButtonLinkLabel(action: unknown): string {
  const typed = normalizeButtonAction(action)
  if (typed.type === 'no-link') return 'No Link'
  if (typed.type === 'product') {
    return typed.productName ? `Product: ${typed.productName}` : 'Product'
  }
  if (typed.type === 'category') {
    return typed.categoryTitle ? `Category: ${typed.categoryTitle}` : 'Category'
  }
  if (typed.type === 'page') {
    return typed.pageName ? `Page: ${typed.pageName}` : 'Page'
  }
  if (typed.type === 'collection') {
    return typed.collectionTitle ? `Collection: ${typed.collectionTitle}` : 'Collection'
  }
  if (typed.type === 'external') return 'External Link'
  return 'No Link'
}
