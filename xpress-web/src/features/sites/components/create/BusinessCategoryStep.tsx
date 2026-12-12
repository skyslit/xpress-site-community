import { useEffect, useState } from 'react'
import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BUSINESS_CATEGORY_OPTIONS } from '../../config/business-categories'
import type { BusinessCategory } from '../../api/sites.schemas'
import { EcommerceInfoModal } from './EcommerceInfoModal'
import { SetupStepFooter } from './SetupStepFooter'

type BusinessCategoryStepProps = {
  selectedCategory: BusinessCategory | null
  onSelect: (category: BusinessCategory) => void
  onContinue: () => void
}

export const BusinessCategoryStep = ({
  selectedCategory,
  onSelect,
  onContinue,
}: BusinessCategoryStepProps) => {
  const [showEcommerceInfo, setShowEcommerceInfo] = useState(false)

  useEffect(() => {
    if (!selectedCategory || showEcommerceInfo) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return

      const target = event.target as HTMLElement | null
      if (target?.closest('[data-setup-secondary]')) return
      if (target?.closest('[role="dialog"]')) return

      const categoryEl = target?.closest<HTMLElement>('[data-category-id]')
      if (categoryEl && categoryEl.dataset.categoryId !== selectedCategory) return

      event.preventDefault()
      onContinue()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selectedCategory, showEcommerceInfo, onContinue])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EcommerceInfoModal open={showEcommerceInfo} onClose={() => setShowEcommerceInfo(false)} />

      <div className="min-h-0 flex-1 overflow-y-auto px-6 sm:px-10">
        <div className="flex flex-col items-center text-center">
          <h1 className="font-bricolage text-balance text-[1.625rem] leading-tight font-medium tracking-tight text-foreground sm:text-[2rem]">
            What do you sell?
          </h1>
          <p className="font-plex mt-3 max-w-md text-xs leading-snug font-normal text-muted-foreground sm:text-sm">
            This will help us create the best website experience for you.
          </p>
        </div>

        <ul className="mt-8 grid grid-cols-1 gap-3 pb-4 sm:grid-cols-2 lg:grid-cols-3">
          {BUSINESS_CATEGORY_OPTIONS.map((category) => {
            const isSelected = selectedCategory === category.id

            return (
              <li key={category.id}>
                <button
                  type="button"
                  data-category-id={category.id}
                  onClick={() => onSelect(category.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-background px-3.5 py-3 text-left transition-colors',
                    isSelected
                      ? 'border-setup-step ring-1 ring-setup-step'
                      : 'border-border hover:border-muted-foreground/50 hover:bg-muted/70',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-lg',
                      category.iconClassName,
                    )}
                  >
                    <img
                      src={category.icon}
                      alt=""
                      className="size-6 object-contain"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="font-jakarta min-w-0 flex-1 text-sm font-semibold text-foreground">
                    {category.name}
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
      </div>

      <SetupStepFooter continueDisabled={!selectedCategory} onContinue={onContinue}>
        <button
          type="button"
          data-setup-secondary=""
          onClick={() => setShowEcommerceInfo(true)}
          className="font-plex mt-4 cursor-pointer text-center text-sm text-setup-muted transition-colors hover:text-foreground"
        >
          I don&apos;t need to sell anything
        </button>
      </SetupStepFooter>
    </div>
  )
}
