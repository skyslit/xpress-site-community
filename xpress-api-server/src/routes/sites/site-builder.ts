import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  createPage,
  createPreview,
  createPreviewOpen,
  deletePage,
  discardDrafts,
  getBuilderNavbarFooter,
  getPage,
  listBuilderDrafts,
  listPages,
  publishPages,
  putBuilderNavbarFooter,
  updatePage,
} from '../../services/site-builder'
import {
  SiteBuilderError,
  createPageBodySchema,
  objectIdStringSchema,
  previewOpenBodySchema,
  publishBodySchema,
  updatePageBodySchema,
} from '../../services/site-builder/schemas'
import { navbarFooterSchema } from '../../services/site-navbar-footer/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['design'] },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function handleBuilderError(res: express.Response, error: unknown, fallback: string) {
  if (error instanceof SiteBuilderError) {
    return res.status(error.status).json({ error: error.message })
  }
  console.error(fallback, error)
  return res.status(500).json({ error: fallback })
}

router.get('/builder/pages', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const pages = await listPages(siteId)
    return res.json({ pages })
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to fetch pages')
  }
})

router.post('/builder/pages', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const bodyResult = createPageBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const page = await createPage(siteId, bodyResult.data)
    return res.status(201).json({ page })
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to create page')
  }
})

router.get('/builder/drafts', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const drafts = await listBuilderDrafts(siteId)
    return res.json(drafts)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to fetch drafts')
  }
})

router.get('/builder/navbar-footer', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const navbarFooter = await getBuilderNavbarFooter(siteId)
    return res.json(navbarFooter)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to fetch navbar footer')
  }
})

router.put('/builder/navbar-footer', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const bodyResult = navbarFooterSchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const navbarFooter = await putBuilderNavbarFooter(siteId, bodyResult.data)
    return res.json(navbarFooter)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to update navbar footer')
  }
})

router.post('/builder/pages/publish', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const bodyResult = publishBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const result = await publishPages(siteId, bodyResult.data.pageIds, {
      publishNavbar: bodyResult.data.publishNavbar,
    })
    return res.json(result)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to publish pages')
  }
})

router.post('/builder/pages/discard', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const result = await discardDrafts(siteId)
    return res.json(result)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to discard drafts')
  }
})

router.post('/builder/pages/preview', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const result = await createPreview(siteId)
    return res.json(result)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to create preview URL')
  }
})

router.post('/builder/pages/preview/open', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const bodyResult = previewOpenBodySchema.safeParse(req.body ?? {})
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const result = await createPreviewOpen(siteId, bodyResult.data.path)
    return res.json(result)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to create preview URL')
  }
})

router.get('/builder/pages/:pageId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const pageIdResult = objectIdStringSchema.safeParse(req.params.pageId)
    if (!pageIdResult.success) {
      return res.status(400).json({ error: 'Invalid pageId format' })
    }
    const page = await getPage(siteId, pageIdResult.data)
    return res.json({ page })
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to fetch page')
  }
})

router.put('/builder/pages/:pageId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const pageIdResult = objectIdStringSchema.safeParse(req.params.pageId)
    if (!pageIdResult.success) {
      return res.status(400).json({ error: 'Invalid pageId format' })
    }
    const bodyResult = updatePageBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const page = await updatePage(siteId, pageIdResult.data, bodyResult.data)
    return res.json({ page })
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to update page')
  }
})

router.delete('/builder/pages/:pageId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const pageIdResult = objectIdStringSchema.safeParse(req.params.pageId)
    if (!pageIdResult.success) {
      return res.status(400).json({ error: 'Invalid pageId format' })
    }
    const result = await deletePage(siteId, pageIdResult.data)
    return res.json(result)
  } catch (error) {
    return handleBuilderError(res, error, 'Failed to delete page')
  }
})

export default router
