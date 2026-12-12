import { Skeleton } from '@/components/ui/skeleton'

export const DashboardSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
    <div className="flex justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-7 w-56" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 w-20 rounded-lg" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
    </div>

    <div className="space-y-2">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-2xl" />
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-28 rounded-xl" />
    </div>

    <div className="space-y-2">
      <Skeleton className="h-4 w-28" />
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="space-y-2 border-b border-border px-3 py-3 sm:px-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-48" />
          <Skeleton className="h-5 w-40 rounded-full" />
        </div>
        <div className="space-y-2 px-3 py-3 sm:px-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-52" />
          <Skeleton className="h-5 w-44 rounded-full" />
        </div>
      </div>
    </div>
  </div>
)
