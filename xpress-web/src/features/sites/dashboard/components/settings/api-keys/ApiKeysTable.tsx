import { Trash2Icon } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { ApiKey } from '@/features/sites/api/api-keys.schemas'
import { formatRelativeTime } from '@/lib/date'
import { cn } from '@/lib/utils'

const formatDate = (iso: string) => format(parseISO(iso), 'd MMM yyyy')

const StatusBadge = ({ status }: { status: ApiKey['status'] }) => {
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
      {isActive ? 'Active' : 'Expired'}
    </span>
  )
}

const KeyPreview = ({ apiKey }: { apiKey: ApiKey }) => (
  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{apiKey.keyPreview}…</code>
)

const RevokeButton = ({
  apiKey,
  busy,
  onRevoke,
}: {
  apiKey: ApiKey
  busy: boolean
  onRevoke: (apiKey: ApiKey) => void
}) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    className="cursor-pointer gap-1.5 text-destructive hover:text-destructive"
    disabled={busy}
    onClick={() => onRevoke(apiKey)}
  >
    <Trash2Icon className="size-4" aria-hidden="true" />
    {apiKey.status === 'active' ? 'Revoke' : 'Remove'}
  </Button>
)

type ApiKeysTableProps = {
  apiKeys: ApiKey[]
  busy?: boolean
  onRevoke: (apiKey: ApiKey) => void
}

export const ApiKeysTable = ({ apiKeys, busy = false, onRevoke }: ApiKeysTableProps) => (
  <>
    <div className="space-y-3 lg:hidden">
      {apiKeys.map((apiKey) => (
        <div
          key={apiKey.id}
          className="rounded-xl border border-border bg-white p-4 shadow-sm dark:bg-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="truncate font-medium">{apiKey.description || 'Untitled key'}</p>
              <KeyPreview apiKey={apiKey} />
              <p className="text-xs text-muted-foreground">
                Created {formatDate(apiKey.createdAt)} · Expires {formatDate(apiKey.expiresAt)}
              </p>
              <p className="text-xs text-muted-foreground">
                Last used{' '}
                {apiKey.lastUsedAt ? formatRelativeTime(apiKey.lastUsedAt) : 'never'}
              </p>
            </div>
            <StatusBadge status={apiKey.status} />
          </div>
          <div className="mt-3 flex justify-end">
            <RevokeButton apiKey={apiKey} busy={busy} onRevoke={onRevoke} />
          </div>
        </div>
      ))}
    </div>

    <div className="hidden overflow-hidden rounded-lg border border-border bg-white dark:bg-card lg:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Description</TableHead>
            <TableHead>Key</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead>Last used</TableHead>
            <TableHead className="w-0" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {apiKeys.map((apiKey) => (
            <TableRow key={apiKey.id}>
              <TableCell className="max-w-64">
                <p className="truncate font-medium">{apiKey.description || 'Untitled key'}</p>
                {apiKey.createdBy.email ? (
                  <p className="truncate text-xs text-muted-foreground">
                    by {apiKey.createdBy.email}
                  </p>
                ) : null}
              </TableCell>
              <TableCell>
                <KeyPreview apiKey={apiKey} />
              </TableCell>
              <TableCell>
                <StatusBadge status={apiKey.status} />
              </TableCell>
              <TableCell className="text-sm">{formatDate(apiKey.createdAt)}</TableCell>
              <TableCell className="text-sm">{formatDate(apiKey.expiresAt)}</TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {apiKey.lastUsedAt ? formatRelativeTime(apiKey.lastUsedAt) : 'Never'}
              </TableCell>
              <TableCell className="text-right">
                <RevokeButton apiKey={apiKey} busy={busy} onRevoke={onRevoke} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  </>
)
