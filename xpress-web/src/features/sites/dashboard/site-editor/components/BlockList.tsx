import { useState } from 'react'
import { LockIcon, PlusIcon, SettingsIcon, Trash2Icon } from 'lucide-react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { MoreSettingsButton } from './block-card-controls'
import { useSiteEditorCanvas } from '../context/SiteEditorContext'
import { getRegisteredBlock, getRegisteredBlockMeta } from '../lib/block-registry'
import { blockMoreSettingsPanel, templateBlockTitle } from '../lib/custom-fields'
import { EDITOR_BLOCK_ID_ATTR } from '../lib/pick-visible-block-id'
import type { EditorBlock } from '../lib/types'
import { FooterChrome } from './FooterChrome'
import { NavbarChrome } from './NavbarChrome'

type BlockListProps = {
  onAddBlock: (atIndex: number) => void
}

function AddBlockSlot({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="mb-3 h-auto w-full gap-1.5 border-dashed border-[#BACBEF] bg-card px-3 py-2 text-xs font-semibold text-[#678EDB] shadow-none"
    >
      <PlusIcon className="size-3.5" />
      Add New Block
    </Button>
  )
}

function BlockCard({
  block,
  onRequestDelete,
}: {
  block: EditorBlock
  onRequestDelete: (block: EditorBlock) => void
}) {
  const { openPanel } = useSiteEditorCanvas()
  const meta = getRegisteredBlockMeta(block.type)
  const Registered = getRegisteredBlock(block.type)?.component
  const title = templateBlockTitle(block) || meta?.title || block.type

  return (
    <div
      className="mb-3 overflow-hidden rounded-lg border border-border bg-card"
      {...{ [EDITOR_BLOCK_ID_ATTR]: block.id }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-3 py-1.5">
        <p className="truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Block settings"
            onClick={() =>
              openPanel({ kind: 'block-settings', blockId: block.id, contextLabel: title })
            }
          >
            <SettingsIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Delete block"
            onClick={() => onRequestDelete(block)}
          >
            <Trash2Icon className="size-4 text-destructive" />
          </Button>
        </div>
      </div>
      <div>
        {Registered ? (
          <Registered block={block} />
        ) : (
          <div className="p-4 text-sm text-muted-foreground">
            Unsupported block type: {block.type}
          </div>
        )}
      </div>
      <div className="px-4 pb-4">
        <MoreSettingsButton onClick={() => openPanel(blockMoreSettingsPanel(block, title))} />
      </div>
    </div>
  )
}

function BlocksBody({ onAddBlock }: BlockListProps) {
  const { blocks, selectedPage, removeBlock } = useSiteEditorCanvas()
  const [pendingDelete, setPendingDelete] = useState<EditorBlock | null>(null)
  const pageType = selectedPage?.pageType
  const locked = pageType === 'product' || pageType === 'category' || pageType === 'link'

  if (locked) {
    return (
      <EmptyState
        icon={LockIcon}
        title="This page isn’t customisable"
        description="Product, category, and external link pages use fixed layouts. Switch to Home or a custom page to edit blocks."
        className="py-12"
      />
    )
  }

  if (blocks.length === 0) {
    return (
      <EmptyState
        icon={PlusIcon}
        title="No blocks yet"
        description="Add your first section to start building this page."
        className="py-12"
        action={
          <Button type="button" onClick={() => onAddBlock(0)}>
            <PlusIcon className="size-4" />
            Add New Block
          </Button>
        }
      />
    )
  }

  return (
    <>
      <div className="space-y-0">
        {blocks.map((block, index) => (
          <div key={block.id}>
            <AddBlockSlot onClick={() => onAddBlock(index)} />
            <BlockCard block={block} onRequestDelete={setPendingDelete} />
          </div>
        ))}
        <AddBlockSlot onClick={() => onAddBlock(blocks.length)} />
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title="Delete block"
        description={`Remove “${
          pendingDelete
            ? getRegisteredBlockMeta(pendingDelete.type)?.title ?? pendingDelete.type
            : 'this block'
        }” from the page?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          if (pendingDelete) removeBlock(pendingDelete.id)
          setPendingDelete(null)
        }}
      />
    </>
  )
}

export function BlockList({ onAddBlock }: BlockListProps) {
  return (
    <div>
      <NavbarChrome />
      <BlocksBody onAddBlock={onAddBlock} />
      <FooterChrome />
    </div>
  )
}
