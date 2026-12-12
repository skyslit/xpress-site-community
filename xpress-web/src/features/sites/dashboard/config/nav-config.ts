import { createElement, type ComponentType } from 'react'
import { SettingsIcon } from 'lucide-react'
import storeIcon from '@/assets/icons/nav/store-icon.png'
import storeSelectedIcon from '@/assets/icons/nav/store-selected-icon.png'
import socialIcon from '@/assets/icons/nav/social-icon.png'
import socialSelectedIcon from '@/assets/icons/nav/social-selected-con.png'
import ordersIcon from '@/assets/icons/nav/orders-icon.png'
import ordersSelectedIcon from '@/assets/icons/nav/orders-selected-icon.png'
import productsIcon from '@/assets/icons/nav/products-icon.png'
import productsSelectedIcon from '@/assets/icons/nav/products-selected-icon.png'
import offersIcon from '@/assets/icons/nav/offers-icon.png'
import offersSelectedIcon from '@/assets/icons/nav/offers-selected-icon.png'
import designIcon from '@/assets/icons/nav/design-icon.png'
import designSelectedIcon from '@/assets/icons/nav/design-selected-icon.png'

export type DashboardSection =
  | 'dashboard'
  | 'orders'
  | 'abandoned-carts'
  | 'products'
  | 'categories'
  | 'social'
  | 'offers'
  | 'design'
  | 'settings'

export type NavChildItem = {
  id: DashboardSection
  label: string
  /** URL segment under `/{slug}`. */
  segment: string
}

export type NavIconProps = { className?: string; active?: boolean }

export type NavItem = {
  id: DashboardSection
  label: string
  icon: ComponentType<NavIconProps>
  /** URL segment under `/{slug}`. Null for the store home route. */
  segment: string | null
  children?: NavChildItem[]
}

/** Same idle/selected PNGs as the mobile tab bar. */
const navIcon = (idle: string, selected?: string) =>
  function NavImageIcon({ className, active = false }: NavIconProps) {
    return createElement('img', {
      src: active && selected ? selected : idle,
      alt: '',
      className,
      'aria-hidden': true,
    })
  }

export const STORE_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'My Store', icon: navIcon(storeIcon, storeSelectedIcon), segment: null },
  { id: 'social', label: 'Social', icon: navIcon(socialIcon, socialSelectedIcon), segment: 'social' },
  {
    id: 'orders',
    label: 'Orders',
    icon: navIcon(ordersIcon, ordersSelectedIcon),
    segment: 'orders',
    children: [
      { id: 'orders', label: 'All Orders', segment: 'orders' },
      { id: 'abandoned-carts', label: 'Abandoned Carts', segment: 'abandoned-carts' },
    ],
  },
  {
    id: 'products',
    label: 'Products',
    icon: navIcon(productsIcon, productsSelectedIcon),
    segment: 'products',
    children: [
      { id: 'products', label: 'All Products', segment: 'products' },
      { id: 'categories', label: 'Categories', segment: 'categories' },
    ],
  },
  { id: 'offers', label: 'Offers', icon: navIcon(offersIcon, offersSelectedIcon), segment: 'offers' },
  { id: 'design', label: 'Design', icon: navIcon(designIcon, designSelectedIcon), segment: 'design' },
  // Mobile uses outline/filled Ionicons for Settings (no idle/selected PNG pair).
  { id: 'settings', label: 'Settings', icon: SettingsIcon, segment: 'settings' },
]

/** Resolves a dashboard section to its URL segment, including nested nav items. */
export const storeNavSegment = (section: DashboardSection): string | null => {
  for (const item of STORE_NAV_ITEMS) {
    if (item.id === section) return item.segment
    const child = item.children?.find((entry) => entry.id === section)
    if (child) return child.segment
  }
  return null
}
