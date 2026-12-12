import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  acceptInvitation,
  cancelInvitation,
  createInvitation,
  getTeam,
  previewInvitationByToken,
  removeMember,
  resendInvitation,
  updateInvitationRole,
  updateMemberRole,
} from '../../services/site-team'
import {
  createInvitationBodySchema,
  invitationIdParamsSchema,
  inviteTokenSchema,
  memberUserIdParamsSchema,
  roleBodySchema,
} from '../../services/site-team/schemas'

const router = express.Router()

const requireOwnerSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
    email: payload?.email as string | undefined,
  }
}

function requireSiteId(req: express.Request, res: express.Response): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  if (!parsed.success) {
    res.status(400).json({ error: 'A valid siteId query parameter is required' })
    return null
  }
  return parsed.data.siteId
}

function statusFromError(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

function handleTeamError(error: unknown, res: express.Response, fallback: string) {
  const status = statusFromError(error)
  if (status !== 500 && error instanceof Error) {
    return res.status(status).json({ error: error.message })
  }
  console.error(fallback, error)
  return res.status(500).json({ error: fallback })
}

/** GET /api/sites/v1/team?siteId= */
router.get('/team', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const team = await getTeam(siteId)
    return res.json(team)
  } catch (error) {
    return handleTeamError(error, res, 'Failed to load team')
  }
})

/** POST /api/sites/v1/invitations?siteId= */
router.post('/invitations', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const parsed = createInvitationBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const member = await createInvitation({
      siteId,
      email: parsed.data.email,
      role: parsed.data.role,
      capabilities: parsed.data.capabilities,
      invitedByUserId: getAccessContext(req).userId!,
    })
    return res.status(201).json({ member })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to create invitation')
  }
})

/** GET /api/sites/v1/invitations/by-token?token= */
router.get('/invitations/by-token', async (req, res) => {
  try {
    const parsed = inviteTokenSchema.safeParse({
      token: typeof req.query.token === 'string' ? req.query.token : '',
    })
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const invitation = await previewInvitationByToken({
      token: parsed.data.token,
    })
    return res.json({ invitation })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to load invitation')
  }
})

/** POST /api/sites/v1/invitations/accept */
router.post('/invitations/accept', requireAuthenticatedUser, async (req, res) => {
  try {
    const { userId, email } = getAccessContext(req)
    if (!userId || !email) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const parsed = inviteTokenSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const result = await acceptInvitation({
      token: parsed.data.token,
      actorUserId: userId,
      actorEmail: email,
    })
    return res.json(result)
  } catch (error) {
    return handleTeamError(error, res, 'Failed to accept invitation')
  }
})

/** PATCH /api/sites/v1/invitations/:id?siteId= */
router.patch('/invitations/:id', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const params = invitationIdParamsSchema.safeParse(req.params)
    if (!params.success) {
      return res.status(400).json({ error: validationErrorMessage(params.error) })
    }

    const parsed = roleBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const member = await updateInvitationRole({
      invitationId: params.data.id,
      siteId,
      role: parsed.data.role,
      capabilities: parsed.data.capabilities,
    })
    return res.json({ member })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to update invitation')
  }
})

/** POST /api/sites/v1/invitations/:id/resend?siteId= */
router.post('/invitations/:id/resend', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const params = invitationIdParamsSchema.safeParse(req.params)
    if (!params.success) {
      return res.status(400).json({ error: validationErrorMessage(params.error) })
    }

    const member = await resendInvitation({
      invitationId: params.data.id,
      siteId,
    })
    return res.json({ member })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to resend invitation')
  }
})

/** DELETE /api/sites/v1/invitations/:id?siteId= */
router.delete('/invitations/:id', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const params = invitationIdParamsSchema.safeParse(req.params)
    if (!params.success) {
      return res.status(400).json({ error: validationErrorMessage(params.error) })
    }

    await cancelInvitation({
      invitationId: params.data.id,
      siteId,
    })
    return res.json({ success: true })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to cancel invitation')
  }
})

/** PATCH /api/sites/v1/members/:userId?siteId= */
router.patch('/members/:userId', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const params = memberUserIdParamsSchema.safeParse(req.params)
    if (!params.success) {
      return res.status(400).json({ error: validationErrorMessage(params.error) })
    }

    const parsed = roleBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const member = await updateMemberRole({
      siteId,
      userId: params.data.userId,
      role: parsed.data.role,
      capabilities: parsed.data.capabilities,
    })
    return res.json({ member })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to update member')
  }
})

/** DELETE /api/sites/v1/members/:userId?siteId= */
router.delete('/members/:userId', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const params = memberUserIdParamsSchema.safeParse(req.params)
    if (!params.success) {
      return res.status(400).json({ error: validationErrorMessage(params.error) })
    }

    await removeMember({
      siteId,
      userId: params.data.userId,
    })
    return res.json({ success: true })
  } catch (error) {
    return handleTeamError(error, res, 'Failed to remove member')
  }
})

export default router
