import { useState } from 'react'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { IntegrationChoice } from '@/features/sites/api/site-integrations.schemas'

type IntegrationSelectRowProps = {
  label: string
  helper: string
  placeholder: string
  value: IntegrationChoice | null
  options: IntegrationChoice[]
  disabled?: boolean
  onChange: (choice: IntegrationChoice) => void
}

export const IntegrationSelectRow = ({
  label,
  helper,
  placeholder,
  value,
  options,
  disabled = false,
  onChange,
}: IntegrationSelectRowProps) => {
  const [open, setOpen] = useState(false)

  return (
    <div className="space-y-2 px-4 py-4">
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{helper}</p>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-lg border border-input bg-transparent px-3 py-2.5 text-left text-sm transition-colors',
          'hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'disabled:pointer-events-none disabled:opacity-50',
          !value && 'text-muted-foreground',
        )}
      >
        <span className="min-w-0 truncate">{value?.name ?? placeholder}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md gap-0 p-0 sm:max-w-md">
          <DialogHeader className="border-b border-border px-4 py-3.5 text-left">
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{helper}</DialogDescription>
          </DialogHeader>
          <div className="max-h-72 divide-y divide-border overflow-y-auto">
            {options.map((option) => {
              const selected = value?.id === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    onChange(option)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50',
                    selected && 'bg-action/5',
                  )}
                >
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block text-sm font-medium text-foreground">
                      {option.name}
                    </span>
                    {option.subtitle ? (
                      <span className="block text-xs text-muted-foreground">
                        {option.subtitle}
                      </span>
                    ) : null}
                  </span>
                  {selected ? (
                    <CheckIcon className="mt-0.5 size-4 shrink-0 text-action" aria-hidden="true" />
                  ) : null}
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
