import type { LucideIcon } from 'lucide-react'
import type { DesignSubpath } from '@/app/router/paths'
import {
  BoxIcon,
  HomeIcon,
  MapPinIcon,
  MegaphoneIcon,
  PaletteIcon,
  SearchIcon,
  Share2Icon,
  ShoppingCartIcon,
} from 'lucide-react'

export type DesignNavId = Exclude<DesignSubpath, ''>

export type DesignNavItem = {
  id: DesignNavId
  label: string
  description: string
  icon: LucideIcon
}

/** Hub nav rows under “Choose what to display on site”. */
export const DESIGN_NAV_ITEMS: DesignNavItem[] = [
  {
    id: 'basic-info',
    label: 'Basic Info',
    description: 'Change logo, business name and other info.',
    icon: HomeIcon,
  },
  {
    id: 'announcements',
    label: 'Announcements',
    description: 'WhatsApp, announcement text and social links.',
    icon: MegaphoneIcon,
  },
  {
    id: 'favicon-seo',
    label: 'Favicon & SEO',
    description: 'Update favicon and meta settings.',
    icon: SearchIcon,
  },
  {
    id: 'branding',
    label: 'Branding',
    description: 'Configure primary colour for your site.',
    icon: PaletteIcon,
  },
  {
    id: 'product-settings',
    label: 'Product Page',
    description: 'Configure global product settings for your store',
    icon: BoxIcon,
  },
  {
    id: 'checkout-settings',
    label: 'Checkout Page',
    description: 'Customize your checkout page',
    icon: ShoppingCartIcon,
  },
  {
    id: 'address-contact',
    label: 'Address & Contact Info',
    description: 'Select what address you want to show on site.',
    icon: MapPinIcon,
  },
  {
    id: 'social-links',
    label: 'Social Links',
    description: 'Choose what social links to show on site.',
    icon: Share2Icon,
  },
]
