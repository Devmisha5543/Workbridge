import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { SPRING_NAV } from './motionTokens.js'
import {
  apiRequest,
  clearToken,
  getToken,
  setToken,
  setUnauthorizedHandler,
} from './api.js'
import { ApplicationsView } from './components/ApplicationsView.jsx'
import { AuthForm } from './components/AuthForm.jsx'
import { BrandMark } from './components/BrandMark.jsx'
import { FindWorkView } from './components/FindWorkView.jsx'
import {
  IconBriefcase,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconFlag,
  IconFolder,
  IconGrid,
  IconList,
  IconLogOut,
  IconMenu,
  IconMoon,
  IconPanelRight,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSend,
  IconSettings,
  IconSun,
  IconX,
} from './components/Icons.jsx'
import { JobsView } from './components/JobsView.jsx'
import { LandingPage } from './components/LandingPage.jsx'
import { MilestonesFeedView } from './components/MilestonesFeedView.jsx'
import { NotificationsMenu } from './components/NotificationsMenu.jsx'
import { OverviewRail } from './components/OverviewRail.jsx'
import { ProjectDetailView } from './components/ProjectDetailView.jsx'
import { ProjectsView } from './components/ProjectsView.jsx'
import { SettingsView } from './components/SettingsView.jsx'
import { TimeLogsView } from './components/TimeLogsView.jsx'
import { UserAvatar } from './components/UserAvatar.jsx'
import { useWorkspaceData } from './hooks/useWorkspaceData.js'
import { applyTheme, getInitialTheme, persistTheme } from './theme.js'

const SIDEBAR_COLLAPSED_KEY = 'workbridge_sidebar_collapsed'
const OVERVIEW_COLLAPSED_KEY = 'workbridge_overview_collapsed'

