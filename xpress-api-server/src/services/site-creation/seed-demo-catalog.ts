import { readFileSync } from 'fs'
import { join } from 'path'
import moment from 'moment'
import { kebabCase } from 'case-anything'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getCountryByCode, scaleSeedMoney } from './countries'
import { resolveDefaultImageId, resolveDefaultImageIds } from './get-default-image'

export type DemoCatalogResult = {
  productIds: string[]
  heroCarouselImageIds: (string | null)[]
  heroSlide1: { headline: string; description: string }
  heroCarouselCommonSlides: any[]
  fullWidthSpotlightImageId: string | null
  sideBySideSpotlightImageIds: (string | null)[]
  gridCollageImageIds: (string | null)[]
  splitSpotlightImageId: string | null
  categories: Array<{ id: string; title: string }>
  products: Array<{ id: string; name: string }>
  categoryFooterLinks: Array<{
    id: string
    label: string
    type: string
    openInNewTab: boolean
    targetName: string
    categoryId: string
  }>
}

const DEMO_REVIEW_TEMPLATES = [
  {
    fullName: 'Ananya Sharma',
    email: 'ananya.sharma@example.com',
    rating: 5,
    title: 'Absolutely loved it',
    review: 'Great quality and exactly as described. Would definitely buy again.',
  },
  {
    fullName: 'Rahul Mehta',
    email: 'rahul.mehta@example.com',
    rating: 4,
    title: 'Worth the price',
    review: 'Good product overall. Packaging was neat and delivery was smooth.',
  },
  {
    fullName: 'Priya Nair',
    email: 'priya.nair@example.com',
    rating: 5,
    title: 'Highly recommend',
    review: 'Exceeded my expectations. Looks premium and feels durable.',
  },
  {
    fullName: 'Arjun Patel',
    email: 'arjun.patel@example.com',
    rating: 4,
    title: 'Very satisfied',
    review: 'Solid purchase. A few small improvements possible, but still happy with it.',
  },
  {
    fullName: 'Sneha Iyer',
    email: 'sneha.iyer@example.com',
    rating: 5,
    title: 'Fantastic buy',
    review: 'Beautiful finish and great value. Already recommended it to friends.',
  },
] as const

function loadDemoStoreData(): any {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'data', 'site-creation', 'demo-store-data.json'), 'utf-8'),
  )
}

function buildDemoReviewStats(ratings: number[]) {
  const counts = { one: 0, two: 0, three: 0, four: 0, five: 0 }
  let total = 0
  for (const rating of ratings) {
    total += rating
    if (rating === 1) counts.one++
    else if (rating === 2) counts.two++
    else if (rating === 3) counts.three++
    else if (rating === 4) counts.four++
    else if (rating === 5) counts.five++
  }
  const totalReviews = ratings.length
  const avgRating = totalReviews > 0 ? Number((total / totalReviews).toFixed(1)) : 0
  return {
    avgRating,
    totalReviews,
    total,
    ...counts,
  }
}

async function seedDemoProductReviews(params: {
  siteId: string
  productId: string
  productName: string
  productDescription: string
  productIndex: number
}) {
  const { siteId, productId, productName, productDescription, productIndex } = params
  const reviewCount = productIndex % 2 === 0 ? 3 : 2
  const templates = Array.from({ length: reviewCount }, (_, i) => {
    return DEMO_REVIEW_TEMPLATES[(productIndex + i) % DEMO_REVIEW_TEMPLATES.length]
  })

  const db = getDb()
  const now = moment().utc().toDate()
  const reviewDocs = templates.map((template, i) => ({
    siteId,
    productId,
    fullName: template.fullName,
    email: template.email,
    rating: template.rating,
    title: template.title,
    review: template.review,
    media: [],
    status: 'public',
    emailVerified: false,
    createdAt: moment(now).subtract(i + 1, 'days').toDate(),
    updatedAt: now,
    productName,
    productDescription,
  }))

  await db.collection('product_reviews').insertMany(reviewDocs)

  const stats = buildDemoReviewStats(templates.map((t) => t.rating))
  const avgPayload = {
    siteId,
    productId,
    ...stats,
    needRecalculation: false,
    updatedAt: now,
  }

  await db.collection('product_avg_reviews').updateOne(
    { siteId, productId },
    { $set: avgPayload },
    { upsert: true },
  )

  await db.collection('products').updateOne(
    { _id: new ObjectId(productId), siteId },
    {
      $set: {
        customerRatings: avgPayload,
        rating: stats.avgRating,
        reviews: stats.totalReviews,
        updatedAt: now,
      },
    },
  )
}

