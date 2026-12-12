import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

/** GET /api/sites/v1/forms?siteId= */
router.get('/forms', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const forms = await getDb()
      .collection('forms')
      .find(
        { siteId },
        {
          projection: {
            _id: 1,
            title: 1,
            description: 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .toArray()

    return res.json(forms)
  } catch (error) {
    console.error('Error fetching forms:', error)
    return res.status(500).json({ error: 'Failed to fetch forms' })
  }
})

/** GET /api/sites/v1/forms/submissions?siteId= */
router.get('/forms/submissions', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const db = getDb()
    const totalSubmissions = await db.collection('form_submissions').countDocuments({ siteId })
    const forms = await db
      .collection('forms')
      .find({ siteId }, { projection: { title: 1 } })
      .toArray()

    const formsWithCounts = await Promise.all(
      forms.map(async (form) => {
        const submissionCount = await db.collection('form_submissions').countDocuments({
          siteId,
          formId: form._id.toString(),
        })
        return {
          formId: form._id,
          title: form.title,
          submissionCount,
        }
      }),
    )

    return res.json({
      success: true,
      data: {
        totalSubmissions,
        forms: formsWithCounts,
      },
    })
  } catch (error) {
    console.error('Form submissions API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** GET /api/sites/v1/forms/submissions/:formId?siteId= */
router.get('/forms/submissions/:formId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const formId = req.params.formId
    if (!formId) {
      return res.status(400).json({ error: 'Form ID is required' })
    }

    const submissions = await getDb()
      .collection('form_submissions')
      .find({ siteId, formId })
      .sort({ createdAt: -1 })
      .toArray()

    return res.json({
      success: true,
      data: {
        formId,
        submissions,
      },
    })
  } catch (error) {
    console.error('Form submissions API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
