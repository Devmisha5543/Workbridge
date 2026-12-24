import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { apiRequest } from '../api.js'
import {
  formatCurrency,
  formatDateOnly,
  formatHours,
  formatShortDate,
  getEscrowStatusLabel,
  getProjectIcon,
  getProjectProgress,
} from '../format.js'
import {
  IconArrowLeft,
  IconClock,
  IconPlus,
  IconRefresh,
  IconShield,
  ProjectIcon,
} from './Icons.jsx'
import { MilestoneDrawer } from './MilestoneDrawer.jsx'
import { TimeEntryForm } from './TimeEntryForm.jsx'

const MAX_TITLE_LENGTH = 150
const MAX_AMOUNT = 99999999.99
const PROJECT_STATUSES = ['In Progress', 'Completed', 'Cancelled']

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

function normalizeDateInput(value) {
  if (!value) return ''
  const raw = String(value).trim()
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw)
  return match ? match[1] : ''
}

function validateMilestoneForm({ title, amount, dueDate }, amountEditable) {
  const errors = {}
  const cleanTitle = title.trim()

  if (!cleanTitle) {
    errors.title = 'Enter a milestone title.'
  } else if (cleanTitle.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }

  if (amountEditable) {
    const trimmedAmount = String(amount).trim()
    if (!trimmedAmount) {
      errors.amount = 'Enter a milestone amount in USD.'
    } else {
      const parsedAmount = Number(trimmedAmount)
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        errors.amount = 'Enter an amount greater than 0.'
      } else if (Number(parsedAmount.toFixed(2)) <= 0) {
        errors.amount = 'Enter at least $0.01.'
      } else if (parsedAmount > MAX_AMOUNT) {
        errors.amount = 'Amount must be $99,999,999.99 or less.'
      }
    }
  }

  const trimmedDate = String(dueDate).trim()
  if (trimmedDate && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    errors.dueDate = 'Choose a valid calendar date.'
  }

  return errors
}

function getNextActionCue(milestone, isClient) {
  const status = milestone.status

  if (status === 'Pending' && !milestone.escrow_status) {
    return isClient
      ? 'Ready to fund simulated escrow.'
      : 'Waiting for client to fund simulated escrow.'
  }
  if (status === 'Funded') {
    return isClient
      ? 'Simulated escrow funded — waiting for deliverable.'
      : 'Simulated escrow funded — upload a deliverable below.'
  }
  if (status === 'Submitted') {
    return isClient
      ? 'Deliverable submitted — review below.'
      : 'Deliverable submitted — waiting for client review.'
  }
  if (status === 'Revision Requested') {
    return isClient
      ? 'Revision requested — waiting for an updated deliverable.'
      : 'Revision requested — upload an updated deliverable below.'
  }
  if (status === 'Approved') {
    return milestone.escrow_status === 'Released'
      ? 'Approved — simulated escrow released.'
      : 'Approved.'
  }
  return ''
}

