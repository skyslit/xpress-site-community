import type { LucideIcon } from 'lucide-react'
import type { ButtonBorderOption, ButtonShapeOption } from './button-style-template'
import type { TextStyleValues } from './text-style'

export type PageType = 'home' | 'custom' | 'product' | 'category' | 'link'

export type EditorPage = {
  id: string
  name: string
  pageType: PageType
  slug?: string
  metaTitle?: string
  metaDescription?: string
  mappedCategoryId?: string
  mappedProductId?: string
  linkUrl?: string
  hasUnpublishedChanges?: boolean
}

export type EditorBlock = {
  id: string
  type: string
  data: Record<string, unknown>
}

export type BlockMeta = {
  title: string
  description: string
  icon: LucideIcon
}

export type ButtonLinkType =
  | 'no-link'
  | 'product'
  | 'category'
  | 'page'
  | 'collection'
  | 'external'

export type ButtonAction = {
  type?: ButtonLinkType
  productId?: string
  categoryId?: string
  pageId?: string
  collectionId?: string
  linkUrl?: string
  openInNewTab?: boolean
  productName?: string
  categoryTitle?: string
  pageName?: string
  collectionTitle?: string
} | null

export type ButtonStyleInitials = {
  shape: ButtonShapeOption
  fontColor: string
  border: ButtonBorderOption
  borderColor: string
}

export type ButtonLinkTargetType = Extract<
  ButtonLinkType,
  'product' | 'category' | 'page' | 'collection'
>

export type EditorPanel =
  | { kind: 'navbar-footer'; initialTab: 'navbar' | 'footer' }
  | { kind: 'block-settings'; blockId: string; contextLabel?: string }
  | { kind: 'reorder-blocks' }
  | { kind: 'page-settings' }
  | { kind: 'page-meta-title' }
  | { kind: 'page-meta-description' }
  | { kind: 'manage-slides'; blockId: string; contextLabel?: string }
  | { kind: 'slide-settings'; blockId: string; slideIndex: number; contextLabel?: string }
  | { kind: 'manage-testimonials'; blockId: string; contextLabel?: string }
  | { kind: 'manage-logos'; blockId: string; contextLabel?: string }
  | { kind: 'manage-faqs'; blockId: string; contextLabel?: string }
  | { kind: 'manage-scrolling-text'; blockId: string; contextLabel?: string }
  | { kind: 'countdown-expiry'; blockId: string; contextLabel?: string }
  | {
      kind: 'category-selector'
      blockId: string
      contextLabel?: string
      customFieldKey?: string
      max?: number
    }
  | {
      kind: 'product-selector'
      blockId: string
      contextLabel?: string
      customFieldKey?: string
      max?: number
    }
  | {
      kind: 'custom-fields'
      blockId: string
      contextLabel?: string
      under?: string
      itemIndex?: number
      templateSlug?: string
      blockKey?: string
      manageItems?: boolean
    }
  | {
      kind: 'custom-date'
      blockId: string
      fieldKey: string
      label: string
      contextLabel?: string
    }
  | {
      kind: 'custom-collection'
      blockId: string
      fieldKey: string
      label: string
      collection: 'products' | 'categories'
      max: number
      contextLabel?: string
    }
  | {
      kind: 'text-edit'
      blockId: string
      field: string
      label: string
      value: string
      style?: TextStyleValues
      listKey?: string
      itemIndex?: number
      contextLabel?: string
      customFieldKey?: string
    }
  | {
      kind: 'button-edit'
      blockId: string
      fieldPrefix?: string
      itemIndex?: number
      buttonText: string
      buttonAction: ButtonAction
      buttonStyle?: ButtonStyleInitials
      contextLabel?: string
      customFieldKey?: string
    }
  | {
      kind: 'button-link-target'
      targetType: ButtonLinkTargetType
      selectedId?: string
      contextLabel?: string
    }
