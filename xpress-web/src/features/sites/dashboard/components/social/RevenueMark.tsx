import rupeeIcon from '@/assets/images/social/rupee-icon.png'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type RevenueMarkProps = {
  size: 'post' | 'story'
}

export const RevenueMark = ({ size }: RevenueMarkProps) => {
  const { siteCountry } = useSiteDashboardContext()

  if (siteCountry.isIndia) {
    return (
      <span
        aria-hidden
        className={`inline-block bg-[#12DB55] ${size === 'post' ? 'h-3.5 w-2.5' : 'h-3 w-2'}`}
        style={{
          maskImage: `url(${rupeeIcon})`,
          WebkitMaskImage: `url(${rupeeIcon})`,
          maskSize: 'contain',
          WebkitMaskSize: 'contain',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
          maskPosition: 'center',
          WebkitMaskPosition: 'center',
        }}
      />
    )
  }

  const mark = siteCountry.currencySymbol
  if (!mark) return null
  const compact = mark.length > 1
  return (
    <span
      className={`font-plex font-semibold leading-none text-white ${
        compact
          ? size === 'post'
            ? 'text-[10px] md:text-[11px]'
            : 'text-[9px]'
          : size === 'post'
            ? 'text-sm md:text-[15px]'
            : 'text-xs'
      }`}
    >
      {mark}
    </span>
  )
}
