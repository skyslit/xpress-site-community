import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

type SetupStepFooterProps = {
  onContinue?: () => void
  continueType?: 'button' | 'submit'
  continueDisabled?: boolean
  children?: ReactNode
}

export const SetupStepFooter = ({
  onContinue,
  continueType = 'button',
  continueDisabled,
  children,
}: SetupStepFooterProps) => (
  <div className="mt-auto w-full shrink-0 border-t border-border bg-setup-panel">
    <div className="flex flex-col items-center px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-10">
      <Button
        type={continueType}
        size="lg"
        disabled={continueDisabled}
        onClick={onContinue}
        className="font-inter h-12 min-w-44 rounded-2xl px-12 text-[0.9375rem] font-bold"
      >
        Continue
      </Button>
      {children}
    </div>
  </div>
)
