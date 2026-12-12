import { TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

type ErrorStateProps = {
  title?: string
  description?: string
  onRetry?: () => void
  retryLabel?: string
}

export const ErrorState = ({
  title = 'Something went wrong',
  description = 'Please try again in a moment.',
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps) => (
  <div role="alert" className="flex flex-col items-center gap-4 px-6 py-12 text-center">
    <TriangleAlertIcon className="size-8 text-muted-foreground" aria-hidden="true" />
    <div className="space-y-1">
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    {onRetry && (
      <Button variant="outline" onClick={onRetry}>
        {retryLabel}
      </Button>
    )}
  </div>
)
