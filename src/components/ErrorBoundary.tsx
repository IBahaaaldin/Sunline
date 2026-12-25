import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'

interface Props {
  name: string
  children: ReactNode
}

/** Keeps a failure inside one module, so the rest of the dashboard carries on. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.warn(`${this.props.name} failed`, error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="panel flex min-h-48 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-slate-200">{this.props.name} stopped working. Other modules are not affected.</p>
        <button type="button" className={buttonStyle} onClick={() => this.setState({ failed: false })}>
          <RotateCcw size={16} aria-hidden /> Reload this module
        </button>
      </div>
    )
  }
}

const buttonStyle =
  'inline-flex h-11 items-center gap-2 rounded-lg bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700'
