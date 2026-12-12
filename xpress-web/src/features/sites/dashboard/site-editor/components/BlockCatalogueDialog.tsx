import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PuzzleIcon, SearchIcon, type LucideIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { fetchCustomBlocks } from '@/features/sites/api/template.api'
import { useSiteEditor } from '../context/SiteEditorContext'
import { BLOCK_PREVIEW_IMAGES } from '../lib/block-preview-images'
import { BLOCK_META, CATALOGUE_CATEGORIES } from '../lib/block-registry'

export type CatalogueSelection = {
  type: string
  data?: Record<string, unknown>
}

type BlockCatalogueDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (selection: CatalogueSelection) => void
}

const tabTriggerClass =
  'flex-none gap-1.5 rounded-none border-0 bg-transparent px-3 shadow-none after:!bottom-0 data-active:border-transparent data-active:bg-transparent data-active:shadow-none'

type CatalogueItem = {
  id: string
  type: string
  title: string
  description: string
  icon: LucideIcon
  categoryId: string
  categoryName: string
  data?: Record<string, unknown>
}

const BUILTIN_ITEMS: CatalogueItem[] = CATALOGUE_CATEGORIES.flatMap((category) =>
  category.items.map((type) => {
    const meta = BLOCK_META[type]
    return {
      id: type,
      type,
      title: meta.title,
      description: meta.description,
      icon: meta.icon,
      categoryId: category.name,
      categoryName: category.name,
    }
  }),
)

function CatalogueCard({
  item,
  showCategory,
  onSelect,
}: {
  item: CatalogueItem
  showCategory?: boolean
  onSelect: () => void
}) {
  const previewImage = BLOCK_PREVIEW_IMAGES[item.type]
  const Icon = item.icon

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex flex-col items-stretch overflow-hidden rounded-xl border border-border bg-background text-left transition-colors hover:border-foreground/25 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {previewImage ? (
        <div className="aspect-video w-full overflow-hidden bg-muted">
          <img
            src={previewImage}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        </div>
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-muted">
          <Icon className="size-5 text-foreground/70" />
        </div>
      )}
      <div className="flex flex-col gap-1 p-3">
        {showCategory ? (
          <p className="text-xs text-muted-foreground">{item.categoryName}</p>
        ) : null}
        <p className="text-sm font-semibold leading-snug">{item.title}</p>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
      </div>
    </button>
  )
}

export function BlockCatalogueDialog({
  open,
  onOpenChange,
  onSelect,
}: BlockCatalogueDialogProps) {
  const { siteId } = useSiteEditor()
  const customBlocks = useQuery({
    queryKey: ['site-editor', 'custom-blocks', siteId],
    queryFn: () => fetchCustomBlocks(siteId),
    enabled: open && Boolean(siteId),
  })
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState<string>(CATALOGUE_CATEGORIES[0].name)
  const trimmedQuery = query.trim().toLowerCase()
  const isSearching = trimmedQuery.length > 0

  const categories = useMemo(() => {
    const builtin = CATALOGUE_CATEGORIES.map((category) => ({
      id: category.name,
      name: category.name,
      description: category.description,
    }))
    const custom = (customBlocks.data?.templates ?? []).map((template) => ({
      id: `custom:${template.slug}`,
      name: template.name,
      description:
        template.blocks.length === 1
          ? '1 custom block from this template.'
          : `${template.blocks.length} custom blocks from this template.`,
    }))
    return [...builtin, ...custom]
  }, [customBlocks.data])

  const items = useMemo(() => {
    const custom = (customBlocks.data?.templates ?? []).flatMap((template) =>
      template.blocks.map((block) => ({
        id: `${template.slug}:${block.key}`,
        type: 'template-block',
        title: block.name,
        description: block.description,
        icon: PuzzleIcon,
        categoryId: `custom:${template.slug}`,
        categoryName: template.name,
        data: {
          templateSlug: template.slug,
          blockKey: block.key,
          title: block.name,
          description: block.description,
          customData: {},
          ...(block.hasItems ? { items: [] } : {}),
        },
      })),
    )
    return [...BUILTIN_ITEMS, ...custom]
  }, [customBlocks.data])

  const active = categories.find((category) => category.id === categoryId) ?? categories[0]
  const visible = isSearching
    ? items.filter(
        (item) =>
          item.title.toLowerCase().includes(trimmedQuery) ||
          item.description.toLowerCase().includes(trimmedQuery) ||
          item.categoryName.toLowerCase().includes(trimmedQuery),
      )
    : items.filter((item) => item.categoryId === active.id)

  const choose = (item: CatalogueItem) => {
    onSelect({ type: item.type, data: item.data })
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setQuery('')
          setCategoryId(CATALOGUE_CATEGORIES[0].name)
        }
      }}
    >
      <DialogContent className="flex h-[min(82dvh,820px)] w-[calc(100%-1.5rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:w-full">
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-3.5 pr-12 text-left sm:px-6 sm:py-4">
          <DialogTitle>Add a block</DialogTitle>
          <DialogDescription className="text-pretty">
            Browse sections and insert them into the current page.
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 border-b border-border px-4 py-3 sm:px-6">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search all blocks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {isSearching ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            <p className="mb-4 shrink-0 text-sm text-muted-foreground">
              {visible.length} result{visible.length === 1 ? '' : 's'} across all categories
            </p>
            {visible.length === 0 ? (
              <div className="flex min-h-48 flex-1 items-center justify-center text-sm text-muted-foreground">
                No blocks match your search.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((item) => (
                  <CatalogueCard
                    key={item.id}
                    item={item}
                    showCategory
                    onSelect={() => choose(item)}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <Tabs
            value={active.id}
            onValueChange={setCategoryId}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="shrink-0 overflow-x-auto overflow-y-hidden px-4 sm:px-6">
              <TabsList
                variant="line"
                className="h-9 w-max min-w-full justify-start gap-1 rounded-none border-b border-border bg-transparent p-0"
              >
                {categories.map((category) => (
                  <TabsTrigger key={category.id} value={category.id} className={tabTriggerClass}>
                    {category.name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
              <TabsContent
                value={active.id}
                className="m-0 flex flex-1 flex-col px-4 py-4 outline-none sm:px-6"
              >
                <p className="mb-4 shrink-0 text-sm text-muted-foreground">{active.description}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((item) => (
                    <CatalogueCard key={item.id} item={item} onSelect={() => choose(item)} />
                  ))}
                </div>
              </TabsContent>
            </div>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}
