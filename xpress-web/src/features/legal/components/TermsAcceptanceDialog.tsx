import { useState } from 'react'
import { LogOutIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { FormBanner } from '@/components/common/FormBanner'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { getBaseDomain } from '@/lib/get-base-domain'
import { useAcceptTerms } from '../hooks/useTermsAcceptance'
import type { PublishedTermsDocument } from '../api/terms.schemas'
import { toApiError } from '@/lib/http/errors'
import { LegalMarkdown } from './LegalMarkdown'

type TermsAcceptanceDialogProps = {
  document: PublishedTermsDocument
}

export const TermsAcceptanceDialog = ({ document }: TermsAcceptanceDialogProps) => {
  const logout = useLogout()
  const accept = useAcceptTerms()
  const [agreed, setAgreed] = useState(false)
  const termsUrl = `https://${getBaseDomain()}/terms-conditions`

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="shrink-0 flex-row items-center gap-3 space-y-0 border-b border-border pb-4 text-left sm:text-left">
          <div className="min-w-0 flex-1 space-y-2 text-left">
            <DialogTitle>{document.title}</DialogTitle>
            <DialogDescription className="text-foreground">
              Please review and accept to continue using Xpress Site.
            </DialogDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5 px-2.5"
            loading={logout.isPending}
            disabled={accept.isPending}
            onClick={() => {
              logout.mutate(undefined, {
                onSettled: () => toast.success('Signed out'),
              })
            }}
          >
            <LogOutIcon className="size-3.5" aria-hidden="true" />
            Log out
          </Button>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto">
          <LegalMarkdown content={document.content} />
        </div>

        <FormBanner
          message={
            accept.error ? toApiError(accept.error).message : null
          }
        />

        <DialogFooter className="shrink-0 flex-col gap-6 border-t border-border pt-4 sm:flex-col sm:justify-stretch [&>button]:flex-none sm:[&>button]:flex-none">
          <Label className="flex cursor-pointer items-start gap-3 font-normal">
            <Checkbox
              checked={agreed}
              disabled={accept.isPending || logout.isPending}
              onCheckedChange={(value) => setAgreed(value === true)}
              className="mt-0.5 border-[#2460E5] data-checked:border-[#2460E5] data-checked:bg-[#2460E5] data-checked:text-white"
            />
            <span className="text-sm font-medium text-foreground">
              I agree to the{' '}
              <a
                href={termsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#2460E5] underline underline-offset-2"
                onClick={(event) => event.stopPropagation()}
              >
                Terms and Conditions
              </a>
            </span>
          </Label>

          <Button
            className="h-10 w-full bg-[#2460E5] text-sm font-medium hover:bg-[#1d4ed8]"
            loading={accept.isPending}
            disabled={!agreed || logout.isPending}
            onClick={() => accept.mutate(document.documentId)}
          >
            Agree and continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
