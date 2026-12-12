import { z } from 'zod'
import {
  SITE_CAPABILITY_ROLES,
  SITE_JOB_ROLES,
  type SiteJobRole,
} from '../../lib/site-capability-roles'

export type SiteRole = SiteJobRole

export const siteRoleSchema = z.enum(SITE_JOB_ROLES)
export const assignableSiteRoleSchema = z.enum(['manager', 'custom'])
export type AssignableSiteRole = z.infer<typeof assignableSiteRoleSchema>
export const siteCapabilityRoleSchema = z.enum(SITE_CAPABILITY_ROLES)

function refineRoleAndCapabilities(
  value: {
    role: AssignableSiteRole
    capabilities?: z.infer<typeof siteCapabilityRoleSchema>[]
  },
  ctx: z.RefinementCtx,
) {
  if (value.role === 'custom') {
    if (!value.capabilities?.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['capabilities'],
        message: 'Select at least one capability for a custom role',
      })
    }
    return
  }
  if (value.capabilities?.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['capabilities'],
      message: 'Capabilities are only allowed for the custom role',
    })
  }
}

export const createInvitationBodySchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address'),
    role: assignableSiteRoleSchema,
    capabilities: z.array(siteCapabilityRoleSchema).optional(),
  })
  .superRefine(refineRoleAndCapabilities)

export const roleBodySchema = z
  .object({
    role: assignableSiteRoleSchema,
    capabilities: z.array(siteCapabilityRoleSchema).optional(),
  })
  .superRefine(refineRoleAndCapabilities)

export const invitationIdParamsSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid invitation id'),
})

export const memberUserIdParamsSchema = z.object({
  userId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid user id'),
})

export const inviteTokenSchema = z.object({
  token: z.string().trim().min(1, 'Invite token is required'),
})

export class SiteTeamError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'SiteTeamError'
    this.status = status
  }
}
