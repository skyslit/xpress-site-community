import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { InstagramError } from '../../services/instagram/account-filter'
import {
  disconnectInstagram,
  getInstagramProfile,
} from '../../services/instagram/accounts'
import { listInstagramMedia, listInstagramStories } from '../../services/instagram/media'
import { fetchInstagramMediaInsights } from '../../services/instagram/insights'
import {
  getPostTracker,
  getPostTrackersBatch,
  linkProductsToTrack,
  patchPostTracker,
  unlinkProductsFromTrack,
} from '../../services/instagram/trackers'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['social'] },
])

function q(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function handleInstagramError(res: express.Response, error: unknown, fallback: string) {
  if (error instanceof InstagramError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(fallback, error)
  return res.status(500).json({ error: fallback })
}

router.get('/profiles', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    if (!siteId) return res.status(400).json({ error: 'Site ID is required' })
    const profile = await getInstagramProfile(siteId)
    return res.json({ profile })
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch Instagram profile')
  }
})

router.post('/disconnect', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.body?.siteId)
    const profileId = q(req.body?.profileId)
    if (!siteId) return res.status(400).json({ error: 'Site ID is required' })
    if (!profileId) return res.status(400).json({ error: 'Profile ID is required' })
    const result = await disconnectInstagram(siteId, profileId)
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to disconnect Instagram')
  }
})

router.get('/profiles/stories', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    const profileId = q(req.query.profileId)
    if (!siteId || !profileId) {
      return res.status(400).json({ error: 'Site ID and Profile ID are required' })
    }
    const result = await listInstagramStories({
      siteId,
      profileId,
      nextToken: q(req.query.nextToken),
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch stories')
  }
})

router.get('/profiles/media', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    const profileId = q(req.query.profileId)
    if (!siteId || !profileId) {
      return res.status(400).json({ error: 'Site ID and Profile ID are required' })
    }
    const result = await listInstagramMedia({
      siteId,
      profileId,
      nextToken: q(req.query.nextToken),
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch media')
  }
})

router.get('/profiles/media/insights', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    const profileId = q(req.query.profileId)
    const mediaId = q(req.query.mediaId)
    if (!siteId || !profileId || !mediaId) {
      return res.status(400).json({ error: 'siteId, profileId, and mediaId are required' })
    }
    const result = await fetchInstagramMediaInsights({
      siteId,
      profileId,
      mediaId,
      postTypeHint: q(req.query.postType),
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch media insights')
  }
})

router.get('/profiles/track', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    const profileId = q(req.query.profileId)
    const postId = q(req.query.postId)
    if (!siteId || !profileId || !postId) {
      return res
        .status(400)
        .json({ error: 'Site ID, profile ID, and post ID are required' })
    }
    const result = await getPostTracker(siteId, profileId, postId)
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch tracker')
  }
})

router.post('/profiles/track/batch', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.body?.siteId)
    const profileId = q(req.body?.profileId)
    if (!siteId || !profileId) {
      return res.status(400).json({ error: 'Site ID and Profile ID are required' })
    }
    const postIds = Array.isArray(req.body?.postIds)
      ? req.body.postIds.filter((id: unknown) => typeof id === 'string')
      : []
    const result = await getPostTrackersBatch(siteId, profileId, postIds)
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to fetch trackers')
  }
})

router.post('/profiles/track', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.body?.siteId)
    const profileId = q(req.body?.profileId)
    const postId = q(req.body?.postId)
    if (!siteId || !profileId || !postId) {
      return res
        .status(400)
        .json({ error: 'Site ID, profile ID, and post ID are required' })
    }
    const productIdsToLink = Array.isArray(req.body?.productIdsToLink)
      ? req.body.productIdsToLink.filter((id: unknown) => typeof id === 'string')
      : []
    const result = await linkProductsToTrack({
      siteId,
      profileId,
      postId,
      postType: q(req.body?.postType) ?? undefined,
      productIdsToLink,
      replace: req.body?.replace === true,
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to link products')
  }
})

router.patch('/profiles/track', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.body?.siteId)
    const profileId = q(req.body?.profileId)
    const postId = q(req.body?.postId)
    if (!siteId || !profileId || !postId) {
      return res
        .status(400)
        .json({ error: 'Site ID, profile ID, and post ID are required' })
    }
    const result = await patchPostTracker({
      siteId,
      profileId,
      postId,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      customTriggerKeywords: req.body?.customTriggerKeywords,
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to update tracker')
  }
})

router.delete('/profiles/track', requireSiteAccess, async (req, res) => {
  try {
    const siteId = q(req.query.siteId)
    const profileId = q(req.query.profileId)
    const postId = q(req.query.postId)
    if (!siteId || !profileId || !postId) {
      return res
        .status(400)
        .json({ error: 'Site ID, profile ID, and post ID are required' })
    }
    const result = await unlinkProductsFromTrack({
      siteId,
      profileId,
      postId,
      productId: q(req.query.productId),
      unlinkAll: q(req.query.unlinkAll) === 'true',
    })
    return res.json(result)
  } catch (error) {
    return handleInstagramError(res, error, 'Failed to unlink products')
  }
})

export default router
