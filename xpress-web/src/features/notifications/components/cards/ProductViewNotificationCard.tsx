import { useState, type MouseEvent } from 'react'
import { EyeIcon, PackageIcon } from 'lucide-react'
import { formatRelativeTime } from '@/lib/date'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { useNotificationClickHandler } from '../../lib/run-notification-action'
import type { NotificationCardProps } from './NotificationCardShell'
import { NotificationCardShell, NotificationIcon } from './NotificationCardShell'

type ProductViewPayload = {
  defaultImage?: string
  name?: string
  totalViews?: number
  productName?: string
}

export function ProductViewNotificationCard({
  item,
  isUnseen,
  isLastInSection,
  site,
  siteRoles,
  onClose,
}: NotificationCardProps) {
  const payload = (item.payload ?? {}) as ProductViewPayload
  const productName = payload.productName?.trim() || 'this product'
  const totalViews = payload.totalViews ?? 0
  const viewerName = payload.name?.trim()
  const imageUrl = getSiteAssetUrl(item.siteId, payload.defaultImage)
  const [imageFailed, setImageFailed] = useState(false)
  const othersCount = viewerName ? Math.max(0, totalViews - 1) : 0
  const time = formatRelativeTime(item.lastUpdatedAt)
  const showImage = Boolean(imageUrl) && !imageFailed
  const onClick = useNotificationClickHandler(item, onClose, siteRoles, site)
  const instagramHandle = viewerName?.replace(/^@/, '').trim() ?? ''

  return (
    <NotificationCardShell
      isUnseen={isUnseen}
      isLastInSection={isLastInSection}
      align="center"
      onClick={onClick}
    >
      <NotificationIcon>
        <EyeIcon className="size-4" aria-hidden="true" />
      </NotificationIcon>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3">
          <p className="line-clamp-3 min-w-0 flex-1 text-[13px] leading-[1.45] font-medium wrap-break-word text-[#6B7280]">
            {viewerName ? (
              <>
                <a
                  href={`https://www.instagram.com/${encodeURIComponent(instagramHandle)}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#407BFF] underline-offset-2 hover:underline"
                  onClick={(event: MouseEvent) => event.stopPropagation()}
                >
                  {viewerName}
                </a>
                {othersCount > 0 ? (
                  <>
                    {' and '}
                    <span className="font-semibold text-[#111827]">
                      {othersCount} {othersCount === 1 ? 'other' : 'others'}
                    </span>
                  </>
                ) : null}
                {' viewed '}
                <span className="font-semibold text-[#111827]">{productName}</span>
              </>
            ) : (
              <>
                {`${totalViews} ${totalViews === 1 ? 'person' : 'people'} viewed `}
                <span className="font-semibold text-[#111827]">{productName}</span>
              </>
            )}
          </p>
          {time ? (
            <time className="mt-0.5 shrink-0 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
              {time}
            </time>
          ) : null}
        </div>
      </div>

      <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#F3F4F6] ring-1 ring-black/5 transition-transform duration-150 group-hover:scale-[1.02]">
        {showImage ? (
          <img
            src={imageUrl}
            alt=""
            className="size-full object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <PackageIcon className="size-4 text-[#9CA3AF]" aria-hidden="true" />
        )}
      </div>
    </NotificationCardShell>
  )
}
