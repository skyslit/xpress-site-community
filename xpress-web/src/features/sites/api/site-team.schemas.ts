import { z } from 'zod'
import { SITE_CAPABILITY_ROLES } from '@/features/sites/lib/site-capabilities'

export type { SiteCapabilityRole } from '@/features/sites/lib/site-capabilities'

export const siteRoleSchema = z.enum(['owner', 'manager', 'custom'])
export type SiteRole = z.infer<typeof siteRoleSchema>

export const assignableSiteRoleSchema = z.enum(['manager', 'custom'])
export type AssignableSiteRole = z.infer<typeof assignableSiteRoleSchema>

export const siteCapabilitySchema = z.enum(SITE_CAPABILITY_ROLES)

export const teamDisplayStatusSchema = z.enum(['active', 'invited', 'expired'])
export type TeamDisplayStatus = z.infer<typeof teamDisplayStatusSchema>

export const teamRowSchema = z.object({
  id: z.string(),
  kind: z.enum(['member', 'invitation']),
  email: z.string().nullable(),
  name: z.string().nullable(),
  role: siteRoleSchema,
  capabilities: z.array(siteCapabilitySchema),
  status: teamDisplayStatusSchema,
  userId: z.string().nullable(),
  invitationId: z.string().nullable(),
  createdAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
})

export type TeamRow = z.infer<typeof teamRowSchema>

export const teamListResponseSchema = z.object({
  members: z.array(teamRowSchema),
  seatsUsed: z.number(),
  userLimit: z.number().optional(),
  canUpgradeUserLimit: z.boolean().optional(),
  userLimitMessage: z.string().optional(),
})

export type TeamList = z.infer<typeof teamListResponseSchema>

export const teamMemberResponseSchema = z.object({
  member: teamRowSchema,
})

export const invitePreviewSchema = z.object({
  invitationId: z.string(),
  siteId: z.string(),
  siteName: z.string(),
  siteSlug: z.string().nullable(),
  email: z.string(),
  role: siteRoleSchema,
  capabilities: z.array(siteCapabilitySchema),
  expiresAt: z.string(),
})

export type InvitePreview = z.infer<typeof invitePreviewSchema>

export const invitePreviewResponseSchema = z.object({
  invitation: invitePreviewSchema,
})

export const acceptInviteResponseSchema = z.object({
  siteId: z.string(),
  siteSlug: z.string().nullable(),
  role: siteRoleSchema,
  capabilities: z.array(siteCapabilitySchema),
})

export type AcceptInviteResult = z.infer<typeof acceptInviteResponseSchema>

export const SITE_ROLE_OPTIONS: Array<{ value: SiteRole; label: string }> = [
  { value: 'owner', label: 'Owner' },
  { value: 'manager', label: 'Manager' },
  { value: 'custom', label: 'Custom' },
]

export const inviteMemberFormSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address'),
    role: assignableSiteRoleSchema,
    capabilities: z.array(siteCapabilitySchema),
  })
  .superRefine((value, ctx) => {
    if (value.role === 'custom' && value.capabilities.length < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['capabilities'],
        message: 'Select at least one area for a custom role',
      })
    }
  })

export type InviteMemberFormValues = z.infer<typeof inviteMemberFormSchema>

export type RoleUpdatePayload = {
  role: AssignableSiteRole
  capabilities?: z.infer<typeof siteCapabilitySchema>[]
}

export const siteRoleLabel = (role: SiteRole): string =>
  SITE_ROLE_OPTIONS.find((option) => option.value === role)!.label

export const teamStatusLabel = (status: TeamDisplayStatus): string => {
  switch (status) {
    case 'active':
      return 'Active'
    case 'invited':
      return 'Invited'
    case 'expired':
      return 'Expired'
  }
}
