import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { MoreSettingsButton } from '../components/block-card-controls'
import {
  EditorOverlayChrome,
  dialogWidthForPanelKind,
} from '../components/EditorOverlayChrome'
import { NavbarFooterEditorPanel } from '../components/NavbarFooterEditorPanel'
import {
  ButtonLinkTargetSelector,
  applyTargetSelection,
  buttonLinkTargetTitle,
} from '../components/LinkActionEditor'
import { useSiteEditor } from '../context/SiteEditorContext'
import { normalizeButtonAction } from '../lib/button-action'
import {
  applyButtonStyleTemplate,
  buildButtonStyleTemplatePayload,
  getButtonStyleInitials,
} from '../lib/button-style-template'
import { getRegisteredBlockMeta } from '../lib/block-registry'
import {
  applySlideAlignment,
  getSlideAlignmentInitial,
  type SlideAlignmentOption,
} from '../lib/slide-settings'
import { applyTextStyleToData, createTemplatedAccessors, getTextStyleInitials } from '../lib/text-style'
import {
  applyCustomButton,
  buttonStyleBag,
  clearNestedItemDrafts,
  customDraftKey,
  customListForPanel,
  fieldLimit,
  idList,
  isTextField,
  mergeIds,
  readCustomBag,
  stringFrom,
} from '../lib/custom-fields'
import { CustomCollectionPanel, CustomFieldsPanel } from './CustomFieldsPanel'
import { normalizeTestimonialRating } from '../lib/testimonial-rating'
import { resolveBlockExpiryAt } from '../lib/countdown-expiry-utils'
import type { CustomOverrideField } from '@/features/sites/api/template.schemas'
import type { ButtonAction, EditorBlock, EditorPanel } from '../lib/types'
import {
  type ButtonDraft,
  TextEditPanel,
  ButtonEditPanel,
  BlockSettingsPanel,
  ReorderBlocksPanel,
  PageSettingsPanel,
  SimpleFieldPanel,
  ManageSlidesPanel,
  SlideAlignmentPanel,
  ManageTestimonialsPanel,
  ManageLogosPanel,
  ManageFaqsPanel,
  ManagePhrasesPanel,
  CountdownExpiryPanel,
  CatalogMultiSelectPanel,
} from './editor-panel-views'

function slideOrItemListKey(data: Record<string, unknown>): 'slides' | 'items' {
  return Array.isArray(data.slides) ? 'slides' : 'items'
}

type SlidesDraft = {
  blockId: string
  listKey: 'slides' | 'items'
  items: Record<string, unknown>[]
}

function panelBlockId(panel: EditorPanel | null): string | null {
  return panel && 'blockId' in panel ? panel.blockId : null
}

function createButtonDraft(
  panel: Extract<EditorPanel, { kind: 'button-edit' }>,
): ButtonDraft {
  return {
    key: `btn-${panel.blockId}-${panel.customFieldKey ?? panel.fieldPrefix ?? 'root'}-${panel.itemIndex ?? 'x'}`,
    buttonText: panel.buttonText,
    buttonAction: normalizeButtonAction(panel.buttonAction),
    shape: panel.buttonStyle?.shape ?? 'default',
    fontColor: panel.buttonStyle?.fontColor ?? 'default',
    border: panel.buttonStyle?.border ?? 'default',
    borderColor: panel.buttonStyle?.borderColor ?? 'default',
    blockId: panel.blockId,
    fieldPrefix: panel.fieldPrefix,
    itemIndex: panel.itemIndex,
    contextLabel: panel.contextLabel,
  }
}

function normalizeListItems(
  items: Record<string, unknown>[],
  listKey: string,
): Record<string, unknown>[] {
  return items.map((item, index) => ({
    ...item,
    id: String(item.id ?? `${listKey}-${index}`),
  }))
}

function blockContextLabel(panel: { contextLabel?: string }, blockType: string) {
  return panel.contextLabel ?? getRegisteredBlockMeta(blockType)?.title
}

