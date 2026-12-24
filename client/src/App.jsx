import { useEffect, useRef, useState } from 'react'
import { apiRequest, clearToken, getToken, setToken } from './api.js'
import { AuthForm } from './components/AuthForm.jsx'
import { BrandMark } from './components/BrandMark.jsx'
import {
  IconClock,
  IconFlag,
  IconFolder,
  IconGrid,
  IconList,
  IconLogOut,
  IconMenu,
  IconMoon,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconShield,
  IconSun,
  IconX,
} from './components/Icons.jsx'
import { MilestonesFeedView } from './components/MilestonesFeedView.jsx'
import { OverviewRail } from './components/OverviewRail.jsx'
import { ProjectDetailView } from './components/ProjectDetailView.jsx'
import { ProjectsView } from './components/ProjectsView.jsx'
import { SettingsView } from './components/SettingsView.jsx'
import { TimeLogsView } from './components/TimeLogsView.jsx'
import { UserAvatar } from './components/UserAvatar.jsx'
import { useWorkspaceData } from './hooks/useWorkspaceData.js'
import { applyTheme, getInitialTheme, persistTheme } from './theme.js'

function formatRoleLabel(role) {
  if (role === 'client') return 'Client'
  if (role === 'freelancer') return 'Freelancer'
  return role
}

