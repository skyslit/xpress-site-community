import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowUpRightIcon, ClapperboardIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { TutorialSectionTabs } from '../../components/settings/tutorials/TutorialSectionTabs'
import { TutorialVideoCard } from '../../components/settings/tutorials/TutorialVideoCard'
import {
  TUTORIAL_PLAYLIST_URL,
  TUTORIAL_VIDEO_SECTIONS,
  type TutorialSectionFilter,
} from '../../lib/tutorial-videos'

const TutorialVideosSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const [sectionFilter, setSectionFilter] =
    useState<TutorialSectionFilter>('all')

  usePageTitle(`Tips & Tutorials · ${site.name}`)

  const sections =
    sectionFilter === 'all'
      ? TUTORIAL_VIDEO_SECTIONS
      : TUTORIAL_VIDEO_SECTIONS.filter((section) => section.id === sectionFilter)

  return (
    <div className="page-muted">
      <div className="page-width flex min-h-full flex-1 flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Tips & Tutorials' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Tips & Tutorials
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Watch short guides to set up and grow your store.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="shrink-0 gap-1.5"
            onClick={() =>
              window.open(TUTORIAL_PLAYLIST_URL, '_blank', 'noopener,noreferrer')
            }
          >
            View all
            <ArrowUpRightIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <TutorialSectionTabs
          value={sectionFilter}
          onChange={setSectionFilter}
        />

        <div className="space-y-8 pb-8">
          {sections.map((section) => (
            <section key={section.id} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-action/10 text-action">
                  <ClapperboardIcon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-foreground">
                    {section.title}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {section.videos.length}{' '}
                    {section.videos.length === 1 ? 'video' : 'videos'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                {section.videos.map((video) => (
                  <TutorialVideoCard key={video.id} video={video} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

export default TutorialVideosSection
