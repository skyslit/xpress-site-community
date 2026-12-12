import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { UserPlusIcon, UsersIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/auth/hooks/useSession'
import { apiErrorMessage } from '@/lib/http/errors'
import type {
  InviteMemberFormValues,
  RoleUpdatePayload,
  TeamRow,
} from '@/features/sites/api/site-team.schemas'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useSiteMediaUsage } from '../../hooks/useSiteFiles'
import {
  canInviteTeamMembers,
  getInviteTeamPlanMessage,
} from '../../components/settings/team/team-plan'
import { UserLimitDialog } from '../../components/settings/team/UserLimitDialog'
import {
  useCancelTeamInvitation,
  useCreateTeamInvitation,
  useRemoveTeamMember,
  useResendTeamInvitation,
  useSiteTeam,
  useUpdateTeamInvitationRole,
  useUpdateTeamMemberRole,
} from '../../hooks/useSiteTeam'
import { ChangeRoleDialog } from '../../components/settings/team/ChangeRoleDialog'
import { InviteMemberDialog } from '../../components/settings/team/InviteMemberDialog'
import { TeamTable } from '../../components/settings/team/TeamTable'

const TeamSection = () => {
  const { site, countryCode } = useSiteDashboardContext()
  const { session } = useSession()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const [inviteOpen, setInviteOpen] = useState(false)
  const [userLimitOpen, setUserLimitOpen] = useState(false)
  const [roleRow, setRoleRow] = useState<TeamRow | null>(null)
  const [confirmRow, setConfirmRow] = useState<TeamRow | null>(null)
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'remove' | null>(null)

  usePageTitle(`Users & Roles · ${site.name}`)

  const {
    data: team,
    isPending,
    isError,
    error,
    refetch,
  } = useSiteTeam(siteId)
  const createInvite = useCreateTeamInvitation(siteId)
  const updateInviteRole = useUpdateTeamInvitationRole(siteId)
  const resendInvite = useResendTeamInvitation(siteId)
  const cancelInvite = useCancelTeamInvitation(siteId)
  const updateMemberRole = useUpdateTeamMemberRole(siteId)
  const removeMember = useRemoveTeamMember(siteId)
  const mediaUsageQuery = useSiteMediaUsage(siteId)
  const invitePlanMessage = getInviteTeamPlanMessage(countryCode)

  const openInvite = async () => {
    let usage = mediaUsageQuery.data
    if (!usage) {
      const result = await mediaUsageQuery.refetch()
      usage = result.data
    }
    if (usage && !canInviteTeamMembers(usage.plan)) {
      toast.error(invitePlanMessage)
      return
    }
    if (team?.userLimit != null && team.seatsUsed >= team.userLimit) {
      setUserLimitOpen(true)
      return
    }
    setInviteOpen(true)
  }

  const busy =
    createInvite.isPending ||
    updateInviteRole.isPending ||
    resendInvite.isPending ||
    cancelInvite.isPending ||
    updateMemberRole.isPending ||
    removeMember.isPending

  const handleInvite = async (input: InviteMemberFormValues) => {
    await createInvite.mutateAsync({
      email: input.email,
      role: input.role,
      capabilities: input.capabilities,
    })
    toast.success('Invitation sent')
  }

  const handleChangeRole = async (row: TeamRow, payload: RoleUpdatePayload) => {
    if (row.kind === 'invitation') {
      await updateInviteRole.mutateAsync({
        invitationId: row.invitationId!,
        role: payload.role,
        capabilities: payload.capabilities,
      })
    } else {
      await updateMemberRole.mutateAsync({
        userId: row.userId!,
        role: payload.role,
        capabilities: payload.capabilities,
      })
    }
    toast.success('Role updated')
  }

  const handleResend = async (row: TeamRow) => {
    try {
      await resendInvite.mutateAsync(row.invitationId!)
      toast.success('Invitation resent')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to resend invitation'))
    }
  }

  const openConfirm = (row: TeamRow, action: 'cancel' | 'remove') => {
    setConfirmRow(row)
    setConfirmAction(action)
  }

  const handleConfirm = async () => {
    if (!confirmRow || !confirmAction) return
    try {
      if (confirmAction === 'cancel') {
        await cancelInvite.mutateAsync(confirmRow.invitationId!)
        toast.success('Invitation canceled')
      } else {
        await removeMember.mutateAsync(confirmRow.userId!)
        toast.success('User removed')
      }
      setConfirmRow(null)
      setConfirmAction(null)
    } catch (err) {
      toast.error(
        apiErrorMessage(
          err,
          confirmAction === 'cancel'
            ? 'Failed to cancel invitation'
            : 'Failed to remove user',
        ),
      )
    }
  }

  if (isPending) {
    return <ScreenLoader label="Loading team" />
  }

  if (isError || !team) {
    return (
      <ErrorState
        title="Couldn't load team"
        description={apiErrorMessage(error, 'Failed to load team members.')}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Users & Roles' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Users & Roles
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Invite people by email and manage roles for your store.
            </p>
          </div>
          <Button
            type="button"
            className="cursor-pointer gap-1.5"
            disabled={busy}
            onClick={() => void openInvite()}
          >
            <UserPlusIcon className="size-4" aria-hidden="true" />
            Invite
          </Button>
        </div>

        {team.members.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            className="bg-white dark:bg-card"
            title="No team members yet"
            description="Invite people by email to collaborate on this store."
            action={
              <Button
                type="button"
                className="cursor-pointer gap-1.5"
                disabled={busy}
                onClick={() => void openInvite()}
              >
                <UserPlusIcon className="size-4" aria-hidden="true" />
                Invite
              </Button>
            }
          />
        ) : (
          <TeamTable
            members={team.members}
            busy={busy}
            currentUserId={session?.userId}
            onChangeRole={(row) => setRoleRow(row)}
            onResend={handleResend}
            onCancel={(row) => openConfirm(row, 'cancel')}
            onRemove={(row) => openConfirm(row, 'remove')}
          />
        )}

        <UserLimitDialog
          open={userLimitOpen}
          message={team.userLimitMessage}
          seatsUsed={team.seatsUsed}
          userLimit={team.userLimit}
          canUpgrade={team.canUpgradeUserLimit === true}
          onClose={() => setUserLimitOpen(false)}
        />

        <InviteMemberDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          loading={createInvite.isPending}
          onInvite={handleInvite}
        />

        <ChangeRoleDialog
          open={Boolean(roleRow)}
          row={roleRow}
          loading={updateInviteRole.isPending || updateMemberRole.isPending}
          onOpenChange={(open) => {
            if (!open) setRoleRow(null)
          }}
          onSave={handleChangeRole}
        />

        <ConfirmDialog
          open={Boolean(confirmRow && confirmAction)}
          onOpenChange={(open) => {
            if (!open) {
              setConfirmRow(null)
              setConfirmAction(null)
            }
          }}
          title={
            confirmAction === 'cancel' ? 'Cancel this invitation?' : 'Remove this user?'
          }
          description={
            confirmAction === 'cancel'
              ? `${confirmRow?.email ?? 'This person'} will no longer be able to join with the current invite link.`
              : `${confirmRow?.email ?? 'This user'} will lose access to this store.`
          }
          confirmLabel={confirmAction === 'cancel' ? 'Cancel invite' : 'Remove user'}
          variant="destructive"
          loading={cancelInvite.isPending || removeMember.isPending}
          onConfirm={handleConfirm}
        />
      </div>
    </div>
  )
}

export default TeamSection
