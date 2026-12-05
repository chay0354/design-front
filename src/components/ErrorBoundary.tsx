import { Component, type ReactNode } from 'react'
import { reportClientError } from '../utils/tracking'

/**
 * Catches a crash inside a page so the visitor sees a short message with a way
 * to continue instead of a blank screen, and reports the error so it can be fixed.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string; where?: () => { stepKind?: string; stepIndex?: number } },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    reportClientError(error, this.props.where?.())
  }

  componentDidUpdate(previous: { resetKey?: string }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div dir="rtl" className="mx-auto max-w-md px-6 py-16 text-center" data-error-fallback>
        <p className="text-xl text-[#3C3834]">משהו לא נטען כמו שצריך</p>
        <p className="mt-2 text-[15px] leading-7 text-[#6F6A64]">התשובות שלכם נשמרו. אפשר לנסות שוב ולהמשיך מאותה נקודה.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="bg-[#7F5E40] px-7 py-2.5 text-[15px] text-white hover:bg-[#6F5236]"
          >
            נסו שוב
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="border border-[#3C3834] bg-white/60 px-5 py-2.5 text-[15px] text-[#3C3834]"
          >
            רענון העמוד
          </button>
        </div>
      </div>
    )
  }
}