function readStoredBool(key) {
  try {
    return window.localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function writeStoredBool(key, value) {
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false')
  } catch {
    // Ignore storage access errors
  }
}

const LANDING_SECTIONS = new Set(['how-it-works', 'roles', 'about'])

function parseLocationHash(hash) {
  const raw = String(hash || '').replace(/^#/, '')
  if (!raw || raw === '/') {
    return { route: 'landing', mode: 'login', role: null, section: null }
  }
  if (LANDING_SECTIONS.has(raw)) {
    return { route: 'landing', mode: 'login', role: null, section: raw }
  }
  const [pathPart, queryPart = ''] = raw.split('?')
  if (pathPart === '/login') {
    return { route: 'auth', mode: 'login', role: null, section: null }
  }
  if (pathPart === '/register') {
    const params = new URLSearchParams(queryPart)
    const roleParam = params.get('role')
    const validRole =
      roleParam === 'client' || roleParam === 'freelancer' ? roleParam : null
    return { route: 'auth', mode: 'register', role: validRole, section: null }
  }
  return { route: 'landing', mode: 'login', role: null, section: null }
}

function buildAuthHash(mode, role = null) {
  if (mode === 'register') {
    return role === 'client' || role === 'freelancer'
      ? `#/register?role=${role}`
      : '#/register'
  }
  return '#/login'
}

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
  const sidebarSeamToggleRef = useRef(null)
  const toolbarOverviewBtnRef = useRef(null)
  const mobileMenuBtnRef = useRef(null)
  const sidebarCloseBtnRef = useRef(null)

  const [activeNav, setActiveNav] = useState('projects')
  const [selectedProject, setSelectedProject] = useState(null)
  const [hiredNotice, setHiredNotice] = useState('')
  const [pendingJobId, setPendingJobId] = useState(null)
  const [notifRefreshTick, setNotifRefreshTick] = useState(0)
  const [viewMode, setViewMode] = useState('grid')
  const [searchQuery, setSearchQuery] = useState('')
  const [showCreateProject, setShowCreateProject] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    readStoredBool(SIDEBAR_COLLAPSED_KEY)
  )
  const [overviewCollapsed, setOverviewCollapsed] = useState(() =>
    readStoredBool(OVERVIEW_COLLAPSED_KEY)
  )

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

  function handleToggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev
      writeStoredBool(SIDEBAR_COLLAPSED_KEY, next)
      requestAnimationFrame(() => {
        sidebarSeamToggleRef.current?.focus()
      })
      return next
    })
  }

  function handleToggleOverview(options = {}) {
    const returnFocusToToolbar = Boolean(options.returnFocusToToolbar)
    setOverviewCollapsed((prev) => {
      const next = !prev
      writeStoredBool(OVERVIEW_COLLAPSED_KEY, next)
      if (next && returnFocusToToolbar) {
        requestAnimationFrame(() => {
          toolbarOverviewBtnRef.current?.focus()
        })
      }
      return next
    })
  }

  function handleNavigate(nextNav) {
    setActiveNav(nextNav)
    setSelectedProject(null)
    setHiredNotice('')
    setPendingJobId(null)
    setMobileMenuOpen(false)
    if (nextNav !== 'projects') {
      setShowCreateProject(false)
    }
  }

  function handleBumpNotifications() {
    setNotifRefreshTick((v) => v + 1)
  }

  function handleNavigateNotification(notification) {
    if (!notification) return
    setMobileMenuOpen(false)
    setShowCreateProject(false)

    if (notification.type === 'job_posted' && !isClient) {
      setSelectedProject(null)
      setHiredNotice('')
      setActiveNav('find-work')
      setPendingJobId(notification.link_id || null)
      return
    }

    if (notification.type === 'proposal_received' && isClient) {
      setSelectedProject(null)
      setHiredNotice('')
      setActiveNav('jobs')
      setPendingJobId(notification.link_id || null)
      return
    }

    if (
      (notification.type === 'hired' ||
        notification.type === 'milestone_submitted') &&
      notification.link_id
    ) {
      setPendingJobId(null)
      setHiredNotice('')
      setActiveNav('projects')
      const found = workspace.projects.find((p) => p.id === notification.link_id)
      setSelectedProject(found || { id: notification.link_id })
    }
  }

  function handleSelectProject(project) {
    if (!project) return
    setSelectedProject(project)
    setHiredNotice('')
    setShowCreateProject(false)
    setMobileMenuOpen(false)
  }

  function handleSelectProjectId(projectId) {
    const found = workspace.projects.find((p) => p.id === projectId)
    setSelectedProject(found || { id: projectId })
    setHiredNotice('')
    setShowCreateProject(false)
    setMobileMenuOpen(false)
  }

  function handleHired({ project, freelancerName, milestone }) {
    workspace.refreshWorkspace({ silent: true })
    handleBumpNotifications()
    setSearchQuery('')
    setPendingJobId(null)
    setActiveNav('projects')
    setShowCreateProject(false)
    setMobileMenuOpen(false)
    if (project?.id) {
      setHiredNotice(
        milestone
          ? `Hired ${freelancerName}. Project and initial pending milestone created (simulated escrow unfunded).`
          : `Hired ${freelancerName}. Project created and ready for milestones.`
      )
      setSelectedProject(project)
    }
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
    setHiredNotice('')
    setActiveNav('projects')
    workspace.refreshWorkspace({ silent: true })
  }

  function handleUserUpdated(nextUser) {
    onUserUpdated(nextUser)
    workspace.refreshWorkspace({ silent: true })
  }

  const mainNavItems = isClient
    ? [
        { id: 'projects', label: 'Projects', Icon: IconFolder },
        { id: 'jobs', label: 'Jobs', Icon: IconBriefcase },
        { id: 'milestones', label: 'Milestones', Icon: IconFlag },
        { id: 'time', label: 'Time Logs', Icon: IconClock },
      ]
    : [
        { id: 'projects', label: 'Projects', Icon: IconFolder },
        { id: 'find-work', label: 'Find Work', Icon: IconSearch },
        { id: 'applications', label: 'Applications', Icon: IconSend },
        { id: 'milestones', label: 'Milestones', Icon: IconFlag },
        { id: 'time', label: 'Time Logs', Icon: IconClock },
      ]

  const allNavItems = [
    ...mainNavItems,
    { id: 'settings', label: 'Settings', Icon: IconSettings },
  ]

  const showRail =
    !selectedProject &&
    (activeNav === 'projects' ||
      activeNav === 'milestones' ||
      activeNav === 'time')
  const showSearch =
    activeNav !== 'settings' &&
    activeNav !== 'find-work' &&
    activeNav !== 'applications'
  const topbarSectionTitle =
    activeNav === 'settings'
      ? 'Settings'
      : activeNav === 'find-work'
      ? 'Find Work'
      : activeNav === 'applications'
      ? 'Applications'
      : ''
  const searchPlaceholder =
    activeNav === 'milestones'
      ? 'Search milestones, projects…'
      : activeNav === 'time'
      ? 'Search time entries, projects…'
      : activeNav === 'jobs'
      ? 'Search jobs, skills, categories…'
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
        id="workspace-sidebar"
        className={`saas-sidebar${mobileMenuOpen ? ' is-open' : ''}${
          sidebarCollapsed ? ' is-collapsed' : ''
        }`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-brand-row">
          <button
            type="button"
            className="header-brand-btn"
            onClick={() => handleNavigate('projects')}
            aria-label="Workbridge — go to Projects"
            title="Workbridge"
          >
            <BrandMark size={24} />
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

        <button
          ref={sidebarSeamToggleRef}
          type="button"
          className="sidebar-seam-toggle"
          onClick={handleToggleSidebar}
          aria-expanded={!sidebarCollapsed}
          aria-controls="workspace-sidebar"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <IconChevronRight size={14} />
          ) : (
            <IconChevronLeft size={14} />
          )}
        </button>

        <nav className="sidebar-nav" aria-label="Workspace">
          {(sidebarCollapsed ? mainNavItems : allNavItems).map((navItem) => {
            const isActive = activeNav === navItem.id && !selectedProject
            const NavIcon = navItem.Icon
            return (
              <button
                key={navItem.id}
                type="button"
                className={`sidebar-nav-item${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                aria-label={navItem.label}
                data-tooltip={navItem.label}
                onClick={() => handleNavigate(navItem.id)}
              >
                {isActive ? (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    className="sidebar-active-pill"
                    transition={SPRING_NAV}
                    aria-hidden="true"
                  />
                ) : null}
                <NavIcon size={17} className="sidebar-nav-icon" />
                <span className="sidebar-nav-text">{navItem.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          {sidebarCollapsed ? (
            <button
              type="button"
              className={`sidebar-nav-item${
                activeNav === 'settings' && !selectedProject ? ' is-active' : ''
              }`}
              aria-current={
                activeNav === 'settings' && !selectedProject ? 'page' : undefined
              }
              aria-label="Settings"
              data-tooltip="Settings"
              onClick={() => handleNavigate('settings')}
            >
              {activeNav === 'settings' && !selectedProject ? (
                <motion.span
                  layoutId="sidebar-active-pill"
                  className="sidebar-active-pill"
                  transition={SPRING_NAV}
                  aria-hidden="true"
                />
              ) : null}
              <IconSettings size={17} className="sidebar-nav-icon" />
              <span className="sidebar-nav-text">Settings</span>
            </button>
          ) : null}

          <button
            type="button"
            className="sidebar-profile-btn"
            onClick={() => handleNavigate('settings')}
            aria-label={`${user.name} — open Settings`}
            data-tooltip={user.name}
          >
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
          </button>

          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={onLogout}
            aria-label="Log out"
            data-tooltip="Log out"
          >
            <IconLogOut size={15} />
            <span className="sidebar-logout-label">Log out</span>
          </button>
        </div>
      </aside>

      <div className="saas-body">
        <header className="saas-topbar">
          <div className="topbar-left">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              className="topbar-menu-btn topbar-icon-btn"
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
              <span className="topbar-section-title">{topbarSectionTitle}</span>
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
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="Dark mode"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`theme-switch${theme === 'dark' ? ' is-dark' : ''}`}
              onClick={onToggleTheme}
            >
              <span className="theme-switch-icon is-sun" aria-hidden="true">
                <IconSun size={11} />
              </span>
              <span className="theme-switch-icon is-moon" aria-hidden="true">
                <IconMoon size={11} />
              </span>
              <span className="theme-switch-thumb" aria-hidden="true" />
            </button>

            <NotificationsMenu
              refreshTrigger={notifRefreshTick}
              onNavigateNotification={handleNavigateNotification}
            />

            {activeNav !== 'settings' ? (
              <button
                type="button"
                className="topbar-icon-btn"
                onClick={() => {
                  workspace.refreshWorkspace({ silent: true })
                  handleBumpNotifications()
                }}
                disabled={workspace.loading || workspace.refreshing}
                aria-label="Refresh workspace data"
                title="Refresh workspace"
              >
                <IconRefresh
                  size={16}
                  className={workspace.refreshing ? 'spin-icon' : ''}
                />
              </button>
            ) : null}

            {showRail && overviewCollapsed ? (
              <button
                ref={toolbarOverviewBtnRef}
                type="button"
                className="topbar-icon-btn topbar-overview-expand"
                onClick={() => handleToggleOverview()}
                aria-expanded={false}
                aria-controls="workspace-overview"
                aria-label="Expand overview"
                title="Expand overview"
              >
                <IconPanelRight size={16} />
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

        <div
          className={`saas-content-grid${showRail ? ' has-rail' : ''}${
            showRail && overviewCollapsed ? ' is-rail-collapsed' : ''
          }`}
        >
          <main id="main-content" className="saas-main">
            {selectedProject ? (
              <ProjectDetailView
                key={selectedProject.id}
                projectId={selectedProject.id}
                initialProject={selectedProject}
                initialNotice={hiredNotice}
                user={user}
                onBack={() => {
                  setSelectedProject(null)
                  setHiredNotice('')
                }}
                onProjectUpdated={(projectId) => {
                  workspace.refreshProject(projectId)
                  handleBumpNotifications()
                }}
                onProjectDeleted={handleProjectDeleted}
              />
            ) : activeNav === 'jobs' && isClient ? (
              <JobsView
                key={pendingJobId ? `jobs-notif-${pendingJobId}` : 'jobs-list'}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                initialJobId={pendingJobId}
                onConsumedInitialJob={() => setPendingJobId(null)}
                onHired={handleHired}
                onDataChanged={handleBumpNotifications}
              />
            ) : activeNav === 'find-work' && !isClient ? (
              <FindWorkView
                key={pendingJobId ? `find-notif-${pendingJobId}` : 'find-list'}
                initialJobId={pendingJobId}
                onConsumedInitialJob={() => setPendingJobId(null)}
                onOpenApplications={() => handleNavigate('applications')}
                onDataChanged={handleBumpNotifications}
              />
            ) : activeNav === 'applications' && !isClient ? (
              <ApplicationsView
                onOpenFindWork={() => handleNavigate('find-work')}
                onOpenProjects={() => handleNavigate('projects')}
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
              collapsed={overviewCollapsed}
              onToggleCollapse={() =>
                handleToggleOverview({
                  returnFocusToToolbar:
                    typeof window !== 'undefined' && window.innerWidth >= 1280,
                })
              }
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
  const [sessionNotice, setSessionNotice] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [routeState, setRouteState] = useState(() =>
    parseLocationHash(window.location.hash)
  )

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    if (checkingSession || user) return
    if (routeState.route === 'landing' && routeState.section) {
      requestAnimationFrame(() => {
        document
          .getElementById(routeState.section)
          ?.scrollIntoView({ behavior: 'smooth' })
      })
    }
  }, [checkingSession, user, routeState.route, routeState.section])

  useEffect(() => {
    function handleHashChange() {
      const parsed = parseLocationHash(window.location.hash)
      setRouteState(parsed)
      if (parsed.route === 'landing' && parsed.section) {
        requestAnimationFrame(() => {
          document
            .getElementById(parsed.section)
            ?.scrollIntoView({ behavior: 'smooth' })
        })
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken()
      setUser(null)
      setAvatarVersion(0)
      setSessionError('')
      setCheckingSession(false)
      setSessionNotice('Your session expired. Please sign in again.')
      setRouteState({ route: 'auth', mode: 'login', role: null, section: null })
      if (window.location.hash !== '#/login') {
        window.location.hash = '#/login'
      }
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  function handleChangeTheme(nextTheme) {
    const normalized = nextTheme === 'dark' ? 'dark' : 'light'
    setTheme(normalized)
    applyTheme(normalized)
    persistTheme(normalized)
  }

  function handleToggleTheme() {
    handleChangeTheme(theme === 'dark' ? 'light' : 'dark')
  }

  function navigateToAuth(mode, role = null) {
    setSessionNotice('')
    const nextHash = buildAuthHash(mode, role)
    setRouteState({ route: 'auth', mode, role, section: null })
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash
    }
    window.scrollTo({ top: 0 })
  }

  function navigateToHome() {
    setSessionNotice('')
    setRouteState({ route: 'landing', mode: 'login', role: null, section: null })
    if (window.location.hash !== '#/') {
      window.location.hash = '#/'
    }
    window.scrollTo({ top: 0 })
  }

  function navigateToSection(sectionId) {
    setSessionNotice('')
    setRouteState({
      route: 'landing',
      mode: 'login',
      role: null,
      section: sectionId,
    })
    if (window.location.hash !== `#${sectionId}`) {
      window.history.replaceState(null, '', `#${sectionId}`)
    }
    requestAnimationFrame(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
    })
  }

  useEffect(() => {
    const token = getToken()
    if (!token) return

    let cancelled = false

    apiRequest('/api/me', { skipUnauthorizedHandler: true })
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
    setSessionNotice('')
    setAvatarVersion(0)
    setUser(nextUser)
    setCheckingSession(false)
    if (
      window.location.hash.startsWith('#/login') ||
      window.location.hash.startsWith('#/register')
    ) {
      window.history.replaceState(null, '', '#/')
    }
  }

  function handleLogout() {
    clearToken()
    setSessionError('')
    setSessionNotice('')
    setAvatarVersion(0)
    setUser(null)
    setCheckingSession(false)
    setRouteState({ route: 'landing', mode: 'login', role: null, section: null })
    if (window.location.hash !== '#/') {
      window.location.hash = '#/'
    }
    window.scrollTo({ top: 0 })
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
    if (routeState.route === 'auth') {
      content = (
        <AuthForm
          key={`${routeState.mode}:${routeState.role || ''}`}
          initialMode={routeState.mode}
          initialRole={routeState.role}
          notice={sessionNotice}
          onAuthSuccess={handleAuthSuccess}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onNavigateHome={navigateToHome}
          onModeChange={(nextMode) => {
            const nextHash = buildAuthHash(nextMode)
            if (window.location.hash !== nextHash) {
              window.history.replaceState(null, '', nextHash)
            }
          }}
        />
      )
    } else {
      content = (
        <LandingPage
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onNavigateAuth={navigateToAuth}
          onNavigateSection={navigateToSection}
        />
      )
    }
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