function AuthenticatedWorkspace({
  user,
  theme,
  avatarVersion,
  onChangeTheme,
  onToggleTheme,
  onUserUpdated,
  onAvatarUpdated,
  onAccountDeleted,
  onLogout,
}) {
  const isClient = user.role === 'client'
  const toolbarNewProjectRef = useRef(null)
  const mobileMenuBtnRef = useRef(null)
  const sidebarCloseBtnRef = useRef(null)

  const [activeNav, setActiveNav] = useState('projects')
  const [selectedProject, setSelectedProject] = useState(null)
  const [viewMode, setViewMode] = useState('grid')
  const [searchQuery, setSearchQuery] = useState('')
  const [showCreateProject, setShowCreateProject] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const workspace = useWorkspaceData(user)

  useEffect(() => {
    if (!mobileMenuOpen) return
    sidebarCloseBtnRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMobileMenuOpen(false)
        requestAnimationFrame(() => {
          mobileMenuBtnRef.current?.focus()
        })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  function closeMobileMenu() {
    setMobileMenuOpen(false)
    requestAnimationFrame(() => {
      mobileMenuBtnRef.current?.focus()
    })
  }

  function handleNavigate(nextNav) {
    setActiveNav(nextNav)
    setSelectedProject(null)
    setMobileMenuOpen(false)
    if (nextNav !== 'projects') {
      setShowCreateProject(false)
    }
  }

  function handleSelectProject(project) {
    if (!project) return
    setSelectedProject(project)
    setShowCreateProject(false)
    setMobileMenuOpen(false)
  }

  function handleSelectProjectId(projectId) {
    const found = workspace.projects.find((p) => p.id === projectId)
    setSelectedProject(found || { id: projectId })
    setShowCreateProject(false)
    setMobileMenuOpen(false)
  }

  function handleOpenCreateProject() {
    setSelectedProject(null)
    setActiveNav('projects')
    setShowCreateProject(true)
    setMobileMenuOpen(false)
  }

  function handleCloseCreateProject() {
    setShowCreateProject(false)
    requestAnimationFrame(() => {
      toolbarNewProjectRef.current?.focus()
    })
  }

  function handleProjectCreated() {
    setShowCreateProject(false)
    workspace.refreshWorkspace({ silent: true })
    requestAnimationFrame(() => {
      toolbarNewProjectRef.current?.focus()
    })
  }

  function handleProjectDeleted() {
    setSelectedProject(null)
    setActiveNav('projects')
    workspace.refreshWorkspace({ silent: true })
  }

  function handleUserUpdated(nextUser) {
    onUserUpdated(nextUser)
    workspace.refreshWorkspace({ silent: true })
  }

  const showRail = !selectedProject && activeNav !== 'settings'
  const showSearch = activeNav !== 'settings'
  const searchPlaceholder =
    activeNav === 'milestones'
      ? 'Search milestones, projects…'
      : activeNav === 'time'
      ? 'Search time entries, projects…'
      : 'Search projects, people, milestones…'

  return (
    <div className="saas-shell">
      {mobileMenuOpen ? (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={closeMobileMenu}
        />
      ) : null}

      <aside
        className={`saas-sidebar${mobileMenuOpen ? ' is-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-brand-row">
          <button
            type="button"
            className="header-brand-btn"
            onClick={() => handleNavigate('projects')}
            aria-label="Workbridge — go to Projects"
          >
            <BrandMark size={22} />
            <span className="brand-wordmark" translate="no">
              Workbridge
            </span>
          </button>

          <button
            ref={sidebarCloseBtnRef}
            type="button"
            className="sidebar-close-btn"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
          >
            <IconX size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace">
          <p className="sidebar-section-label">Workspace</p>

          <button
            type="button"
            className={`sidebar-nav-item${
              activeNav === 'projects' && !selectedProject ? ' is-active' : ''
            }`}
            aria-current={
              activeNav === 'projects' && !selectedProject ? 'page' : undefined
            }
            onClick={() => handleNavigate('projects')}
          >
            <IconFolder size={16} />
            <span className="sidebar-nav-text">Projects</span>
            {!workspace.loading && workspace.projects.length > 0 ? (
              <span className="sidebar-count tabular-nums">
                {workspace.projects.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item${
              activeNav === 'milestones' && !selectedProject ? ' is-active' : ''
            }`}
            aria-current={
              activeNav === 'milestones' && !selectedProject ? 'page' : undefined
            }
            onClick={() => handleNavigate('milestones')}
          >
            <IconFlag size={16} />
            <span className="sidebar-nav-text">Milestones</span>
            {!workspace.loading && workspace.needsActionCount > 0 ? (
              <span
                className="sidebar-count tabular-nums"
                title={`${workspace.needsActionCount} awaiting your action`}
              >
                {workspace.needsActionCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item${
              activeNav === 'time' && !selectedProject ? ' is-active' : ''
            }`}
            aria-current={
              activeNav === 'time' && !selectedProject ? 'page' : undefined
            }
            onClick={() => handleNavigate('time')}
          >
            <IconClock size={16} />
            <span className="sidebar-nav-text">Time logs</span>
            {!workspace.loading && workspace.allTimeEntries.length > 0 ? (
              <span className="sidebar-count tabular-nums">
                {workspace.allTimeEntries.length}
              </span>
            ) : null}
          </button>

          <p className="sidebar-section-label sidebar-section-spaced">Account</p>

          <button
            type="button"
            className={`sidebar-nav-item${
              activeNav === 'settings' && !selectedProject ? ' is-active' : ''
            }`}
            aria-current={
              activeNav === 'settings' && !selectedProject ? 'page' : undefined
            }
            onClick={() => handleNavigate('settings')}
          >
            <IconSettings size={16} />
            <span className="sidebar-nav-text">Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <p className="sidebar-sim-note">
            <IconShield size={13} />
            <span>Simulated escrow ledger</span>
          </p>

          <div className="sidebar-profile">
            <UserAvatar
              userId={user.id}
              name={user.name}
              hasAvatar={user.has_avatar}
              avatarUrl={user.avatar_url}
              version={avatarVersion}
              size="sm"
            />
            <div className="sidebar-profile-meta">
              <span className="sidebar-profile-name">{user.name}</span>
              <span className="sidebar-profile-role">
                {formatRoleLabel(user.role)}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={onLogout}
          >
            <IconLogOut size={15} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="saas-body">
        <header className="saas-topbar">
          <div className="topbar-left">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              className="topbar-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <IconMenu size={19} />
            </button>

            {showSearch ? (
              <div className="topbar-search-wrap">
                <IconSearch size={15} className="topbar-search-icon" />
                <label htmlFor="workspace-search" className="sr-only">
                  Search workspace
                </label>
                <input
                  id="workspace-search"
                  type="search"
                  autoComplete="off"
                  placeholder={searchPlaceholder}
                  className="topbar-search-input"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    if (selectedProject) {
                      setSelectedProject(null)
                    }
                  }}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="topbar-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                  >
                    <IconX size={14} />
                  </button>
                ) : null}
              </div>
            ) : (
              <span className="topbar-section-title">Settings</span>
            )}
          </div>

          <div className="topbar-right">
            {activeNav === 'projects' && !selectedProject ? (
              <div
                className="view-toggle"
                role="group"
                aria-label="Projects layout"
              >
                <button
                  type="button"
                  className={`view-toggle-btn${
                    viewMode === 'grid' ? ' is-active' : ''
                  }`}
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <IconGrid size={15} />
                </button>
                <button
                  type="button"
                  className={`view-toggle-btn${
                    viewMode === 'list' ? ' is-active' : ''
                  }`}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  title="List view"
                >
                  <IconList size={15} />
                </button>
              </div>
            ) : null}

            <button
              type="button"
              className="btn-icon-utility"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
            </button>

            {activeNav !== 'settings' ? (
              <button
                type="button"
                className="btn-icon-utility"
                onClick={() => workspace.refreshWorkspace({ silent: true })}
                disabled={workspace.loading || workspace.refreshing}
                aria-label="Refresh workspace data"
                title="Refresh workspace"
              >
                <IconRefresh
                  size={15}
                  className={workspace.refreshing ? 'spin-icon' : ''}
                />
              </button>
            ) : null}

            {isClient ? (
              <button
                ref={toolbarNewProjectRef}
                type="button"
                className="btn-primary btn-compact topbar-new-btn"
                onClick={handleOpenCreateProject}
                aria-label="New project"
              >
                <IconPlus size={15} />
                <span className="topbar-new-label">New project</span>
              </button>
            ) : null}
          </div>
        </header>

        <div className={`saas-content-grid${showRail ? ' has-rail' : ''}`}>
          <main id="main-content" className="saas-main">
            {selectedProject ? (
              <ProjectDetailView
                key={selectedProject.id}
                projectId={selectedProject.id}
                initialProject={selectedProject}
                user={user}
                onBack={() => setSelectedProject(null)}
                onProjectUpdated={workspace.refreshProject}
                onProjectDeleted={handleProjectDeleted}
              />
            ) : activeNav === 'settings' ? (
              <SettingsView
                user={user}
                theme={theme}
                avatarVersion={avatarVersion}
                onChangeTheme={onChangeTheme}
                onUserUpdated={handleUserUpdated}
                onAvatarUpdated={onAvatarUpdated}
                onAccountDeleted={onAccountDeleted}
              />
            ) : activeNav === 'milestones' ? (
              <MilestonesFeedView
                user={user}
                milestones={workspace.allMilestones}
                loading={workspace.loading}
                error={workspace.error}
                partialErrorCount={workspace.partialErrorCount}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                onSelectProjectId={handleSelectProjectId}
                onRetry={() => workspace.refreshWorkspace()}
              />
            ) : activeNav === 'time' ? (
              <TimeLogsView
                user={user}
                timeEntries={workspace.allTimeEntries}
                loading={workspace.loading}
                error={workspace.error}
                partialErrorCount={workspace.partialErrorCount}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                onSelectProjectId={handleSelectProjectId}
                onTimeEntryChanged={(projectId) =>
                  workspace.refreshProject(projectId)
                }
                onRetry={() => workspace.refreshWorkspace()}
              />
            ) : (
              <ProjectsView
                user={user}
                projects={workspace.projects}
                detailsById={workspace.detailsById}
                detailErrorsById={workspace.detailErrorsById}
                loading={workspace.loading}
                error={workspace.error}
                partialErrorCount={workspace.partialErrorCount}
                viewMode={viewMode}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                showCreateForm={showCreateProject}
                onOpenCreate={handleOpenCreateProject}
                onCloseCreate={handleCloseCreateProject}
                onProjectCreated={handleProjectCreated}
                onSelectProject={handleSelectProject}
                onRetry={() => workspace.refreshWorkspace()}
              />
            )}
          </main>

          {showRail ? (
            <OverviewRail
              loading={workspace.loading}
              heldInEscrow={workspace.heldInEscrow}
              releasedTotal={workspace.releasedTotal}
              unfundedTotal={workspace.unfundedTotal}
              totalHours={workspace.totalHours}
              allTimeEntries={workspace.allTimeEntries}
              allMilestones={workspace.allMilestones}
              keyMilestones={workspace.keyMilestones}
              statusCounts={workspace.statusCounts}
              approvalPercent={workspace.approvalPercent}
              onSelectProjectId={handleSelectProjectId}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = useState(() => getInitialTheme())
  const [user, setUser] = useState(null)
  const [avatarVersion, setAvatarVersion] = useState(0)
  const [checkingSession, setCheckingSession] = useState(() => Boolean(getToken()))
  const [sessionError, setSessionError] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  function handleChangeTheme(nextTheme) {
    const normalized = nextTheme === 'dark' ? 'dark' : 'light'
    setTheme(normalized)
    applyTheme(normalized)
    persistTheme(normalized)
  }

  function handleToggleTheme() {
    handleChangeTheme(theme === 'dark' ? 'light' : 'dark')
  }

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
    setAvatarVersion(0)
    setUser(nextUser)
    setCheckingSession(false)
  }

  function handleLogout() {
    clearToken()
    setSessionError('')
    setAvatarVersion(0)
    setUser(null)
    setCheckingSession(false)
  }

  function handleUserUpdated(nextUser) {
    setUser(nextUser)
  }

  function handleAvatarUpdated(nextUser) {
    setUser(nextUser)
    setAvatarVersion((v) => v + 1)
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
    content = (
      <AuthForm
        onAuthSuccess={handleAuthSuccess}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    )
  } else {
    content = (
      <AuthenticatedWorkspace
        key={user.id}
        user={user}
        theme={theme}
        avatarVersion={avatarVersion}
        onChangeTheme={handleChangeTheme}
        onToggleTheme={handleToggleTheme}
        onUserUpdated={handleUserUpdated}
        onAvatarUpdated={handleAvatarUpdated}
        onAccountDeleted={handleLogout}
        onLogout={handleLogout}
      />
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
