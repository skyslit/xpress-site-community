import { useState } from 'react'
import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'

type SetupSkipLogoutModalProps = {
  open: boolean
  onClose: () => void
}

export const SetupSkipLogoutModal = ({ open, onClose }: SetupSkipLogoutModalProps) => {
  const logout = useLogout()
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="mb-2 flex size-14 items-center justify-center rounded-full bg-muted">
              <TriangleAlertIcon className="size-7 text-muted-foreground" aria-hidden="true" />
            </div>
            <DialogTitle className="text-center text-xl font-semibold">
              Your account has no active site
            </DialogTitle>
            <DialogDescription className="text-center">
              You need to create at least one site in your account to continue.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex-col gap-5 sm:flex-col [&>button]:flex-none">
            <Button className="w-full" size="lg" onClick={onClose}>
              Continue Site Creation
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-auto gap-1 px-0 font-semibold text-foreground hover:bg-transparent hover:text-foreground"
              onClick={() => {
                onClose()
                setConfirmOpen(true)
              }}
            >
              Log out
              <ChevronRightIcon className="size-5" aria-hidden="true" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Sign Out"
        description="Are you sure you want to sign out?"
        confirmLabel="Sign Out"
        variant="destructive"
        loading={logout.isPending}
        onConfirm={() => {
          logout.mutate(undefined, {
            onSettled: () => {
              toast.success('Signed out')
            },
          })
        }}
      />
    </>
  )
}
