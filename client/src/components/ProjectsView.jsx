import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { apiRequest } from '../api.js'
import { EASE_OUT } from '../motionTokens.js'
import {
  formatCompactCurrency,
  formatShortDate,
  getInitials,
  getNextMilestoneDueDate,
  getProjectIcon,
  getProjectProgress,
  milestoneNeedsAction,
} from '../format.js'
import {
  IconAlert,
  IconCalendar,
  IconFolder,
  IconPlus,
  ProjectIcon,
} from './Icons.jsx'

const MAX_TITLE_LENGTH = 150

function formatProjectCount(count) {
  return count === 1 ? '1 project' : `${count} projects`
}

function validateProjectForm({ title, freelancerId }) {
  const errors = {}
  const cleanTitle = title.trim()

  if (!cleanTitle) {
    errors.title = 'Enter a project title.'
  } else if (cleanTitle.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }

  const parsedFreelancerId = Number(freelancerId)
  if (
    !freelancerId ||
    !Number.isInteger(parsedFreelancerId) ||
    parsedFreelancerId <= 0
  ) {
    errors.freelancerId = 'Select a registered freelancer.'
  }

  return errors
}

function CreateProjectPanel({ onClose, onCreated }) {
  const idPrefix = useId()
  const titleRef = useRef(null)
  const freelancerRef = useRef(null)

  const [freelancers, setFreelancers] = useState([])
  const [loadingFreelancers, setLoadingFreelancers] = useState(true)
  const [freelancersError, setFreelancersError] = useState('')
  const [freelancerRetry, setFreelancerRetry] = useState(0)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [freelancerId, setFreelancerId] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const headingId = `${idPrefix}-heading`
  const titleId = `${idPrefix}-title`
  const titleErrorId = `${idPrefix}-title-error`
  const descriptionId = `${idPrefix}-description`
  const freelancerIdAttr = `${idPrefix}-freelancer`
  const freelancerErrorId = `${idPrefix}-freelancer-error`

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, submitting])

  useEffect(() => {
    let cancelled = false

    apiRequest('/api/freelancers')
      .then((data) => {
        if (cancelled) return
        setFreelancers(Array.isArray(data) ? data : [])
        setFreelancersError('')
      })
      .catch((err) => {
        if (cancelled) return
        setFreelancersError(
          err?.status
            ? err.message
            : 'Unable to load freelancers. Confirm the backend is running and retry.'
        )
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFreelancers(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [freelancerRetry])

  function handleRetryFreelancers() {
    setLoadingFreelancers(true)
    setFreelancersError('')
    setFreelancerRetry((count) => count + 1)
  }

  function clearFieldError(field) {
    if (!fieldErrors[field]) return
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function handleBlur(field) {
    if (submitting) return
    const errors = validateProjectForm({ title, freelancerId })
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (errors[field]) {
        next[field] = errors[field]
      } else {
        delete next[field]
      }
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting || loadingFreelancers || freelancers.length === 0) return

    setSubmitError('')
    const errors = validateProjectForm({ title, freelancerId })

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.title) {
        titleRef.current?.focus()
      } else if (errors.freelancerId) {
        freelancerRef.current?.focus()
      }
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const cleanTitle = title.trim()
    const cleanDescription = description.trim()
    const parsedFreelancerId = Number(freelancerId)

    try {
      const created = await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle,
          description: cleanDescription,
          freelancerId: parsedFreelancerId,
        }),
      })
      onCreated(created?.title || cleanTitle)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not create project. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const noFreelancers =
    !loadingFreelancers && !freelancersError && freelancers.length === 0
  const submitBlocked =
    submitting ||
    loadingFreelancers ||
    Boolean(freelancersError) ||
    freelancers.length === 0

  return (
    <section className="create-panel" aria-labelledby={headingId}>
      <div className="create-panel-header">
        <div>
          <h2 id={headingId} className="create-panel-title">
            New project
          </h2>
          <p className="create-panel-subtitle">
            Assign a registered freelancer to begin scoping milestones.
          </p>
        </div>
        <button
          type="button"
          className="btn-utility"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </button>
      </div>

      {submitError ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{submitError}</span>
        </div>
      ) : null}

      <form className="create-form" onSubmit={handleSubmit} noValidate>
        <div className="create-form-grid">
          <div className="field-group">
            <label className="field-label" htmlFor={titleId}>
              Project title
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              autoComplete="off"
              placeholder="Website redesign"
              className={`text-input${fieldErrors.title ? ' is-invalid' : ''}`}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                clearFieldError('title')
              }}
              onBlur={() => handleBlur('title')}
              aria-invalid={fieldErrors.title ? 'true' : undefined}
              aria-describedby={fieldErrors.title ? titleErrorId : undefined}
            />
            {fieldErrors.title ? (
              <p id={titleErrorId} className="field-error" role="alert">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            {loadingFreelancers || freelancersError || noFreelancers ? (
              <span className="field-label">Freelancer</span>
            ) : (
              <label className="field-label" htmlFor={freelancerIdAttr}>
                Freelancer
              </label>
            )}

            {loadingFreelancers ? (
              <div className="select-state" role="status" aria-live="polite">
                <span className="spinner spinner-dark" aria-hidden="true" />
                <span>Loading freelancers…</span>
              </div>
            ) : freelancersError ? (
              <div className="select-error" role="alert">
                <span>{freelancersError}</span>
                <button
                  type="button"
                  className="btn-utility"
                  onClick={handleRetryFreelancers}
                >
                  Retry
                </button>
              </div>
            ) : noFreelancers ? (
              <p className="field-notice" role="status" aria-live="polite">
                No freelancers are registered yet. A freelancer account must
                register before you can create a project.
              </p>
            ) : (
              <>
                <select
                  ref={freelancerRef}
                  id={freelancerIdAttr}
                  name="freelancerId"
                  className={`text-input select-input${
                    fieldErrors.freelancerId ? ' is-invalid' : ''
                  }`}
                  value={freelancerId}
                  onChange={(e) => {
                    setFreelancerId(e.target.value)
                    clearFieldError('freelancerId')
                  }}
                  onBlur={() => handleBlur('freelancerId')}
                  aria-invalid={fieldErrors.freelancerId ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.freelancerId ? freelancerErrorId : undefined
                  }
                >
                  <option value="">Select a freelancer</option>
                  {freelancers.map((freelancer) => (
                    <option key={freelancer.id} value={freelancer.id}>
                      {freelancer.name}
                      {freelancer.title ? ` — ${freelancer.title}` : ''} (
                      {freelancer.email})
                    </option>
                  ))}
                </select>
                {fieldErrors.freelancerId ? (
                  <p
                    id={freelancerErrorId}
                    className="field-error"
                    role="alert"
                  >
                    {fieldErrors.freelancerId}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={descriptionId}>
            Description <span className="label-optional">(optional)</span>
          </label>
          <textarea
            id={descriptionId}
            name="description"
            rows={3}
            autoComplete="off"
            placeholder="Outline scope, deliverables, or context for the engagement"
            className="text-input textarea-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="create-form-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary btn-compact"
            disabled={submitBlocked}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>Creating project…</span>
              </>
            ) : (
              'Create project'
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

export function ProjectsView({
  user,
  projects,
  detailsById,
  detailErrorsById,
  loading,
  error,
  partialErrorCount,
  viewMode,
  searchQuery,
  onClearSearch,
  showCreateForm,
  onOpenCreate,
  onCloseCreate,
  onProjectCreated,
  onSelectProject,
  onRetry,
}) {
  const isClient = user.role === 'client'
  const prefersReduced = useReducedMotion()
  const [notice, setNotice] = useState('')

  const enrichedProjects = useMemo(() => {
    return projects.map((project) => {
      const detail = detailsById[project.id]
      const milestones = Array.isArray(detail?.milestones)
        ? detail.milestones
        : []
      const progress = getProjectProgress(milestones)
      const totalAmount = milestones.reduce(
        (sum, m) => sum + (Number(m.amount) || 0),
        0
      )
      const heldAmount = milestones
        .filter((m) => m.escrow_status === 'Funded')
        .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
      const needsActionCount = milestones.filter((m) =>
        milestoneNeedsAction(m, user.role)
      ).length
      const nextDueDate = getNextMilestoneDueDate(milestones)

      return {
        project,
        detailLoaded: Boolean(detail),
        detailFailed: Boolean(detailErrorsById[project.id]),
        progress,
        totalAmount,
        heldAmount,
        needsActionCount,
        nextDueDate,
        milestoneTitles: milestones.map((m) => m.title).join(' '),
      }
    })
  }, [projects, detailsById, detailErrorsById, user.role])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredProjects = useMemo(() => {
    if (!normalizedQuery) return enrichedProjects
    return enrichedProjects.filter((item) => {
      const { project } = item
      const haystack = [
        project.title,
        project.description,
        project.status,
        project.client_name,
        project.freelancer_name,
        item.milestoneTitles,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalizedQuery)
    })
  }, [enrichedProjects, normalizedQuery])

  function handleCreated(projectTitle) {
    setNotice(`Created “${projectTitle}”.`)
    onProjectCreated(projectTitle)
  }

  const counterpartyHeading = isClient ? 'Freelancer' : 'Client'

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="page-heading-row">
            <h1 className="workspace-heading">Projects</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {filteredProjects.length !== projects.length
                  ? `${filteredProjects.length} of ${projects.length}`
                  : formatProjectCount(projects.length)}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            {isClient
              ? 'Direct engagements, milestone progress, and simulated escrow.'
              : 'Assigned projects, deliverables, and logged hours.'}
          </p>
        </div>
      </div>

      {notice ? (
        <div className="inline-notice" role="status" aria-live="polite">
          <span>{notice}</span>
          <button
            type="button"
            className="notice-dismiss"
            onClick={() => setNotice('')}
            aria-label="Dismiss notification"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {partialErrorCount > 0 ? (
        <div className="partial-warning" role="status" aria-live="polite">
          <IconAlert size={15} />
          <span>
            Milestone summaries could not load for {partialErrorCount}{' '}
            {partialErrorCount === 1 ? 'project' : 'projects'}. Cards are still
            accessible.
          </span>
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {isClient && showCreateForm ? (
          <motion.div
            key="create-project-panel"
            initial={
              prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.99 }
            }
            transition={{ duration: 0.18, ease: EASE_OUT }}
          >
            <CreateProjectPanel
              onClose={onCloseCreate}
              onCreated={handleCreated}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <div
          className={viewMode === 'grid' ? 'projects-grid' : 'surface-panel'}
          role="status"
          aria-live="polite"
        >
          {viewMode === 'grid' ? (
            <>
              <div className="project-card-skeleton" aria-hidden="true" />
              <div className="project-card-skeleton" aria-hidden="true" />
              <div className="project-card-skeleton" aria-hidden="true" />
            </>
          ) : (
            <div className="table-skeleton" aria-hidden="true">
              <div className="skeleton-header" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
            </div>
          )}
          <span className="sr-only">Loading projects…</span>
        </div>
      ) : error ? (
        <section className="empty-state" role="alert">
          <h2 className="empty-state-title">Could not load projects</h2>
          <p className="empty-state-copy">{error}</p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        </section>
      ) : projects.length === 0 ? (
        <section className="empty-state">
          <span className="empty-icon-circle" aria-hidden="true">
            <IconFolder size={20} />
          </span>
          <h2 className="empty-state-title">No projects yet</h2>
          <p className="empty-state-copy">
            {isClient
              ? 'Create your first project to assign a freelancer, scope milestones, and fund simulated escrow.'
              : 'Projects appear here once a client creates an engagement and assigns your account.'}
          </p>
          {isClient && !showCreateForm ? (
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={onOpenCreate}
              >
                <IconPlus size={15} />
                <span>New project</span>
              </button>
            </div>
          ) : null}
        </section>
      ) : filteredProjects.length === 0 ? (
        <section className="empty-state">
          <h2 className="empty-state-title">No matching projects</h2>
          <p className="empty-state-copy">
            Try a different search query or clear search.
          </p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="btn-utility"
              onClick={onClearSearch}
            >
              Clear search
            </button>
          </div>
        </section>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {viewMode === 'grid' ? (
            <motion.div
              key="projects-grid-view"
              className="projects-grid"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              {filteredProjects.map((item) => {
            const {
              project,
              detailLoaded,
              detailFailed,
              progress,
              totalAmount,
              heldAmount,
              needsActionCount,
              nextDueDate,
            } = item
            const icon = getProjectIcon(project.id)
            const counterpartyName = isClient
              ? project.freelancer_name
              : project.client_name

            return (
              <button
                key={project.id}
                type="button"
                className="project-card"
                onClick={() => onSelectProject(project)}
              >
                <span className="project-card-top">
                  <span className="project-card-icon-box" aria-hidden="true">
                    <ProjectIcon icon={icon} size={17} />
                  </span>
                  {needsActionCount > 0 ? (
                    <span className="card-action-note tabular-nums">
                      {needsActionCount} awaiting action
                    </span>
                  ) : null}
                </span>

                <span className="project-card-title">{project.title}</span>

                <span
                  className={`project-card-desc${
                    project.description ? '' : ' is-empty'
                  }`}
                >
                  {project.description || 'No description'}
                </span>

                <span className="project-card-progress">
                  {detailFailed ? (
                    <span className="progress-meta-muted">
                      Details unavailable
                    </span>
                  ) : !detailLoaded ? (
                    <span className="progress-meta-muted">
                      Loading milestones…
                    </span>
                  ) : progress.total === 0 ? (
                    <span className="progress-meta-muted">
                      No milestones yet
                    </span>
                  ) : (
                    <>
                      <span className="progress-label-row tabular-nums">
                        <span>
                          {progress.approved} of {progress.total} approved
                        </span>
                        <span className="progress-pct">
                          {progress.percent}%
                        </span>
                      </span>
                      <span
                        className="progress-track"
                        role="progressbar"
                        aria-valuenow={progress.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${project.title} milestone approval progress`}
                      >
                        <span
                          className="progress-fill"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </span>
                    </>
                  )}
                </span>

                <span className="project-card-footer">
                  <span className="card-person">
                    <span className="avatar-circle avatar-sm" aria-hidden="true">
                      {getInitials(counterpartyName)}
                    </span>
                    <span className="card-person-name">{counterpartyName}</span>
                  </span>

                  <span className="card-metrics tabular-nums">
                    {detailLoaded && progress.total > 0 ? (
                      <span
                        className="card-amount"
                        title={
                          heldAmount > 0
                            ? `${formatCompactCurrency(heldAmount)} held in simulated escrow`
                            : 'Total milestone value'
                        }
                      >
                        {formatCompactCurrency(totalAmount)}
                      </span>
                    ) : null}
                    <span className="card-date">
                      <IconCalendar size={12} />
                      <span>
                        {nextDueDate
                          ? formatShortDate(nextDueDate)
                          : formatShortDate(project.created_at)}
                      </span>
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
            </motion.div>
          ) : (
            <motion.div
              key="projects-list-view"
              className="surface-panel"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <table className="data-table projects-list-table">
            <caption className="sr-only">
              Your Workbridge projects ({filteredProjects.length})
            </caption>
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">{counterpartyHeading}</th>
                <th scope="col">Progress</th>
                <th scope="col" className="col-amount">
                  Value
                </th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col" className="col-action">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((item) => {
                const {
                  project,
                  detailLoaded,
                  progress,
                  totalAmount,
                } = item
                const counterpartyName = isClient
                  ? project.freelancer_name
                  : project.client_name

                return (
                  <tr key={project.id}>
                    <td className="cell-primary" data-label="Project">
                      <button
                        type="button"
                        className="row-title-btn"
                        onClick={() => onSelectProject(project)}
                      >
                        {project.title}
                      </button>
                      {project.description ? (
                        <p className="row-description">{project.description}</p>
                      ) : null}
                    </td>
                    <td className="cell-counterparty" data-label={counterpartyHeading}>
                      {counterpartyName}
                    </td>
                    <td data-label="Progress">
                      {detailLoaded && progress.total > 0 ? (
                        <div className="list-progress">
                          <span className="progress-track progress-track-sm" aria-hidden="true">
                            <span
                              className="progress-fill"
                              style={{ width: `${progress.percent}%` }}
                            />
                          </span>
                          <span className="list-progress-text tabular-nums">
                            {progress.approved}/{progress.total}
                          </span>
                        </div>
                      ) : (
                        <span className="progress-meta-muted">—</span>
                      )}
                    </td>
                    <td className="cell-amount tabular-nums" data-label="Value">
                      {detailLoaded && progress.total > 0
                        ? formatCompactCurrency(totalAmount)
                        : '—'}
                    </td>
                    <td className="cell-status-text" data-label="Status">
                      {project.status}
                    </td>
                    <td className="cell-date tabular-nums" data-label="Created">
                      {formatShortDate(project.created_at)}
                    </td>
                    <td className="cell-action">
                      <button
                        type="button"
                        className="btn-utility btn-row-open"
                        onClick={() => onSelectProject(project)}
                        aria-label={`Open ${project.title}`}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  )
}
