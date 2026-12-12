import { useEffect, useState } from 'react'
import { FormBanner } from '@/components/common/FormBanner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  SITE_ROLE_OPTIONS,
  siteRoleLabel,
  type AssignableSiteRole,
  type RoleUpdatePayload,
  type SiteCapabilityRole,
  type TeamRow,
} from '@/features/sites/api/site-team.schemas'
import { CapabilityCheckboxes } from './CapabilityCheckboxes'

type ChangeRoleDialogProps = {
  open: boolean
  row: TeamRow | null
  loading?: boolean
  onOpenChange: (open: boolean) => void
  onSave: (row: TeamRow, payload: RoleUpdatePayload) => Promise<void>
}

export const ChangeRoleDialog = ({
  open,
  row,
  loading = false,
  onOpenChange,
  onSave,
}: ChangeRoleDialogProps) => {
  const [role, setRole] = useState<AssignableSiteRole>('manager')
  const [capabilities, setCapabilities] = useState<SiteCapabilityRole[]>([])
  const [serverError, setServerError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !row) return
    setRole(row.role === 'custom' ? 'custom' : 'manager')
    setCapabilities(row.capabilities)
    setServerError(null)
  }, [open, row])

  const unchanged =
    Boolean(row) &&
    role === row!.role &&
    (role !== 'custom' ||
      JSON.stringify([...capabilities].sort()) ===
        JSON.stringify([...row!.capabilities].sort()))

  const handleSave = async () => {
    if (!row) return
    if (role === 'custom' && capabilities.length < 1) {
      setServerError('Select at least one area for a custom role')
      return
    }
    if (unchanged) {
      onOpenChange(false)
      return
    }

    setServerError(null)
    try {
      await onSave(row, { role, capabilities })
      onOpenChange(false)
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Failed to update role'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>
            Update the role for{' '}
            <span className="font-medium text-foreground">
              {row?.email || 'this person'}
            </span>
            . Current role: {row ? siteRoleLabel(row.role) : '—'}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {serverError ? <FormBanner message={serverError} /> : null}

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="team-change-role">Role</FieldLabel>
              <Select
                value={role}
                onValueChange={(value) => {
                  const next = value as AssignableSiteRole
                  setRole(next)
                  if (next !== 'custom') setCapabilities([])
                  setServerError(null)
                }}
                disabled={loading}
              >
                <SelectTrigger id="team-change-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SITE_ROLE_OPTIONS.filter((option) => option.value !== 'owner').map(
                    (option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </Field>

            {role === 'custom' ? (
              <CapabilityCheckboxes
                value={capabilities}
                disabled={loading}
                onChange={(next) => {
                  setCapabilities(next)
                  setServerError(null)
                }}
              />
            ) : null}
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={loading}
              disabled={!row || unchanged}
              onClick={() => void handleSave()}
            >
              Save role
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
