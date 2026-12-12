import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronDownIcon, ChevronUpIcon, CrosshairIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const MAX_TRAVEL = 38
const MAX_SPEED = 350
const DEAD_ZONE = 10
const NUDGE_HEARTBEAT_MS = 50

type PreviewRecenterControlProps = {
  showRecenterLabel?: boolean
  onRecenter: () => void
  onNudgeVelocity: (velocityY: number) => void
}

function translationToVelocity(translationY: number): number {
  const abs = Math.abs(translationY)
  if (abs <= DEAD_ZONE) return 0
  const sign = translationY > 0 ? 1 : -1
  const t = Math.min(1, (abs - DEAD_ZONE) / (MAX_TRAVEL - DEAD_ZONE))
  return sign * t * MAX_SPEED
}

export function PreviewRecenterControl({
  showRecenterLabel = false,
  onRecenter,
  onNudgeVelocity,
}: PreviewRecenterControlProps) {
  const [translateY, setTranslateY] = useState(0)
  const [velocityY, setVelocityY] = useState(0)
  const velocityRef = useRef(0)
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const startYRef = useRef(0)

  const stopHeartbeat = useCallback(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current)
      heartbeatRef.current = null
    }
    velocityRef.current = 0
    setVelocityY(0)
    onNudgeVelocity(0)
  }, [onNudgeVelocity])

  const setNudgeVelocity = useCallback(
    (nextVelocityY: number) => {
      velocityRef.current = nextVelocityY
      setVelocityY(nextVelocityY)
      onNudgeVelocity(nextVelocityY)
      if (nextVelocityY === 0) {
        if (heartbeatRef.current) {
          clearInterval(heartbeatRef.current)
          heartbeatRef.current = null
        }
        return
      }
      if (!heartbeatRef.current) {
        heartbeatRef.current = setInterval(() => {
          onNudgeVelocity(velocityRef.current)
        }, NUDGE_HEARTBEAT_MS)
      }
    },
    [onNudgeVelocity],
  )

  useEffect(() => {
    return () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current)
      }
      onNudgeVelocity(0)
    }
  }, [onNudgeVelocity])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerIdRef.current = event.pointerId
    startYRef.current = event.clientY
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return
    const raw = event.clientY - startYRef.current
    const next = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, raw))
    setTranslateY(next)
    setNudgeVelocity(translationToVelocity(next))
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return
    pointerIdRef.current = null
    setTranslateY(0)
    stopHeartbeat()
  }

  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-30 flex min-h-[72px] items-center justify-center"
      style={{ bottom: 48 + MAX_TRAVEL }}
    >
      <div
        className="pointer-events-auto absolute left-12 top-0 flex size-[76px] items-center justify-center rounded-full bg-[#E3E3E3] shadow-sm"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="slider"
        aria-label="Nudge preview scroll"
        aria-valuemin={-MAX_SPEED}
        aria-valuemax={MAX_SPEED}
        aria-valuenow={Math.round(velocityY)}
      >
        <div
          className="flex size-16 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-75"
          style={{ transform: `translateY(${translateY}px)` }}
        >
          <div className="flex flex-col items-center text-[#678EDB]">
            <ChevronUpIcon className="size-4 -mb-0.5" aria-hidden="true" />
            <ChevronDownIcon className="size-4 -mt-0.5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {showRecenterLabel ? (
        <button
          type="button"
          className={cn(
            'pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full',
            'border border-[#658EDB55] bg-[#4C80E5] px-4 text-sm font-semibold text-white shadow-md',
            'hover:bg-[#3f72d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C80E5]/40',
          )}
          onClick={onRecenter}
        >
          <CrosshairIcon className="size-4" aria-hidden="true" />
          Re-center
        </button>
      ) : null}
    </div>
  )
}
