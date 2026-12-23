import { useEffect, useId, useRef, useState } from 'react'
import { apiRequest } from '../api.js'
import { formatShortDate, getProjectStatusTone } from '../format.js'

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
    if (titleRef.current) {
      titleRef.current.focus()
    }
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
      if (errors.title && titleRef.current) {
        titleRef.current.focus()
      } else if (errors.freelancerId && freelancerRef.current) {
        freelancerRef.current.focus()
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
                      {freelancer.name} ({freelancer.email})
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
            className="btn-primary"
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

export function ProjectsView({ user, onSelectProject }) {
  const isClient = user.role === 'client'
  const newProjectBtnRef = useRef(null)

  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let cancelled = false

    apiRequest('/api/projects')
      .then((data) => {
        if (cancelled) return
        setProjects(Array.isArray(data) ? data : [])
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err?.status
            ? err.message
            : 'Unable to reach the Workbridge server. Confirm the backend is running and retry.'
        )
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [fetchVersion])

  function refreshProjects() {
    setLoading(true)
    setError('')
    setFetchVersion((version) => version + 1)
  }

  function handleOpenCreate() {
    setNotice('')
    setShowCreateForm(true)
  }

  function handleCloseCreate() {
    setShowCreateForm(false)
    requestAnimationFrame(() => {
      newProjectBtnRef.current?.focus()
    })
  }

  function handleProjectCreated(projectTitle) {
    setShowCreateForm(false)
    setNotice(`Created “${projectTitle}”.`)
    refreshProjects()
    requestAnimationFrame(() => {
      newProjectBtnRef.current?.focus()
    })
  }

  const counterpartyHeading = isClient ? 'Freelancer' : 'Client'

  return (
    <div className="projects-page">
      <div className="projects-header">
        <div className="projects-heading-block">
          <div className="projects-heading-row">
            <h1 className="workspace-heading">Projects</h1>
            {!loading && !error ? (
              <span className="projects-count tabular-nums">
                {formatProjectCount(projects.length)}
              </span>
            ) : null}
          </div>
          <p className="projects-subtitle">
            {isClient
              ? 'Manage direct engagements, milestones, and simulated escrow.'
              : 'Track assigned projects, deliverables, and logged hours.'}
          </p>
        </div>

        <div className="projects-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={refreshProjects}
            disabled={loading}
          >
            Refresh
          </button>
          {isClient && !showCreateForm ? (
            <button
              ref={newProjectBtnRef}
              type="button"
              className="btn-primary btn-compact"
              onClick={handleOpenCreate}
            >
              New project
            </button>
          ) : null}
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

      {isClient && showCreateForm ? (
        <CreateProjectPanel
          onClose={handleCloseCreate}
          onCreated={handleProjectCreated}
        />
      ) : null}

      {loading ? (
        <div
          className="projects-table-wrap"
          role="status"
          aria-live="polite"
        >
          <div className="table-skeleton" aria-hidden="true">
            <div className="skeleton-header" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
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
              onClick={refreshProjects}
            >
              Retry
            </button>
          </div>
        </section>
      ) : projects.length === 0 ? (
        <section className="empty-state">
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
                onClick={handleOpenCreate}
              >
                New project
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <div className="projects-table-wrap">
          <table className="projects-table">
            <caption className="sr-only">
              Your Workbridge projects ({formatProjectCount(projects.length)})
            </caption>
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">{counterpartyHeading}</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col" className="col-action">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const counterpartyName = isClient
                  ? project.freelancer_name
                  : project.client_name
                const tone = getProjectStatusTone(project.status)

                return (
                  <tr key={project.id}>
                    <td className="cell-project" data-label="Project">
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
                    <td data-label="Status">
                      <span className={`status-pill status-${tone}`}>
                        <span className="status-dot" aria-hidden="true" />
                        <span>{project.status}</span>
                      </span>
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
        </div>
      )}
    </div>
  )
}
