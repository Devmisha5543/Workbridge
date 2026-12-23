import { useEffect, useState } from 'react'
import { apiRequest, clearToken, getToken, setToken } from './api.js'
import { AuthForm } from './components/AuthForm.jsx'
import { BrandMark } from './components/BrandMark.jsx'
import { ProjectsView } from './components/ProjectsView.jsx'
import { formatShortDate, getProjectStatusTone } from './format.js'

function formatRoleLabel(role) {
  if (role === 'client') return 'Client'
  if (role === 'freelancer') return 'Freelancer'
  return role
}

export default function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(() => Boolean(getToken()))
  const [sessionError, setSessionError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [selectedProject, setSelectedProject] = useState(null)

  useEffect(() => {
    const token = getToken()
    if (!token) return

    let cancelled = false

    apiRequest('/api/me')
      .then((data) => {
        if (cancelled) return
        if (data?.user) {
          setUser(data.user)
          setSessionError('')
        } else {
          clearToken()
          setUser(null)
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401 || err?.status === 404) {
          clearToken()
          setUser(null)
          setSessionError('')
        } else {
          setSessionError(
            err?.status
              ? err.message
              : 'Unable to reach the Workbridge server. Confirm the backend is running and retry.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingSession(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [retryCount])

  function handleRetrySession() {
    if (!getToken()) {
      setUser(null)
      setSessionError('')
      setCheckingSession(false)
      return
    }
    setCheckingSession(true)
    setSessionError('')
    setRetryCount((count) => count + 1)
  }

  function handleAuthSuccess({ token, user: nextUser }) {
    setToken(token)
    setSessionError('')
    setSelectedProject(null)
    setUser(nextUser)
    setCheckingSession(false)
  }

  function handleLogout() {
    clearToken()
    setSessionError('')
    setSelectedProject(null)
    setUser(null)
    setCheckingSession(false)
  }

  let content

  if (checkingSession) {
    content = (
      <main id="main-content" className="state-shell">
        <div className="state-card" role="status" aria-live="polite">
          <div className="state-brand">
            <BrandMark size={24} />
            <span className="brand-wordmark" translate="no">
              Workbridge
            </span>
          </div>
          <div className="loading-row">
            <span className="spinner spinner-dark" aria-hidden="true" />
            <p className="state-copy">Checking session…</p>
          </div>
        </div>
      </main>
    )
  } else if (sessionError) {
    content = (
      <main id="main-content" className="state-shell">
        <div className="state-card" role="alert">
          <div className="state-brand">
            <BrandMark size={24} />
            <span className="brand-wordmark" translate="no">
              Workbridge
            </span>
          </div>
          <h1 className="state-title">Could not restore session</h1>
          <p className="state-copy">{sessionError}</p>
          <p className="state-hint">
            Your saved session token is still intact. Retry once the server is
            reachable, or sign out to switch accounts.
          </p>
          <div className="state-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={handleRetrySession}
            >
              Retry
            </button>
            <button
              type="button"
              className="btn-utility"
              onClick={handleLogout}
            >
              Sign out
            </button>
          </div>
        </div>
      </main>
    )
  } else if (!user) {
    content = <AuthForm onAuthSuccess={handleAuthSuccess} />
  } else {
    const isClient = user.role === 'client'

    content = (
      <div className="app-shell">
        <header className="app-header">
          <div className="app-header-inner">
            <button
              type="button"
              className="header-brand-btn"
              onClick={() => setSelectedProject(null)}
              aria-label="Workbridge — back to projects"
            >
              <BrandMark size={22} />
              <span className="brand-wordmark" translate="no">
                Workbridge
              </span>
            </button>

            <div className="header-account">
              <div className="header-user-meta">
                <span className="header-user-name">{user.name}</span>
                <span className="role-badge">{formatRoleLabel(user.role)}</span>
              </div>
              <button
                type="button"
                className="btn-utility"
                onClick={handleLogout}
              >
                Log out
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="workspace-main">
          {selectedProject ? (
            <div className="detail-shell">
              <button
                type="button"
                className="detail-back-btn"
                onClick={() => setSelectedProject(null)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M10 3.5L5.5 8L10 12.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Back to projects</span>
              </button>

              <header className="detail-header">
                <div className="detail-title-row">
                  <h1 className="workspace-heading">{selectedProject.title}</h1>
                  <span
                    className={`status-pill status-${getProjectStatusTone(
                      selectedProject.status
                    )}`}
                  >
                    <span className="status-dot" aria-hidden="true" />
                    <span>{selectedProject.status}</span>
                  </span>
                </div>

                <dl className="detail-meta">
                  <div className="detail-meta-item">
                    <dt>{isClient ? 'Freelancer' : 'Client'}</dt>
                    <dd>
                      {isClient
                        ? selectedProject.freelancer_name
                        : selectedProject.client_name}
                    </dd>
                  </div>
                  <div className="detail-meta-item">
                    <dt>Created</dt>
                    <dd className="tabular-nums">
                      {formatShortDate(selectedProject.created_at)}
                    </dd>
                  </div>
                </dl>

                {selectedProject.description ? (
                  <p className="detail-description">
                    {selectedProject.description}
                  </p>
                ) : null}
              </header>

              <section className="workspace-placeholder" aria-label="Project workspace status">
                <p className="workspace-copy">
                  Milestones, simulated escrow, deliverables, and time entries
                  load here next.
                </p>
              </section>
            </div>
          ) : (
            <ProjectsView user={user} onSelectProject={setSelectedProject} />
          )}
        </main>
      </div>
    )
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      {content}
    </>
  )
}
