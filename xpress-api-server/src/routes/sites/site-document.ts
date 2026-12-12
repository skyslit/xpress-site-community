import express from 'express'
import { ObjectId } from 'mongodb'
import { kebabCase } from 'case-anything'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'

const router = express.Router()

const requireSiteMember = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

const requireSettingsAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

const putBodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  payload: z.record(z.string(), z.any()),
})

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

async function fetchSiteData(siteId: string) {
  return getDb()
    .collection('sites')
    .findOne(
      { _id: ObjectId.createFromHexString(siteId) },
      { projection: { 'temporarilyClosed.passwordHash': 0, access: 0 } },
    )
}

async function updateSiteData(siteId: string, payload: Record<string, unknown>) {
  const next = { ...payload }
  delete next._id
  delete next.createdAt
  delete next.ecommerceEnabled
  delete next.access
  delete next.temporarilyClosed
  return getDb()
    .collection('sites')
    .updateOne({ _id: new ObjectId(siteId) }, { $set: next })
}

/** GET /api/sites/v1?siteId= — monolithic site document (web-app GET /api/site) */
router.get('/', requireSiteMember, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const website = await fetchSiteData(siteId)
    if (!website || (website as { isDeleted?: boolean }).isDeleted === true) {
      return res.status(404).json({ error: 'Site not found' })
    }

    return res.json(website)
  } catch (error) {
    console.error('Error fetching site:', error)
    return res.status(500).json({ error: 'Failed to fetch site' })
  }
})

/** PUT /api/sites/v1 — body { siteId, payload } (web-app PUT /api/site) */
router.put('/', requireSettingsAccess, async (req, res) => {
  try {
    const parsed = putBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const { siteId, payload } = parsed.data
    const nextPayload: any = { ...payload }

    if (nextPayload.site?.contents && Array.isArray(nextPayload.site.contents)) {
      const seenSlugs = new Set<string>()
      const duplicateSlugs = new Set<string>()

      for (const content of nextPayload.site.contents as Array<{ type?: string; slug?: string }>) {
        if (content.type === 'page' && content.slug) {
          const normalizedSlug = kebabCase(content.slug.trim())
          if (seenSlugs.has(normalizedSlug)) {
            duplicateSlugs.add(normalizedSlug)
          } else {
            seenSlugs.add(normalizedSlug)
          }
        }
      }

      if (duplicateSlugs.size > 0) {
        return res.status(400).json({
          error: `Duplicate page slugs found: ${Array.from(duplicateSlugs).join(', ')}. Each page must have a unique slug.`,
        })
      }
    }

    const existingSite = await fetchSiteData(siteId)
    if (!existingSite) {
      return res.status(404).json({ error: 'Site not found' })
    }

    if ((existingSite as any)?.site?.meta?.domains) {
      if (nextPayload.site) {
        if (!nextPayload.site.meta) {
          nextPayload.site.meta = {}
        }
        nextPayload.site.meta.domains = (existingSite as any).site.meta.domains
      } else {
        nextPayload.site = {
          meta: {
            domains: (existingSite as any).site.meta.domains,
          },
        }
      }
    }

    if (!Array.isArray(nextPayload.site?.navBarLinks)) {
      nextPayload.site = nextPayload.site || {}
      nextPayload.site.navBarLinks = (existingSite as any).site?.navBarLinks
    }

    if (!Array.isArray(nextPayload.site?.footerLinks)) {
      nextPayload.site = nextPayload.site || {}
      nextPayload.site.footerLinks = (existingSite as any).site?.footerLinks
    }

    delete nextPayload.siteLaunched
    delete nextPayload.createdAt

    const result = await updateSiteData(siteId, nextPayload)
    return res.json(result)
  } catch (error) {
    console.error('Error updating site:', error)
    return res.status(500).json({ error: 'Failed to update site' })
  }
})

export default router
