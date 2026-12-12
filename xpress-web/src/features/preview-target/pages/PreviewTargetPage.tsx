import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Logo } from '@/components/common/Logo'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

const appDeepLink = (key: string) => `xpress://preview-target/${key}`

export const PreviewTargetPage = () => {
  const { key = '' } = useParams()
  const normalizedKey = key.trim().toUpperCase()
  const href = normalizedKey ? appDeepLink(normalizedKey) : ''

  usePageTitle('Open in Xpress')

  useEffect(() => {
    if (!href) {
      return
    }

    window.location.href = href
  }, [href])

  return (
    <div className="flex h-svh max-h-svh w-full overflow-hidden items-center justify-center bg-background px-6">
      <div className="flex w-full max-w-md flex-col items-center">
        <Logo className="mb-8 h-9 w-auto" />
        <Card className="w-full shadow-md">
          <CardContent className="flex flex-col items-center py-10 text-center">
            <p className="text-sm font-medium text-muted-foreground">Open in Xpress Site</p>
            <p className="mt-4 font-mono text-4xl font-semibold tracking-[0.28em] text-foreground">
              {normalizedKey || '------'}
            </p>
            {normalizedKey ? (
              <>
                <p className="mt-4 max-w-sm text-sm text-muted-foreground">
                  If the app doesn&apos;t open automatically, tap the button below.
                </p>
                <Button className="mt-6 w-full" size="lg" asChild>
                  <a href={href}>Open in Xpress Site</a>
                </Button>
              </>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">This live key is missing or invalid.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default PreviewTargetPage
