import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MegaphoneIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { apiErrorMessage } from '@/lib/http/errors'
import { deepEqual } from '@/lib/deep-equal'
import { queryKeys } from '@/lib/query/keys'
import { fetchBuilderPages } from '@/features/sites/api/site-builder.api'
import type {
  AnnouncementTextItem,
  Announcements,
} from '@/features/sites/api/announcements.schemas'
import { MAX_ANNOUNCEMENT_TEXTS } from '@/features/sites/api/announcements.schemas'
import { DesignField } from '../../components/design/DesignField'
import { InlineColorField } from '../../components/design/ColorPicker'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useAnnouncements,
  useUpdateAnnouncements,
} from '../../hooks/useAnnouncements'
import {
  getButtonLinkLabel,
  normalizeButtonAction,
} from '../../site-editor/lib/button-action'
import type { ButtonAction } from '../../site-editor/lib/types'
import { LinkActionEditor } from '../../site-editor/components/LinkActionEditor'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const DEFAULT_BACKGROUND = '#ECFD65'
const DEFAULT_FOREGROUND = '#000000'

type DraftMessage = {
  key: string
  text: string
  textColor: string
  link: ButtonAction
}

const createKey = () => `msg-${Math.random().toString(36).slice(2, 9)}`

function toPersistedLink(action: ButtonAction): AnnouncementTextItem['link'] {
  const normalized = normalizeButtonAction(action)
  if (normalized.type === 'no-link') return undefined

  if (normalized.type === 'product') {
    if (!normalized.productId) return undefined
    return {
      type: 'product',
      productId: normalized.productId,
      ...(normalized.productName
        ? { productName: normalized.productName }
        : {}),
    }
  }
  if (normalized.type === 'category') {
    if (!normalized.categoryId) return undefined
    return {
      type: 'category',
      categoryId: normalized.categoryId,
      ...(normalized.categoryTitle
        ? { categoryTitle: normalized.categoryTitle }
        : {}),
    }
  }
  if (normalized.type === 'page') {
    if (!normalized.pageId) return undefined
    return {
      type: 'page',
      pageId: normalized.pageId,
      ...(normalized.pageName ? { pageName: normalized.pageName } : {}),
    }
  }
  if (normalized.type === 'external') {
    const linkUrl = normalized.linkUrl?.trim()
    if (!linkUrl) return undefined
    return {
      type: 'external',
      linkUrl,
      ...(normalized.openInNewTab ? { openInNewTab: true } : {}),
    }
  }
  return undefined
}

function textsToDraft(texts: AnnouncementTextItem[]): DraftMessage[] {
  return texts.map((item) => ({
    key: createKey(),
    text: item.text,
    textColor: item.textColor?.trim() || DEFAULT_FOREGROUND,
    link: normalizeButtonAction(item.link),
  }))
}

function draftToTexts(drafts: DraftMessage[]): AnnouncementTextItem[] {
  return drafts.flatMap((item) => {
    const text = item.text.trim()
    if (!text) return []
    const next: AnnouncementTextItem = { text }
    const textColor = omitDefaultColor(item.textColor, DEFAULT_FOREGROUND)
    if (textColor) next.textColor = textColor
    const link = toPersistedLink(item.link)
    if (link) next.link = link
    return [next]
  })
}

function optionalColor(value: string | undefined, fallback: string): string {
  return value?.trim() || fallback
}

function omitDefaultColor(value: string, fallback: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed || trimmed.toUpperCase() === fallback.toUpperCase())
    return undefined
  return trimmed
}

function toFormState(announcements: Announcements) {
  return {
    enabled: announcements.enabled,
    whatsappEnabled: announcements.whatsappEnabled,
    socialEnabled: announcements.socialEnabled,
    animation: announcements.animation,
    backgroundColor: optionalColor(
      announcements.backgroundColor,
      DEFAULT_BACKGROUND
    ),
    iconColor: optionalColor(announcements.iconColor, DEFAULT_FOREGROUND),
    whatsappTextColor: optionalColor(
      announcements.whatsappTextColor,
      DEFAULT_FOREGROUND
    ),
    messages: textsToDraft(announcements.texts),
  }
}

