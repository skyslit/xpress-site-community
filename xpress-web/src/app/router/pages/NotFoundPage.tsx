import { Link } from 'react-router-dom'
import { FileQuestionIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PATHS } from '../paths'

export const NotFoundPage = () => {
  usePageTitle('Page not found')

  return (
    <div className="flex min-h-svh items-center justify-center px-6">
      <Card className="max-w-md">
        <CardContent className="flex flex-col items-center py-12 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
            <FileQuestionIcon className="size-6 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-muted-foreground">404</p>
          <h1 className="mt-2 text-2xl font-semibold text-foreground">Page not found</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            The page you&apos;re looking for doesn&apos;t exist or may have moved.
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link to={PATHS.root}>Go home</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default NotFoundPage
