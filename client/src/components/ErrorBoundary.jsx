import { Component } from 'react'

export class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Workbridge render error:', error, errorInfo)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <main
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          background: 'var(--color-canvas-soft)',
          color: 'var(--color-ink)',
          fontFamily: 'var(--font-sans)',
        }}
      >
        <section
          style={{
            width: 'min(100%, 440px)',
            padding: '28px',
            border: '1px solid var(--color-hairline)',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--color-surface)',
          }}
        >
          <h1>Something went wrong</h1>
          <p style={{ color: 'var(--color-ink-secondary)' }}>
            Workbridge could not display this page. Reload to try again.
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </section>
      </main>
    )
  }
}
