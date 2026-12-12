import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'

export const useUnsavedChangesGuard = (isDirty: boolean) => {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const pendingActionRef = useRef<(() => void) | null>(null)
  const allowLeaveRef = useRef(false)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty &&
      !allowLeaveRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!isDirty) {
      allowLeaveRef.current = false
      return
    }

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  useEffect(() => {
    if (blocker.state === 'blocked') {
      setConfirmOpen(true)
    }
  }, [blocker.state])

  const requestLeave = useCallback(
    (action: () => void) => {
      if (!isDirty || allowLeaveRef.current) {
        action()
        return
      }
      pendingActionRef.current = action
      setConfirmOpen(true)
    },
    [isDirty],
  )

  const confirmLeave = useCallback(() => {
    setConfirmOpen(false)
    allowLeaveRef.current = true
    if (blocker.state === 'blocked') {
      blocker.proceed()
      return
    }
    const action = pendingActionRef.current
    pendingActionRef.current = null
    action?.()
  }, [blocker])

  const cancelLeave = useCallback(() => {
    setConfirmOpen(false)
    pendingActionRef.current = null
    if (blocker.state === 'blocked') {
      blocker.reset()
    }
  }, [blocker])

  const allowLeave = () => {
    allowLeaveRef.current = true
  }

  return {
    confirmOpen,
    requestLeave,
    confirmLeave,
    cancelLeave,
    allowLeave,
  }
}
