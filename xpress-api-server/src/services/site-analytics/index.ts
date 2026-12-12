import { ObjectId, type Db } from 'mongodb'
import moment from 'moment'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import type { SiteAnalyticsQuery } from './schemas'

const ANALYTICS_CACHE_TTL_SECONDS = 6 * 60 * 60

function getAnalyticsCacheKey(
  siteId: string,
  startIso: string,
  endIso: string,
  summaryOnly: boolean,
): string {
  return `site-analytics:${siteId}:${startIso}:${endIso}:${summaryOnly ? 'summary' : 'full'}`
}

async function getCachedAnalytics(key: string) {
  try {
    const redis = await xpressSecurity.getRedisClient()
    const value = await redis.get(key)
    return value ? JSON.parse(value as string) : null
  } catch (e) {
    console.error('Error reading analytics cache:', e)
    return null
  }
}

async function setCachedAnalytics(key: string, value: unknown) {
  try {
    const redis = await xpressSecurity.getRedisClient()
    await redis.set(key, JSON.stringify(value), { EX: ANALYTICS_CACHE_TTL_SECONDS })
  } catch (e) {
    console.error('Error writing analytics cache:', e)
  }
}

type SiteDoc = {
  site?: {
    contents?: Array<{ slug?: string; meta?: { title?: string } }>
  }
}

type PageViewSummary = {
  pathname: string
  slug: string
  title: string | null
  count: number
  totalDuration: number
  averageDuration: number
}

function getStaticPageTitle(pathname: string, siteData: SiteDoc | null): string | null {
  if (pathname === '/' || pathname === '') {
    return 'Home'
  }

  if (pathname.startsWith('/orders/')) {
    return 'Order Details'
  }

  if (pathname === '/products') {
    return 'Products'
  }

  if (pathname === '/cart') {
    return 'Shopping Cart'
  }

  if (pathname === '/checkout') {
    return 'Checkout'
  }

  if (pathname === '/orders') {
    return 'Orders'
  }

  if (pathname.includes('/privacy-policy') || pathname.includes('/privacy')) {
    return 'Privacy Policy'
  }
  if (pathname.includes('/terms-and-conditions') || pathname.includes('/terms')) {
    return 'Terms and Conditions'
  }
  if (pathname.includes('/refund-policy')) {
    return 'Refund Policy'
  }
  if (pathname.includes('/shipping-policy')) {
    return 'Shipping Policy'
  }

  const slug = pathname.split('/').pop() || ''
  if (slug) {
    const matchingContent = siteData?.site?.contents?.find((content) => content.slug === slug)
    if (matchingContent?.meta?.title) {
      return matchingContent.meta.title
    }
  }

  return null
}

async function processPageViewsByPath(
  pageViewDurations: Array<{
    payload?: { pathname?: string; durationInSeconds?: number }
    sessionId?: string
  }>,
  siteData: SiteDoc | null,
  siteId: string,
  db: Db,
): Promise<PageViewSummary[]> {
  const pageViewsByPath: Record<string, PageViewSummary> = {}
  const productSlugsToFetch: string[] = []
  const pathnameToSlugMap: Record<string, string> = {}

  for (const event of pageViewDurations) {
    const pathname = event.payload?.pathname || 'Unknown'
    const duration = event.payload?.durationInSeconds || 0

    if (!pageViewsByPath[pathname]) {
      const staticTitle = getStaticPageTitle(pathname, siteData)

      if (staticTitle) {
        pageViewsByPath[pathname] = {
          pathname,
          slug: pathname.split('/').pop() || pathname,
          title: staticTitle,
          count: 0,
          totalDuration: 0,
          averageDuration: 0,
        }
      } else if (pathname.startsWith('/products/')) {
        const productSlug = pathname.split('/').pop()
        if (productSlug && productSlug !== 'products') {
          productSlugsToFetch.push(productSlug)
          pathnameToSlugMap[pathname] = productSlug
          pageViewsByPath[pathname] = {
            pathname,
            slug: productSlug,
            title: null,
            count: 0,
            totalDuration: 0,
            averageDuration: 0,
          }
        } else {
          pageViewsByPath[pathname] = {
            pathname,
            slug: pathname.split('/').pop() || pathname,
            title: 'Products',
            count: 0,
            totalDuration: 0,
            averageDuration: 0,
          }
        }
      } else {
        const slug = pathname.split('/').pop() || ''
        const readableSlug = slug
          .split('-')
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ')
        pageViewsByPath[pathname] = {
          pathname,
          slug: slug || pathname,
          title: readableSlug || pathname || 'Unknown Page',
          count: 0,
          totalDuration: 0,
          averageDuration: 0,
        }
      }
    }

    pageViewsByPath[pathname].count++
    pageViewsByPath[pathname].totalDuration += duration
    pageViewsByPath[pathname].averageDuration =
      pageViewsByPath[pathname].totalDuration / pageViewsByPath[pathname].count
  }

  if (productSlugsToFetch.length > 0) {
    try {
      const products = await db
        .collection('products')
        .find({
          siteId,
          slug: { $in: productSlugsToFetch },
        })
        .toArray()

      const slugToProductName: Record<string, string> = {}
      for (const product of products) {
        if (product.slug && product.name) {
          slugToProductName[product.slug as string] = product.name as string
        }
      }

      for (const pathname in pathnameToSlugMap) {
        const slug = pathnameToSlugMap[pathname]
        if (pageViewsByPath[pathname] && slugToProductName[slug]) {
          pageViewsByPath[pathname].title = slugToProductName[slug]
        } else if (pageViewsByPath[pathname]) {
          pageViewsByPath[pathname].title = `Product: ${slug}`
        }
      }
    } catch (e) {
      console.error('Error fetching products for analytics:', e)
      for (const pathname in pathnameToSlugMap) {
        const slug = pathnameToSlugMap[pathname]
        if (pageViewsByPath[pathname] && !pageViewsByPath[pathname].title) {
          pageViewsByPath[pathname].title = `Product: ${slug}`
        }
      }
    }
  }

  return Object.values(pageViewsByPath)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
}