export async function seedDemoCatalog(
  siteId: string,
  businessCategory: string,
  countryCode: string,
): Promise<DemoCatalogResult | null> {
  const country = getCountryByCode(countryCode)
  const demoStoreData = loadDemoStoreData()
  const categoryKey = businessCategory || 'other'
  const categoryData = demoStoreData.categories[categoryKey] || demoStoreData.categories.other
  const clothingCategoryData = demoStoreData.categories['clothing-footwear']

  if (!categoryData?.subcategories?.length) {
    console.error('No demo subcategories for:', categoryKey)
    return null
  }

  const skipProductImages = categoryKey === 'other'
  const pageImageSource = categoryKey === 'other' ? clothingCategoryData : categoryData
  const pageImagePrefix =
    categoryKey === 'other' ? 'clothing-footwear' : categoryKey

  const heroCarouselImageIds = await resolveDefaultImageIds(
    pageImageSource?.heroImageName || `${pageImagePrefix}-hero-cover`,
    ['', '_2', '_3'],
  )
  const fullWidthSpotlightImageId = await resolveDefaultImageId(
    pageImageSource?.fullWidthSpotlightImageName || `${pageImagePrefix}-spotlight-banner`,
  )
  const sideBySideSpotlightImageIds = await resolveDefaultImageIds(
    pageImageSource?.sideBySideSpotlightImageName || `${pageImagePrefix}-side-spotlight`,
    ['', '_2'],
  )
  const gridCollageImageIds = await resolveDefaultImageIds(
    pageImageSource?.gridCollageImageName || `${pageImagePrefix}-grid-college`,
    ['', '_2', '_3'],
  )
  const splitSpotlightImageId = await resolveDefaultImageId(
    pageImageSource?.splitSpotlightImageName || `${pageImagePrefix}-split-spotlight`,
  )

  const db = getDb()
  const categoriesCollection = db.collection('categories')
  const productsCollection = db.collection('products')
  const categoryProductsCollection = db.collection('categoryProducts')

  const productIds: string[] = []
  const categories: Array<{ id: string; title: string }> = []
  const products: Array<{ id: string; name: string }> = []
  const categoryFooterLinks: DemoCatalogResult['categoryFooterLinks'] = []

  for (const subcategoryData of categoryData.subcategories) {
    const categoryIndex = categories.length
    const clothingSubcategory = clothingCategoryData?.subcategories?.[categoryIndex]
    const bannerImageName =
      categoryKey === 'other'
        ? clothingSubcategory?.category?.bannerImageName || 'clothing-footwear-banner1'
        : subcategoryData.category.bannerImageName || `${categoryKey}-banner`
    const categoryBannerImageId = await resolveDefaultImageId(bannerImageName)

    const baseCategorySlug = kebabCase(subcategoryData.category.title.trim())
    let categorySlug = baseCategorySlug
    let categoryCounter = 1
    while (await categoriesCollection.findOne({ siteId, slug: categorySlug })) {
      categorySlug = `${baseCategorySlug}-${categoryCounter}`
      categoryCounter++
    }

    const now = moment().utc().toDate()
    const categoryResult = await categoriesCollection.insertOne({
      siteId,
      title: subcategoryData.category.title.trim(),
      subtitle: subcategoryData.category.subtitle?.trim() || '',
      bannerImage: categoryBannerImageId || '',
      isFeatured: subcategoryData.category.isFeatured ?? true,
      featureSortIndex: subcategoryData.category.featureSortIndex || 0,
      slug: categorySlug,
      productCount: 0,
      createdAt: now,
      updatedAt: now,
    })
    const categoryId = String(categoryResult.insertedId)

    categoryFooterLinks.push({
      id: `link-${Date.now()}-${categoryIndex}`,
      label: subcategoryData.category.title.trim(),
      type: 'category',
      openInNewTab: false,
      targetName: subcategoryData.category.title.trim(),
      categoryId,
    })

    categories.push({
      id: categoryId,
      title: subcategoryData.category.title.trim(),
    })

    const productData = subcategoryData.products[0]
    if (!productData) {
      console.warn(`No product found for category ${subcategoryData.category.title}`)
      continue
    }

    const mergedProduct = {
      ...demoStoreData.commonProductFields,
      ...productData,
    }

    let productImageIds: string[] = []
    if (!skipProductImages && mergedProduct.imageName) {
      productImageIds = (
        await resolveDefaultImageIds(mergedProduct.imageName, ['', '_2'])
      ).filter((id): id is string => id !== null)
    }

    const baseSlug = kebabCase(mergedProduct.name.trim())
    let slug = baseSlug
    let counter = 1
    while (await productsCollection.findOne({ siteId, slug })) {
      slug = `${baseSlug}-${counter}`
      counter++
    }

    const productNow = moment().utc().toDate()
    const productResult = await productsCollection.insertOne({
      siteId,
      name: mergedProduct.name.trim(),
      description: mergedProduct.description?.trim() || '',
      price: scaleSeedMoney(Number(mergedProduct.price), country),
      originalPrice: mergedProduct.originalPrice
        ? scaleSeedMoney(Number(mergedProduct.originalPrice), country)
        : null,
      brand: mergedProduct.brand?.trim() || '',
      images: productImageIds,
      slug,
      inStock: mergedProduct.inStock !== undefined ? mergedProduct.inStock : true,
      stockCount: mergedProduct.stockCount || 0,
      features: mergedProduct.features || [],
      specifications: mergedProduct.specifications || {},
      colors: mergedProduct.colors || [],
      sizes: mergedProduct.sizes || [],
      isNew: mergedProduct.isNew || false,
      isOnSale: mergedProduct.isOnSale || false,
      isFeatured: mergedProduct.isFeatured || false,
      isDigital: mergedProduct.isDigital || false,
      featureSortIndex: mergedProduct.featureSortIndex || 0,
      gstRate: mergedProduct.gstRate || 0,
      hsnSacCode: mergedProduct.hsnSacCode || '',
      priceIncludesTax: mergedProduct.priceIncludesTax || false,
      returnWindowDays: mergedProduct.returnWindowDays || 0,
      warrantyPeriodDays: mergedProduct.warrantyPeriodDays || 0,
      useProductTaxSettings: mergedProduct.useProductTaxSettings || false,
      useProductReturnPolicy: mergedProduct.useProductReturnPolicy || false,
      useProductWarranty: mergedProduct.useProductWarranty || false,
      isCustomisable: mergedProduct.isCustomisable || false,
      customisationRequired: mergedProduct.customisationRequired || false,
      customisationLabel: mergedProduct.customisationLabel || '',
      productOptions: mergedProduct.productOptions || [],
      hasProductOptions: mergedProduct.hasProductOptions || false,
      productOptionTitle: mergedProduct.productOptionTitle || 'Size',
      rating: 0,
      reviews: 0,
      linkedCategories: [{ categoryId }],
      createdAt: productNow,
      updatedAt: productNow,
    })
    const productId = String(productResult.insertedId)
    productIds.push(productId)
    products.push({ id: productId, name: mergedProduct.name.trim() })

    await seedDemoProductReviews({
      siteId,
      productId,
      productName: mergedProduct.name.trim(),
      productDescription: mergedProduct.description?.trim() || '',
      productIndex: products.length - 1,
    })

    await categoryProductsCollection.insertOne({
      siteId,
      categoryId,
      productId,
      createdAt: productNow,
      updatedAt: productNow,
    })

    await categoriesCollection.updateOne(
      { _id: categoryResult.insertedId },
      { $set: { productCount: 1 } },
    )
  }

  const brandsNow = moment().utc().toDate()
  await db.collection('product_brands').insertOne({
    siteId,
    brands: ['Demo Brand'],
    createdAt: brandsNow,
    updatedAt: brandsNow,
  })

  return {
    productIds,
    heroCarouselImageIds,
    heroSlide1: {
      headline: categoryData.heroHeadline ?? 'Welcome to Our Store',
      description: categoryData.heroDescription ?? 'Discover amazing products and services',
    },
    heroCarouselCommonSlides: demoStoreData.heroCarouselCommonSlides ?? [],
    fullWidthSpotlightImageId,
    sideBySideSpotlightImageIds,
    gridCollageImageIds,
    splitSpotlightImageId,
    categories,
    products,
    categoryFooterLinks,
  }
}
