import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { ErrorState } from '@/components/common/ErrorState'
import { isChunkLoadError, reloadOnceForStaleChunk } from '@/lib/chunk-reload'

const RouteErrorPage = () => {
  const error = useRouteError()

  useEffect(() => {
    if (isChunkLoadError(error)) reloadOnceForStaleChunk()
  }, [error])

  return (
    <div className="flex min-h-svh items-center justify-center">
      <ErrorState
        description="This page failed to load. Reloading usually clears it."
        onRetry={() => window.location.reload()}
        retryLabel="Reload"
      />
    </div>
  )
}

export const routeErrorElement = <RouteErrorPage />
