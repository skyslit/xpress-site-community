type PrebuiltPage = {
  id: string
  title: string
  slug: string
  url: string
}

export const PREBUILT_PAGES: PrebuiltPage[] = [
  { id: 'prebuilt:products', title: 'All Products', slug: 'products', url: '/products' },
  { id: 'prebuilt:cart', title: 'Cart', slug: 'cart', url: '/cart' },
  { id: 'prebuilt:checkout', title: 'Checkout', slug: 'checkout', url: '/checkout' },
  {
    id: 'prebuilt:privacy-policy',
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    url: '/a/privacy-policy',
  },
  {
    id: 'prebuilt:terms-and-conditions',
    title: 'Terms & Conditions',
    slug: 'terms-and-conditions',
    url: '/terms-and-conditions',
  },
  {
    id: 'prebuilt:refund-policy',
    title: 'Refund Policy',
    slug: 'refund-policy',
    url: '/refund-policy',
  },
  {
    id: 'prebuilt:shipping-policy',
    title: 'Shipping Policy',
    slug: 'shipping-policy',
    url: '/shipping-policy',
  },
]
