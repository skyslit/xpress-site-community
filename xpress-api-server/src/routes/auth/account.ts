import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  generateChangeEmailOtp,
  verifyChangeEmailOtp,
} from '../../services/auth-change-email'
import {
  generateChangeEmailOtpSchema,
  verifyChangeEmailOtpSchema,
} from '../../services/auth-change-email/schemas'
import { submitDeleteRequest } from '../../services/auth-delete-request'
import { deleteRequestBodySchema } from '../../services/auth-delete-request/schemas'
import { deleteUser } from '../../services/auth-delete-user'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = Number((error as { status?: number }).status)
    if (Number.isFinite(status) && status >= 400 && status < 600) return status
  }
  return 500
}

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
    email: payload?.email as string | undefined,
  }
}

router.post('/change-email/generate-otp', requireAuthenticatedUser, async (req, res) => {
  try {
    const { userId, email: authEmail } = getAccessContext(req)
    if (!userId || !authEmail) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const bodyResult = generateChangeEmailOtpSchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await generateChangeEmailOtp(userId, authEmail, bodyResult.data)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status < 500) {
      return res.status(status).json({
        error: error instanceof Error ? error.message : 'Failed to generate OTP',
      })
    }
    console.error('Change email generate OTP error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

router.post('/change-email/verify-otp', requireAuthenticatedUser, async (req, res) => {
  try {
    const { userId, email: authEmail } = getAccessContext(req)
    if (!userId || !authEmail) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const bodyResult = verifyChangeEmailOtpSchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await verifyChangeEmailOtp(userId, authEmail, bodyResult.data)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status < 500) {
      return res.status(status).json({
        error: error instanceof Error ? error.message : 'Failed to verify OTP',
      })
    }
    console.error('Change email verify OTP error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** Public — used by marketing /delete-req and in-app account deletion request. */
router.post('/delete-request', async (req, res) => {
  try {
    const bodyResult = deleteRequestBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await submitDeleteRequest(bodyResult.data)
    return res.json(result)
  } catch (error) {
    console.error('Error processing delete request:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** DELETE /api/auth/v1/delete-user?userId= — hard-delete by query userId (web-app DELETE /api/auth/delete-user). */
router.delete('/delete-user', async (req, res) => {
  try {
    const authUserId = req.headers['x-user-id']
    const userId = typeof req.query.userId === 'string' ? req.query.userId : undefined

    if (!authUserId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' })
    }

    const result = await deleteUser(userId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status < 500) {
      return res.status(status).json({
        error: error instanceof Error ? error.message : 'Failed to delete user',
      })
    }
    console.error('Delete user error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
