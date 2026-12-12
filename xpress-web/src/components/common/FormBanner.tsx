import { Alert, AlertDescription } from '@/components/ui/alert'

/**
 * Inline form error banner for blocking, actionable validation errors.
 */
export const FormBanner = ({
  message,
  className,
}: {
  message: string | null
  className?: string
}) => {
  if (!message) return null

  return (
    <Alert variant="destructive" aria-live="assertive" className={className}>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
