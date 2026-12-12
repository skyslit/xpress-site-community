import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  cancelTeamInvitation,
  createTeamInvitation,
  fetchTeam,
  removeTeamMember,
  resendTeamInvitation,
  updateTeamInvitationRole,
  updateTeamMemberRole,
} from '../../api/site-team.api'
import type {
  RoleUpdatePayload,
  SiteCapabilityRole,
  SiteRole,
  TeamList,
  TeamRow,
} from '../../api/site-team.schemas'

const replaceMember = (current: TeamList | undefined, next: TeamRow): TeamList => {
  const members = current?.members ?? []
  const index = members.findIndex((row) => row.id === next.id)
  const nextMembers =
    index < 0
      ? [next, ...members]
      : [...members.slice(0, index), next, ...members.slice(index + 1)]
  return {
    ...current,
    members: nextMembers,
    seatsUsed: current?.seatsUsed ?? 0,
  }
}

const setTeamMember = (queryClient: QueryClient, siteId: string, member: TeamRow) => {
  queryClient.setQueryData<TeamList>(queryKeys.team.all(siteId), (current) =>
    replaceMember(current, member),
  )
}

export const useSiteTeam = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.team.all(siteId),
    queryFn: () => fetchTeam(siteId),
    enabled: Boolean(siteId),
  })

export const useCreateTeamInvitation = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: {
      email: string
      role: SiteRole
      capabilities?: SiteCapabilityRole[]
    }) => createTeamInvitation(siteId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all(siteId) })
    },
  })
}

export const useUpdateTeamInvitationRole = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { invitationId: string } & RoleUpdatePayload) =>
      updateTeamInvitationRole(siteId, input.invitationId, {
        role: input.role,
        capabilities: input.capabilities,
      }),
    onSuccess: (member) => setTeamMember(queryClient, siteId, member),
  })
}

export const useResendTeamInvitation = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (invitationId: string) => resendTeamInvitation(siteId, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all(siteId) })
    },
  })
}

export const useCancelTeamInvitation = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (invitationId: string) => cancelTeamInvitation(siteId, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all(siteId) })
    },
  })
}

export const useUpdateTeamMemberRole = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { userId: string } & RoleUpdatePayload) =>
      updateTeamMemberRole(siteId, input.userId, {
        role: input.role,
        capabilities: input.capabilities,
      }),
    onSuccess: (member) => setTeamMember(queryClient, siteId, member),
  })
}

export const useRemoveTeamMember = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => removeTeamMember(siteId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all(siteId) })
    },
  })
}
