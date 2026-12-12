import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  SaveIcon,
  StoreIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { sitesErrorMessage } from '@/features/sites/api/sites.messages'
import {
  DEFAULT_TEMPORARILY_CLOSED_MESSAGE,
  PRIVATE_PASSWORD_MAX_LENGTH,
  PRIVATE_PASSWORD_MIN_LENGTH,
  TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH,
} from '@/features/sites/api/temporarily-closed.schemas'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useTemporarilyClosed,
  useUpdateTemporarilyClosed,
} from '../../hooks/useTemporarilyClosed'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { useIsInView } from '../../hooks/useIsInView'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'

const TemporarilyCloseStoreSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const { data, isPending, isError, refetch } = useTemporarilyClosed(siteId)
  const updateStatus = useUpdateTemporarilyClosed(siteId)

  const [draftClosed, setDraftClosed] = useState(false)
  const [message, setMessage] = useState('')
  const [privatePassword, setPrivatePassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [lastSetPassword, setLastSetPassword] = useState<string | null>(null)
  const [showLastSetPassword, setShowLastSetPassword] = useState(true)
  const [copied, setCopied] = useState(false)
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false)

  usePageTitle(`Store Maintenance · ${site.name}`)

  useEffect(() => {
    if (!data) return
    setDraftClosed(data.temporarilyClosed)
    setMessage(
      data.temporarilyClosedMessage.trim() || DEFAULT_TEMPORARILY_CLOSED_MESSAGE,
    )
  }, [data])

  const trimmedPassword = privatePassword.trim()
  const passwordDirty = trimmedPassword.length > 0
  const localPasswordReady = trimmedPassword.length >= PRIVATE_PASSWORD_MIN_LENGTH
  const canEnableClose = Boolean(data?.passwordSet) || localPasswordReady
  const baselineMessage = data
    ? data.temporarilyClosedMessage.trim() || DEFAULT_TEMPORARILY_CLOSED_MESSAGE
    : ''
  const isDirty = Boolean(
    data &&
      (draftClosed !== data.temporarilyClosed ||
        message !== baselineMessage ||
        passwordDirty),
  )
  const { confirmOpen, confirmLeave, cancelLeave } = useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  if (isPending) {
    return <ScreenLoader label="Loading store status" />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Couldn't load store status"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const saving = updateStatus.isPending
  const saveDisabled = !isDirty || saving
  const wouldClose = draftClosed && !data.temporarilyClosed

  const persist = async () => {
    if (passwordDirty && !localPasswordReady) {
      toast.error(
        `Password must be at least ${PRIVATE_PASSWORD_MIN_LENGTH} characters`,
      )
      return false
    }
    if (draftClosed && !canEnableClose) {
      toast.error(
        `Set a private password of at least ${PRIVATE_PASSWORD_MIN_LENGTH} characters before enabling maintenance.`,
      )
      return false
    }

    try {
      await updateStatus.mutateAsync({
        temporarilyClosed: draftClosed,
        temporarilyClosedMessage: message,
        privatePassword: passwordDirty ? trimmedPassword : undefined,
      })
      if (passwordDirty) {
        setLastSetPassword(trimmedPassword)
        setShowLastSetPassword(true)
        setPrivatePassword('')
        setShowPassword(false)
        setCopied(false)
      }
      if (wouldClose) {
        toast.success('Store under maintenance')
      } else if (!draftClosed && data.temporarilyClosed) {
        toast.success('Store reopened')
      } else {
        toast.success('Settings saved')
      }
      return true
    } catch (error) {
      toast.error(
        sitesErrorMessage(error, 'Failed to update store status. Please try again.'),
      )
      return false
    }
  }

  const handleSaveClick = () => {
    if (wouldClose) {
      setCloseConfirmOpen(true)
      return
    }
    void persist()
  }

  const handleConfirmClose = async () => {
    const ok = await persist()
    if (ok) {
      setCloseConfirmOpen(false)
    }
  }

  const handleCopyPassword = async () => {
    if (!lastSetPassword) return
    try {
      await navigator.clipboard.writeText(lastSetPassword)
      setCopied(true)
      toast.success('Password copied')
    } catch {
      toast.error('Could not copy password')
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Store Maintenance' },
          ]}
        />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Store Maintenance
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Show a maintenance page to customers. Anyone with the private password can unlock
              the full store in private mode.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              type="button"
              className="cursor-pointer gap-2"
              disabled={saveDisabled}
              loading={saving}
              onClick={handleSaveClick}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>

        <SettingsCard title="Store status">
          <PaymentConfigToggleRow
            id="store-maintenance"
            icon={StoreIcon}
            title="Put store under maintenance"
            subtitle={
              !canEnableClose && !draftClosed
                ? 'Set a private password first'
                : draftClosed
                  ? 'Customers see the maintenance page until you reopen'
                  : 'Customers can browse and place orders normally'
            }
            checked={draftClosed}
            disabled={saving || (!canEnableClose && !draftClosed)}
            onCheckedChange={setDraftClosed}
          />
        </SettingsCard>

        <SettingsCard title="Private password">
          <div className="space-y-3 px-4 py-4">
            <p className="text-sm text-muted-foreground">
              {data.passwordSet
                ? 'A private password is set. Enter a new password below to change it.'
                : 'Set a password so you (and staff) can unlock the store in private mode while it is under maintenance.'}
            </p>
            <Field>
              <FieldLabel htmlFor="private-password">
                {data.passwordSet ? 'Change password' : 'Set password'}
              </FieldLabel>
              <div className="relative">
                <Input
                  id="private-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={privatePassword}
                  disabled={saving}
                  minLength={PRIVATE_PASSWORD_MIN_LENGTH}
                  maxLength={PRIVATE_PASSWORD_MAX_LENGTH}
                  placeholder={
                    data.passwordSet ? 'Enter a new password' : 'Enter a private password'
                  }
                  className="pr-10"
                  onChange={(event) => setPrivatePassword(event.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  disabled={saving}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </Button>
              </div>
              <FieldDescription>
                At least {PRIVATE_PASSWORD_MIN_LENGTH} characters. Share this only with
                people who should access the store in private mode.
                {data.passwordSet
                  ? ' Changing the password will require anyone currently in private mode to unlock again.'
                  : null}
              </FieldDescription>
            </Field>
            {lastSetPassword ? (
              <div className="space-y-2 rounded-lg border border-border bg-muted/30 px-3 py-3">
                <div className="flex items-center gap-2">
                  <LockIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <p className="min-w-0 flex-1 text-sm text-foreground">
                    Password just saved — copy it now; it won&apos;t be shown again.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1.5 font-mono text-sm text-foreground">
                    {showLastSetPassword ? lastSetPassword : '••••••••••••'}
                  </code>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowLastSetPassword((v) => !v)}
                    aria-label={
                      showLastSetPassword ? 'Hide saved password' : 'Show saved password'
                    }
                  >
                    {showLastSetPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyPassword()}
                  >
                    {copied ? (
                      <CheckIcon className="size-4" aria-hidden />
                    ) : (
                      <CopyIcon className="size-4" aria-hidden />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </SettingsCard>

        <SettingsCard title="Maintenance page message">
          <div className="space-y-3 px-4 py-4">
            <Field>
              <FieldLabel htmlFor="closed-message">Message</FieldLabel>
              <Textarea
                id="closed-message"
                value={message}
                disabled={saving}
                maxLength={TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH}
                rows={3}
                onChange={(event) => setMessage(event.target.value)}
              />
              <FieldDescription>
                Shown to customers below the maintenance headline.{' '}
                {message.length}/{TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH}
              </FieldDescription>
            </Field>
          </div>
        </SettingsCard>

        <ConfirmDialog
          open={closeConfirmOpen}
          onOpenChange={setCloseConfirmOpen}
          title="Put this store under maintenance?"
          description="Customers will only see the maintenance page until you reopen. Anyone with the private password can unlock the full store in private mode."
          confirmLabel="Enable maintenance"
          variant="destructive"
          loading={saving}
          onConfirm={() => void handleConfirmClose()}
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

      <StickySaveFooter
        visible={isDirty && !headerSaveInView}
        disabled={saveDisabled}
        loading={saving}
        onSave={handleSaveClick}
      />
    </div>
  )
}

export default TemporarilyCloseStoreSection
