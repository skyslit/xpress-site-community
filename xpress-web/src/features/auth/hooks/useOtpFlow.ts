import { useEffect, useRef, useState } from 'react'
import { TIMINGS } from '@/config/constants'

type FlowState =
  | { step: 'email'; email: string; challengeToken: null }
  | { step: 'otp'; email: string; challengeToken: string }

const INITIAL: FlowState = { step: 'email', email: '', challengeToken: null }

export const useOtpFlow = () => {
  const [state, setState] = useState<FlowState>(INITIAL)
  const [remainingMs, setRemainingMs] = useState(0)
  const deadlineRef = useRef(0)

  useEffect(() => {
    if (remainingMs <= 0) return

    const id = setInterval(() => {
      setRemainingMs(Math.max(deadlineRef.current - Date.now(), 0))
    }, 250)

    return () => clearInterval(id)
  }, [remainingMs])

  const startCooldown = () => {
    deadlineRef.current = Date.now() + TIMINGS.resendCooldownMs
    setRemainingMs(TIMINGS.resendCooldownMs)
  }

  const startVerification = (email: string, challengeToken: string) => {
    setState({ step: 'otp', email, challengeToken })
    startCooldown()
  }

  const refreshChallenge = (challengeToken: string) => {
    setState((current) =>
      current.step === 'otp' ? { ...current, challengeToken } : current,
    )
    startCooldown()
  }

  const backToEmail = () => {
    setState((current) => ({
      step: 'email',
      email: current.email,
      challengeToken: null,
    }))
    deadlineRef.current = 0
    setRemainingMs(0)
  }

  return {
    ...state,
    startVerification,
    refreshChallenge,
    backToEmail,
    canResend: remainingMs <= 0,
    resendSeconds: Math.ceil(remainingMs / 1000),
  }
}
