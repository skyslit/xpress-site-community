import { useEffect, useState } from 'react'
import { HexColorPicker } from 'react-colorful'
import { CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import {
  DEFAULT_WHEEL_COLOR,
  SUGGESTED_COLORS,
  colorNameFromHex,
  normalizeHex,
  pickForegroundForBg,
  type ColorValue,
} from '../../lib/color'

type ColorPickerProps = {
  value: string
  onChange: (next: ColorValue) => void
  disabled?: boolean
  /**
   * `trigger` — full-width control (Branding).
   * `inline` — compact swatch that opens the picker (pair with hex field).
   */
  variant?: 'trigger' | 'inline'
  id?: string
  title?: string
  'aria-label'?: string
}

/**
 * Shared colour picker (web counterpart to Expo FontColorPicker).
 * Colour wheel via react-colorful; suggested swatches commit immediately.
 */
export const ColorPicker = ({
  value,
  onChange,
  disabled = false,
  variant = 'trigger',
  id,
  title = 'Choose colour',
  'aria-label': ariaLabel = 'Choose colour',
}: ColorPickerProps) => {
  const hex = normalizeHex(value) ?? DEFAULT_WHEEL_COLOR
  const name = colorNameFromHex(hex)
  const previewForeground = pickForegroundForBg(hex)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftHex, setDraftHex] = useState(hex)

  const commit = (next: ColorValue) => {
    onChange(next)
    setPickerOpen(false)
  }

  return (
    <Dialog
      open={pickerOpen}
      onOpenChange={(open) => {
        setPickerOpen(open)
        if (open) setDraftHex(hex)
      }}
    >
      <DialogTrigger asChild>
        {variant === 'inline' ? (
          <button
            type="button"
            id={id}
            disabled={disabled}
            aria-label={ariaLabel}
            className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md border border-input bg-background p-1 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
          >
            <span
              className="size-full rounded-sm border border-border"
              style={{ backgroundColor: hex }}
              aria-hidden="true"
            />
          </button>
        ) : (
          <button
            type="button"
            id={id}
            disabled={disabled}
            aria-label={ariaLabel}
            className="flex w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
          >
            <span
              className="size-10 shrink-0 rounded-lg border border-border shadow-sm"
              style={{ backgroundColor: hex }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{name}</span>
              <span className="block text-xs text-muted-foreground uppercase">{hex}</span>
            </span>
            <span
              className="rounded-md px-3 py-1.5 text-xs font-medium"
              style={{ backgroundColor: hex, color: previewForeground }}
            >
              Preview
            </span>
          </button>
        )}
      </DialogTrigger>

      <DialogContent className="gap-5 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Colour wheel</p>
          <HexColorPicker
            color={draftHex}
            onChange={(next) => setDraftHex(next.toUpperCase())}
            style={{ width: '100%', height: 200 }}
          />
          <div className="flex items-center gap-3">
            <span
              className="size-9 shrink-0 rounded-lg border border-border"
              style={{ backgroundColor: draftHex }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 text-sm font-semibold uppercase tracking-wide text-foreground">
              {draftHex}
            </span>
            <Button
              type="button"
              disabled={disabled}
              onClick={() =>
                commit({ hex: draftHex, name: colorNameFromHex(draftHex) })
              }
            >
              Apply
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Suggested colours</p>
          <div className="grid grid-cols-7 gap-2.5">
            {SUGGESTED_COLORS.map((color) => {
              const selected = color.hex === hex
              return (
                <button
                  key={color.hex}
                  type="button"
                  title={color.name}
                  disabled={disabled}
                  aria-label={color.name}
                  aria-pressed={selected}
                  onClick={() => commit(color)}
                  className={cn(
                    'relative flex aspect-square items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60',
                    color.hex === '#FFFFFF' ? 'border-border' : 'border-transparent',
                    selected && 'ring-2 ring-ring ring-offset-2',
                  )}
                  style={{ backgroundColor: color.hex }}
                >
                  {selected ? (
                    <CheckIcon
                      className="size-3.5 drop-shadow"
                      style={{ color: pickForegroundForBg(color.hex) }}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

type InlineColorFieldProps = {
  id: string
  value: string
  onChange: (hex: string) => void
  disabled?: boolean
  'aria-label'?: string
  title?: string
}

/** Compact swatch + editable hex row for settings forms (Expo colour row). */
export const InlineColorField = ({
  id,
  value,
  onChange,
  disabled,
  'aria-label': ariaLabel,
  title,
}: InlineColorFieldProps) => {
  const [text, setText] = useState(value)

  useEffect(() => {
    setText(value)
  }, [value])

  return (
    <div className="flex items-center gap-2">
      <ColorPicker
        id={id}
        variant="inline"
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        onChange={(next) => onChange(next.hex)}
      />
      <Input
        value={text}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="uppercase"
        placeholder="#0A85A2"
        maxLength={7}
        onChange={(e) => {
          setText(e.target.value)
          const normalized = normalizeHex(e.target.value)
          if (normalized) onChange(normalized)
        }}
        onBlur={() => {
          const normalized = normalizeHex(text)
          if (normalized) {
            setText(normalized)
            onChange(normalized)
            return
          }
          setText(value)
          toast.error('Enter a valid hex colour (e.g. #0A85A2)')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
    </div>
  )
}
