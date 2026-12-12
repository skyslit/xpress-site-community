import { differenceInCalendarDays, format, isValid, parse } from 'date-fns'
import {
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  GlobeIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiErrorMessage } from '@/lib/http/errors'
import type { PurchasedDomain } from '@/features/sites/api/domains.schemas'
import { usePurchasedDomains } from '@/features/sites/hooks/usePurchasedDomains'

const NAMECHEAP_DATE = 'MM/dd/yyyy'

const parseNamecheapDate = (value?: string) => {
  if (!value) return null
  const date = parse(value, NAMECHEAP_DATE, new Date())
  return isValid(date) ? date : null
}

const formatDate = (value?: string) => {
  const date = parseNamecheapDate(value)
  return date ? format(date, 'MMM dd, yyyy') : 'N/A'
}

const getStatus = (domain: PurchasedDomain) => {
  const expiresAt = parseNamecheapDate(domain.data?.Expires)
  if (expiresAt) {
    const daysRemaining = differenceInCalendarDays(expiresAt, new Date())
    if (daysRemaining < 0) {
      return {
        label: 'Expired',
        icon: TriangleAlertIcon,
        className: 'bg-destructive/10 text-destructive',
      }
    }
    if (daysRemaining <= 30) {
      return {
        label: 'Expiring soon',
        icon: TriangleAlertIcon,
        className: 'bg-destructive/10 text-destructive',
      }
    }
  }

  if (domain.processStatus === 'pending') {
    return {
      label: 'Pending',
      icon: ClockIcon,
      className: 'bg-warning/10 text-warning',
    }
  }

  return {
    label: 'Active',
    icon: CheckCircle2Icon,
    className: 'bg-success/10 text-success',
  }
}

export const PurchasedDomainsCard = ({ siteId }: { siteId: string }) => {
  const { data, isPending, isError, isFetching, error, refetch } =
    usePurchasedDomains(siteId)
  const domains = data ?? []

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Purchased domains</h2>

      {isPending ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-22 w-full rounded-xl" />
          <Skeleton className="h-22 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-4 shadow-sm">
          <p className="text-sm text-muted-foreground">
            {apiErrorMessage(error, "Couldn't load purchased domains.")}
          </p>
          <Button
            variant="outline"
            size="sm"
            loading={isFetching}
            onClick={() => void refetch()}
          >
            Retry
          </Button>
        </div>
      ) : domains.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-border bg-card px-4 py-10 shadow-sm">
          <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-muted">
            <GlobeIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-foreground">No domains purchased</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Purchase a domain to connect it to your site
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {domains.length} domain{domains.length === 1 ? '' : 's'} purchased
          </p>
          <ul className="space-y-3">
            {domains.map((entry) => {
              const status = getStatus(entry)
              const StatusIcon = status.icon
              return (
                <li
                  key={entry._id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-4"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <GlobeIcon
                      className="size-5 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {entry.domain}
                    </p>
                    <div className="mt-2 space-y-1">
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarIcon className="size-3.5 shrink-0" aria-hidden="true" />
                        Created: {formatDate(entry.data?.Created)}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
                        Expires: {formatDate(entry.data?.Expires)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${status.className}`}
                  >
                    <StatusIcon className="size-3.5" aria-hidden="true" />
                    {status.label}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
