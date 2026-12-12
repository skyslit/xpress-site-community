import { useEffect } from 'react'
import { CheckIcon } from 'lucide-react'
import { FormBanner } from '@/components/common/FormBanner'
import { cn } from '@/lib/utils'
import { HOW_HEARD_OPTIONS } from '../../config/how-heard-options'
import type { HowHeardAboutUs } from '../../api/sites.schemas'
import { SetupStepFooter } from './SetupStepFooter'

type HowHeardStepProps = {
  selectedSource: HowHeardAboutUs | null
  otherDetail: string
  error?: string | null
  onSelect: (source: HowHeardAboutUs) => void
  onOtherDetailChange: (value: string) => void
  onContinue: () => void
}

export const HowHeardStep = ({
  selectedSource,
  otherDetail,
  error,
  onSelect,
  onOtherDetailChange,
  onContinue,
}: HowHeardStepProps) => {
  const canContinue =
    Boolean(selectedSource) &&
    (selectedSource !== 'other' || otherDetail.trim().length > 0)

  useEffect(() => {
    if (!canContinue) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return

      const target = event.target as HTMLElement | null
      if (target?.tagName === 'INPUT') return

      const optionEl = target?.closest<HTMLElement>('[data-how-heard-id]')
      if (optionEl && optionEl.dataset.howHeardId !== selectedSource) return

      event.preventDefault()
      onContinue()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [canContinue, selectedSource, onContinue])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-6 sm:px-10">
        <div className="flex flex-col items-center text-center">
          <h1 className="font-bricolage text-balance text-[1.625rem] leading-tight font-medium tracking-tight text-foreground sm:text-[2rem]">
            How did you hear about us?
          </h1>
          <p className="font-plex mt-3 max-w-md text-xs leading-snug font-normal text-muted-foreground sm:text-sm">
            This helps us understand where our merchants come from.
          </p>
        </div>

        {error ? <FormBanner message={error} className="mt-6" /> : null}

        <ul className="mt-8 grid grid-cols-1 gap-3 pb-4 sm:grid-cols-2">
          {HOW_HEARD_OPTIONS.map((option) => {
            const isSelected = selectedSource === option.id

            return (
              <li key={option.id}>
                <button
                  type="button"
                  data-how-heard-id={option.id}
                  onClick={() => onSelect(option.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-background px-3.5 py-3 text-left transition-colors',
                    isSelected
                      ? 'border-setup-step ring-1 ring-setup-step'
                      : 'border-border hover:border-muted-foreground/50 hover:bg-muted/70',
                  )}
                >
                  <span className="font-jakarta min-w-0 flex-1 text-sm font-semibold text-foreground">
                    {option.name}
                  </span>
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full border',
                      isSelected
                        ? 'border-setup-step bg-setup-step text-white'
                        : 'border-muted-foreground/40',
                    )}
                    aria-hidden="true"
                  >
                    {isSelected ? <CheckIcon className="size-3 stroke-3" /> : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {selectedSource === 'other' ? (
          <div className="pb-4">
            <label htmlFor="how-heard-other" className="sr-only">
              Please tell us more
            </label>
            <input
              id="how-heard-other"
              type="text"
              value={otherDetail}
              onChange={(event) => onOtherDetailChange(event.target.value)}
              placeholder="Please tell us more"
              maxLength={200}
              autoFocus
              className="font-plex h-12 w-full rounded-2xl border border-border bg-background px-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-setup-step focus:ring-1 focus:ring-setup-step"
            />
          </div>
        ) : null}
      </div>

      <SetupStepFooter continueDisabled={!canContinue} onContinue={onContinue} />
    </div>
  )
}