export function EditorPanels() {
  const {
    panel,
    panelStack,
    panelStackDepth,
    closePanel,
    dismissPanels,
    blocks,
    updateBlockData,
    setBlockData,
    selectedPage,
    updatePage,
    reorderBlocks,
    pushPanel,
    openTextEdit,
    templateId,
    siteId,
    pages,
    navbarOverlayOpen,
  } = useSiteEditor()

  const { getTemplatedValue, setTemplatedValue } = createTemplatedAccessors(templateId)

  const activeBlockId = panelBlockId(panel)
  const activeBlock = activeBlockId
    ? (blocks.find((b) => b.id === activeBlockId) ?? null)
    : null

  const buttonEditPanel = panelStack.find((p) => p.kind === 'button-edit') as
    | Extract<EditorPanel, { kind: 'button-edit' }>
    | undefined
  const inButtonFlow = panelStack.some(
    (p) => p.kind === 'button-edit' || p.kind === 'button-link-target',
  )
  const inManageSlidesFlow = panelStack.some((p) => p.kind === 'manage-slides')

  const [buttonDraft, setButtonDraft] = useState<ButtonDraft | null>(null)
  const [slidesDraft, setSlidesDraft] = useState<SlidesDraft | null>(null)
  const [customDrafts, setCustomDrafts] = useState<Record<string, Record<string, unknown>>>({})

  // Sync session drafts during render (React-recommended).
  if (buttonEditPanel) {
    const next = createButtonDraft(buttonEditPanel)
    if (!buttonDraft || buttonDraft.key !== next.key) {
      setButtonDraft(next)
    }
  } else if (buttonDraft && !inButtonFlow) {
    setButtonDraft(null)
  }

  if (panel?.kind === 'manage-slides' && activeBlock) {
    const listKey = slideOrItemListKey(activeBlock.data)
    if (!slidesDraft || slidesDraft.blockId !== activeBlock.id) {
      setSlidesDraft({
        blockId: activeBlock.id,
        listKey,
        items: normalizeListItems(
          (activeBlock.data[listKey] as Record<string, unknown>[]) ?? [],
          listKey,
        ),
      })
    }
  } else if (slidesDraft && !inManageSlidesFlow) {
    setSlidesDraft(null)
  }

  const customFieldsPanel = [...panelStack]
    .reverse()
    .find((entry): entry is Extract<EditorPanel, { kind: 'custom-fields' }> => entry.kind === 'custom-fields')
  const inCustomFlow = panelStack.some((entry) => {
    if (entry.kind === 'custom-fields' || entry.kind === 'custom-date' || entry.kind === 'custom-collection') {
      return true
    }
    return (
      (entry.kind === 'text-edit' ||
        entry.kind === 'button-edit' ||
        entry.kind === 'product-selector' ||
        entry.kind === 'category-selector') &&
      Boolean(entry.customFieldKey)
    )
  })
  const customBlock = customFieldsPanel
    ? blocks.find((block) => block.id === customFieldsPanel.blockId)
    : undefined
  const customList =
    customFieldsPanel && customBlock
      ? customListForPanel(customBlock, customFieldsPanel, slidesDraft)
      : null
  const customKey = customFieldsPanel
    ? customDraftKey(
        customFieldsPanel,
        customList && customFieldsPanel.itemIndex != null
          ? customList[customFieldsPanel.itemIndex]
          : undefined,
      )
    : null

  if (customFieldsPanel && customKey && !(customKey in customDrafts)) {
    const values = customBlock ? readCustomBag(customBlock, customFieldsPanel, customList) : {}
    setCustomDrafts((prev) => (customKey in prev ? prev : { ...prev, [customKey]: values }))
  } else if (!inCustomFlow && Object.keys(customDrafts).length > 0) {
    setCustomDrafts({})
  }

  const customValues = customKey ? (customDrafts[customKey] ?? {}) : {}
  const customDraftReady = Boolean(customKey && customKey in customDrafts)

  const patchCustomValues = (
    recipe: (values: Record<string, unknown>) => Record<string, unknown>,
  ) => {
    if (!customKey) return
    setCustomDrafts((prev) => ({ ...prev, [customKey]: recipe(prev[customKey] ?? {}) }))
  }

  const handleOpenChange = (open: boolean) => {
    if (open) return
    if (navbarOverlayOpen) return
    if (panelStackDepth > 1) {
      closePanel()
      return
    }
    dismissPanels()
  }

  const saveButtonDraft = () => {
    if (!buttonDraft) return
    const block = blocks.find((b) => b.id === buttonDraft.blockId)
    if (!block) return

    const action = normalizeButtonAction(buttonDraft.buttonAction)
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
    if (action.type === 'external' && !action.linkUrl?.trim()) {
      toast.error('Enter a URL')
      return
    }

    const buttonAction: ButtonAction =
      action.type === 'external'
        ? { ...action, linkUrl: action.linkUrl!.trim() }
        : action
    const buttonStyleTemplate = buildButtonStyleTemplatePayload({
      shape: buttonDraft.shape,
      fontColor: buttonDraft.fontColor,
      border: buttonDraft.border,
      borderColor: buttonDraft.borderColor,
    })

    const customFieldKey = buttonEditPanel?.customFieldKey
    if (customFieldKey) {
      patchCustomValues((values) =>
        applyCustomButton(
          values,
          customFieldKey,
          buttonDraft.buttonText,
          buttonAction,
          buttonStyleTemplate,
          setTemplatedValue,
        ),
      )
      closePanel()
      return
    }

    if (buttonDraft.fieldPrefix != null && buttonDraft.itemIndex != null) {
      const list = [
        ...((block.data[buttonDraft.fieldPrefix] as Record<string, unknown>[]) ?? []),
      ]
      list[buttonDraft.itemIndex] = applyButtonStyleTemplate(
        {
          ...(list[buttonDraft.itemIndex] ?? {}),
          buttonText: buttonDraft.buttonText,
          buttonAction,
        },
        buttonStyleTemplate,
        setTemplatedValue,
      )
      updateBlockData(block.id, { [buttonDraft.fieldPrefix]: list })
    } else {
      setBlockData(
        block.id,
        applyButtonStyleTemplate(
          { ...block.data, buttonText: buttonDraft.buttonText, buttonAction },
          buttonStyleTemplate,
          setTemplatedValue,
        ),
      )
    }
    closePanel()
  }

  const saveTextEdit = (
    target: Extract<EditorPanel, { kind: 'text-edit' }>,
    value: string,
    style: { fontColor?: string; dropShadow?: string },
  ) => {
    if (target.customFieldKey) {
      patchCustomValues((values) =>
        applyTextStyleToData(values, target.customFieldKey!, value, style, setTemplatedValue),
      )
      closePanel()
      return
    }
    const block = blocks.find((b) => b.id === target.blockId)
    if (!block) return
    if (target.listKey != null && target.itemIndex != null) {
      const list = [...((block.data[target.listKey] as Record<string, unknown>[]) ?? [])]
      const item = { ...(list[target.itemIndex] ?? {}) }
      list[target.itemIndex] = applyTextStyleToData(
        item,
        target.field,
        value,
        style,
        setTemplatedValue,
      )
      updateBlockData(block.id, { [target.listKey]: list })
    } else {
      setBlockData(
        block.id,
        applyTextStyleToData(block.data, target.field, value, style, setTemplatedValue),
      )
    }
    closePanel()
  }

  const pageOptions = pages.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    pageType: p.pageType,
  }))

  const nested = panelStackDepth > 1
  const onBack = nested ? closePanel : undefined

  const saveCustomFields = () => {
    if (!customFieldsPanel || !customKey) return
    const block = blocks.find((entry) => entry.id === customFieldsPanel.blockId)
    if (!block) return
    const values = customDrafts[customKey] ?? {}
    const { under, itemIndex } = customFieldsPanel
    if (under != null && itemIndex != null) {
      if (slidesDraft?.blockId === block.id && slidesDraft.listKey === under) {
        const next = [...slidesDraft.items]
        if (!next[itemIndex]) return
        next[itemIndex] = { ...next[itemIndex], customData: values }
        setSlidesDraft({ ...slidesDraft, items: next })
      } else {
        const list = [...((block.data[under] as Record<string, unknown>[]) ?? [])]
        if (!list[itemIndex]) return
        list[itemIndex] = { ...list[itemIndex], customData: values }
        updateBlockData(block.id, { [under]: list })
      }
      closePanel()
      return
    }
    updateBlockData(block.id, { customData: values })
    closePanel()
  }

  const openCustomField = (block: EditorBlock, field: CustomOverrideField) => {
    if (isTextField(field.type)) {
      pushPanel({
        kind: 'text-edit',
        blockId: block.id,
        field: field.key,
        customFieldKey: field.key,
        label: field.label,
        value: stringFrom(customValues[field.key]),
        style: getTextStyleInitials(customValues, field.key, getTemplatedValue),
        contextLabel: field.label,
      })
      return
    }
    if (field.type === 'button') {
      const action = customValues[`${field.key}_action`]
      pushPanel({
        kind: 'button-edit',
        blockId: block.id,
        customFieldKey: field.key,
        buttonText: stringFrom(customValues[`${field.key}_text`]),
        buttonAction: (action ?? null) as ButtonAction,
        buttonStyle: getButtonStyleInitials(buttonStyleBag(field.key, customValues), getTemplatedValue),
        contextLabel: field.label,
      })
      return
    }
    if (field.type === 'date') {
      pushPanel({
        kind: 'custom-date',
        blockId: block.id,
        fieldKey: field.key,
        label: field.label,
        contextLabel: field.label,
      })
      return
    }
    if (field.type === 'products' || field.type === 'categories') {
      pushPanel({
        kind: 'custom-collection',
        blockId: block.id,
        fieldKey: field.key,
        label: field.label,
        collection: field.type,
        max: fieldLimit(field),
        contextLabel: field.label,
      })
    }
  }

  const panelKey = panel
    ? 'blockId' in panel
      ? `${panel.kind}-${panel.blockId}${'slideIndex' in panel ? `-${panel.slideIndex}` : ''}${'field' in panel ? `-${panel.field}` : ''}${'under' in panel && panel.under ? `-${panel.under}` : ''}${'itemIndex' in panel && panel.itemIndex != null ? `-${panel.itemIndex}` : ''}${'customFieldKey' in panel && panel.customFieldKey ? `-${panel.customFieldKey}` : ''}${'fieldKey' in panel && panel.fieldKey ? `-${panel.fieldKey}` : ''}`
      : panel.kind === 'navbar-footer'
        ? `navbar-footer-${panel.initialTab}`
        : panel.kind
    : 'none'

  return (
    <Dialog open={Boolean(panel)} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[min(92dvh,880px)] flex-col gap-0 overflow-hidden p-0',
          dialogWidthForPanelKind(panel?.kind),
        )}
        showCloseButton={!nested}
        key={panelKey}
      >
        {panel?.kind === 'navbar-footer' ? (
          <NavbarFooterEditorPanel
            initialTab={panel.initialTab}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'block-settings' && activeBlock ? (
          <BlockSettingsPanel
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            marginTop={Number(activeBlock.data.marginTop ?? 0)}
            marginBottom={Number(activeBlock.data.marginBottom ?? 0)}
            onSave={({ marginTop, marginBottom }) => {
              updateBlockData(activeBlock.id, { marginTop, marginBottom })
              closePanel()
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'reorder-blocks' ? (
          <ReorderBlocksPanel
            onClose={dismissPanels}
            onMove={(from, to) => reorderBlocks(from, to)}
          />
        ) : null}

        {panel?.kind === 'page-settings' && selectedPage ? (
          <PageSettingsPanel
            page={selectedPage}
            onSave={(patch) => {
              void updatePage(selectedPage.id, patch)
              dismissPanels()
            }}
            onEditMetaTitle={async (draft) => {
              await updatePage(selectedPage.id, draft)
              pushPanel({ kind: 'page-meta-title' })
            }}
            onEditMetaDescription={async (draft) => {
              await updatePage(selectedPage.id, draft)
              pushPanel({ kind: 'page-meta-description' })
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'page-meta-title' && selectedPage ? (
          <SimpleFieldPanel
            title="Meta title"
            contextLabel={selectedPage.name}
            description="Shown in browser tabs and search results."
            initialValue={selectedPage.metaTitle ?? ''}
            onSave={(value) => {
              void updatePage(selectedPage.id, { metaTitle: value })
              closePanel()
            }}
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'page-meta-description' && selectedPage ? (
          <SimpleFieldPanel
            title="Meta description"
            contextLabel={selectedPage.name}
            description="Short summary for search engines."
            initialValue={selectedPage.metaDescription ?? ''}
            multiline
            onSave={(value) => {
              void updatePage(selectedPage.id, { metaDescription: value })
              closePanel()
            }}
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'manage-slides' && activeBlock && slidesDraft ? (
          <ManageSlidesPanel
            siteId={siteId}
            title={slidesDraft.listKey === 'slides' ? 'Manage Slides' : 'Manage Collage Items'}
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            itemSingular={slidesDraft.listKey === 'slides' ? 'Slide' : 'Item'}
            listKey={slidesDraft.listKey}
            items={slidesDraft.items}
            onChange={(items) => setSlidesDraft({ ...slidesDraft, items })}
            onSave={() => {
              updateBlockData(activeBlock.id, {
                [slidesDraft.listKey]: slidesDraft.items,
              })
              dismissPanels()
            }}
            onAlign={(index) =>
              pushPanel({
                kind: 'slide-settings',
                blockId: activeBlock.id,
                slideIndex: index,
                contextLabel: `${slidesDraft.listKey === 'slides' ? 'Slide' : 'Item'} ${index + 1}`,
              })
            }
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'slide-settings' ? (
          <SlideAlignmentPanel
            contextLabel={panel.contextLabel ?? `Slide ${panel.slideIndex + 1}`}
            initialAlignment={(() => {
              const block = blocks.find((b) => b.id === panel.blockId)
              if (!block) return 'default' as SlideAlignmentOption
              const key = slideOrItemListKey(block.data)
              const list =
                slidesDraft?.blockId === panel.blockId
                  ? slidesDraft.items
                  : ((block.data[key] as Record<string, unknown>[]) ?? [])
              return getSlideAlignmentInitial(
                list[panel.slideIndex]?.alignment,
                getTemplatedValue,
              )
            })()}
            onClose={closePanel}
            onBack={onBack}
            footer={(() => {
              const block = blocks.find((entry) => entry.id === panel.blockId)
              if (!block || slideOrItemListKey(block.data) !== 'slides') return null
              return (
                <MoreSettingsButton
                  onClick={() =>
                    pushPanel({
                      kind: 'custom-fields',
                      blockId: panel.blockId,
                      under: 'slides',
                      itemIndex: panel.slideIndex,
                      contextLabel: panel.contextLabel ?? `Slide ${panel.slideIndex + 1}`,
                    })
                  }
                />
              )
            })()}
            onSave={(alignment) => {
              const block = blocks.find((b) => b.id === panel.blockId)
              if (!block) return
              const key = slideOrItemListKey(block.data)
              if (slidesDraft?.blockId === panel.blockId) {
                const next = [...slidesDraft.items]
                next[panel.slideIndex] = applySlideAlignment(
                  { ...(next[panel.slideIndex] ?? {}) },
                  alignment,
                  setTemplatedValue,
                )
                setSlidesDraft({ ...slidesDraft, items: next })
              } else {
                const list = [...((block.data[key] as Record<string, unknown>[]) ?? [])]
                list[panel.slideIndex] = applySlideAlignment(
                  { ...(list[panel.slideIndex] ?? {}) },
                  alignment,
                  setTemplatedValue,
                )
                updateBlockData(block.id, { [key]: list })
              }
              closePanel()
            }}
          />
        ) : null}

        {panel?.kind === 'manage-testimonials' && activeBlock ? (
          <ManageTestimonialsPanel
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            items={((activeBlock.data.testimonials as Record<string, unknown>[]) ?? []).map(
              (item, index) => ({
                ...item,
                id: String(item.id ?? index),
                quote: String(item.quote ?? ''),
                attribution: String(item.attribution ?? ''),
                rating: normalizeTestimonialRating(item.rating),
              }),
            )}
            onChange={(testimonials) => updateBlockData(activeBlock.id, { testimonials })}
            onEditText={(index, field, label, value) => {
              openTextEdit(activeBlock.id, field, label, value, {
                listKey: 'testimonials',
                itemIndex: index,
                contextLabel: `Testimonial ${index + 1}`,
              })
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'manage-logos' && activeBlock ? (
          <ManageLogosPanel
            siteId={siteId}
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            items={(activeBlock.data.logos as Record<string, unknown>[]) ?? []}
            onChange={(logos) => updateBlockData(activeBlock.id, { logos })}
            onEditText={(index, field, label, value) => {
              openTextEdit(activeBlock.id, field, label, value, {
                listKey: 'logos',
                itemIndex: index,
                contextLabel: `Logo ${index + 1}`,
              })
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'manage-faqs' && activeBlock ? (
          <ManageFaqsPanel
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            items={
              (activeBlock.data.items as { id: string; question: string; answer: string }[]) ??
              []
            }
            onChange={(items) => updateBlockData(activeBlock.id, { items })}
            onEditText={(index, field, label, value) => {
              openTextEdit(activeBlock.id, field, label, value, {
                listKey: 'items',
                itemIndex: index,
                contextLabel: `FAQ ${index + 1}`,
              })
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'manage-scrolling-text' && activeBlock ? (
          <ManagePhrasesPanel
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            items={((activeBlock.data.phrases as Record<string, unknown>[]) ?? []).map(
              (item, index) => ({
                ...item,
                id: String(item.id ?? index),
                text:
                  typeof item.text === 'string' && item.text
                    ? item.text
                    : `Message ${index + 1}`,
              }),
            )}
            onChange={(phrases) => updateBlockData(activeBlock.id, { phrases })}
            onEdit={(index) => {
              const phrase = ((activeBlock.data.phrases as { id: string; text: string }[]) ??
                [])[index]
              openTextEdit(activeBlock.id, 'text', 'Message', phrase?.text ?? '', {
                listKey: 'phrases',
                itemIndex: index,
                contextLabel: `Message ${index + 1}`,
              })
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'countdown-expiry' && activeBlock ? (
          <CountdownExpiryPanel
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            initialValue={resolveBlockExpiryAt(activeBlock.data)}
            onSave={(expiryAt) => {
              updateBlockData(activeBlock.id, { expiryAt })
              closePanel()
            }}
            onClose={dismissPanels}
          />
        ) : null}

        {panel?.kind === 'custom-fields' && activeBlock && customDraftReady ? (
          <CustomFieldsPanel
            block={activeBlock}
            panel={panel}
            values={customValues}
            items={(activeBlock.data.items as Record<string, unknown>[]) ?? []}
            onPatch={patchCustomValues}
            onChangeItems={(items) => {
              updateBlockData(activeBlock.id, { items })
              setCustomDrafts((prev) => clearNestedItemDrafts(prev, activeBlock.id))
            }}
            onOpenItem={(index, label) =>
              pushPanel({
                kind: 'custom-fields',
                blockId: activeBlock.id,
                under: 'items',
                itemIndex: index,
                contextLabel: label,
                templateSlug:
                  panel.templateSlug ??
                  (typeof activeBlock.data.templateSlug === 'string'
                    ? activeBlock.data.templateSlug
                    : undefined),
                blockKey:
                  panel.blockKey ??
                  (typeof activeBlock.data.blockKey === 'string'
                    ? activeBlock.data.blockKey
                    : undefined),
              })
            }
            onEditField={(field) => openCustomField(activeBlock, field)}
            onSave={saveCustomFields}
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'custom-date' && customDraftReady ? (
          <CountdownExpiryPanel
            title={panel.label}
            contextLabel={panel.contextLabel}
            initialValue={stringFrom(customValues[panel.fieldKey])}
            onSave={(expiryAt) => {
              const fieldKey = panel.fieldKey
              patchCustomValues((values) => ({ ...values, [fieldKey]: expiryAt }))
              closePanel()
            }}
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'custom-collection' && customDraftReady ? (
          <CustomCollectionPanel
            label={panel.label}
            collection={panel.collection}
            max={panel.max}
            ids={idList(customValues[panel.fieldKey])}
            onChange={(ids) => {
              const fieldKey = panel.fieldKey
              patchCustomValues((values) => ({ ...values, [fieldKey]: ids }))
            }}
            onAdd={() =>
              pushPanel({
                kind: panel.collection === 'products' ? 'product-selector' : 'category-selector',
                blockId: panel.blockId,
                customFieldKey: panel.fieldKey,
                max: panel.max,
                contextLabel: panel.label,
              })
            }
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'category-selector' && activeBlock && (!panel.customFieldKey || customDraftReady) ? (
          <CatalogMultiSelectPanel
            kind="category"
            title="Select categories"
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            selectedIds={
              panel.customFieldKey
                ? idList(customValues[panel.customFieldKey])
                : ((activeBlock.data.categoryIds as string[]) ?? [])
            }
            max={panel.max}
            onSave={(ids) => {
              if (panel.customFieldKey) {
                const fieldKey = panel.customFieldKey
                const limit = panel.max ?? fieldLimit({})
                patchCustomValues((values) => ({
                  ...values,
                  [fieldKey]: mergeIds(idList(values[fieldKey]), ids, limit),
                }))
                closePanel()
                return
              }
              updateBlockData(activeBlock.id, { categoryIds: ids })
              closePanel()
            }}
            onClose={panel.customFieldKey ? closePanel : dismissPanels}
            onBack={panel.customFieldKey ? closePanel : undefined}
          />
        ) : null}

        {panel?.kind === 'product-selector' && activeBlock && (!panel.customFieldKey || customDraftReady) ? (
          <CatalogMultiSelectPanel
            kind="product"
            title="Select products"
            contextLabel={blockContextLabel(panel, activeBlock.type)}
            selectedIds={
              panel.customFieldKey
                ? idList(customValues[panel.customFieldKey])
                : ((activeBlock.data.productIds as string[]) ?? [])
            }
            max={panel.max}
            onSave={(ids) => {
              if (panel.customFieldKey) {
                const fieldKey = panel.customFieldKey
                const limit = panel.max ?? fieldLimit({})
                patchCustomValues((values) => ({
                  ...values,
                  [fieldKey]: mergeIds(idList(values[fieldKey]), ids, limit),
                }))
                closePanel()
                return
              }
              updateBlockData(activeBlock.id, { productIds: ids })
              closePanel()
            }}
            onClose={panel.customFieldKey ? closePanel : dismissPanels}
            onBack={panel.customFieldKey ? closePanel : undefined}
          />
        ) : null}

        {panel?.kind === 'text-edit' ? (
          <TextEditPanel
            label={panel.label}
            contextLabel={panel.contextLabel}
            initialValue={panel.value}
            initialStyle={panel.style}
            onSave={(value, style) => saveTextEdit(panel, value, style)}
            onClose={closePanel}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'button-edit' && buttonDraft ? (
          <ButtonEditPanel
            draft={buttonDraft}
            onChange={setButtonDraft}
            onRequestTargetPick={(targetType) => {
              const selectedId =
                targetType === 'product'
                  ? buttonDraft.buttonAction.productId
                  : targetType === 'category'
                    ? buttonDraft.buttonAction.categoryId
                    : targetType === 'collection'
                      ? buttonDraft.buttonAction.collectionId
                      : buttonDraft.buttonAction.pageId
              pushPanel({
                kind: 'button-link-target',
                targetType,
                selectedId,
                contextLabel: buttonDraft.contextLabel,
              })
            }}
            onSave={saveButtonDraft}
            onClose={dismissPanels}
            onBack={onBack}
          />
        ) : null}

        {panel?.kind === 'button-link-target' && buttonDraft ? (
          <EditorOverlayChrome
            title={buttonLinkTargetTitle(panel.targetType)}
            contextLabel={panel.contextLabel ?? buttonDraft.contextLabel}
            onBack={onBack}
            onClose={closePanel}
          >
            <ButtonLinkTargetSelector
              embedded
              siteId={siteId}
              pages={pageOptions}
              targetType={panel.targetType}
              selectedId={panel.selectedId}
              onSelect={(item) => {
                setButtonDraft({
                  ...buttonDraft,
                  buttonAction: applyTargetSelection(panel.targetType, item),
                })
                closePanel()
              }}
            />
          </EditorOverlayChrome>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
