import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { SiteNavLink } from '@/features/sites/api/navbar-footer.schemas'
import {
  LinkActionEditor,
  type LinkPageOption,
} from './LinkActionEditor'
import {
  NAV_LINK_ACTION_TYPE_OPTIONS,
  normalizeButtonAction,
} from '../lib/button-action'
import type { ButtonAction } from '../lib/types'

const createLinkId = () => `link-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function siteNavLinkToAction(link: SiteNavLink | undefined): ButtonAction {
  if (!link) return { type: 'page', pageId: '' }

  if (link.type === 'custom-link') {
    return {
      type: 'external',
      linkUrl: link.href ?? '',
      openInNewTab: link.openInNewTab === true,
    }
  }
  if (link.type === 'product') {
    return {
      type: 'product',
      productId: link.productId ?? '',
      productName: link.targetName ?? '',
      openInNewTab: link.openInNewTab === true,
    }
  }
  if (link.type === 'category') {
    return {
      type: 'category',
      categoryId: link.categoryId ?? '',
      categoryTitle: link.targetName ?? '',
      openInNewTab: link.openInNewTab === true,
    }
  }
  if (link.type === 'collection') {
    return {
      type: 'collection',
      collectionId: link.collectionId ?? '',
      collectionTitle: link.targetName ?? '',
      openInNewTab: link.openInNewTab === true,
    }
  }
  return {
    type: 'page',
    pageId: link.pageId ?? '',
    pageName: link.targetName ?? '',
    openInNewTab: link.openInNewTab === true,
  }
}

function actionTargetName(action: NonNullable<ButtonAction>): string | undefined {
  if (action.type === 'product') return action.productName?.trim() || undefined
  if (action.type === 'category') return action.categoryTitle?.trim() || undefined
  if (action.type === 'page') return action.pageName?.trim() || undefined
  if (action.type === 'collection') return action.collectionTitle?.trim() || undefined
  return undefined
}

function actionToSiteNavLink(
  id: string,
  label: string,
  action: NonNullable<ButtonAction>,
): SiteNavLink {
  const normalized = normalizeButtonAction(action)

  const base = {
    id,
    label: label.trim(),
    ...(normalized.openInNewTab === true ? { openInNewTab: true as const } : {}),
  }

  if (normalized.type === 'external') {
    return { ...base, type: 'custom-link', href: normalized.linkUrl!.trim() }
  }

  const targetName = actionTargetName(normalized)

  if (normalized.type === 'product') {
    return {
      ...base,
      type: 'product',
      productId: normalized.productId!,
      ...(targetName ? { targetName } : {}),
    }
  }
  if (normalized.type === 'category') {
    return {
      ...base,
      type: 'category',
      categoryId: normalized.categoryId!,
      ...(targetName ? { targetName } : {}),
    }
  }
  if (normalized.type === 'collection') {
    return {
      ...base,
      type: 'collection',
      collectionId: normalized.collectionId!,
      ...(targetName ? { targetName } : {}),
    }
  }
  return {
    ...base,
    type: 'page',
    pageId: normalized.pageId!,
    ...(targetName ? { targetName } : {}),
  }
}

type NavbarLinkEditorDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  pages: LinkPageOption[]
  link?: SiteNavLink
  onSave: (link: SiteNavLink) => void
}

export function NavbarLinkEditorDialog({
  open,
  onOpenChange,
  siteId,
  pages,
  link,
  onSave,
}: NavbarLinkEditorDialogProps) {
  const isEditing = Boolean(link)
  const [label, setLabel] = useState('')
  const [draftLink, setDraftLink] = useState<ButtonAction>({ type: 'page', pageId: '' })
  const [pickingLinkTarget, setPickingLinkTarget] = useState(false)

  useEffect(() => {
    if (!open) return
    setLabel(link?.label ?? '')
    setDraftLink(siteNavLinkToAction(link))
    setPickingLinkTarget(false)
  }, [open, link])

  const handleDraftLinkChange = (next: ButtonAction) => {
    setDraftLink(next)
    const normalized = normalizeButtonAction(next)
    if (!label.trim()) {
      const targetName = actionTargetName(normalized)
      if (targetName) setLabel(targetName)
    }
  }

  const close = () => {
    setPickingLinkTarget(false)
    onOpenChange(false)
  }

  const handleSave = () => {
    const trimmedLabel = label.trim()
    if (!trimmedLabel) {
      toast.error('Link label is required')
      return
    }

    const action = normalizeButtonAction(draftLink)
    if (action.type === 'no-link') {
      toast.error('Select a link type')
      return
    }
    if (action.type === 'product' && !action.productId) {
      toast.error('Select a product')
      return
    }
    if (action.type === 'category' && !action.categoryId) {
      toast.error('Select a category')
      return
    }
    if (action.type === 'page' && !action.pageId) {
      toast.error('Select a page')
      return
    }
    if (action.type === 'collection' && !action.collectionId) {
      toast.error('Select a collection')
      return
    }
    if (action.type === 'external' && !action.linkUrl?.trim()) {
      toast.error('Enter a URL')
      return
    }

    const nextLink = actionToSiteNavLink(link?.id ?? createLinkId(), trimmedLabel, action)
    onSave(nextLink)
    close()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return
        if (pickingLinkTarget) {
          setPickingLinkTarget(false)
          return
        }
        close()
      }}
    >
      <DialogContent
        className={pickingLinkTarget ? 'gap-0 p-0 sm:max-w-md' : 'sm:max-w-md'}
        showCloseButton={!pickingLinkTarget}
      >
        {pickingLinkTarget ? null : (
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit link' : 'Add link'}</DialogTitle>
          </DialogHeader>
        )}
        {pickingLinkTarget ? null : (
          <div className="space-y-2">
            <Label htmlFor="nav-link-label">Label</Label>
            <Input
              id="nav-link-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Link label"
            />
          </div>
        )}
        <LinkActionEditor
          siteId={siteId}
          pages={pages}
          value={draftLink}
          onChange={handleDraftLinkChange}
          defaultOpenInNewTab={false}
          allowedTypes={NAV_LINK_ACTION_TYPE_OPTIONS}
          openInNewTabFor="all"
          picking={pickingLinkTarget}
          onPickingChange={setPickingLinkTarget}
        />
        {pickingLinkTarget ? null : (
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Save link</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
