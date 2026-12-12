import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TermsAcceptanceDialog } from '@/features/legal/components/TermsAcceptanceDialog'
import { useTermsStatus } from '@/features/legal/hooks/useTermsAcceptance'

export const RequireTermsAcceptance = ({ children }: { children: ReactNode }) => {
  const { data, isError, error, refetch, isFetching } = useTermsStatus()

  return (
    <>
      {children}

      {data?.needsAcceptance && data.document ? (
        <TermsAcceptanceDialog document={data.document} />
      ) : null}

      {/* Background refetch failures keep the last good data; only block without it. */}
      {isError && !data ? (
        <Dialog open>
          <DialogContent
            showCloseButton={false}
            onEscapeKeyDown={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
          >
            <DialogHeader>
              <DialogTitle>Unable to verify terms</DialogTitle>
              <DialogDescription>
                {error instanceof Error
                  ? error.message
                  : 'Please try again to continue.'}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                className="w-full"
                loading={isFetching}
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}
