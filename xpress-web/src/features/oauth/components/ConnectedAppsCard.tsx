import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlugZapIcon, UnplugIcon } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import { formatRelativeTime } from '@/lib/date'
import { disconnectApp, fetchConnectedApps } from '../api/oauth.api'
import type { ConnectedApp } from '../api/oauth.schemas'

const SCOPE_LABELS: Record<string, string> = { products: 'Products', orders: 'Orders' }

const connectedAppsKey = (siteId: string) => ['connected-apps', siteId] as const

/**
 * Apps connected to this store through OAuth, such as AI assistants. Renders nothing on installs
 * that don't offer connected apps.
 */
export const ConnectedAppsCard = ({ siteId }: { siteId: string }) => {
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<ConnectedApp | null>(null)

  const { data: apps, isPending, isError, error } = useQuery({
    queryKey: connectedAppsKey(siteId),
    queryFn: () => fetchConnectedApps(siteId),
    enabled: Boolean(siteId),
  })

  const disconnect = useMutation({
    mutationFn: (connectionId: string) => disconnectApp(siteId, connectionId),
    onSuccess: (_data, connectionId) => {
      queryClient.setQueryData<ConnectedApp[] | null>(connectedAppsKey(siteId), (current) =>
        (current ?? []).filter((app) => app.id !== connectionId),
      )
      toast.success('App disconnected from this store')
      setTarget(null)
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to disconnect the app')),
  })

  if (isPending || apps === null) return null

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">Connected apps</h2>
        <p className="text-sm text-muted-foreground">
          Apps your team connected to this store by signing in, such as AI assistants. Each acts for
          the person who connected it, within their role.
        </p>
      </div>

      {isError ? (
        <p className="text-sm text-destructive">{apiErrorMessage(error, 'Failed to load connected apps.')}</p>
      ) : apps.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-white p-4 text-sm text-muted-foreground dark:bg-card">
          <PlugZapIcon className="size-4 shrink-0" aria-hidden="true" />
          No apps are connected to this store.
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-white shadow-sm dark:bg-card">
          {apps.map((app) => (
            <li key={app.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1 text-sm">
                <p className="font-medium text-foreground">
                  {app.appName} <span className="font-normal text-muted-foreground">· {app.redirectHost}</span>
                </p>
                <p className="text-muted-foreground">
                  {app.scopes.map((scope) => SCOPE_LABELS[scope] ?? scope).join(', ')} · Connected by{' '}
                  {app.connectedBy.email ?? 'a team member'} on {format(parseISO(app.createdAt), 'd MMM yyyy')}
                  {app.siteCount > 1 ? ` · also on ${app.siteCount - 1} other store${app.siteCount > 2 ? 's' : ''}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">
                  {app.lastUsedAt ? `Last used ${formatRelativeTime(app.lastUsedAt)}` : 'Not used yet'}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="cursor-pointer gap-1.5 text-destructive hover:text-destructive"
                disabled={disconnect.isPending}
                onClick={() => setTarget(app)}
              >
                <UnplugIcon className="size-4" aria-hidden="true" />
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
        title={`Disconnect ${target?.appName ?? 'this app'}?`}
        description="It will lose access to this store immediately. Its access to other stores, if any, is not affected. It can be connected again later."
        confirmLabel="Disconnect"
        variant="destructive"
        loading={disconnect.isPending}
        onConfirm={() => target && disconnect.mutate(target.id)}
      />
    </section>
  )
}
