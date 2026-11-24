import { Component, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
  /** Custom fallback. Defaults to a styled error panel with a reload button. */
  fallback?: (error: Error, reset: () => void) => ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Catches uncaught React render-tree errors and prevents a full app crash.
 * Place at the root (wrapping the router) so the shell always renders.
 * Narrower boundaries can be added around individual page sections.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    // Log to console in development; in production this is where you would send to an error service.
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack)
  }

  reset = () => {
    const message = this.state.error?.message?.toLowerCase() ?? ''
    if (message.includes('dynamically imported module') || message.includes('failed to fetch')) {
      window.location.reload()
      return
    }
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    const { children, fallback } = this.props

    if (error) {
      if (fallback) return fallback(error, this.reset)

      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface-canvas px-6 py-12 text-center"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-status-danger-soft">
            <svg
              aria-hidden="true"
              className="h-7 w-7 text-status-danger"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
          </div>

          <div className="max-w-sm">
            <h1 className="text-xl font-bold text-text-primary">Something went wrong</h1>
            <p className="mt-2 text-sm text-text-secondary">
              An unexpected error occurred. You can try refreshing the page. If the problem persists, contact support.
            </p>
            {import.meta.env.DEV && (
              <pre className="mt-4 max-h-40 overflow-auto rounded-control bg-surface-muted p-3 text-left text-xs text-text-secondary">
                {error.message}
              </pre>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={this.reset}
              className="rounded-control bg-brand-primary px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => { window.location.href = '/' }}
              className="rounded-control border border-border-default bg-surface-canvas px-4 py-2 text-sm font-semibold text-text-primary hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              Go to dashboard
            </button>
          </div>
        </div>
      )
    }

    return children
  }
}
