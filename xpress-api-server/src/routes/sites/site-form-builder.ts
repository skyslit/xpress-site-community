import express from 'express'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { toFormDto } from '../../lib/form-dto'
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

function parseSiteIdBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const siteId = (body as { siteId?: unknown }).siteId
  if (typeof siteId !== 'string') return null
  const parsed = siteIdQuerySchema.safeParse({ siteId })
  return parsed.success ? parsed.data.siteId : null
}

/** GET /api/sites/v1/form-builder/forms?siteId= */
router.get('/form-builder/forms', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const forms = await getDb().collection('forms').find({ siteId }).toArray()
    return res.json(forms.map((doc) => toFormDto(doc)))
  } catch (error) {
    console.error('Error fetching form-builder forms:', error)
    return res.status(500).json({ error: 'Failed to fetch forms' })
  }
})

/** POST /api/sites/v1/form-builder/forms */
router.post('/form-builder/forms', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdBody(req.body)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId is required' })
    }

    const { title, description, fields } = req.body
    const now = new Date()
    const document = {
      title,
      description,
      schemaPayload: fields,
      siteId,
      createdAt: now,
      updatedAt: now,
      archived: false,
    }

    const result = await getDb().collection('forms').insertOne(document)
    return res.status(201).json({
      id: result.insertedId.toString(),
      title: document.title,
      description: document.description,
      fields: document.schemaPayload,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      archived: false,
    })
  } catch (error) {
    console.error('Error creating form:', error)
    return res.status(500).json({ error: 'Failed to create form' })
  }
})

/** PUT /api/sites/v1/form-builder/forms/:id */
router.put('/form-builder/forms/:id', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdBody(req.body)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId is required' })
    }

    const id = req.params.id
    const { title, description, fields, archived, createdAt } = req.body
    const updatedAt = new Date()
    const updateDoc = {
      title,
      description,
      schemaPayload: fields,
      siteId,
      updatedAt,
      archived,
    }

    const result = await getDb().collection('forms').updateOne(
      { _id: new ObjectId(id), siteId },
      { $set: updateDoc },
    )

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Form not found' })
    }

    return res.json({
      id,
      title: updateDoc.title,
      description: updateDoc.description,
      fields: updateDoc.schemaPayload,
      createdAt: new Date(createdAt),
      updatedAt,
      archived: updateDoc.archived,
    })
  } catch (error) {
    console.error('Error updating form:', error)
    return res.status(500).json({ error: 'Failed to update form' })
  }
})

/** DELETE /api/sites/v1/form-builder/forms/:id */
router.delete('/form-builder/forms/:id', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdBody(req.body)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId is required' })
    }

    const id = req.params.id
    const result = await getDb().collection('forms').deleteOne({
      _id: new ObjectId(id),
      siteId,
    })

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Form not found' })
    }

    return res.json({ message: 'Form deleted successfully' })
  } catch (error) {
    console.error('Error deleting form:', error)
    return res.status(500).json({ error: 'Failed to delete form' })
  }
})

export default router
