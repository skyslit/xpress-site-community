import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { siteDesignPath, siteProductsPath } from '@/app/router/paths'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { SetupTask } from '../../lib/store-dashboard.types'

type SetupOnboardingPanelProps = {
  tasks: SetupTask[]
  siteSlug: string
  onShare: () => void
  onMarkWebsiteCustomised: () => void
}

export const SetupOnboardingPanel = ({
  tasks,
  siteSlug,
  onShare,
  onMarkWebsiteCustomised,
}: SetupOnboardingPanelProps) => {
  const navigate = useNavigate()
  const currentTaskIndex = tasks.findIndex((task) => !task.completed)
  const completedCount = tasks.filter((t) => t.completed).length

  const handleTaskClick = (task: SetupTask) => {
    switch (task.action) {
      case 'upload-logo':
        navigate(siteDesignPath(siteSlug, 'basic-info'))
        return
      case 'add-product':
        navigate(siteProductsPath(siteSlug, 'new'))
        return
      case 'edit-website':
        onMarkWebsiteCustomised()
        navigate(siteDesignPath(siteSlug))
        return
      case 'share':
        onShare()
        return
    }
  }

  return (
    <section className="dashboard-panel space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-sm font-medium text-foreground">Get started</h2>
          <p className="text-xs text-muted-foreground">Complete these steps for your store</p>
        </div>
        <Badge variant="secondary" className="tabular-nums text-muted-foreground">
          {completedCount}/{tasks.length}
        </Badge>
      </div>

      <div className="flex flex-col gap-2">
        {tasks.map((task, index) => {
          const isCurrent = index === currentTaskIndex
          const isCompleted = task.completed

          const rowClassName = cn(
            'h-auto w-full justify-between gap-3 rounded-lg border px-3 py-2.5 font-normal whitespace-normal sm:px-4 sm:py-3',
            isCompleted && 'border-border/60 bg-muted/30 opacity-70 dark:bg-foreground/[0.02]',
            isCurrent &&
              !isCompleted &&
              'border-accent/30 bg-[var(--dashboard-step-highlight)] dark:border-accent/40',
            !isCompleted && !isCurrent && 'border-border bg-background/50 dark:bg-foreground/[0.02]',
            !isCompleted && 'hover:bg-muted/40 dark:hover:bg-foreground/[0.04]',
          )

          const content = (
            <>
              <p
                className={cn(
                  'flex-1 text-left text-sm',
                  isCompleted && 'text-muted-foreground line-through',
                  isCurrent && !isCompleted && 'font-medium text-foreground',
                )}
              >
                <span className="text-muted-foreground">Step {task.stepNumber}:</span> {task.title}
              </p>
              {isCompleted ? (
                <CheckIcon className="size-4 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
            </>
          )

          if (isCompleted) {
            return (
              <div key={task.id} className={cn(rowClassName, 'flex items-center')}>
                {content}
              </div>
            )
          }

          return (
            <Button
              key={task.id}
              type="button"
              variant="ghost"
              onClick={() => handleTaskClick(task)}
              className={rowClassName}
            >
              {content}
            </Button>
          )
        })}
      </div>
    </section>
  )
}
