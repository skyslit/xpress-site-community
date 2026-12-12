import { useEffect, useState, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CheckIcon,
  ChevronDownIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { queryKeys } from '@/lib/query/keys'
import { fetchUsedOptionTitles } from '@/features/sites/api/products.api'
import {
  createProductOption,
  patchProductOption,
  sanitizeIntegerInput,
  type NewProductFormState,
  type ProductOption,
} from '@/features/sites/lib/new-product-form'

type ProductOptionsFieldProps = {
  siteId: string
  /** Current simple-product stock — used to seed the default option when enabling variants. */
  stock: string
  hasProductOptions: boolean
  productOptionTitle: string
  productOptions: ProductOption[]
  error?: string
  onChange: (
    patch: Partial<
      Pick<
        NewProductFormState,
        'hasProductOptions' | 'productOptionTitle' | 'productOptions' | 'stock'
      >
    >,
  ) => void
}

const getTitleSuggestions = (
  usedOptionTitles: string[],
  productOptions: ProductOption[],
  editingIndex: number,
  query: string,
) => {
  const normalizedQuery = query.trim().toLowerCase()
  if (
    !normalizedQuery ||
    normalizedQuery === 'default' ||
    /^option\s*\d+$/i.test(normalizedQuery)
  ) {
    return []
  }

  const usedByOthers = new Set(
    productOptions
      .filter((_, i) => i !== editingIndex)
      .map((option) => option.title.trim().toLowerCase())
      .filter(Boolean),
  )

  return usedOptionTitles
    .filter((title) => {
      const key = title.toLowerCase()
      return !usedByOthers.has(key) && key.includes(normalizedQuery)
    })
    .slice(0, 20)
}

export const ProductOptionsField = ({
  siteId,
  stock,
  hasProductOptions,
  productOptionTitle,
  productOptions,
  error,
  onChange,
}: ProductOptionsFieldProps) => {
  const [editingLabel, setEditingLabel] = useState(false)
  const [labelText, setLabelText] = useState(productOptionTitle)
  const [editingTitleIndex, setEditingTitleIndex] = useState<number | null>(null)
  const [editingTitleText, setEditingTitleText] = useState('')
  const [highlightedSuggestionIndex, setHighlightedSuggestionIndex] = useState(-1)

  const { data: usedOptionTitles = [] } = useQuery({
    queryKey: queryKeys.products.usedOptionTitles(siteId),
    queryFn: () => fetchUsedOptionTitles(siteId),
    enabled: editingTitleIndex !== null,
    staleTime: Infinity,
  })

  const titleSuggestions =
    editingTitleIndex === null
      ? []
      : getTitleSuggestions(
          usedOptionTitles,
          productOptions,
          editingTitleIndex,
          editingTitleText,
        )

  useEffect(() => {
    if (!editingLabel) setLabelText(productOptionTitle)
  }, [productOptionTitle, editingLabel])

  useEffect(() => {
    setHighlightedSuggestionIndex(-1)
  }, [editingTitleText])

  const updateOption = (index: number, patch: Partial<Pick<ProductOption, 'title' | 'stock'>>) => {
    const next = productOptions.map((opt, i) =>
      i === index ? patchProductOption(opt, patch) : opt,
    )
    onChange({ productOptions: next })
  }

  const removeOption = (index: number) => {
    if (productOptions.length <= 1) return
    onChange({ productOptions: productOptions.filter((_, i) => i !== index) })
  }

  const addOption = () => {
    onChange({
      productOptions: [
        ...productOptions,
        createProductOption(`Option ${productOptions.length + 1}`, 0),
      ],
    })
  }

  const handleToggleOptions = (enabled: boolean) => {
    if (enabled) {
      // Match mobile: seed default option from current simple-product stock (not 0).
      const parsedStock = Number.parseInt(stock, 10)
      const seedStock = Number.isNaN(parsedStock) ? 0 : parsedStock
      onChange({
        hasProductOptions: true,
        productOptions:
          productOptions.length > 0
            ? productOptions
            : [createProductOption('default', seedStock)],
      })
      return
    }
    // Carry first-option stock back into the simple stock field.
    const firstStock = productOptions[0]?.stock ?? 0
    onChange({
      hasProductOptions: false,
      productOptions: [],
      stock: String(firstStock),
    })
    setEditingLabel(false)
    setEditingTitleIndex(null)
  }

  const saveLabel = () => {
    const next = labelText.trim()
    if (!next) {
      setLabelText(productOptionTitle)
      setEditingLabel(false)
      return
    }
    onChange({ productOptionTitle: next })
    setEditingLabel(false)
  }

  const saveTitle = (index: number, text = editingTitleText) => {
    const next = text.trim()
    if (next) updateOption(index, { title: next })
    setEditingTitleIndex(null)
    setEditingTitleText('')
  }

  const handleTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'ArrowDown') {
      if (titleSuggestions.length === 0) return
      e.preventDefault()
      setHighlightedSuggestionIndex((current) =>
        current < titleSuggestions.length - 1 ? current + 1 : 0,
      )
      return
    }

    if (e.key === 'ArrowUp') {
      if (titleSuggestions.length === 0) return
      e.preventDefault()
      setHighlightedSuggestionIndex((current) =>
        current > 0 ? current - 1 : titleSuggestions.length - 1,
      )
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      saveTitle(index, titleSuggestions[highlightedSuggestionIndex] ?? editingTitleText)
      return
    }

    if (e.key === 'Escape') {
      e.preventDefault()
      setEditingTitleIndex(null)
      setEditingTitleText('')
    }
  }

  return (
    <div id="product-options-section" className="space-y-4 px-4 py-4">
      <Label className="flex w-full cursor-pointer items-start gap-2.5 leading-snug transition-opacity hover:opacity-80">
        <Checkbox
          checked={hasProductOptions}
          onCheckedChange={(checked) => handleToggleOptions(checked === true)}
          className="mt-0.5 shrink-0"
        />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-sm font-medium text-foreground">
            Has multiple size/material variants
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            Eg: XL, M, L
          </span>
        </span>
      </Label>

      {hasProductOptions ? (
        <div className="space-y-5 border-t border-border pt-4">
          <div className="px-1">
            {editingLabel ? (
              <div className="flex items-center gap-2">
                <Input
                  autoFocus
                  value={labelText}
                  onChange={(e) => setLabelText(e.target.value)}
                  onBlur={saveLabel}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      saveLabel()
                    }
                    if (e.key === 'Escape') {
                      setLabelText(productOptionTitle)
                      setEditingLabel(false)
                    }
                  }}
                  placeholder="Enter label"
                  autoComplete="off"
                  className="h-10 flex-1 border-action font-semibold"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-action"
                  onClick={saveLabel}
                  aria-label="Save label"
                >
                  <CheckIcon className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold text-foreground">
                  {productOptionTitle || 'Size'}
                </p>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto shrink-0 gap-1 px-0 text-sm text-action"
                  onClick={() => {
                    setLabelText(productOptionTitle)
                    setEditingLabel(true)
                  }}
                >
                  <PencilIcon className="size-3.5" aria-hidden="true" />
                  Edit Label
                </Button>
              </div>
            )}
          </div>

          <div className="px-1">
            {productOptions.length > 0 ? (
              <div className="mb-4">
                <div className="mb-1.5 flex items-center border-b border-border pb-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-muted-foreground">Option Title</p>
                  </div>
                  <div className="flex w-22 shrink-0 justify-center sm:w-24">
                    <p className="text-xs font-semibold text-muted-foreground">Stock</p>
                  </div>
                  <div className="w-9 shrink-0" aria-hidden="true" />
                </div>

                {productOptions.map((option, index) => {
                  const isEditingTitle = editingTitleIndex === index

                  return (
                    <div
                      key={option.id}
                      className="flex items-center gap-2 border-b border-border/60 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        {isEditingTitle ? (
                          <Popover open={titleSuggestions.length > 0}>
                            <PopoverAnchor asChild>
                              <Input
                                autoFocus
                                value={editingTitleText}
                                onChange={(e) => setEditingTitleText(e.target.value)}
                                onBlur={() => saveTitle(index)}
                                onKeyDown={(e) => handleTitleKeyDown(e, index)}
                                placeholder="Option title"
                                autoComplete="off"
                                aria-label={`Option ${index + 1} name`}
                                className="h-9 border-action text-sm"
                              />
                            </PopoverAnchor>
                            <PopoverContent
                              align="start"
                              onOpenAutoFocus={(e) => e.preventDefault()}
                              onCloseAutoFocus={(e) => e.preventDefault()}
                              className="w-(--radix-popover-trigger-width) max-h-44 overflow-y-auto p-1"
                            >
                              {titleSuggestions.map((suggestion, suggestionIndex) => (
                                <button
                                  key={suggestion}
                                  type="button"
                                  className={cn(
                                    'flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-left text-sm text-foreground transition-colors',
                                    suggestionIndex === highlightedSuggestionIndex
                                      ? 'bg-muted'
                                      : 'hover:bg-muted',
                                  )}
                                  onPointerDown={(e) => {
                                    e.preventDefault()
                                    saveTitle(index, suggestion)
                                  }}
                                  onMouseEnter={() =>
                                    setHighlightedSuggestionIndex(suggestionIndex)
                                  }
                                >
                                  {suggestion}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTitleIndex(index)
                              setEditingTitleText(option.title)
                            }}
                            className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-left transition-opacity hover:opacity-80"
                            aria-label={`Edit option ${index + 1} title`}
                          >
                            <span className="min-w-0 truncate text-sm text-foreground">
                              {option.title || 'Option title'}
                            </span>
                            <ChevronDownIcon
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </div>

                      <div className="flex w-22 shrink-0 justify-center sm:w-24">
                        <Input
                          inputMode="numeric"
                          value={String(option.stock)}
                          onChange={(e) => {
                            const parsed = Number.parseInt(
                              sanitizeIntegerInput(e.target.value),
                              10,
                            )
                            updateOption(index, {
                              stock: Number.isNaN(parsed) ? 0 : parsed,
                            })
                          }}
                          placeholder="0"
                          autoComplete="off"
                          aria-label={`Option ${index + 1} stock`}
                          className="h-9 w-18 text-center text-sm font-inter tabular-nums"
                        />
                      </div>

                      <div className="flex w-9 shrink-0 justify-center">
                        <button
                          type="button"
                          onClick={() => removeOption(index)}
                          disabled={productOptions.length <= 1}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-red-100 bg-red-50 text-red-500 transition-opacity hover:opacity-80 disabled:pointer-events-none disabled:opacity-40"
                          aria-label={`Remove option ${index + 1}`}
                        >
                          <XIcon className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : null}

            <button
              type="button"
              onClick={addOption}
              className="flex h-8 w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-dashed border-action bg-[#F0F7FF] px-3 text-xs font-semibold text-action transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-action/10"
            >
              <PlusIcon className="size-3.5" aria-hidden="true" />
              Add Option
            </button>

            {error ? (
              <div className="mt-2">
                <FieldError>{error}</FieldError>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
