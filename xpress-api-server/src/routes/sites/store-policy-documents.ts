import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getPolicyDocument,
  putPolicyDocument,
} from '../../services/store-policy-documents'
import { getPolicyTemplate } from '../../services/store-policy-documents/templates'
import {
  policyDocumentQuerySchema,
  putPolicyDocumentBodySchema,
} from '../../services/store-policy-documents/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function parsePolicyDocumentQuery(req: express.Request) {
  return policyDocumentQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
    documentType: typeof req.query.documentType === 'string' ? req.query.documentType : '',
  })
}

router.get('/policy-documents', requireSiteAccess, async (req, res) => {
  try {
    const parsed = parsePolicyDocumentQuery(req)
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const document = await getPolicyDocument(parsed.data.siteId, parsed.data.documentType)
    return res.json(document)
  } catch (error) {
    console.error('Error fetching policy document:', error)
    return res.status(500).json({ error: 'Failed to fetch policy document' })
  }
})

router.put('/policy-documents', requireSiteAccess, async (req, res) => {
  try {
    const parsed = parsePolicyDocumentQuery(req)
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const bodyResult = putPolicyDocumentBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const document = await putPolicyDocument(
      parsed.data.siteId,
      parsed.data.documentType,
      bodyResult.data,
    )

    return res.json({
      message: 'Policy document saved successfully',
      content: document.content,
      isEnabled: document.isEnabled,
    })
  } catch (error) {
    console.error('Error saving policy document:', error)
    return res.status(500).json({ error: 'Failed to save policy document' })
  }
})

router.get('/policy-templates', requireSiteAccess, async (req, res) => {
  try {
    // siteId required for ACL (same as other store routes); template body is static.
    const parsed = parsePolicyDocumentQuery(req)
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    return res.json({
      documentType: parsed.data.documentType,
      template: getPolicyTemplate(parsed.data.documentType),
    })
  } catch (error) {
    console.error('Error fetching policy template:', error)
    return res.status(500).json({ error: 'Failed to fetch policy template' })
  }
})

export default router
