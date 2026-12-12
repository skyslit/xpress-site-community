import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  listCustomerDetails,
  saveCustomerDetail,
} from '../../services/store-customer-details'
import {
  listCustomersQuerySchema,
  saveCustomerBodySchema,
} from '../../services/store-customer-details/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders'] },
])

function validationErrorMessage(error: import('zod').ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/customer-details', requireSiteAccess, async (req, res) => {
  try {
    const parsed = listCustomersQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      limit: req.query.limit,
    })
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const result = await listCustomerDetails(parsed.data.siteId, parsed.data.limit)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching customer details:', error)
    return res.status(500).json({ error: 'Failed to fetch customer details' })
  }
})

router.post('/customer-details', requireSiteAccess, async (req, res) => {
  try {
    const parsed = saveCustomerBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const result = await saveCustomerDetail(parsed.data)
    return res.status(201).json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving customer details:', error)
    return res.status(500).json({ error: 'Failed to save customer details' })
  }
})

export default router
