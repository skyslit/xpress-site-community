import { ClockIcon, ExternalLinkIcon, PlayIcon } from 'lucide-react'
import {
  youtubeThumbnailUrl,
  type TutorialVideo,
} from '../../../lib/tutorial-videos'

type TutorialVideoCardProps = {
  video: TutorialVideo
}

export const TutorialVideoCard = ({ video }: TutorialVideoCardProps) => (
  <button
    type="button"
    onClick={() => window.open(video.videoUrl, '_blank', 'noopener,noreferrer')}
    className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <div className="relative aspect-video w-full overflow-hidden bg-muted">
      <img
        src={youtubeThumbnailUrl(video.videoUrl)}
        alt=""
        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        loading="lazy"
      />
      <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/35">
        <span className="flex size-11 items-center justify-center rounded-full border-2 border-white bg-action/90 text-action-foreground shadow-md transition-transform duration-200 group-hover:scale-105 sm:size-12">
          <PlayIcon className="size-5 fill-current" aria-hidden="true" />
        </span>
      </div>
      <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-1 text-[11px] font-medium text-white">
        <ClockIcon className="size-3" aria-hidden="true" />
        {video.duration}
      </span>
    </div>

    <div className="flex flex-1 items-start gap-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="line-clamp-2 text-sm font-medium text-foreground">
          {video.title}
        </p>
        <p className="text-xs text-muted-foreground">Watch on YouTube</p>
      </div>
      <ExternalLinkIcon
        className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden="true"
      />
    </div>
  </button>
)
