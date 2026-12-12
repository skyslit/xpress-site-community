import { Link } from 'react-router-dom'
import { ShieldXIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PATHS } from '../paths'

export const ForbiddenPage = () => {
  usePageTitle('Access denied')

  return (
    <div className="flex min-h-svh items-center justify-center px-6">
      <Card className="max-w-md">
        <CardContent className="flex flex-col items-center py-12 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10">
            <ShieldXIcon className="size-6 text-destructive" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-muted-foreground">403</p>
          <h1 className="mt-2 text-2xl font-semibold text-foreground">You don&apos;t have access</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Your account doesn&apos;t have permission to view this page. If you think that&apos;s wrong,
            ask a site owner to grant you access.
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link to={PATHS.root}>Back home</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default ForbiddenPage
