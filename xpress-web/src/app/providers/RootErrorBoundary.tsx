import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { scrubTokens } from '@/lib/http/errors'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class RootErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Scrubbed because a thrown request error can carry a bearer token in its
    // message, and console output ends up in screen recordings and bug reports.
    console.error(scrubTokens(error.message), scrubTokens(info.componentStack ?? ''))
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-svh items-center justify-center">
          <ErrorState
            description="The page failed to load. Reloading usually clears it."
            onRetry={() => window.location.reload()}
            retryLabel="Reload"
          />
        </div>
      )
    }

    return this.props.children
  }
}
