import { Suspense, type ReactNode } from 'react'
import { ScreenLoader } from '@/components/common/ScreenLoader'

export const withSuspense = (node: ReactNode) => (
  <Suspense fallback={<ScreenLoader />}>{node}</Suspense>
)