export async function getSiteAnalytics(query: SiteAnalyticsQuery) {
  const { siteId, startDate, endDate, summaryOnly } = query
  const db = getDb()

  const dateFilter: Record<string, unknown> = {}
  const userEventsDateFilter: Record<string, unknown> = {}
  const createdAtDateFilter: Record<string, unknown> = {}
  let startIso = 'all'
  let endIso = 'all'

  if (startDate && endDate) {
    const startOfDay = moment.utc(startDate).startOf('day')
    const endOfDay = moment.utc(endDate).endOf('day')
    startIso = startOfDay.toISOString()
    endIso = endOfDay.toISOString()

    dateFilter.createdAtUtc = {
      $gte: startOfDay.toDate(),
      $lte: endOfDay.toDate(),
    }
    userEventsDateFilter.timestampInUtc = {
      $gte: startOfDay.valueOf(),
      $lte: endOfDay.valueOf(),
    }
    createdAtDateFilter.createdAt = {
      $gte: startOfDay.toDate(),
      $lte: endOfDay.toDate(),
    }
  }

  const cacheKey = getAnalyticsCacheKey(siteId, startIso, endIso, summaryOnly === true)
  const cached = await getCachedAnalytics(cacheKey)
  if (cached) {
    return cached
  }

  const sessionsPipeline = [
    {
      $match: {
        'ip.siteId': siteId,
        ...dateFilter,
      },
    },
    {
      $group: {
        _id: '$sessionId',
      },
    },
    {
      $count: 'uniqueSessions',
    },
  ]

  const sessionsResult = await db
    .collection('analytics_attached_origins')
    .aggregate(sessionsPipeline)
    .toArray()
  const uniqueSessionCount =
    sessionsResult.length > 0 ? (sessionsResult[0].uniqueSessions as number) : 0

  const pageViewDurations = await db
    .collection('user_events')
    .find({
      type: 'page_view_duration',
      'payload.siteId': siteId,
      ...userEventsDateFilter,
    })
    .toArray()

  const totalDurationInSeconds = pageViewDurations.reduce((total, event) => {
    return total + ((event.payload as { durationInSeconds?: number })?.durationInSeconds || 0)
  }, 0)

  const uniqueSessionIds = [
    ...new Set(pageViewDurations.map((event) => event.sessionId as string)),
  ]
  const uniqueSessionCountFromDurations = uniqueSessionIds.length
  const averageDurationInSeconds =
    uniqueSessionCountFromDurations > 0
      ? totalDurationInSeconds / uniqueSessionCountFromDurations
      : 0

  if (summaryOnly === true) {
    const summaryPayload = {
      siteId,
      uniqueSessions: uniqueSessionCount,
      totalButtonClicks: 0,
      buttonClicks: [],
      averageDurationInSeconds,
      enquiriesCount: 0,
      callbackRequestsCount: 0,
      topVisitedPages: [],
    }
    await setCachedAnalytics(cacheKey, summaryPayload)
    return summaryPayload
  }

  const buttonClicks = await db
    .collection('user_events')
    .find({
      type: 'click_button',
      'payload.siteId': siteId,
      ...userEventsDateFilter,
    })
    .toArray()

  const [enquiriesCount, callbackRequestsCount, siteData] = await Promise.all([
    db.collection('chat_threads').countDocuments({
      siteId,
      ...createdAtDateFilter,
    }),
    db.collection('callback_requests').countDocuments({
      siteId,
      ...createdAtDateFilter,
    }),
    db.collection('sites').findOne({ _id: new ObjectId(siteId) }),
  ])

  const topVisitedPages = await processPageViewsByPath(
    pageViewDurations as Array<{
      payload?: { pathname?: string; durationInSeconds?: number }
      sessionId?: string
    }>,
    siteData as SiteDoc | null,
    siteId,
    db,
  )

  const fullPayload = {
    siteId,
    uniqueSessions: uniqueSessionCount,
    totalButtonClicks: buttonClicks.length,
    buttonClicks,
    averageDurationInSeconds,
    enquiriesCount,
    callbackRequestsCount,
    topVisitedPages,
  }
  await setCachedAnalytics(cacheKey, fullPayload)
  return fullPayload
}
