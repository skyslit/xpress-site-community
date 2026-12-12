import { client } from '@/lib/http/client'
import {
  acceptInviteResponseSchema,
  invitePreviewResponseSchema,
  teamListResponseSchema,
  teamMemberResponseSchema,
  type AcceptInviteResult,
  type InvitePreview,
  type RoleUpdatePayload,
  type SiteRole,
  type TeamList,
  type TeamRow,
  type SiteCapabilityRole,
} from './site-team.schemas'

export const fetchTeam = async (siteId: string): Promise<TeamList> => {
  const { data } = await client.get('/sites/v1/team', { params: { siteId } })
  return teamListResponseSchema.parse(data)
}

export const createTeamInvitation = async (
  siteId: string,
  payload: { email: string; role: SiteRole; capabilities?: SiteCapabilityRole[] },
): Promise<TeamRow> => {
  const { data } = await client.post('/sites/v1/invitations', payload, {
    params: { siteId },
  })
  return teamMemberResponseSchema.parse(data).member
}

export const updateTeamInvitationRole = async (
  siteId: string,
  invitationId: string,
  payload: RoleUpdatePayload,
): Promise<TeamRow> => {
  const { data } = await client.patch(
    `/sites/v1/invitations/${invitationId}`,
    payload,
    { params: { siteId } },
  )
  return teamMemberResponseSchema.parse(data).member
}

export const resendTeamInvitation = async (
  siteId: string,
  invitationId: string,
): Promise<TeamRow> => {
  const { data } = await client.post(
    `/sites/v1/invitations/${invitationId}/resend`,
    {},
    { params: { siteId } },
  )
  return teamMemberResponseSchema.parse(data).member
}

export const cancelTeamInvitation = async (
  siteId: string,
  invitationId: string,
): Promise<void> => {
  await client.delete(`/sites/v1/invitations/${invitationId}`, {
    params: { siteId },
  })
}

export const updateTeamMemberRole = async (
  siteId: string,
  userId: string,
  payload: RoleUpdatePayload,
): Promise<TeamRow> => {
  const { data } = await client.patch(`/sites/v1/members/${userId}`, payload, {
    params: { siteId },
  })
  return teamMemberResponseSchema.parse(data).member
}

export const removeTeamMember = async (
  siteId: string,
  userId: string,
): Promise<void> => {
  await client.delete(`/sites/v1/members/${userId}`, {
    params: { siteId },
  })
}

export const fetchInvitePreview = async (token: string): Promise<InvitePreview> => {
  const { data } = await client.get('/sites/v1/invitations/by-token', {
    params: { token },
  })
  return invitePreviewResponseSchema.parse(data).invitation
}

export const acceptTeamInvitation = async (token: string): Promise<AcceptInviteResult> => {
  const { data } = await client.post('/sites/v1/invitations/accept', { token })
  return acceptInviteResponseSchema.parse(data)
}
