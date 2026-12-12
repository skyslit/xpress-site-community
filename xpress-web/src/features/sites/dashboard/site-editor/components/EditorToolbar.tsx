import { useState } from 'react'
import {
  CheckIcon,
  ChevronDownIcon,
  ListOrderedIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useSiteEditor } from '../context/SiteEditorContext'
import type { PageType } from '../lib/types'

function pageTypeLabel(pageType?: PageType) {
  switch (pageType) {
    case 'category':
      return 'Category'
    case 'custom':
      return 'Custom'
    case 'link':
      return 'External'
    case 'product':
      return 'Product'
    case 'home':
      return 'Home'
    default:
      return undefined
  }
}

export function EditorToolbar() {
  const {
    pages,
    selectedPage,
    selectedPageId,
    setSelectedPageId,
    addPage,
    deletePage,
    blocks,
    openPanel,
  } = useSiteEditor()
  const [addOpen, setAddOpen] = useState(false)
  const [newPageName, setNewPageName] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)

  const editable = selectedPage?.pageType === 'home' || selectedPage?.pageType === 'custom'
  const canDelete = selectedPage && selectedPage.pageType !== 'home'

  return (
    <div className="flex items-center gap-2 border-b border-border bg-white px-4 py-3">
      <div className="min-w-0 flex-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full justify-between font-semibold"
            >
              <span className="truncate">{selectedPage?.name ?? 'Select page'}</span>
              <ChevronDownIcon className="size-4 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel>Pages</DropdownMenuLabel>
            {pages.map((page, index) => (
              <DropdownMenuItem
                key={page.id}
                onClick={() => setSelectedPageId(page.id)}
                className="flex items-start gap-2"
              >
                <span className="w-5 text-xs text-muted-foreground">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="block font-medium">{page.name}</span>
                    {page.hasUnpublishedChanges ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Draft
                      </Badge>
                    ) : null}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {pageTypeLabel(page.pageType)}
                  </span>
                </span>
                {page.id === selectedPageId ? <CheckIcon className="size-4" /> : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                setNewPageName('')
                setAddOpen(true)
              }}
            >
              <PlusIcon className="size-4" />
              Add Page
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Reorder blocks"
        disabled={!editable || blocks.length < 2}
        onClick={() => openPanel({ kind: 'reorder-blocks' })}
      >
        <ListOrderedIcon className="size-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Page settings"
        disabled={!selectedPage}
        onClick={() => openPanel({ kind: 'page-settings' })}
      >
        <SettingsIcon className="size-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Delete page"
        disabled={!canDelete}
        onClick={() => setDeleteOpen(true)}
      >
        <Trash2Icon className="size-4" />
      </Button>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Page</DialogTitle>
            <DialogDescription>
              Create a custom page you can fill with blocks.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="new-page-name">Page name</FieldLabel>
            <Input
              id="new-page-name"
              value={newPageName}
              onChange={(e) => setNewPageName(e.target.value)}
              placeholder="About us"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newPageName.trim()) {
                  addPage(newPageName.trim())
                  setAddOpen(false)
                }
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!newPageName.trim()}
              onClick={() => {
                addPage(newPageName.trim())
                setAddOpen(false)
              }}
            >
              Add Page
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete page"
        description={`Delete “${selectedPage?.name ?? 'this page'}”? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          if (selectedPage) deletePage(selectedPage.id)
          setDeleteOpen(false)
        }}
      />
    </div>
  )
}
