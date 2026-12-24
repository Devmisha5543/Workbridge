import { useEffect, useId, useRef, useState } from 'react'
import { apiRequest } from '../api.js'
import {
  formatCurrency,
  formatDateOnly,
  formatHours,
  formatShortDate,
  getEscrowStatusLabel,
  getProjectIcon,
  getProjectProgress,
  getTodayDateInput,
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

const MAX_TITLE_LENGTH = 150
const MAX_AMOUNT = 99999999.99
const MAX_HOURS = 999.99
const MAX_TIME_DESC_LENGTH = 255

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

function validateMilestoneForm({ title, amount, dueDate }) {
  const errors = {}
  const cleanTitle = title.trim()

  if (!cleanTitle) {
    errors.title = 'Enter a milestone title.'
  } else if (cleanTitle.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }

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

  const trimmedDate = String(dueDate).trim()
  if (trimmedDate && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    errors.dueDate = 'Choose a valid calendar date.'
  }

  return errors
}

function validateTimeEntryForm({ workDate, hours, description }) {
  const errors = {}
  const trimmedDate = String(workDate).trim()

  if (!trimmedDate || !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    errors.workDate = 'Select a valid work date.'
  }

  const trimmedHours = String(hours).trim()
  if (!trimmedHours) {
    errors.hours = 'Enter hours worked.'
  } else {
    const parsedHours = Number(trimmedHours)
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      errors.hours = 'Enter hours greater than 0.'
    } else if (Number(parsedHours.toFixed(2)) <= 0) {
      errors.hours = 'Enter at least 0.01 hours.'
    } else if (parsedHours > MAX_HOURS) {
      errors.hours = 'Hours must be 999.99 or less.'
    }
  }

  const cleanDescription = description.trim()
  if (!cleanDescription) {
    errors.description = 'Describe the work completed.'
  } else if (cleanDescription.length > MAX_TIME_DESC_LENGTH) {
    errors.description = `Keep the description to ${MAX_TIME_DESC_LENGTH} characters or fewer.`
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

function CreateMilestonePanel({ projectId, onClose, onCreated }) {
  const idPrefix = useId()
  const titleRef = useRef(null)
  const amountRef = useRef(null)
  const dueDateRef = useRef(null)

  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [description, setDescription] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const headingId = `${idPrefix}-heading`
  const titleId = `${idPrefix}-title`
  const titleErrorId = `${idPrefix}-title-error`
  const amountId = `${idPrefix}-amount`
  const amountErrorId = `${idPrefix}-amount-error`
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

  function handleBlur(field) {
    if (submitting) return
    const errors = validateMilestoneForm({ title, amount, dueDate })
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
    if (submitting) return

    setSubmitError('')
    const errors = validateMilestoneForm({ title, amount, dueDate })

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.title) {
        titleRef.current?.focus()
      } else if (errors.amount) {
        amountRef.current?.focus()
      } else if (errors.dueDate) {
        dueDateRef.current?.focus()
      }
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const cleanTitle = title.trim()
    const cleanDescription = description.trim()
    const cleanAmount = Number(Number(amount).toFixed(2))
    const cleanDueDate = dueDate.trim() || null

    try {
      const created = await apiRequest(`/api/projects/${projectId}/milestones`, {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle,
          description: cleanDescription,
          amount: cleanAmount,
          dueDate: cleanDueDate,
        }),
      })
      onCreated(created?.title || cleanTitle)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not create milestone. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="create-panel" aria-labelledby={headingId}>
      <div className="create-panel-header">
        <div>
          <h3 id={headingId} className="create-panel-title">
            New milestone
          </h3>
          <p className="create-panel-subtitle">
            Define scope, USD amount, and optional due date. New milestones
            start unfunded.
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
              onBlur={() => handleBlur('amount')}
              aria-invalid={fieldErrors.amount ? 'true' : undefined}
              aria-describedby={fieldErrors.amount ? amountErrorId : undefined}
            />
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
              onBlur={() => handleBlur('dueDate')}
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
                <span>Creating milestone…</span>
              </>
            ) : (
              'Create milestone'
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

function LogTimePanel({ projectId, onClose, onCreated }) {
  const idPrefix = useId()
  const workDateRef = useRef(null)
  const hoursRef = useRef(null)
  const descriptionRef = useRef(null)

  const [workDate, setWorkDate] = useState(() => getTodayDateInput())
  const [hours, setHours] = useState('')
  const [description, setDescription] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const headingId = `${idPrefix}-heading`
  const workDateId = `${idPrefix}-work-date`
  const workDateErrorId = `${idPrefix}-work-date-error`
  const hoursId = `${idPrefix}-hours`
  const hoursErrorId = `${idPrefix}-hours-error`
  const descriptionId = `${idPrefix}-description`
  const descriptionErrorId = `${idPrefix}-description-error`

  useEffect(() => {
    hoursRef.current?.focus()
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

  function handleBlur(field) {
    if (submitting) return
    const errors = validateTimeEntryForm({ workDate, hours, description })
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
    if (submitting) return

    setSubmitError('')
    const errors = validateTimeEntryForm({ workDate, hours, description })

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.workDate) {
        workDateRef.current?.focus()
      } else if (errors.hours) {
        hoursRef.current?.focus()
      } else if (errors.description) {
        descriptionRef.current?.focus()
      }
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const cleanWorkDate = workDate.trim()
    const cleanHours = Number(Number(hours).toFixed(2))
    const cleanDescription = description.trim()

    try {
      await apiRequest(`/api/projects/${projectId}/time-entries`, {
        method: 'POST',
        body: JSON.stringify({
          workDate: cleanWorkDate,
          hours: cleanHours,
          description: cleanDescription,
        }),
      })
      onCreated(cleanHours)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not log time entry. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="create-panel" aria-labelledby={headingId}>
      <div className="create-panel-header">
        <div>
          <h3 id={headingId} className="create-panel-title">
            Log time
          </h3>
          <p className="create-panel-subtitle">
            Record hours worked against this project.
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
        <div className="time-form-grid">
          <div className="field-group">
            <label className="field-label" htmlFor={workDateId}>
              Work date
            </label>
            <input
              ref={workDateRef}
              id={workDateId}
              name="workDate"
              type="date"
              autoComplete="off"
              className={`text-input tabular-nums${
                fieldErrors.workDate ? ' is-invalid' : ''
              }`}
              value={workDate}
              onChange={(e) => {
                setWorkDate(e.target.value)
                clearFieldError('workDate')
              }}
              onBlur={() => handleBlur('workDate')}
              aria-invalid={fieldErrors.workDate ? 'true' : undefined}
              aria-describedby={
                fieldErrors.workDate ? workDateErrorId : undefined
              }
            />
            {fieldErrors.workDate ? (
              <p id={workDateErrorId} className="field-error" role="alert">
                {fieldErrors.workDate}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={hoursId}>
              Hours
            </label>
            <input
              ref={hoursRef}
              id={hoursId}
              name="hours"
              type="number"
              inputMode="decimal"
              step="0.25"
              min="0.01"
              max={MAX_HOURS}
              autoComplete="off"
              placeholder="2.50"
              className={`text-input tabular-nums${
                fieldErrors.hours ? ' is-invalid' : ''
              }`}
              value={hours}
              onChange={(e) => {
                setHours(e.target.value)
                clearFieldError('hours')
              }}
              onBlur={() => handleBlur('hours')}
              aria-invalid={fieldErrors.hours ? 'true' : undefined}
              aria-describedby={fieldErrors.hours ? hoursErrorId : undefined}
            />
            {fieldErrors.hours ? (
              <p id={hoursErrorId} className="field-error" role="alert">
                {fieldErrors.hours}
              </p>
            ) : null}
          </div>

          <div className="field-group field-span-desc">
            <label className="field-label" htmlFor={descriptionId}>
              Description
            </label>
            <input
              ref={descriptionRef}
              id={descriptionId}
              name="description"
              type="text"
              autoComplete="off"
              placeholder="Drafted wireframes and responsive grid"
              className={`text-input${
                fieldErrors.description ? ' is-invalid' : ''
              }`}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                clearFieldError('description')
              }}
              onBlur={() => handleBlur('description')}
              aria-invalid={fieldErrors.description ? 'true' : undefined}
              aria-describedby={
                fieldErrors.description ? descriptionErrorId : undefined
              }
            />
            {fieldErrors.description ? (
              <p id={descriptionErrorId} className="field-error" role="alert">
                {fieldErrors.description}
              </p>
            ) : null}
          </div>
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
                <span>Saving entry…</span>
              </>
            ) : (
              'Save time entry'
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
  user,
  onBack,
  onProjectUpdated,
}) {
  const isClient = user.role === 'client'
  const isFreelancer = user.role === 'freelancer'
  const newMilestoneBtnRef = useRef(null)
  const logTimeBtnRef = useRef(null)
  const confirmCancelBtnRef = useRef(null)
  const fundTriggerRefs = useRef({})
  const activeProjectIdRef = useRef(projectId)

  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)

  const [showCreateMilestone, setShowCreateMilestone] = useState(false)
  const [showLogTime, setShowLogTime] = useState(false)
  const [notice, setNotice] = useState('')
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
    if (confirmingMilestoneId === null || fundingMilestoneId !== null) return

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        const targetId = confirmingMilestoneId
        setConfirmingMilestoneId(null)
        requestAnimationFrame(() => {
          fundTriggerRefs.current[targetId]?.focus()
        })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmingMilestoneId, fundingMilestoneId])

  function refreshProject() {
    if (project) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError('')
    setFetchVersion((version) => version + 1)
    onProjectUpdated?.(projectId)
  }

  function silentRefreshProject() {
    setRefreshing(true)
    setFetchVersion((version) => version + 1)
    onProjectUpdated?.(projectId)
  }

  function handleOpenCreateMilestone() {
    setNotice('')
    setConfirmingMilestoneId(null)
    setShowCreateMilestone(true)
  }

  function handleCloseCreateMilestone() {
    setShowCreateMilestone(false)
    requestAnimationFrame(() => {
      newMilestoneBtnRef.current?.focus()
    })
  }

  function handleMilestoneCreated(milestoneTitle) {
    setShowCreateMilestone(false)
    setNotice(`Added milestone “${milestoneTitle}” (unfunded).`)
    silentRefreshProject()
    requestAnimationFrame(() => {
      newMilestoneBtnRef.current?.focus()
    })
  }

  function handleOpenLogTime() {
    setTimeNotice('')
    setShowLogTime(true)
  }

  function handleCloseLogTime() {
    setShowLogTime(false)
    requestAnimationFrame(() => {
      logTimeBtnRef.current?.focus()
    })
  }

  function handleTimeLogged(hoursLogged) {
    setShowLogTime(false)
    setTimeNotice(`Logged ${formatHours(hoursLogged)}.`)
    silentRefreshProject()
    requestAnimationFrame(() => {
      logTimeBtnRef.current?.focus()
    })
  }

  function handleStartFund(milestoneId) {
    setNotice('')
    setFundErrors((prev) => {
      const next = { ...prev }
      delete next[milestoneId]
      return next
    })
    setConfirmingMilestoneId(milestoneId)
  }

  function handleCancelFund(milestoneId) {
    if (fundingMilestoneId === milestoneId) return
    setConfirmingMilestoneId(null)
    requestAnimationFrame(() => {
      fundTriggerRefs.current[milestoneId]?.focus()
    })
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

  const headerProject =
    project || (initialProject?.id === projectId ? initialProject : null)
  const icon = getProjectIcon(projectId)
  const milestones = Array.isArray(project?.milestones)
    ? project.milestones
    : []
  const timeEntries = Array.isArray(project?.timeEntries)
    ? project.timeEntries
    : []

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

      {headerProject ? (
        <header className="detail-header-card">
          <div className="detail-header-top">
            <div className="detail-header-identity">
              <span className="project-card-icon-box" aria-hidden="true">
                <ProjectIcon icon={icon} size={18} />
              </span>
              <span className="status-tag">{headerProject.status}</span>
            </div>
            <span className="detail-sim-note">
              <IconShield size={13} />
              <span>Simulated escrow</span>
            </span>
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
        </header>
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
                  onClick={handleOpenCreateMilestone}
                >
                  <IconPlus size={15} />
                  <span>New milestone</span>
                </button>
              ) : null}
            </div>

            {isClient && showCreateMilestone ? (
              <CreateMilestonePanel
                projectId={project.id}
                onClose={handleCloseCreateMilestone}
                onCreated={handleMilestoneCreated}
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
                {isClient && !showCreateMilestone ? (
                  <div className="empty-state-actions">
                    <button
                      type="button"
                      className="btn-primary btn-compact"
                      onClick={handleOpenCreateMilestone}
                    >
                      <IconPlus size={15} />
                      <span>New milestone</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <ul className="milestone-cards-stack">
                {milestones.map((milestone) => {
                  const escrowLabel = getEscrowStatusLabel(milestone.escrow_status)
                  const canFund =
                    isClient &&
                    milestone.status === 'Pending' &&
                    milestone.escrow_status === null
                  const isConfirming = confirmingMilestoneId === milestone.id
                  const isFunding = fundingMilestoneId === milestone.id
                  const milestoneFundError = fundErrors[milestone.id]
                  const cue = getNextActionCue(milestone, isClient)

                  return (
                    <li key={milestone.id} className="milestone-card">
                      <div className="milestone-top">
                        <div className="milestone-title-group">
                          <h3 className="milestone-title">{milestone.title}</h3>
                          <div className="milestone-badges">
                            <span className="status-tag">{milestone.status}</span>
                            <span className="status-tag">
                              Simulated escrow: {escrowLabel}
                            </span>
                          </div>
                        </div>

                        <p className="milestone-amount tabular-nums">
                          {formatCurrency(milestone.amount)}
                        </p>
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
                          <span className="alert-text">{milestoneFundError}</span>
                        </div>
                      ) : null}

                      <div className="milestone-footer">
                        <p className="milestone-cue">{cue}</p>

                        {canFund && !isConfirming ? (
                          <button
                            ref={(el) => {
                              fundTriggerRefs.current[milestone.id] = el
                            }}
                            type="button"
                            className="btn-primary btn-compact"
                            onClick={() => handleStartFund(milestone.id)}
                            disabled={fundingMilestoneId !== null}
                          >
                            Fund simulated escrow
                          </button>
                        ) : null}
                      </div>

                      {canFund && isConfirming ? (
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
                            as funded in the simulated escrow ledger. No real
                            money is charged.
                          </p>
                          <div className="inline-confirm-actions">
                            <button
                              ref={confirmCancelBtnRef}
                              type="button"
                              className="btn-utility"
                              onClick={() => handleCancelFund(milestone.id)}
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
                                  <span className="spinner" aria-hidden="true" />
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
                  onClick={handleOpenLogTime}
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

            {isFreelancer && showLogTime ? (
              <LogTimePanel
                projectId={project.id}
                onClose={handleCloseLogTime}
                onCreated={handleTimeLogged}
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
                <table className="data-table time-table">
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
                    </tr>
                  </thead>
                  <tbody>
                    {timeEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="cell-date tabular-nums" data-label="Date">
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
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2} className="time-total-label">
                        Total logged
                      </td>
                      <td className="time-total-value tabular-nums">
                        {formatHours(totalHours)}
                      </td>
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
