import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** `page` keeps the navigation usable; `app` is the last-resort full-screen fallback. */
  scope?: 'page' | 'app'
}
interface State {
  error: Error | null
}

/**
 * A fault on one screen must never take the till down mid-service: the rest of the app stays
 * usable and the order data (already saved) is untouched.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // the backend's error reporting hooks in here
    console.error('[pos] screen failed', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const app = this.props.scope === 'app'
    return (
      <div role="alert" className={app ? 'flex h-full items-center justify-center bg-bg p-6' : 'p-4 sm:p-7'}>
        <div className="max-w-md">
          <h1 className="text-lg font-semibold text-ink">{app ? 'The app hit a problem' : 'This screen hit a problem'}</h1>
          <p className="mt-1.5 text-sm text-ink-2">
            Your orders and changes are saved. {app ? 'Reload to carry on.' : 'Try again, or open another screen from the menu.'}
          </p>
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs break-words text-ink-2">{error.message || String(error)}</p>
          <div className="mt-4 flex gap-2">
            {!app && (
              <button onClick={() => this.setState({ error: null })} className="h-10 rounded-lg bg-brand px-3.5 text-sm font-semibold text-on-brand hover:bg-brand-strong">
                Try again
              </button>
            )}
            <button onClick={() => location.reload()} className="h-10 rounded-lg border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-2">
              Reload
            </button>
          </div>
        </div>
      </div>
    )
  }
}