type FormState = ReturnType<typeof toFormState>

function formToAnnouncements(form: FormState): Announcements {
  const next: Announcements = {
    enabled: form.enabled,
    whatsappEnabled: form.whatsappEnabled,
    socialEnabled: form.socialEnabled,
    animation: form.animation,
    texts: draftToTexts(form.messages),
  }
  const backgroundColor = omitDefaultColor(
    form.backgroundColor,
    DEFAULT_BACKGROUND
  )
  const iconColor = omitDefaultColor(form.iconColor, DEFAULT_FOREGROUND)
  const whatsappTextColor = omitDefaultColor(
    form.whatsappTextColor,
    DEFAULT_FOREGROUND
  )
  if (backgroundColor) next.backgroundColor = backgroundColor
  if (iconColor) next.iconColor = iconColor
  if (whatsappTextColor) next.whatsappTextColor = whatsappTextColor
  return next
}

/** Canonical snapshot so dirty checks stay stable after load/save. */
function canonicalAnnouncements(value: Announcements): Announcements {
  return formToAnnouncements(toFormState(value))
}

const AnnouncementsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: announcements,
    isPending,
    isError,
    refetch,
  } = useAnnouncements(siteId)
  const updateAnnouncements = useUpdateAnnouncements(siteId)

  usePageTitle(`Announcements · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading announcements" />
  }

  if (isError || !announcements) {
    return (
      <ErrorState
        title="Couldn't load announcements"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <AnnouncementsForm
      key={siteId}
      slug={slug}
      siteId={siteId}
      initial={announcements}
      saving={updateAnnouncements.isPending}
      onSave={updateAnnouncements.mutateAsync}
    />
  )
}

type AnnouncementsFormProps = {
  slug: string
  siteId: string
  initial: Announcements
  saving: boolean
  onSave: (next: Announcements) => Promise<Announcements>
}

const AnnouncementsForm = ({
  slug,
  siteId,
  initial,
  saving,
  onSave,
}: AnnouncementsFormProps) => {
  const [baseline, setBaseline] = useState(() =>
    canonicalAnnouncements(initial)
  )
  const [form, setForm] = useState<FormState>(() => toFormState(initial))

  const [editorOpen, setEditorOpen] = useState(false)
  const [pickingLinkTarget, setPickingLinkTarget] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draftText, setDraftText] = useState('')
  const [draftColor, setDraftColor] = useState(DEFAULT_FOREGROUND)
  const [draftLink, setDraftLink] = useState<ButtonAction>({ type: 'no-link' })

  const { data: builderPages = [] } = useQuery({
    queryKey: queryKeys.builder.pages(siteId),
    queryFn: () => fetchBuilderPages(siteId),
  })

  const pageOptions = builderPages.map((page) => ({
    id: page._id,
    name: page.name,
    slug: page.slug === 'home' ? '' : page.slug,
    pageType: page.pageType,
  }))

  const persistedForm = formToAnnouncements(form)
  const isDirty = !deepEqual(persistedForm, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const atMessageLimit = form.messages.length >= MAX_ANNOUNCEMENT_TEXTS
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const openNewMessage = () => {
    setEditingKey(null)
    setDraftText('')
    setDraftColor(DEFAULT_FOREGROUND)
    setDraftLink({ type: 'no-link' })
    setPickingLinkTarget(false)
    setEditorOpen(true)
  }

  const openEditMessage = (message: DraftMessage) => {
    setEditingKey(message.key)
    setDraftText(message.text)
    setDraftColor(message.textColor)
    setDraftLink(message.link)
    setPickingLinkTarget(false)
    setEditorOpen(true)
  }

  const closeEditor = () => {
    setEditorOpen(false)
    setPickingLinkTarget(false)
  }

  const saveMessage = () => {
    const text = draftText.trim()
    if (!text) {
      toast.error('Message text is required')
      return
    }
    const link = normalizeButtonAction(draftLink)
    if (link.type === 'product' && !link.productId) {
      toast.error('Select a product')
      return
    }
    if (link.type === 'category' && !link.categoryId) {
      toast.error('Select a category')
      return
    }
    if (link.type === 'page' && !link.pageId) {
      toast.error('Select a page')
      return
    }
    if (link.type === 'external' && !link.linkUrl?.trim()) {
      toast.error('Enter a URL')
      return
    }

    const nextMessage: DraftMessage = {
      key: editingKey ?? createKey(),
      text,
      textColor: draftColor,
      link,
    }
    setForm((prev) =>
      editingKey
        ? {
            ...prev,
            messages: prev.messages.map((m) =>
              m.key === editingKey ? nextMessage : m
            ),
          }
        : { ...prev, messages: [...prev.messages, nextMessage] }
    )
    closeEditor()
  }

  const deleteMessage = (key: string) => {
    setForm((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.key !== key),
    }))
  }

  const moveMessage = (index: number, direction: -1 | 1) => {
    setForm((prev) => {
      const next = [...prev.messages]
      const [item] = next.splice(index, 1)
      next.splice(index + direction, 0, item)
      return { ...prev, messages: next }
    })
  }

  const handleSave = async () => {
    try {
      const saved = await onSave(persistedForm)
      setBaseline(canonicalAnnouncements(saved))
      setForm(toFormState(saved))
      toast.success('Announcements saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save announcements'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Announcements' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Announcements
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Configure the announcement bar on your storefront.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              className="gap-2"
              disabled={saving || !isDirty}
              loading={saving}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>
          <SettingsCard>
            <PaymentConfigToggleRow
              id="announcement-bar"
              icon={MegaphoneIcon}
              title="Show announcement bar"
              subtitle="Display rotating messages at the top of your site"
              checked={form.enabled}
              disabled={saving}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, enabled: checked }))
              }
            />
          </SettingsCard>

          {form.enabled ? (
            <Tabs defaultValue="messages" className="gap-4">
              <TabsList
                className="h-10 w-full rounded-xl border border-border bg-muted p-1 sm:h-11 md:w-fit"
                aria-label="Announcement sections"
              >
                <TabsTrigger
                  value="messages"
                  disabled={saving}
                  className="min-w-0 flex-1 rounded-lg px-3 font-medium text-foreground hover:text-foreground data-active:bg-background data-active:font-semibold data-active:text-foreground data-active:shadow-sm md:min-w-44 md:flex-none md:px-8 dark:text-foreground dark:hover:text-foreground"
                >
                  Messages
                </TabsTrigger>
                <TabsTrigger
                  value="appearance"
                  disabled={saving}
                  className="min-w-0 flex-1 rounded-lg px-3 font-medium text-foreground hover:text-foreground data-active:bg-background data-active:font-semibold data-active:text-foreground data-active:shadow-sm md:min-w-44 md:flex-none md:px-8 dark:text-foreground dark:hover:text-foreground"
                >
                  Appearance
                </TabsTrigger>
              </TabsList>

              <TabsContent value="messages" className="space-y-3">
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openNewMessage}
                    disabled={saving || atMessageLimit}
                  >
                    <PlusIcon aria-hidden="true" />
                    New message
                  </Button>
                </div>
                <SettingsCard>
                  {form.messages.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No messages yet. Add one to get started.
                    </p>
                  ) : (
                    form.messages.map((message, index) => (
                      <div
                        key={message.key}
                        className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30"
                      >
                        <span
                          className="mt-1 size-3 shrink-0 rounded-full border border-border"
                          style={{ backgroundColor: message.textColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm font-medium text-foreground">
                            {message.text}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {getButtonLinkLabel(message.link)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={saving || index === 0}
                            onClick={() => moveMessage(index, -1)}
                            aria-label="Move up"
                          >
                            <ArrowUpIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={
                              saving || index === form.messages.length - 1
                            }
                            onClick={() => moveMessage(index, 1)}
                            aria-label="Move down"
                          >
                            <ArrowDownIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={saving}
                            onClick={() => openEditMessage(message)}
                            aria-label="Edit message"
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={saving}
                            onClick={() => deleteMessage(message.key)}
                            aria-label="Delete message"
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </SettingsCard>
              </TabsContent>

              <TabsContent value="appearance" className="space-y-4">
                <SettingsCard title="Colours">
                  <DesignField id="bg-color" label="Background colour">
                    <InlineColorField
                      id="bg-color"
                      value={form.backgroundColor}
                      disabled={saving}
                      onChange={(value) =>
                        setForm((prev) => ({ ...prev, backgroundColor: value }))
                      }
                      aria-label="Background colour"
                    />
                  </DesignField>
                  <DesignField id="icon-color" label="Icon colour">
                    <InlineColorField
                      id="icon-color"
                      value={form.iconColor}
                      disabled={saving}
                      onChange={(value) =>
                        setForm((prev) => ({ ...prev, iconColor: value }))
                      }
                      aria-label="Icon colour"
                    />
                  </DesignField>
                  <DesignField id="phone-text-color" label="Phone text colour">
                    <InlineColorField
                      id="phone-text-color"
                      value={form.whatsappTextColor}
                      disabled={saving}
                      onChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          whatsappTextColor: value,
                        }))
                      }
                      aria-label="Phone text colour"
                    />
                  </DesignField>
                </SettingsCard>

                <SettingsCard title="Behaviour">
                  <DesignField id="animation" label="Animation">
                    <Select
                      value={form.animation}
                      disabled={saving}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          animation: value as 'marquee' | 'fade',
                        }))
                      }
                    >
                      <SelectTrigger id="animation" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="marquee">Marquee</SelectItem>
                        <SelectItem value="fade">Fade</SelectItem>
                      </SelectContent>
                    </Select>
                  </DesignField>
                  <PaymentConfigToggleRow
                    id="show-phone"
                    title="Show phone number"
                    subtitle="Show phone number on the right of the banner when a WhatsApp number is set in Social Links."
                    checked={form.whatsappEnabled}
                    disabled={saving}
                    onCheckedChange={(checked) =>
                      setForm((prev) => ({ ...prev, whatsappEnabled: checked }))
                    }
                  />
                  <PaymentConfigToggleRow
                    id="show-social"
                    title="Show social links"
                    subtitle="Show social icons on the left of the banner for configured platforms."
                    checked={form.socialEnabled}
                    disabled={saving}
                    onCheckedChange={(checked) =>
                      setForm((prev) => ({ ...prev, socialEnabled: checked }))
                    }
                  />
                </SettingsCard>
              </TabsContent>
            </Tabs>
          ) : null}

          <Dialog
            open={editorOpen}
            onOpenChange={(open) => {
              if (open) return
              if (pickingLinkTarget) {
                setPickingLinkTarget(false)
                return
              }
              closeEditor()
            }}
          >
            <DialogContent
              className={
                pickingLinkTarget ? 'gap-0 p-0 sm:max-w-md' : 'sm:max-w-md'
              }
              showCloseButton={!pickingLinkTarget}
            >
              {pickingLinkTarget ? null : (
                <DialogHeader>
                  <DialogTitle>
                    {editingKey ? 'Edit message' : 'New message'}
                  </DialogTitle>
                </DialogHeader>
              )}
              {pickingLinkTarget ? null : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="msg-text">Text</Label>
                    <Input
                      id="msg-text"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder="Announcement text"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="msg-color">Text colour</Label>
                    <InlineColorField
                      id="msg-color"
                      value={draftColor}
                      onChange={setDraftColor}
                      aria-label="Text colour"
                    />
                  </div>
                </div>
              )}
              <LinkActionEditor
                siteId={siteId}
                pages={pageOptions}
                value={draftLink}
                onChange={setDraftLink}
                defaultOpenInNewTab={false}
                picking={pickingLinkTarget}
                onPickingChange={setPickingLinkTarget}
              />
              {pickingLinkTarget ? null : (
                <DialogFooter>
                  <Button variant="outline" onClick={closeEditor}>
                    Cancel
                  </Button>
                  <Button onClick={saveMessage}>Save message</Button>
                </DialogFooter>
              )}
            </DialogContent>
          </Dialog>
      </div>
      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saving || !isDirty}
        loading={saving}
        onSave={() => void handleSave()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </div>
  )
}

export default AnnouncementsSection