function EditProjectPanel({
  project,
  canReassignFreelancer,
  onClose,
  onSaved,
}) {
  const idPrefix = useId()
  const titleRef = useRef(null)

  const [freelancers, setFreelancers] = useState([])
  const [loadingFreelancers, setLoadingFreelancers] = useState(
    canReassignFreelancer
  )
  const [freelancersError, setFreelancersError] = useState('')

  const [title, setTitle] = useState(project.title || '')
  const [description, setDescription] = useState(project.description || '')
  const [status, setStatus] = useState(project.status || 'In Progress')
  const [freelancerId, setFreelancerId] = useState(
    String(project.freelancer_id || '')
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const headingId = `${idPrefix}-heading`
  const titleId = `${idPrefix}-title`
  const titleErrorId = `${idPrefix}-title-error`
  const statusId = `${idPrefix}-status`
  const freelancerIdAttr = `${idPrefix}-freelancer`
  const descriptionId = `${idPrefix}-description`

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!canReassignFreelancer) return undefined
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
            : 'Could not load freelancers for reassignment.'
        )
      })
      .finally(() => {
        if (!cancelled) setLoadingFreelancers(false)
      })

    return () => {
      cancelled = true
    }
  }, [canReassignFreelancer])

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

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const cleanTitle = title.trim()
    const errors = {}

    if (!cleanTitle) {
      errors.title = 'Enter a project title.'
    } else if (cleanTitle.length > MAX_TITLE_LENGTH) {
      errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      titleRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const payload = {
      title: cleanTitle,
      description: description.trim(),
      status,
    }

    if (
      canReassignFreelancer &&
      freelancerId &&
      Number(freelancerId) !== Number(project.freelancer_id)
    ) {
      payload.freelancerId = Number(freelancerId)
    }

    try {
      await apiRequest(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      onSaved()
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not update project. Confirm the backend is running and try again.'
      )
      setSubmitting(false)
    }
  }

  return (
    <section className="create-panel" aria-labelledby={headingId}>
      <div className="create-panel-header">
        <div>
          <h2 id={headingId} className="create-panel-title">
            Edit project
          </h2>
          <p className="create-panel-subtitle">
            Update title, description, status, or assigned freelancer.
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
        <div className="milestone-form-grid">
          <div className="field-group field-span-title">
            <label className="field-label" htmlFor={titleId}>
              Project title
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              autoComplete="off"
              className={`text-input${fieldErrors.title ? ' is-invalid' : ''}`}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (fieldErrors.title) setFieldErrors({})
              }}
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
            <label className="field-label" htmlFor={statusId}>
              Status
            </label>
            <select
              id={statusId}
              name="status"
              className="text-input select-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {PROJECT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            {canReassignFreelancer && !loadingFreelancers && !freelancersError ? (
              <label className="field-label" htmlFor={freelancerIdAttr}>
                Freelancer
              </label>
            ) : (
              <span className="field-label">Freelancer</span>
            )}

            {!canReassignFreelancer ? (
              <>
                <div className="readonly-field">{project.freelancer_name}</div>
                <p className="field-hint">
                  Locked after milestones or time entries exist.
                </p>
              </>
            ) : loadingFreelancers ? (
              <div className="select-state" role="status" aria-live="polite">
                <span className="spinner spinner-dark" aria-hidden="true" />
                <span>Loading freelancers…</span>
              </div>
            ) : freelancersError ? (
              <p className="field-error" role="alert">
                {freelancersError}
              </p>
            ) : (
              <select
                id={freelancerIdAttr}
                name="freelancerId"
                className="text-input select-input"
                value={freelancerId}
                onChange={(e) => setFreelancerId(e.target.value)}
              >
                {freelancers.map((freelancer) => (
                  <option key={freelancer.id} value={freelancer.id}>
                    {freelancer.name}
                    {freelancer.title ? ` — ${freelancer.title}` : ''} (
                    {freelancer.email})
                  </option>
                ))}
              </select>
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
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>Saving…</span>
              </>
            ) : (
              'Save changes'
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

function MilestoneFormPanel({
  heading,
  subtitle,
  submitLabel,
  savingLabel,
  initialMilestone,
  amountLocked,
  onClose,
  onSubmitPayload,
}) {
  const idPrefix = useId()
  const titleRef = useRef(null)
  const amountRef = useRef(null)
  const dueDateRef = useRef(null)

  const [title, setTitle] = useState(initialMilestone?.title || '')
  const [amount, setAmount] = useState(
    initialMilestone ? String(Number(initialMilestone.amount)) : ''
  )
  const [dueDate, setDueDate] = useState(
    initialMilestone ? normalizeDateInput(initialMilestone.due_date) : ''
  )
  const [description, setDescription] = useState(
    initialMilestone?.description || ''
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const headingId = `${idPrefix}-heading`
  const titleId = `${idPrefix}-title`
  const titleErrorId = `${idPrefix}-title-error`
  const amountId = `${idPrefix}-amount`
  const amountErrorId = `${idPrefix}-amount-error`
  const amountHintId = `${idPrefix}-amount-hint`
  const dueDateId = `${idPrefix}-due-date`
  const dueDateErrorId = `${idPrefix}-due-date-error`
  const descriptionId = `${idPrefix}-description`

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

  function clearFieldError(field) {
    if (!fieldErrors[field]) return
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const errors = validateMilestoneForm(
      { title, amount, dueDate },
      !amountLocked
    )

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.title) titleRef.current?.focus()
      else if (errors.amount) amountRef.current?.focus()
      else if (errors.dueDate) dueDateRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const payload = {
      title: title.trim(),
      description: description.trim(),
      dueDate: dueDate.trim() || null,
    }
    if (!amountLocked) {
      payload.amount = Number(Number(amount).toFixed(2))
    }

    try {
      await onSubmitPayload(payload)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not save milestone. Confirm the backend is running and try again.'
      )
      setSubmitting(false)
    }
  }

  return (
    <section
      className={initialMilestone ? 'inline-edit-panel' : 'create-panel'}
      aria-labelledby={headingId}
    >
      <div className="create-panel-header">
        <div>
          <h3 id={headingId} className="create-panel-title">
            {heading}
          </h3>
          {subtitle ? <p className="create-panel-subtitle">{subtitle}</p> : null}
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
        <div className="milestone-form-grid">
          <div className="field-group field-span-title">
            <label className="field-label" htmlFor={titleId}>
              Milestone title
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              autoComplete="off"
              placeholder="Design system and wireframes"
              className={`text-input${fieldErrors.title ? ' is-invalid' : ''}`}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                clearFieldError('title')
              }}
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
            <label className="field-label" htmlFor={amountId}>
              Amount (USD)
            </label>
            <input
              ref={amountRef}
              id={amountId}
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={MAX_AMOUNT}
              autoComplete="off"
              placeholder="250.00"
              className={`text-input tabular-nums${
                fieldErrors.amount ? ' is-invalid' : ''
              }`}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value)
                clearFieldError('amount')
              }}
              disabled={amountLocked}
              aria-invalid={fieldErrors.amount ? 'true' : undefined}
              aria-describedby={
                [
                  amountLocked ? amountHintId : null,
                  fieldErrors.amount ? amountErrorId : null,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
            />
            {amountLocked ? (
              <p id={amountHintId} className="field-hint">
                Locked after simulated escrow is funded.
              </p>
            ) : null}
            {fieldErrors.amount ? (
              <p id={amountErrorId} className="field-error" role="alert">
                {fieldErrors.amount}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={dueDateId}>
              Due date <span className="label-optional">(optional)</span>
            </label>
            <input
              ref={dueDateRef}
              id={dueDateId}
              name="dueDate"
              type="date"
              autoComplete="off"
              className={`text-input tabular-nums${
                fieldErrors.dueDate ? ' is-invalid' : ''
              }`}
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value)
                clearFieldError('dueDate')
              }}
              aria-invalid={fieldErrors.dueDate ? 'true' : undefined}
              aria-describedby={fieldErrors.dueDate ? dueDateErrorId : undefined}
            />
            {fieldErrors.dueDate ? (
              <p id={dueDateErrorId} className="field-error" role="alert">
                {fieldErrors.dueDate}
              </p>
            ) : null}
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
            placeholder="Describe expected deliverables and acceptance criteria"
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
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>{savingLabel}</span>
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

export function ProjectDetailView({
  projectId,
  initialProject,
  initialNotice = '',
  user,
  onBack,
  onProjectUpdated,
  onProjectDeleted,
}) {
  const isClient = user.role === 'client'
  const isFreelancer = user.role === 'freelancer'

  const editProjectBtnRef = useRef(null)
  const deleteProjectBtnRef = useRef(null)
  const deleteProjectCancelRef = useRef(null)
  const newMilestoneBtnRef = useRef(null)
  const logTimeBtnRef = useRef(null)
  const confirmCancelBtnRef = useRef(null)
  const deleteMilestoneCancelRef = useRef(null)
  const deleteTimeCancelRef = useRef(null)
  const fundTriggerRefs = useRef({})
  const editMilestoneRefs = useRef({})
  const deleteMilestoneRefs = useRef({})
  const editTimeRefs = useRef({})
  const deleteTimeRefs = useRef({})
  const activeProjectIdRef = useRef(projectId)

  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)

  const [showEditProject, setShowEditProject] = useState(false)
  const [confirmingDeleteProject, setConfirmingDeleteProject] = useState(false)
  const [deletingProject, setDeletingProject] = useState(false)
  const [projectActionError, setProjectActionError] = useState('')

  const [showCreateMilestone, setShowCreateMilestone] = useState(false)
  const [editingMilestoneId, setEditingMilestoneId] = useState(null)
  const [deletingMilestoneId, setDeletingMilestoneId] = useState(null)
  const [confirmingDeleteMilestoneId, setConfirmingDeleteMilestoneId] =
    useState(null)
  const [milestoneActionErrors, setMilestoneActionErrors] = useState({})

  const [showLogTime, setShowLogTime] = useState(false)
  const [editingTimeEntryId, setEditingTimeEntryId] = useState(null)
  const [confirmingDeleteTimeId, setConfirmingDeleteTimeId] = useState(null)
  const [deletingTimeId, setDeletingTimeId] = useState(null)
  const [timeActionError, setTimeActionError] = useState('')

  const [notice, setNotice] = useState(initialNotice || '')
  const [timeNotice, setTimeNotice] = useState('')

  const [confirmingMilestoneId, setConfirmingMilestoneId] = useState(null)
  const [fundingMilestoneId, setFundingMilestoneId] = useState(null)
  const [fundErrors, setFundErrors] = useState({})

  useEffect(() => {
    activeProjectIdRef.current = projectId
  }, [projectId])

  useEffect(() => {
    let cancelled = false

    apiRequest(`/api/projects/${projectId}`)
      .then((data) => {
        if (cancelled) return
        setProject(data)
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
          setRefreshing(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [projectId, fetchVersion])

  useEffect(() => {
    if (confirmingMilestoneId === null) return
    confirmCancelBtnRef.current?.focus()
  }, [confirmingMilestoneId])

  useEffect(() => {
    if (!confirmingDeleteProject) return
    deleteProjectCancelRef.current?.focus()
  }, [confirmingDeleteProject])

  useEffect(() => {
    if (confirmingDeleteMilestoneId === null) return
    deleteMilestoneCancelRef.current?.focus()
  }, [confirmingDeleteMilestoneId])

  useEffect(() => {
    if (confirmingDeleteTimeId === null) return
    deleteTimeCancelRef.current?.focus()
  }, [confirmingDeleteTimeId])

  useEffect(() => {
    const anyConfirmOpen =
      confirmingMilestoneId !== null ||
      confirmingDeleteProject ||
      confirmingDeleteMilestoneId !== null ||
      confirmingDeleteTimeId !== null
    const anyBusy =
      fundingMilestoneId !== null ||
      deletingProject ||
      deletingMilestoneId !== null ||
      deletingTimeId !== null

    if (!anyConfirmOpen || anyBusy) return undefined

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (confirmingDeleteProject) {
        setConfirmingDeleteProject(false)
        requestAnimationFrame(() => deleteProjectBtnRef.current?.focus())
      } else if (confirmingMilestoneId !== null) {
        const id = confirmingMilestoneId
        setConfirmingMilestoneId(null)
        requestAnimationFrame(() => fundTriggerRefs.current[id]?.focus())
      } else if (confirmingDeleteMilestoneId !== null) {
        const id = confirmingDeleteMilestoneId
        setConfirmingDeleteMilestoneId(null)
        requestAnimationFrame(() => deleteMilestoneRefs.current[id]?.focus())
      } else if (confirmingDeleteTimeId !== null) {
        const id = confirmingDeleteTimeId
        setConfirmingDeleteTimeId(null)
        requestAnimationFrame(() => deleteTimeRefs.current[id]?.focus())
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    confirmingMilestoneId,
    confirmingDeleteProject,
    confirmingDeleteMilestoneId,
    confirmingDeleteTimeId,
    fundingMilestoneId,
    deletingProject,
    deletingMilestoneId,
    deletingTimeId,
  ])

  function refreshProject() {
    if (project) setRefreshing(true)
    else setLoading(true)
    setError('')
    setFetchVersion((v) => v + 1)
    onProjectUpdated?.(projectId)
  }

  function silentRefreshProject() {
    setRefreshing(true)
    setFetchVersion((v) => v + 1)
    onProjectUpdated?.(projectId)
  }

  async function handleConfirmDeleteProject() {
    if (deletingProject) return
    setProjectActionError('')
    setDeletingProject(true)

    try {
      await apiRequest(`/api/projects/${projectId}`, { method: 'DELETE' })
      if (activeProjectIdRef.current !== projectId) return
      onProjectDeleted?.(projectId)
    } catch (err) {
      if (activeProjectIdRef.current !== projectId) return
      setProjectActionError(
        err?.status
          ? err.message
          : 'Could not delete project. Confirm the backend is running and try again.'
      )
      setDeletingProject(false)
    }
  }

  async function handleCreateMilestone(payload) {
    const created = await apiRequest(`/api/projects/${projectId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setShowCreateMilestone(false)
    setNotice(`Added milestone “${created?.title || payload.title}” (unfunded).`)
    silentRefreshProject()
    requestAnimationFrame(() => newMilestoneBtnRef.current?.focus())
  }

  async function handleUpdateMilestone(milestone, payload) {
    await apiRequest(`/api/milestones/${milestone.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setEditingMilestoneId(null)
    setNotice(`Updated milestone “${payload.title}”.`)
    silentRefreshProject()
    requestAnimationFrame(() => editMilestoneRefs.current[milestone.id]?.focus())
  }

  async function handleConfirmDeleteMilestone(milestone) {
    if (deletingMilestoneId !== null) return
    setDeletingMilestoneId(milestone.id)
    setMilestoneActionErrors((prev) => {
      const next = { ...prev }
      delete next[milestone.id]
      return next
    })

    try {
      await apiRequest(`/api/milestones/${milestone.id}`, { method: 'DELETE' })
      setConfirmingDeleteMilestoneId(null)
      setNotice(`Deleted milestone “${milestone.title}”.`)
      silentRefreshProject()
    } catch (err) {
      setMilestoneActionErrors((prev) => ({
        ...prev,
        [milestone.id]: err?.status
          ? err.message
          : 'Could not delete milestone. Confirm the backend is running and try again.',
      }))
    } finally {
      setDeletingMilestoneId(null)
    }
  }

  async function handleConfirmFund(milestone) {
    if (fundingMilestoneId !== null) return
    const requestedProjectId = projectId
    setFundingMilestoneId(milestone.id)
    setNotice('')
    setFundErrors((prev) => {
      const next = { ...prev }
      delete next[milestone.id]
      return next
    })

    try {
      await apiRequest(`/api/milestones/${milestone.id}/fund`, {
        method: 'POST',
      })
      if (activeProjectIdRef.current !== requestedProjectId) return

      setConfirmingMilestoneId(null)
      setNotice(
        `Simulated escrow funded for “${milestone.title}” (${formatCurrency(
          milestone.amount
        )}).`
      )
      silentRefreshProject()
    } catch (err) {
      if (activeProjectIdRef.current !== requestedProjectId) return
      setFundErrors((prev) => ({
        ...prev,
        [milestone.id]: err?.status
          ? err.message
          : 'Could not fund simulated escrow. Confirm the backend is running and try again.',
      }))
    } finally {
      if (activeProjectIdRef.current === requestedProjectId) {
        setFundingMilestoneId(null)
      }
    }
  }

  async function handleCreateTimeEntry(payload) {
    await apiRequest(`/api/projects/${project.id}/time-entries`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setShowLogTime(false)
    setTimeNotice(`Logged ${formatHours(payload.hours)}.`)
    silentRefreshProject()
    requestAnimationFrame(() => logTimeBtnRef.current?.focus())
  }

  async function handleUpdateTimeEntry(entry, payload) {
    await apiRequest(`/api/time-entries/${entry.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setEditingTimeEntryId(null)
    setTimeNotice('Time entry updated.')
    silentRefreshProject()
    requestAnimationFrame(() => editTimeRefs.current[entry.id]?.focus())
  }

  async function handleConfirmDeleteTimeEntry(entry) {
    if (deletingTimeId !== null) return
    setDeletingTimeId(entry.id)
    setTimeActionError('')
    setTimeNotice('')

    try {
      await apiRequest(`/api/time-entries/${entry.id}`, { method: 'DELETE' })
      setConfirmingDeleteTimeId(null)
      setTimeNotice('Time entry deleted.')
      silentRefreshProject()
    } catch (err) {
      setTimeActionError(
        err?.status
          ? err.message
          : 'Could not delete time entry. Confirm the backend is running and try again.'
      )
    } finally {
      setDeletingTimeId(null)
    }
  }

  const headerProject =
    project || (initialProject?.id === projectId ? initialProject : null)
  const icon = getProjectIcon(projectId)
  const milestones = Array.isArray(project?.milestones)
    ? project.milestones
    : []
  const timeEntries = Array.isArray(project?.timeEntries)
    ? project.timeEntries
    : []

  const hasFundedEscrow = milestones.some((m) => m.escrow_status === 'Funded')
  const canReassignFreelancer =
    milestones.length === 0 && timeEntries.length === 0

  const progress = getProjectProgress(milestones)
  const milestonesTotal = milestones.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  )
  const fundedMilestones = milestones.filter(
    (item) => item.escrow_status === 'Funded'
  )
  const heldInEscrow = fundedMilestones.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  )
  const releasedMilestones = milestones.filter(
    (item) => item.escrow_status === 'Released'
  )
  const releasedTotal = releasedMilestones.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  )
  const totalHours = timeEntries.reduce(
    (sum, entry) => sum + (Number(entry.hours) || 0),
    0
  )

  return (
    <div className="detail-shell">
      <div className="detail-topbar">
        <button type="button" className="detail-back-btn" onClick={onBack}>
          <IconArrowLeft size={16} />
          <span>Back to projects</span>
        </button>

        <div className="detail-topbar-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={refreshProject}
            disabled={loading || refreshing || fundingMilestoneId !== null}
          >
            <IconRefresh size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {headerProject ? (
        <header className="detail-header-card">
          <div className="detail-header-top">
            <div className="detail-header-identity">
              <span className="project-card-icon-box" aria-hidden="true">
                <ProjectIcon icon={icon} size={18} />
              </span>
              <span className="status-tag">{headerProject.status}</span>
            </div>

            <div className="detail-header-controls">
              <span className="detail-sim-note">
                <IconShield size={13} />
                <span>Simulated escrow</span>
              </span>

              {isClient && project && !showEditProject ? (
                <>
                  <button
                    ref={editProjectBtnRef}
                    type="button"
                    className="btn-utility btn-xs"
                    onClick={() => {
                      setConfirmingDeleteProject(false)
                      setProjectActionError('')
                      setNotice('')
                      setShowEditProject(true)
                    }}
                  >
                    Edit project
                  </button>
                  <button
                    ref={deleteProjectBtnRef}
                    type="button"
                    className="btn-utility btn-xs"
                    onClick={() => {
                      setShowEditProject(false)
                      setProjectActionError('')
                      setNotice('')
                      setConfirmingDeleteProject(true)
                    }}
                    disabled={hasFundedEscrow}
                    title={
                      hasFundedEscrow
                        ? 'Unavailable while simulated escrow is funded'
                        : 'Delete project'
                    }
                  >
                    Delete
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <h1 className="workspace-heading">{headerProject.title}</h1>

          <dl className="detail-meta">
            <div className="detail-meta-item">
              <dt>Client</dt>
              <dd>{headerProject.client_name || '—'}</dd>
            </div>
            <div className="detail-meta-item">
              <dt>Freelancer</dt>
              <dd>{headerProject.freelancer_name || '—'}</dd>
            </div>
            <div className="detail-meta-item">
              <dt>Created</dt>
              <dd className="tabular-nums detail-date">
                {formatShortDate(headerProject.created_at)}
              </dd>
            </div>
          </dl>

          {headerProject.description ? (
            <p className="detail-description">{headerProject.description}</p>
          ) : null}

          {isClient && project && hasFundedEscrow ? (
            <p className="field-hint">
              Delete unavailable while simulated escrow is funded.
            </p>
          ) : null}

          {project && progress.total > 0 ? (
            <div className="detail-progress-row">
              <div className="progress-label-row tabular-nums">
                <span>
                  {progress.approved} of {progress.total} milestones approved
                </span>
                <span className="progress-pct">{progress.percent}%</span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Milestone approval progress"
              >
                <span
                  className="progress-fill"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          ) : null}

          {isClient && confirmingDeleteProject ? (
            <div
              className="inline-confirm"
              role="region"
              aria-label="Confirm project deletion"
            >
              <p className="inline-confirm-copy">
                Permanently delete <strong>{headerProject.title}</strong> and
                its milestones, submissions, reviews, and time entries?
              </p>
              <div className="inline-confirm-actions">
                <button
                  ref={deleteProjectCancelRef}
                  type="button"
                  className="btn-utility"
                  onClick={() => {
                    setConfirmingDeleteProject(false)
                    setProjectActionError('')
                    requestAnimationFrame(() =>
                      deleteProjectBtnRef.current?.focus()
                    )
                  }}
                  disabled={deletingProject}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={handleConfirmDeleteProject}
                  disabled={deletingProject}
                >
                  {deletingProject ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      <span>Deleting…</span>
                    </>
                  ) : (
                    'Delete project'
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {projectActionError ? (
            <div className="alert alert-error milestone-alert" role="alert">
              <span className="alert-text">{projectActionError}</span>
            </div>
          ) : null}
        </header>
      ) : null}

      {isClient && project && showEditProject ? (
        <EditProjectPanel
          project={project}
          canReassignFreelancer={canReassignFreelancer}
          onClose={() => {
            setShowEditProject(false)
            requestAnimationFrame(() => editProjectBtnRef.current?.focus())
          }}
          onSaved={() => {
            setShowEditProject(false)
            setNotice('Project updated.')
            silentRefreshProject()
            requestAnimationFrame(() => editProjectBtnRef.current?.focus())
          }}
        />
      ) : null}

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

      {loading && !project ? (
        <div className="detail-loading" role="status" aria-live="polite">
          <div className="kpi-grid-skeleton" aria-hidden="true">
            <div className="kpi-card-skeleton" />
            <div className="kpi-card-skeleton" />
            <div className="kpi-card-skeleton" />
            <div className="kpi-card-skeleton" />
          </div>
          <div className="surface-panel" aria-hidden="true">
            <div className="table-skeleton">
              <div className="skeleton-header" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
            </div>
          </div>
          <span className="sr-only">Loading project details…</span>
        </div>
      ) : error ? (
        <section className="empty-state" role="alert">
          <h2 className="empty-state-title">Could not load project</h2>
          <p className="empty-state-copy">{error}</p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={refreshProject}
            >
              Retry
            </button>
            <button type="button" className="btn-utility" onClick={onBack}>
              Back to projects
            </button>
          </div>
        </section>
      ) : project ? (
        <>
          <section aria-label="Project financial and time summary">
            <dl className="kpi-grid">
              <div className="kpi-card">
                <dt className="kpi-label">Milestones total</dt>
                <dd className="kpi-dd">
                  <span className="kpi-value tabular-nums">
                    {formatCurrency(milestonesTotal)}
                  </span>
                  <span className="kpi-meta tabular-nums">
                    {formatCount(milestones.length, 'milestone', 'milestones')}
                  </span>
                </dd>
              </div>

              <div className="kpi-card">
                <dt className="kpi-label">Held in simulated escrow</dt>
                <dd className="kpi-dd">
                  <span className="kpi-value tabular-nums">
                    {formatCurrency(heldInEscrow)}
                  </span>
                  <span className="kpi-meta tabular-nums">
                    {fundedMilestones.length} funded
                  </span>
                </dd>
              </div>

              <div className="kpi-card">
                <dt className="kpi-label">Released (simulated)</dt>
                <dd className="kpi-dd">
                  <span className="kpi-value tabular-nums">
                    {formatCurrency(releasedTotal)}
                  </span>
                  <span className="kpi-meta tabular-nums">
                    {releasedMilestones.length} released
                  </span>
                </dd>
              </div>

              <div className="kpi-card">
                <dt className="kpi-label">Logged hours</dt>
                <dd className="kpi-dd">
                  <span className="kpi-value tabular-nums">
                    {formatHours(totalHours)}
                  </span>
                  <span className="kpi-meta tabular-nums">
                    {formatCount(timeEntries.length, 'entry', 'entries')}
                  </span>
                </dd>
              </div>
            </dl>
            <p className="kpi-disclaimer">
              Escrow balances and funding are simulated for demonstration. No
              real money is processed.
            </p>
          </section>

          <section
            className="detail-section"
            aria-labelledby="milestones-heading"
          >
            <div className="section-header">
              <div className="section-heading-row">
                <h2 id="milestones-heading" className="section-title">
                  Milestones
                </h2>
                <span className="count-text tabular-nums">
                  {formatCount(milestones.length, 'milestone', 'milestones')}
                </span>
              </div>

              {isClient && !showCreateMilestone ? (
                <button
                  ref={newMilestoneBtnRef}
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => {
                    setNotice('')
                    setConfirmingMilestoneId(null)
                    setEditingMilestoneId(null)
                    setShowCreateMilestone(true)
                  }}
                >
                  <IconPlus size={15} />
                  <span>New milestone</span>
                </button>
              ) : null}
            </div>

            {isClient && showCreateMilestone ? (
              <MilestoneFormPanel
                heading="New milestone"
                subtitle="Define scope, USD amount, and optional due date. New milestones start unfunded."
                submitLabel="Create milestone"
                savingLabel="Creating milestone…"
                amountLocked={false}
                onClose={() => {
                  setShowCreateMilestone(false)
                  requestAnimationFrame(() =>
                    newMilestoneBtnRef.current?.focus()
                  )
                }}
                onSubmitPayload={handleCreateMilestone}
              />
            ) : null}

            {milestones.length === 0 ? (
              <div className="empty-state">
                <h3 className="empty-state-title">No milestones yet</h3>
                <p className="empty-state-copy">
                  {isClient
                    ? 'Add your first milestone to set scope, USD amount, and fund simulated escrow.'
                    : 'Milestones appear here once the client adds them to this project.'}
                </p>
              </div>
            ) : (
              <ul className="milestone-cards-stack">
                {milestones.map((milestone) => {
                  const escrowLabel = getEscrowStatusLabel(
                    milestone.escrow_status
                  )
                  const isUnfundedPending =
                    milestone.status === 'Pending' &&
                    milestone.escrow_status === null
                  const canFund = isClient && isUnfundedPending
                  const canDeleteMilestone = isClient && isUnfundedPending
                  const isEditing = editingMilestoneId === milestone.id
                  const isConfirmingFund =
                    confirmingMilestoneId === milestone.id
                  const isFunding = fundingMilestoneId === milestone.id
                  const isConfirmingDelete =
                    confirmingDeleteMilestoneId === milestone.id
                  const isDeletingMilestone =
                    deletingMilestoneId === milestone.id
                  const milestoneFundError = fundErrors[milestone.id]
                  const milestoneActionError =
                    milestoneActionErrors[milestone.id]
                  const cue = getNextActionCue(milestone, isClient)

                  return (
                    <li key={milestone.id} className="milestone-card">
                      {isClient && isEditing ? (
                        <MilestoneFormPanel
                          heading="Edit milestone"
                          subtitle={
                            isUnfundedPending
                              ? 'Update milestone details before funding simulated escrow.'
                              : 'Amount is locked after simulated escrow is funded.'
                          }
                          submitLabel="Save changes"
                          savingLabel="Saving…"
                          initialMilestone={milestone}
                          amountLocked={!isUnfundedPending}
                          onClose={() => {
                            setEditingMilestoneId(null)
                            requestAnimationFrame(() =>
                              editMilestoneRefs.current[milestone.id]?.focus()
                            )
                          }}
                          onSubmitPayload={(payload) =>
                            handleUpdateMilestone(milestone, payload)
                          }
                        />
                      ) : (
                        <>
                          <div className="milestone-top">
                            <div className="milestone-title-group">
                              <h3 className="milestone-title">
                                {milestone.title}
                              </h3>
                              <div className="milestone-badges">
                                <span className="status-tag">
                                  {milestone.status}
                                </span>
                                <span className="status-tag">
                                  Simulated escrow: {escrowLabel}
                                </span>
                              </div>
                            </div>

                            <div className="milestone-right-group">
                              <p className="milestone-amount tabular-nums">
                                {formatCurrency(milestone.amount)}
                              </p>
                              {isClient ? (
                                <div className="row-actions-group">
                                  <button
                                    ref={(el) => {
                                      editMilestoneRefs.current[milestone.id] =
                                        el
                                    }}
                                    type="button"
                                    className="row-link-btn"
                                    onClick={() => {
                                      setConfirmingMilestoneId(null)
                                      setConfirmingDeleteMilestoneId(null)
                                      setShowCreateMilestone(false)
                                      setEditingMilestoneId(milestone.id)
                                    }}
                                  >
                                    Edit
                                  </button>
                                  {canDeleteMilestone ? (
                                    <button
                                      ref={(el) => {
                                        deleteMilestoneRefs.current[
                                          milestone.id
                                        ] = el
                                      }}
                                      type="button"
                                      className="row-link-btn is-muted-danger"
                                      onClick={() => {
                                        setConfirmingMilestoneId(null)
                                        setEditingMilestoneId(null)
                                        setMilestoneActionErrors((prev) => {
                                          const next = { ...prev }
                                          delete next[milestone.id]
                                          return next
                                        })
                                        setConfirmingDeleteMilestoneId(
                                          milestone.id
                                        )
                                      }}
                                    >
                                      Delete
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          </div>

                          {milestone.description ? (
                            <p className="milestone-description">
                              {milestone.description}
                            </p>
                          ) : null}

                          <div className="milestone-meta-row">
                            <span className="milestone-meta-item tabular-nums">
                              {milestone.due_date
                                ? `Due ${formatDateOnly(milestone.due_date)}`
                                : 'No due date'}
                            </span>
                            {milestone.funded_at ? (
                              <span className="milestone-meta-item tabular-nums">
                                Funded {formatShortDate(milestone.funded_at)}
                              </span>
                            ) : null}
                            {milestone.released_at ? (
                              <span className="milestone-meta-item tabular-nums">
                                Released {formatShortDate(milestone.released_at)}
                              </span>
                            ) : null}
                          </div>

                          {milestoneFundError ? (
                            <div
                              className="alert alert-error milestone-alert"
                              role="alert"
                            >
                              <span className="alert-text">
                                {milestoneFundError}
                              </span>
                            </div>
                          ) : null}

                          {milestoneActionError ? (
                            <div
                              className="alert alert-error milestone-alert"
                              role="alert"
                            >
                              <span className="alert-text">
                                {milestoneActionError}
                              </span>
                            </div>
                          ) : null}

                          {canDeleteMilestone && isConfirmingDelete ? (
                            <div
                              className="inline-confirm"
                              role="region"
                              aria-label={`Confirm deletion of ${milestone.title}`}
                            >
                              <p className="inline-confirm-copy">
                                Delete pending milestone{' '}
                                <strong>{milestone.title}</strong>?
                              </p>
                              <div className="inline-confirm-actions">
                                <button
                                  ref={deleteMilestoneCancelRef}
                                  type="button"
                                  className="btn-utility"
                                  onClick={() => {
                                    setConfirmingDeleteMilestoneId(null)
                                    requestAnimationFrame(() =>
                                      deleteMilestoneRefs.current[
                                        milestone.id
                                      ]?.focus()
                                    )
                                  }}
                                  disabled={isDeletingMilestone}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-danger"
                                  onClick={() =>
                                    handleConfirmDeleteMilestone(milestone)
                                  }
                                  disabled={isDeletingMilestone}
                                >
                                  {isDeletingMilestone ? (
                                    <>
                                      <span
                                        className="spinner"
                                        aria-hidden="true"
                                      />
                                      <span>Deleting…</span>
                                    </>
                                  ) : (
                                    'Delete milestone'
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          <div className="milestone-footer">
                            <p className="milestone-cue">{cue}</p>

                            {canFund && !isConfirmingFund ? (
                              <button
                                ref={(el) => {
                                  fundTriggerRefs.current[milestone.id] = el
                                }}
                                type="button"
                                className="btn-primary btn-compact"
                                onClick={() => {
                                  setNotice('')
                                  setConfirmingDeleteMilestoneId(null)
                                  setFundErrors((prev) => {
                                    const next = { ...prev }
                                    delete next[milestone.id]
                                    return next
                                  })
                                  setConfirmingMilestoneId(milestone.id)
                                }}
                                disabled={fundingMilestoneId !== null}
                              >
                                Fund simulated escrow
                              </button>
                            ) : null}
                          </div>

                          {canFund && isConfirmingFund ? (
                            <div
                              className="inline-confirm"
                              role="region"
                              aria-label={`Confirm simulated escrow funding for ${milestone.title}`}
                            >
                              <p className="inline-confirm-copy">
                                This records{' '}
                                <strong className="tabular-nums">
                                  {formatCurrency(milestone.amount)}
                                </strong>{' '}
                                as funded in the simulated escrow ledger. No
                                real money is charged.
                              </p>
                              <div className="inline-confirm-actions">
                                <button
                                  ref={confirmCancelBtnRef}
                                  type="button"
                                  className="btn-utility"
                                  onClick={() => {
                                    setConfirmingMilestoneId(null)
                                    requestAnimationFrame(() =>
                                      fundTriggerRefs.current[
                                        milestone.id
                                      ]?.focus()
                                    )
                                  }}
                                  disabled={isFunding}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-primary btn-compact"
                                  onClick={() => handleConfirmFund(milestone)}
                                  disabled={isFunding}
                                >
                                  {isFunding ? (
                                    <>
                                      <span
                                        className="spinner"
                                        aria-hidden="true"
                                      />
                                      <span>Funding…</span>
                                    </>
                                  ) : (
                                    `Confirm funding (${formatCurrency(
                                      milestone.amount
                                    )} simulated)`
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          <MilestoneDrawer
                            milestone={milestone}
                            user={user}
                            onMilestoneUpdated={silentRefreshProject}
                          />
                        </>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section
            className="detail-section"
            aria-labelledby="time-entries-heading"
          >
            <div className="section-header">
              <div className="section-heading-row">
                <h2 id="time-entries-heading" className="section-title">
                  Time entries
                </h2>
                <span className="count-text tabular-nums">
                  {formatHours(totalHours)} total
                </span>
              </div>

              {isFreelancer && !showLogTime ? (
                <button
                  ref={logTimeBtnRef}
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => {
                    setTimeNotice('')
                    setTimeActionError('')
                    setEditingTimeEntryId(null)
                    setConfirmingDeleteTimeId(null)
                    setShowLogTime(true)
                  }}
                >
                  <IconClock size={15} />
                  <span>Log time</span>
                </button>
              ) : null}
            </div>

            {timeNotice ? (
              <div className="inline-notice" role="status" aria-live="polite">
                <span>{timeNotice}</span>
                <button
                  type="button"
                  className="notice-dismiss"
                  onClick={() => setTimeNotice('')}
                  aria-label="Dismiss notification"
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            {timeActionError ? (
              <div className="alert alert-error settings-alert" role="alert">
                <span className="alert-text">{timeActionError}</span>
              </div>
            ) : null}

            {isFreelancer && showLogTime ? (
              <TimeEntryForm
                heading="Log time"
                subtitle="Record hours worked against this project."
                submitLabel="Save time entry"
                savingLabel="Saving entry…"
                onCancel={() => {
                  setShowLogTime(false)
                  requestAnimationFrame(() => logTimeBtnRef.current?.focus())
                }}
                onSubmitPayload={handleCreateTimeEntry}
              />
            ) : null}

            {timeEntries.length === 0 ? (
              <div className="empty-state empty-state-compact">
                <p className="empty-state-copy">
                  {isClient
                    ? 'No time entries logged yet.'
                    : 'No time entries logged yet. Use Log time to record your hours.'}
                </p>
              </div>
            ) : (
              <div className="surface-panel">
                <table
                  className={`data-table time-table${
                    isFreelancer ? ' has-row-actions' : ''
                  }`}
                >
                  <caption className="sr-only">
                    Logged time entries ({formatHours(totalHours)} total)
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Description</th>
                      <th scope="col" className="col-hours">
                        Hours
                      </th>
                      {isFreelancer ? (
                        <th scope="col" className="col-row-actions">
                          <span className="sr-only">Actions</span>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {timeEntries.map((entry) => {
                      const canManage =
                        isFreelancer && entry.freelancer_id === user.id
                      const isEditing = editingTimeEntryId === entry.id
                      const isConfirmingDelete =
                        confirmingDeleteTimeId === entry.id
                      const isDeleting = deletingTimeId === entry.id

                      return (
                        <Fragment key={entry.id}>
                          <tr>
                            <td
                              className="cell-date tabular-nums"
                              data-label="Date"
                            >
                              {formatDateOnly(entry.work_date)}
                            </td>
                            <td
                              className="cell-entry-desc"
                              data-label="Description"
                            >
                              {entry.description}
                            </td>
                            <td
                              className="cell-hours tabular-nums"
                              data-label="Hours"
                            >
                              {formatHours(entry.hours)}
                            </td>
                            {isFreelancer ? (
                              <td className="cell-action">
                                {canManage && !isConfirmingDelete && !isEditing ? (
                                  <div className="row-actions-group">
                                    <button
                                      ref={(el) => {
                                        editTimeRefs.current[entry.id] = el
                                      }}
                                      type="button"
                                      className="row-link-btn"
                                      onClick={() => {
                                        setShowLogTime(false)
                                        setConfirmingDeleteTimeId(null)
                                        setTimeActionError('')
                                        setTimeNotice('')
                                        setEditingTimeEntryId(entry.id)
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      ref={(el) => {
                                        deleteTimeRefs.current[entry.id] = el
                                      }}
                                      type="button"
                                      className="row-link-btn is-muted-danger"
                                      onClick={() => {
                                        setShowLogTime(false)
                                        setEditingTimeEntryId(null)
                                        setTimeActionError('')
                                        setTimeNotice('')
                                        setConfirmingDeleteTimeId(entry.id)
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                ) : null}
                              </td>
                            ) : null}
                          </tr>

                          {canManage && isEditing ? (
                            <tr className="inline-confirm-row">
                              <td colSpan={4}>
                                <TimeEntryForm
                                  key={entry.id}
                                  heading="Edit time entry"
                                  submitLabel="Save changes"
                                  savingLabel="Saving…"
                                  initialEntry={entry}
                                  onCancel={() => {
                                    setEditingTimeEntryId(null)
                                    requestAnimationFrame(() =>
                                      editTimeRefs.current[entry.id]?.focus()
                                    )
                                  }}
                                  onSubmitPayload={(payload) =>
                                    handleUpdateTimeEntry(entry, payload)
                                  }
                                />
                              </td>
                            </tr>
                          ) : null}

                          {canManage && isConfirmingDelete ? (
                            <tr className="inline-confirm-row">
                              <td colSpan={4}>
                                <div
                                  className="inline-confirm"
                                  role="region"
                                  aria-label="Confirm time entry deletion"
                                >
                                  <p className="inline-confirm-copy">
                                    Delete this{' '}
                                    <strong className="tabular-nums">
                                      {formatHours(entry.hours)}
                                    </strong>{' '}
                                    entry from{' '}
                                    <span className="nowrap-inline tabular-nums">
                                      {formatDateOnly(entry.work_date)}
                                    </span>
                                    ?
                                  </p>
                                  <div className="inline-confirm-actions">
                                    <button
                                      ref={deleteTimeCancelRef}
                                      type="button"
                                      className="btn-utility"
                                      onClick={() => {
                                        setConfirmingDeleteTimeId(null)
                                        requestAnimationFrame(() =>
                                          deleteTimeRefs.current[
                                            entry.id
                                          ]?.focus()
                                        )
                                      }}
                                      disabled={isDeleting}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-danger"
                                      onClick={() =>
                                        handleConfirmDeleteTimeEntry(entry)
                                      }
                                      disabled={isDeleting}
                                    >
                                      {isDeleting ? (
                                        <>
                                          <span
                                            className="spinner"
                                            aria-hidden="true"
                                          />
                                          <span>Deleting…</span>
                                        </>
                                      ) : (
                                        'Delete entry'
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2} className="time-total-label">
                        Total logged
                      </td>
                      <td className="time-total-value tabular-nums">
                        {formatHours(totalHours)}
                      </td>
                      {isFreelancer ? <td /> : null}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
