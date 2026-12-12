import { AlertTriangleIcon, ArrowRightIcon, MessageCircleIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDomainRenewalAlert } from '../../hooks/useDomainRenewalAlert'
import { redirectToDomainRenewal } from '../../lib/domain-redirect'
import { SUPPORT_WHATSAPP_URL } from '../../lib/support'

type DomainRenewalAlertProps = {
  siteId: string
  returnTo: string
}

export const DomainRenewalAlert = ({ siteId, returnTo }: DomainRenewalAlertProps) => {
  const { data: domains } = useDomainRenewalAlert(siteId)

  if (!domains?.length) {
    return null
  }

  return (
    <div className="space-y-3">
      {domains.map((item) => {
        const title =
          item.daysRemaining < 0
            ? 'Your domain has expired'
            : 'Your domain will expire soon'

        const description =
          item.daysRemaining < 0
            ? `${item.domain} is already due for renewal.`
            : item.daysRemaining === 0
              ? `${item.domain} is due for renewal today.`
              : `${item.domain} is due for renewal in ${item.daysRemaining} day${item.daysRemaining === 1 ? '' : 's'}.`

        return (
          <div
            key={item.domain}
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3.5 sm:px-5 sm:py-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <AlertTriangleIcon className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
                    Important
                  </p>
                  <p className="text-base font-semibold text-danger-foreground sm:text-lg">
                    {title}
                  </p>
                  <p className="text-sm text-danger-foreground/90">{description}</p>
                  {item.price != null && (
                    <p className="text-sm font-medium text-danger-foreground">
                      Renew @ ₹{item.price.toLocaleString('en-IN')} per year
                    </p>
                  )}
                </div>
              </div>

              <Button
                size="sm"
                className="w-full shrink-0 gap-1.5 rounded-full sm:w-auto"
                onClick={() =>
                  redirectToDomainRenewal({ siteId, domain: item.domain, returnTo })
                }
              >
                Renew domain
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )
      })}

      <a
        href={SUPPORT_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        <MessageCircleIcon className="size-4 shrink-0 text-[#25D366]" aria-hidden="true" />
        Contact support on WhatsApp if you need help
      </a>
    </div>
  )
}
