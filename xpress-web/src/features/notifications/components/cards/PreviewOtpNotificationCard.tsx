import { KeyIcon } from 'lucide-react'
import { toast } from 'sonner'
import { formatRelativeTime } from '@/lib/date'
import type { NotificationCardProps } from './NotificationCardShell'
import { NotificationCardShell, NotificationIcon } from './NotificationCardShell'

type PreviewOtpPayload = {
  otp?: string | number | null
}

function getOtpDigits(payload: PreviewOtpPayload | undefined): string {
  return String(payload?.otp ?? '')
    .replace(/\D/g, '')
    .slice(0, 6)
}

export function PreviewOtpNotificationCard({
  item,
  isUnseen,
  isLastInSection,
}: NotificationCardProps) {
  const otp = getOtpDigits(item.payload as PreviewOtpPayload | undefined)
  const digits = otp.split('')
  const time = formatRelativeTime(item.lastUpdatedAt)

  const handleCopy = async () => {
    if (!otp) return
    try {
      await navigator.clipboard.writeText(otp)
      toast.success('Preview code copied')
    } catch {
      toast.error('Could not copy the preview code')
    }
  }

  return (
    <NotificationCardShell
      isUnseen={isUnseen}
      isLastInSection={isLastInSection}
      onClick={otp ? () => void handleCopy() : undefined}
      aria-label={otp ? 'Copy preview verification code' : undefined}
    >
      <NotificationIcon>
        <KeyIcon className="size-4" aria-hidden="true" />
      </NotificationIcon>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start gap-3">
          <p className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[1.35] font-semibold tracking-[-0.01em] break-words text-[#111827]">
            {item.title || 'Preview verification code'}
          </p>
          {time ? (
            <time className="mt-0.5 shrink-0 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
              {time}
            </time>
          ) : null}
        </div>
        <p className="text-[13px] leading-[1.45] font-medium text-[#6B7280]">
          Enter this code in your browser to open the site preview.
        </p>
        {digits.length > 0 ? (
          <div className="flex items-center gap-1.5">
            {digits.map((digit, index) => (
              <div
                key={`${digit}-${index}`}
                className="flex h-10 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] transition-colors group-hover:border-[#407BFF]/40"
              >
                <span className="text-lg leading-none font-semibold tracking-tight text-[#111827] tabular-nums">
                  {digit}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {otp ? (
          <p className="text-[11px] font-semibold tracking-wide text-[#407BFF]/80 uppercase transition-colors group-hover:text-[#407BFF]">
            Click to copy
          </p>
        ) : null}
      </div>
    </NotificationCardShell>
  )
}
