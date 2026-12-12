import { useEffect, useRef, useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type CopyFieldButtonProps = {
  value: string | undefined | null
  label: string
  className?: string
  iconClassName?: string
}

export const CopyFieldButton = ({
  value,
  label,
  className,
  iconClassName = 'size-3',
}: CopyFieldButtonProps) => {
  const [copied, setCopied] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    },
    [],
  )

  const handleCopy = async () => {
    const text = value?.trim()
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={cn('size-4 shrink-0 transition-colors', className)}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      onClick={() => void handleCopy()}
    >
      {copied ? (
        <CheckIcon className={`${iconClassName} text-[#34C759]`} aria-hidden="true" />
      ) : (
        <CopyIcon className={iconClassName} aria-hidden="true" />
      )}
    </Button>
  )
}
