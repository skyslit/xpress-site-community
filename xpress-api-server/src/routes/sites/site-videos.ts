import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  completeVideoUpload,
  createVideoUploadUrl,
  deleteSiteVideo,
  listSiteVideos,
} from '../../services/site-videos'
import {
  parseUploadUrlBody,
  siteIdQuerySchema,
  siteVideoIdParamSchema,
  siteVideosListQuerySchema,
} from '../../services/site-videos/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
  }
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.post('/videos/upload-url', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const body = parseUploadUrlBody(req.body)
    const { userId } = getAccessContext(req)
    const result = await createVideoUploadUrl({
      siteId,
      fileName: body.fileName,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      createdBy: userId ?? null,
    })

    return res.status(200).json({
      success: true,
      ...result,
    })
  } catch (error) {
    console.error('Error creating video upload URL:', error)
    return res.status(serviceErrorStatus(error)).json({
      error:
        error instanceof Error ? error.message : 'Failed to create upload URL',
    })
  }
})

router.post('/videos/:videoId/complete', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsedId = siteVideoIdParamSchema.safeParse({
      videoId: req.params.videoId,
    })
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid video id' })
    }

    const video = await completeVideoUpload({
      siteId,
      videoId: parsedId.data.videoId,
    })

    return res.status(200).json({ success: true, video })
  } catch (error) {
    console.error('Error completing video upload:', error)
    return res.status(serviceErrorStatus(error)).json({
      error:
        error instanceof Error
          ? error.message
          : 'Failed to complete video upload',
    })
  }
})

router.delete('/videos/:videoId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsedId = siteVideoIdParamSchema.safeParse({
      videoId: req.params.videoId,
    })
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid video id' })
    }

    const result = await deleteSiteVideo({
      siteId,
      videoId: parsedId.data.videoId,
    })

    return res.status(200).json({ success: true, ...result })
  } catch (error) {
    console.error('Error deleting video:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to delete video',
    })
  }
})

router.get('/videos', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsed = siteVideosListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
    })
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid pagination query' })
    }

    const result = await listSiteVideos({
      siteId,
      page: parsed.data.page,
      limit: parsed.data.limit,
    })

    return res.status(200).json({
      success: true,
      videos: result.videos,
      count: result.count,
      pagination: result.pagination,
    })
  } catch (error) {
    console.error('Error listing videos:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to list videos',
    })
  }
})

export default router
