import type { BusinessCategory } from '../api/sites.schemas'

import antiqueLightIcon from '@/assets/icons/business-categories/antique-light.svg'
import cartIcon from '@/assets/icons/business-categories/cart.svg'
import diamondIcon from '@/assets/icons/business-categories/diamond.svg'
import dressIcon from '@/assets/icons/business-categories/dress.svg'
import dumbbellIcon from '@/assets/icons/business-categories/dumbbell.svg'
import perfumeIcon from '@/assets/icons/business-categories/perfume.svg'
import skinPaintIcon from '@/assets/icons/business-categories/skin-paint.svg'
import sofaIcon from '@/assets/icons/business-categories/sofa.svg'
import tshirtIcon from '@/assets/icons/business-categories/tshirt.svg'

export type BusinessCategoryOption = {
  id: BusinessCategory
  name: string
  icon: string
  iconClassName: string
}

export const BUSINESS_CATEGORY_OPTIONS: BusinessCategoryOption[] = [
  {
    id: 'clothing-footwear',
    name: 'Clothing / Footwear',
    icon: tshirtIcon,
    iconClassName: 'bg-[#F7F8D1]',
  },
  {
    id: 'womens-boutique',
    name: "Women's Boutique",
    icon: dressIcon,
    iconClassName: 'bg-[#FFEBEF]',
  },
  {
    id: 'jewellery',
    name: 'Jewellery / ornaments',
    icon: diamondIcon,
    iconClassName: 'bg-[#F8F7D4]',
  },
  {
    id: 'skincare',
    name: 'Cosmetics / Skincare',
    icon: skinPaintIcon,
    iconClassName: 'bg-[#F7E4CB]',
  },
  {
    id: 'home-decor',
    name: 'Home Decor Accessories',
    icon: antiqueLightIcon,
    iconClassName: 'bg-[#D1F8D4]',
  },
  {
    id: 'furniture',
    name: 'Furniture & Equipment',
    icon: sofaIcon,
    iconClassName: 'bg-[#FAF4D5]',
  },
  {
    id: 'perfume',
    name: 'Perfume / Fragrances',
    icon: perfumeIcon,
    iconClassName: 'bg-[#F7D1F8]',
  },
  {
    id: 'fitness',
    name: 'Sportswear & equipments',
    icon: dumbbellIcon,
    iconClassName: 'bg-[#FAF4D5]',
  },
  {
    id: 'other',
    name: 'Other',
    icon: cartIcon,
    iconClassName: 'bg-[#EFEFEF]',
  },
]
