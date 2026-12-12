import { useEffect, useState, type ReactNode } from 'react'
import { AppStoreBadges } from '@/components/common/AppStoreBadges'
import { Logo } from '@/components/common/Logo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { getBaseDomain } from '@/lib/get-base-domain'
import { AuthMarketingPanel } from './AuthMarketingPanel'

const LG_UP = '(min-width: 1024px)'

function useLgUp() {
  const [matches, setMatches] = useState(() => window.matchMedia(LG_UP).matches)

  useEffect(() => {
    const media = window.matchMedia(LG_UP)
    const onChange = () => setMatches(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return matches
}

export const AuthLayout = ({ children }: { children: ReactNode }) => {
  const legalBaseUrl = `https://${getBaseDomain()}`
  const isLgUp = useLgUp()

  return (
    <div className="flex min-h-svh flex-col bg-card lg:bg-muted">
      <header className="shrink-0 px-5 pt-5 sm:px-6 lg:px-10 lg:pt-6 xl:px-12">
        <Logo className="h-7 w-auto" />
      </header>

      <div className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col px-5 pb-6 pt-8 sm:px-6 sm:pb-8 sm:pt-10 lg:px-8 lg:pb-[120px] lg:pt-[50px]">
        <div className="grid flex-1 grid-cols-1 items-stretch lg:min-h-[640px] lg:grid-cols-[minmax(0,656fr)_minmax(0,572fr)] lg:gap-5 xl:gap-10">
          {isLgUp ? <AuthMarketingPanel /> : null}

          <Card className="mx-auto flex h-full min-h-0 w-full max-w-[400px] flex-1 flex-col gap-0 rounded-none border-0 bg-transparent py-0 shadow-none ring-0 lg:mx-0 lg:max-w-none lg:rounded-[38px] lg:border lg:border-border lg:bg-card lg:pt-[36px] lg:has-[>img:first-child]:pt-[36px] [&>img]:rounded-none">
            {isLgUp ? (
              <img
                src="/auth/auth-wave-mark.svg"
                alt=""
                width={572}
                height={61}
                className="h-auto w-full shrink-0"
                aria-hidden="true"
              />
            ) : null}

            <CardContent className="flex min-w-0 flex-1 flex-col justify-center px-0 pt-2 pb-10 sm:pt-4 sm:pb-12 lg:justify-start lg:px-12 lg:pt-3 lg:pb-10">
              <div className="mx-auto flex w-full max-w-[360px] flex-col lg:max-w-none">
                {children}
              </div>
            </CardContent>

            <CardFooter className="mx-auto mt-auto w-full max-w-[360px] flex-col items-stretch gap-5 rounded-none border-0 bg-transparent px-0 pt-0 pb-2 sm:gap-4 sm:pb-0 lg:max-w-none lg:px-12 lg:pb-[36px]">
              <div className="space-y-3 text-center sm:space-y-2.5">
                <p className="font-inter text-[13px] font-medium text-foreground">
                  Manage your store on the go! Get the app:
                </p>
                <AppStoreBadges />
              </div>

              <p className="text-center font-plex text-xs font-normal leading-relaxed text-muted-foreground">
                By continuing, you agree to Xpress.Site's
                <br />
                <Button
                  asChild
                  variant="link"
                  className="h-auto p-0 font-plex text-xs font-normal text-foreground"
                >
                  <a
                    href={`${legalBaseUrl}/terms-conditions`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Terms
                  </a>
                </Button>
                {' & '}
                <Button
                  asChild
                  variant="link"
                  className="h-auto p-0 font-plex text-xs font-normal text-foreground"
                >
                  <a
                    href={`${legalBaseUrl}/privacy`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Privacy Policy
                  </a>
                </Button>
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  )
}
