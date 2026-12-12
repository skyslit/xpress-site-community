import { MoreVerticalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  siteRoleLabel,
  teamStatusLabel,
  type TeamDisplayStatus,
  type TeamRow,
} from '@/features/sites/api/site-team.schemas'
import { SITE_CAPABILITY_OPTIONS } from '@/features/sites/lib/site-capabilities'
import { formatUtcDate } from '@/lib/date'
import { cn } from '@/lib/utils'

const capabilityLabels = (capabilities: string[]): string =>
  capabilities
    .map(
      (capability) =>
        SITE_CAPABILITY_OPTIONS.find((option) => option.value === capability)?.label ??
        capability,
    )
    .join(' · ')

const RoleCell = ({ role, capabilities }: Pick<TeamRow, 'role' | 'capabilities'>) => {
  const accessSummary =
    role === 'custom' && capabilities.length > 0 ? capabilityLabels(capabilities) : null

  return (
    <div className="min-w-0">
      <p className="text-sm text-foreground">{siteRoleLabel(role)}</p>
      {accessSummary ? (
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{accessSummary}</p>
      ) : null}
    </div>
  )
}

type TeamTableProps = {
  members: TeamRow[]
  busy?: boolean
  currentUserId?: string | null
  onChangeRole: (row: TeamRow) => void
  onResend: (row: TeamRow) => void
  onCancel: (row: TeamRow) => void
  onRemove: (row: TeamRow) => void
}

const TeamStatusBadge = ({ status }: { status: TeamDisplayStatus }) => {
  const isActive = status === 'active'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        isActive
          ? 'bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/20'
          : 'bg-muted text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          isActive ? 'bg-emerald-500' : 'bg-muted-foreground/50',
        )}
        aria-hidden="true"
      />
      {teamStatusLabel(status)}
    </span>
  )
}

const RowActions = ({
  row,
  busy,
  isYou,
  onChangeRole,
  onResend,
  onCancel,
  onRemove,
  triggerVariant = 'ghost',
}: {
  row: TeamRow
  busy: boolean
  isYou: boolean
  onChangeRole: (row: TeamRow) => void
  onResend: (row: TeamRow) => void
  onCancel: (row: TeamRow) => void
  onRemove: (row: TeamRow) => void
  triggerVariant?: 'ghost' | 'outline'
}) => {
  const invite = row.kind === 'invitation'

  if (row.role === 'owner') return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size="icon"
          className="size-8"
          disabled={busy}
          aria-label="Team member actions"
        >
          <MoreVerticalIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem onClick={() => onChangeRole(row)}>Change role</DropdownMenuItem>
        {invite ? (
          <>
            <DropdownMenuItem onClick={() => onResend(row)}>Resend invite</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => onCancel(row)}>
              Cancel invite
            </DropdownMenuItem>
          </>
        ) : isYou ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => onRemove(row)}>
              Remove user
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const TeamTable = ({
  members,
  busy = false,
  currentUserId = null,
  onChangeRole,
  onResend,
  onCancel,
  onRemove,
}: TeamTableProps) => (
  <>
    <div className="space-y-3 lg:hidden">
      {members.map((member) => {
        const isYou = currentUserId != null && member.userId === currentUserId

        return (
          <div
            key={member.id}
            className="rounded-xl border border-border bg-white p-4 shadow-sm dark:bg-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {member.email || '—'}
                  {isYou ? (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      (You)
                    </span>
                  ) : null}
                </p>
                {member.name ? (
                  <p className="truncate text-xs text-muted-foreground">{member.name}</p>
                ) : null}
                <div className="mt-1">
                  <RoleCell role={member.role} capabilities={member.capabilities} />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <TeamStatusBadge status={member.status} />
                <RowActions
                  row={member}
                  busy={busy}
                  isYou={isYou}
                  triggerVariant="outline"
                  onChangeRole={onChangeRole}
                  onResend={onResend}
                  onCancel={onCancel}
                  onRemove={onRemove}
                />
              </div>
            </div>
          </div>
        )
      })}
    </div>

    <div className="hidden overflow-hidden rounded-lg border border-border bg-white dark:bg-card lg:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Date</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((member) => {
            const isYou = currentUserId != null && member.userId === currentUserId

            return (
              <TableRow key={member.id}>
                <TableCell>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {member.email || '—'}
                      {isYou ? (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          (You)
                        </span>
                      ) : null}
                    </p>
                    {member.name ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {member.name}
                      </p>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>
                  <RoleCell role={member.role} capabilities={member.capabilities} />
                </TableCell>
                <TableCell>
                  <TeamStatusBadge status={member.status} />
                </TableCell>
                <TableCell>
                  <span className="text-[13px] tabular-nums text-muted-foreground">
                    {member.createdAt ? formatUtcDate(member.createdAt) : '—'}
                  </span>
                </TableCell>
                <TableCell>
                  <RowActions
                    row={member}
                    busy={busy}
                    isYou={isYou}
                    onChangeRole={onChangeRole}
                    onResend={onResend}
                    onCancel={onCancel}
                    onRemove={onRemove}
                  />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  </>
)
