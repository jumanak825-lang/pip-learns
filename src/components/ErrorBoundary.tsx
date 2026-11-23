// Root error boundary: a render crash shows a friendly screen and is sent to Crashlytics.
// (Crashlytics only auto-captures uncaught errors; React catches render errors itself.)
import { Component, type ReactNode } from 'react'
import { reportError } from '@/firebase'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    reportError(error, { where: 'react', stack: (info.componentStack ?? '').slice(0, 900) })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6 text-center text-ink">
        <div>
          <p className="font-display text-3xl">Pip tripped over something.</p>
          <p className="mt-2 text-ink-2">Your lesson draft is saved on this device.</p>
          <button
            onClick={() => location.reload()}
            className="mt-6 rounded-full bg-accent px-5 py-2.5 text-accent-ink shadow-[0_2px_0_0_var(--accent-deep)]"
          >
            Reload Pip
          </button>
        </div>
      </div>
    )
  }
}
