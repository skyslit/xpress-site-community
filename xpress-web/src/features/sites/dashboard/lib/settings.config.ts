import type { LucideIcon } from 'lucide-react'
import {
  HeadphonesIcon,
  KeyRoundIcon,
  LayersIcon,
  LightbulbIcon,
  ScrollTextIcon,
  StoreIcon,
  Trash2Icon,
  UserIcon,
  UserXIcon,
} from 'lucide-react'

import calculatorOutlineIcon from '@/assets/icons/settings/calculator-outline.svg'
import carOutlineIcon from '@/assets/icons/settings/car-outline.svg'
import cardOutlineIcon from '@/assets/icons/settings/card-outline.svg'
import documentTextOutlineIcon from '@/assets/icons/settings/document-text-outline.svg'
import folderOutlineIcon from '@/assets/icons/settings/folder-outline.svg'
import peopleOutlineIcon from '@/assets/icons/settings/people-outline.svg'
import pricetagOutlineIcon from '@/assets/icons/settings/pricetag-outline.svg'
import type { SiteAccessRequirement } from '@/features/sites/lib/site-capabilities'

export type SettingsNavItem = {
  id: string
  label: string
  icon: string | LucideIcon
  access: SiteAccessRequirement
  description?: string
  destructive?: boolean
}

/** Store settings — Expo Ionicons at #407BFF */
export const STORE_SETTINGS_ITEMS: SettingsNavItem[] = [
  {
    id: 'payment-methods',
    label: 'Payment Methods',
    description: 'Manage payment options',
    icon: cardOutlineIcon,
    access: 'owner',
  },
  {
    id: 'discount-coupons',
    label: 'Discount Coupons',
    description: 'Create and manage promo codes',
    icon: pricetagOutlineIcon,
    access: 'offers',
  },
  {
    id: 'shipping-delivery',
    label: 'Shipping & Delivery',
    description: 'Manage delivery settings',
    icon: carOutlineIcon,
    access: 'settings',
  },
  {
    id: 'team',
    label: 'Users & Roles',
    description: 'Invite people and manage roles',
    icon: peopleOutlineIcon,
    access: 'owner',
  },
]

/** More settings — same Expo store icons where they match */
export const EXTENDED_SETTINGS_ITEMS: SettingsNavItem[] = [
  {
    id: 'returns-policies',
    label: 'Trade Settings',
    description: 'Refund, return and other policies',
    icon: documentTextOutlineIcon,
    access: 'settings',
  },
  {
    id: 'tax-gst',
    label: 'Tax & GST Settings',
    description: 'Configure tax rates',
    icon: calculatorOutlineIcon,
    access: 'settings',
  },
  {
    id: 'collections',
    label: 'Collections',
    description: 'Organize products into collections',
    icon: folderOutlineIcon,
    access: 'products',
  },
  {
    id: 'custom-templates',
    label: 'Custom Templates',
    description: 'View templates for this site',
    icon: LayersIcon,
    access: 'settings',
  },
  {
    id: 'api-keys',
    label: 'API Keys',
    description: 'Create keys for your apps and scripts',
    icon: KeyRoundIcon,
    access: 'owner',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    description: 'See who changed what, and when',
    icon: ScrollTextIcon,
    access: 'owner',
  },
]

export const HELP_SUPPORT_ITEMS: SettingsNavItem[] = [
  {
    id: 'tips-tutorials',
    label: 'Tips & Tutorials',
    description: 'Watch tutorials and learn how to use Xpress',
    icon: LightbulbIcon,
    access: 'any',
  },
  {
    id: 'my-profile',
    label: 'My Profile',
    description: 'View and manage your profile',
    icon: UserIcon,
    access: 'any',
  },
  {
    id: 'contact-support',
    label: 'Contact Support',
    description: 'Get help and contact support',
    icon: HeadphonesIcon,
    access: 'any',
  },
]

export const ACCOUNT_ITEMS: SettingsNavItem[] = [
  {
    id: 'store-maintenance',
    label: 'Store Maintenance',
    description: 'Show a maintenance page to customers',
    icon: StoreIcon,
    access: 'settings',
  },
  {
    id: 'delete-site',
    label: 'Delete Site',
    description: 'Delete this site from your account',
    icon: Trash2Icon,
    destructive: true,
    access: 'owner',
  },
  {
    id: 'account-deletion',
    label: 'Account Deletion',
    description: 'Request account deletion',
    icon: UserXIcon,
    destructive: true,
    access: 'owner',
  },
]
