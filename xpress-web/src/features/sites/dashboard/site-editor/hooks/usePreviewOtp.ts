import { useEffect, useRef, useState } from 'react'
import { fetchNotifications } from '@/features/notifications/api/notifications.api'

const PREVIEW_OTP_CARD_TYPE = 'preview_otp'
const POLL_INTERVAL_MS = 5000

function toOtp(value: unknown): string | null {
  const digits = String(value ?? '')
    .replace(/\D/g, '')
    .slice(0, 6)
  return digits.length === 6 ? digits : null
}

function isAfterOpenedAt(lastUpdatedAt: unknown, openedAt: number): boolean {
  if (typeof lastUpdatedAt !== 'string' || !lastUpdatedAt) return false
  const updatedAtMs = new Date(lastUpdatedAt).getTime()
  if (Number.isNaN(updatedAtMs)) return false
  return updatedAtMs > openedAt
}

export function usePreviewOtp({
  active,
  siteId,
}: {
  active: boolean
  siteId?: string | null
}): string {
  const [otp, setOtp] = useState('')
  const openedAtRef = useRef<number | null>(null)
  const lastPresentedOtpRef = useRef('')
  const inFlightRef = useRef(false)

  useEffect(() => {
    if (!active || !siteId) {
      openedAtRef.current = null
      lastPresentedOtpRef.current = ''
      setOtp('')
      return
    }

    openedAtRef.current = Date.now()
    lastPresentedOtpRef.current = ''
    setOtp('')

    let cancelled = false

    const poll = async () => {
      const openedAt = openedAtRef.current
      if (cancelled || inFlightRef.current || openedAt == null) return
      inFlightRef.current = true
      try {
        const { notifications } = await fetchNotifications(siteId, 1)
        if (cancelled) return
        const latest = notifications.find((item) => {
          if (item.cardType !== PREVIEW_OTP_CARD_TYPE) return false
          if (!isAfterOpenedAt(item.lastUpdatedAt, openedAt)) return false
          return Boolean(toOtp(item.payload?.otp))
        })
        const nextOtp = toOtp(latest?.payload?.otp)
        if (!nextOtp || nextOtp === lastPresentedOtpRef.current) return
        lastPresentedOtpRef.current = nextOtp
        setOtp(nextOtp)
      } catch {
        // Next poll retries.
      } finally {
        inFlightRef.current = false
      }
    }

    void poll()
    const intervalId = window.setInterval(() => {
      void poll()
    }, POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [active, siteId])

  return otp
}
