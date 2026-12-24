import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiDownload, apiRequest } from '../api.js'
import {
  formatBudgetRange,
  formatCurrency,
  formatDateOnly,
  formatFileSize,
  formatHourlyRate,
  formatPaymentEstimate,
  formatShortDate,
  isSafeHttpUrl,
  parseSkillsList,
} from '../format.js'
import { EASE_OUT, TRANSITION_UI } from '../motionTokens.js'
import {
  IconExternalLink,
  IconPaperclip,
  IconPlus,
  IconRefresh,
  IconUserCheck,
} from './Icons.jsx'
import { JobDetailView } from './JobDetailView.jsx'
import { UserAvatar } from './UserAvatar.jsx'

const CATEGORY_SUGGESTIONS = [
  'Web Development',
  'Design',
  'Writing',
  'Mobile',
  'Data',
  'Marketing',
  'Other',
]

const MAX_TITLE_LENGTH = 150
const MAX_CATEGORY_LENGTH = 60
const MAX_SKILLS_LENGTH = 255
const MAX_DESCRIPTION_LENGTH = 5000
const MAX_BUDGET = 999999.99
const MAX_EST_HOURS = 9999.99

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

function normalizeDateInput(value) {
  if (!value) return ''
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value).trim())
  return match ? match[1] : ''
}

function computeInitialMilestoneDetails(job, proposedAmount) {
  const quote = Number(proposedAmount)
  const isHourly = job.payment_type === 'Hourly'
  const estHours = Number(job.estimated_hours)
  if (isHourly && Number.isFinite(estHours) && estHours > 0) {
    const calculated = Number((quote * estHours).toFixed(2))
    if (Number.isFinite(calculated) && calculated > 0 && calculated <= 99999999.99) {
      return {
        amount: calculated,
        label: `${formatCurrency(calculated)} (${formatCurrency(quote)}/hr × ${estHours} hrs)`,
      }
    }
  }
  return {
    amount: quote,
    label: isHourly
      ? `${formatCurrency(quote)} (quoted hourly rate; set estimated hours to auto-multiply)`
      : formatCurrency(quote),
  }
}

function validateJobForm({
  title,
  category,
  skills,
  paymentType,
  estimatedHours,
  budgetMin,
  budgetMax,
  deadline,
  description,
}) {
  const errors = {}
  const cleanTitle = title.trim()
  const cleanCategory = category.trim()
  const cleanSkills = skills.trim()
  const cleanDesc = description.trim()

  if (!cleanTitle) {
    errors.title = 'Enter a job title.'
  } else if (cleanTitle.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }

  if (!cleanCategory) {
    errors.category = 'Enter or select a category.'
  } else if (cleanCategory.length > MAX_CATEGORY_LENGTH) {
    errors.category = `Keep the category to ${MAX_CATEGORY_LENGTH} characters or fewer.`
  }

  if (cleanSkills.length > MAX_SKILLS_LENGTH) {
    errors.skills = `Keep skills to ${MAX_SKILLS_LENGTH} characters or fewer.`
  }

  if (paymentType === 'Hourly') {
    const rawHours = String(estimatedHours).trim()
    if (rawHours) {
      const val = Number(rawHours)
      if (!Number.isFinite(val) || val < 0.01 || val > MAX_EST_HOURS) {
        errors.estimatedHours = `Enter hours between 0.01 and ${MAX_EST_HOURS}.`
      }
    }
  }

  const rawMin = String(budgetMin).trim()
  const rawMax = String(budgetMax).trim()
  let parsedMin = null
  let parsedMax = null

  if (rawMin) {
    const val = Number(rawMin)
    if (!Number.isFinite(val) || val < 0.01 || val > MAX_BUDGET) {
      errors.budgetMin = 'Enter an amount between $0.01 and $999,999.99.'
    } else {
      parsedMin = Number(val.toFixed(2))
    }
  }

  if (rawMax) {
    const val = Number(rawMax)
    if (!Number.isFinite(val) || val < 0.01 || val > MAX_BUDGET) {
      errors.budgetMax = 'Enter an amount between $0.01 and $999,999.99.'
    } else {
      parsedMax = Number(val.toFixed(2))
    }
  }

  if (parsedMin !== null && parsedMax !== null && parsedMax < parsedMin) {
    errors.budgetMax = 'Maximum must be at least the minimum.'
  }

  const trimmedDeadline = String(deadline).trim()
  if (trimmedDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDeadline)) {
    errors.deadline = 'Choose a valid calendar date.'
  }

  if (!cleanDesc) {
    errors.description = 'Describe the scope and expected deliverables.'
  } else if (cleanDesc.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Keep the description to ${MAX_DESCRIPTION_LENGTH} characters or fewer.`
  }

  return errors
}

function JobFormPanel({
  heading,
  subtitle,
  submitLabel,
  savingLabel,
  initialJob = null,
  onClose,
  onSubmitPayload,
}) {
  const idPrefix = useId()
  const isEditing = Boolean(initialJob)
  const titleRef = useRef(null)
  const categoryRef = useRef(null)
  const skillsRef = useRef(null)
  const hoursRef = useRef(null)
  const budgetMinRef = useRef(null)
  const budgetMaxRef = useRef(null)
  const deadlineRef = useRef(null)
  const descriptionRef = useRef(null)

  const [title, setTitle] = useState(initialJob?.title || '')
  const [category, setCategory] = useState(initialJob?.category || '')
  const [skills, setSkills] = useState(initialJob?.skills || '')
  const [paymentType, setPaymentType] = useState(
    initialJob?.payment_type === 'Hourly' ? 'Hourly' : 'One-time'
  )
  const [estimatedHours, setEstimatedHours] = useState(
    initialJob?.estimated_hours !== null &&
      initialJob?.estimated_hours !== undefined
      ? String(initialJob.estimated_hours)
      : ''
  )
  const [budgetMin, setBudgetMin] = useState(
    initialJob?.budget_min !== null && initialJob?.budget_min !== undefined
      ? String(initialJob.budget_min)
      : ''
  )
  const [budgetMax, setBudgetMax] = useState(
    initialJob?.budget_max !== null && initialJob?.budget_max !== undefined
      ? String(initialJob.budget_max)
      : ''
  )
  const [deadline, setDeadline] = useState(
    normalizeDateInput(initialJob?.deadline)
  )
  const [status, setStatus] = useState(
    initialJob?.status === 'Closed' ? 'Closed' : 'Open'
  )
  const [description, setDescription] = useState(initialJob?.description || '')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isHourly = paymentType === 'Hourly'
  const headingId = `${idPrefix}-heading`
  const datalistId = `${idPrefix}-categories`
  const titleId = `${idPrefix}-title`
  const categoryId = `${idPrefix}-category`
  const skillsId = `${idPrefix}-skills`
  const paymentTypeId = `${idPrefix}-payment-type`
  const hoursId = `${idPrefix}-hours`
  const budgetMinId = `${idPrefix}-budget-min`
  const budgetMaxId = `${idPrefix}-budget-max`
  const deadlineId = `${idPrefix}-deadline`
  const statusId = `${idPrefix}-status`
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

  function clearError(field) {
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
    const errors = validateJobForm({
      title,
      category,
      skills,
      paymentType,
      estimatedHours,
      budgetMin,
      budgetMax,
      deadline,
      description,
    })

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.title) titleRef.current?.focus()
      else if (errors.category) categoryRef.current?.focus()
      else if (errors.skills) skillsRef.current?.focus()
      else if (errors.estimatedHours) hoursRef.current?.focus()
      else if (errors.budgetMin) budgetMinRef.current?.focus()
      else if (errors.budgetMax) budgetMaxRef.current?.focus()
      else if (errors.deadline) deadlineRef.current?.focus()
      else if (errors.description) descriptionRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const payload = {
      title: title.trim(),
      category: category.trim(),
      skills: skills.trim(),
      paymentType,
      estimatedHours:
        isHourly && String(estimatedHours).trim()
          ? Number(Number(estimatedHours).toFixed(2))
          : null,
      budgetMin: String(budgetMin).trim()
        ? Number(Number(budgetMin).toFixed(2))
        : null,
      budgetMax: String(budgetMax).trim()
        ? Number(Number(budgetMax).toFixed(2))
        : null,
      deadline: String(deadline).trim() || null,
      description: description.trim(),
    }

    if (isEditing) {
      payload.status = status
    }

    try {
      await onSubmitPayload(payload)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not save job. Confirm the backend is running and try again.'
      )
      setSubmitting(false)
    }
  }

  return (
    <section className="create-panel" aria-labelledby={headingId}>
      <div className="create-panel-header">
        <div>
          <h2 id={headingId} className="create-panel-title">
            {heading}
          </h2>
          <p className="create-panel-subtitle">{subtitle}</p>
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

      <form className="create-form" onSubmit={handleSubmit} noValidate>
        {submitError ? (
          <div className="alert alert-error" role="alert">
            <span className="alert-text">{submitError}</span>
          </div>
        ) : null}

        <div className="create-form-grid">
          <div className="field-group">
            <label className="field-label" htmlFor={titleId}>
              Job title
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              placeholder="Build responsive customer portal"
              className={`text-input${fieldErrors.title ? ' is-invalid' : ''}`}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                clearError('title')
              }}
              aria-invalid={fieldErrors.title ? 'true' : undefined}
              disabled={submitting}
            />
            {fieldErrors.title ? (
              <p className="field-error" role="alert">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={categoryId}>
              Category
            </label>
            <input
              ref={categoryRef}
              id={categoryId}
              name="category"
              type="text"
              list={datalistId}
              placeholder="Web Development"
              className={`text-input${fieldErrors.category ? ' is-invalid' : ''}`}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value)
                clearError('category')
              }}
              aria-invalid={fieldErrors.category ? 'true' : undefined}
              disabled={submitting}
            />
            <datalist id={datalistId}>
              {CATEGORY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            {fieldErrors.category ? (
              <p className="field-error" role="alert">
                {fieldErrors.category}
              </p>
            ) : null}
          </div>
        </div>

        <div className={isHourly ? 'job-form-grid-3' : 'create-form-grid'}>
          <div className="field-group">
            <label className="field-label" htmlFor={paymentTypeId}>
              Payment type
            </label>
            <select
              id={paymentTypeId}
              name="paymentType"
              className="text-input select-input"
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value)
                clearError('estimatedHours')
              }}
              disabled={submitting}
            >
              <option value="One-time">One-time</option>
              <option value="Hourly">Hourly</option>
            </select>
          </div>

          {isHourly ? (
            <div className="field-group">
              <label className="field-label" htmlFor={hoursId}>
                Estimated hours{' '}
                <span className="label-optional">(optional)</span>
              </label>
              <input
                ref={hoursRef}
                id={hoursId}
                name="estimatedHours"
                type="number"
                step="0.5"
                min="0.01"
                max={MAX_EST_HOURS}
                inputMode="decimal"
                placeholder="32"
                className={`text-input tabular-nums${
                  fieldErrors.estimatedHours ? ' is-invalid' : ''
                }`}
                value={estimatedHours}
                onChange={(e) => {
                  setEstimatedHours(e.target.value)
                  clearError('estimatedHours')
                }}
                aria-invalid={fieldErrors.estimatedHours ? 'true' : undefined}
                disabled={submitting}
              />
              {fieldErrors.estimatedHours ? (
                <p className="field-error" role="alert">
                  {fieldErrors.estimatedHours}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="field-group">
            <label className="field-label" htmlFor={deadlineId}>
              Deadline <span className="label-optional">(optional)</span>
            </label>
            <input
              ref={deadlineRef}
              id={deadlineId}
              name="deadline"
              type="date"
              className={`text-input tabular-nums${
                fieldErrors.deadline ? ' is-invalid' : ''
              }`}
              value={deadline}
              onChange={(e) => {
                setDeadline(e.target.value)
                clearError('deadline')
              }}
              aria-invalid={fieldErrors.deadline ? 'true' : undefined}
              disabled={submitting}
            />
            {fieldErrors.deadline ? (
              <p className="field-error" role="alert">
                {fieldErrors.deadline}
              </p>
            ) : null}
          </div>
        </div>

        <div className={isEditing ? 'job-form-grid-3' : 'create-form-grid'}>
          <div className="field-group">
            <label className="field-label" htmlFor={budgetMinId}>
              {isHourly ? 'Hourly rate min ($/hr)' : 'Budget min (USD)'}{' '}
              <span className="label-optional">(optional)</span>
            </label>
            <input
              ref={budgetMinRef}
              id={budgetMinId}
              name="budgetMin"
              type="number"
              step="0.01"
              min="0.01"
              max={MAX_BUDGET}
              inputMode="decimal"
              placeholder={isHourly ? '40.00' : '500.00'}
              className={`text-input tabular-nums${
                fieldErrors.budgetMin ? ' is-invalid' : ''
              }`}
              value={budgetMin}
              onChange={(e) => {
                setBudgetMin(e.target.value)
                clearError('budgetMin')
                clearError('budgetMax')
              }}
              aria-invalid={fieldErrors.budgetMin ? 'true' : undefined}
              disabled={submitting}
            />
            {fieldErrors.budgetMin ? (
              <p className="field-error" role="alert">
                {fieldErrors.budgetMin}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={budgetMaxId}>
              {isHourly ? 'Hourly rate max ($/hr)' : 'Budget max (USD)'}{' '}
              <span className="label-optional">(optional)</span>
            </label>
            <input
              ref={budgetMaxRef}
              id={budgetMaxId}
              name="budgetMax"
              type="number"
              step="0.01"
              min="0.01"
              max={MAX_BUDGET}
              inputMode="decimal"
              placeholder={isHourly ? '65.00' : '1500.00'}
              className={`text-input tabular-nums${
                fieldErrors.budgetMax ? ' is-invalid' : ''
              }`}
              value={budgetMax}
              onChange={(e) => {
                setBudgetMax(e.target.value)
                clearError('budgetMax')
              }}
              aria-invalid={fieldErrors.budgetMax ? 'true' : undefined}
              disabled={submitting}
            />
            {fieldErrors.budgetMax ? (
              <p className="field-error" role="alert">
                {fieldErrors.budgetMax}
              </p>
            ) : null}
          </div>

          {isEditing ? (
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
                disabled={submitting}
              >
                <option value="Open">Open</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          ) : null}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={skillsId}>
            Skills <span className="label-optional">(optional)</span>
          </label>
          <input
            ref={skillsRef}
            id={skillsId}
            name="skills"
            type="text"
            placeholder="React, Node.js, MySQL"
            className={`text-input${fieldErrors.skills ? ' is-invalid' : ''}`}
            value={skills}
            onChange={(e) => {
              setSkills(e.target.value)
              clearError('skills')
            }}
            aria-invalid={fieldErrors.skills ? 'true' : undefined}
            disabled={submitting}
          />
          <p className="field-hint">Comma-separated list.</p>
          {fieldErrors.skills ? (
            <p className="field-error" role="alert">
              {fieldErrors.skills}
            </p>
          ) : null}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={descriptionId}>
            Description
          </label>
          <textarea
            ref={descriptionRef}
            id={descriptionId}
            name="description"
            rows={5}
            placeholder="Outline the scope, expected deliverables, and any technical context."
            className={`text-input textarea-input${
              fieldErrors.description ? ' is-invalid' : ''
            }`}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              clearError('description')
            }}
            aria-invalid={fieldErrors.description ? 'true' : undefined}
            disabled={submitting}
          />
          <p className="field-hint tabular-nums">
            {description.trim().length}/{MAX_DESCRIPTION_LENGTH} characters
          </p>
          {fieldErrors.description ? (
            <p className="field-error" role="alert">
              {fieldErrors.description}
            </p>
          ) : null}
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

function FreelancerProfilePanel({ freelancerId, onClose }) {
  const closeBtnRef = useRef(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    closeBtnRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    let cancelled = false

    apiRequest(`/api/freelancers/${freelancerId}`)
      .then((data) => {
        if (cancelled) return
        setProfile(data)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err?.status
            ? err.message
            : 'Could not load freelancer profile. Confirm the backend is running.'
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [freelancerId])

  const user = profile?.user
  const skills = parseSkillsList(user?.skills)
  const hourlyRateLabel = formatHourlyRate(user?.hourly_rate)
  const safePortfolio = isSafeHttpUrl(user?.portfolio_url)
    ? user.portfolio_url.trim()
    : null

  return (
    <motion.div
      className="freelancer-profile-panel"
      role="region"
      aria-label="Freelancer profile"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={TRANSITION_UI}
    >
      <div className="freelancer-profile-head">
        <span className="freelancer-profile-eyebrow">Freelancer profile</span>
        <button
          ref={closeBtnRef}
          type="button"
          className="row-link-btn"
          onClick={onClose}
        >
          Close profile
        </button>
      </div>

      {loading ? (
        <div className="loading-row">
          <span className="spinner spinner-dark" aria-hidden="true" />
          <span className="drawer-meta-text">Loading profile…</span>
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{error}</span>
        </div>
      ) : user ? (
        <div className="freelancer-profile-body">
          <div className="freelancer-profile-identity">
            <UserAvatar
              userId={user.id}
              name={user.name}
              hasAvatar={user.has_avatar}
              avatarUrl={user.avatar_url}
              size="lg"
            />
            <div className="freelancer-profile-text">
              <h4 className="freelancer-profile-name">{user.name}</h4>
              {user.title ? (
                <p className="freelancer-profile-title">{user.title}</p>
              ) : null}
              <p className="freelancer-profile-meta tabular-nums">
                {user.availability || 'Available'}
                {hourlyRateLabel ? ` · ${hourlyRateLabel}` : ''}
              </p>
            </div>
          </div>

          <dl className="freelancer-stats-row">
            <div className="freelancer-stat">
              <dt>Completed projects</dt>
              <dd className="tabular-nums">
                {profile.completed_projects_count}
              </dd>
            </div>
            <div className="freelancer-stat">
              <dt>Approved milestones</dt>
              <dd className="tabular-nums">
                {profile.approved_milestones_count}
              </dd>
            </div>
          </dl>

          {user.bio ? (
            <p className="freelancer-profile-bio">{user.bio}</p>
          ) : (
            <p className="drawer-meta-text">No bio added yet.</p>
          )}

          {skills.length > 0 ? (
            <ul className="skill-tag-list" aria-label="Skills">
              {skills.map((skill) => (
                <li key={skill} className="skill-tag">
                  {skill}
                </li>
              ))}
            </ul>
          ) : null}

          {safePortfolio ? (
            <a
              href={safePortfolio}
              target="_blank"
              rel="noopener noreferrer"
              className="portfolio-link"
            >
              <span>View portfolio</span>
              <IconExternalLink size={13} />
            </a>
          ) : null}
        </div>
      ) : null}
    </motion.div>
  )
}

function ApplicantsDrawer({ job, onJobUpdated, onHired }) {
  const [proposals, setProposals] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)
  const [busyProposalId, setBusyProposalId] = useState(null)
  const [downloadingResumeId, setDownloadingResumeId] = useState(null)
  const [activeProfileId, setActiveProfileId] = useState(null)
  const [confirmHireId, setConfirmHireId] = useState(null)
  const [createInitialMilestone, setCreateInitialMilestone] = useState(true)
  const [hiringId, setHiringId] = useState(null)

  const profileTriggerRefs = useRef({})
  const hireTriggerRefs = useRef({})
  const hireCancelRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    apiRequest(`/api/jobs/${job.id}/proposals`)
      .then((data) => {
        if (cancelled) return
        setProposals(Array.isArray(data) ? data : [])
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err?.status
            ? err.message
            : 'Could not load applicants. Confirm the backend is running.'
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [job.id, fetchVersion])

  useEffect(() => {
    if (confirmHireId === null) return
    hireCancelRef.current?.focus()
  }, [confirmHireId])

  useEffect(() => {
    if (confirmHireId === null || hiringId !== null) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        const id = confirmHireId
        setConfirmHireId(null)
        requestAnimationFrame(() => hireTriggerRefs.current[id]?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmHireId, hiringId])

  async function handleDownloadResume(proposal) {
    if (!proposal.resume_url || downloadingResumeId !== null) return
    setActionError('')
    setDownloadingResumeId(proposal.id)
    try {
      await apiDownload(
        proposal.resume_url,
        proposal.resume_original_name || 'resume'
      )
    } catch (err) {
      setActionError(
        err?.status
          ? err.message
          : 'Could not download resume. Confirm the backend is running.'
      )
    } finally {
      setDownloadingResumeId(null)
    }
  }

  async function handleUpdateProposalStatus(proposal, nextStatus) {
    if (busyProposalId !== null || hiringId !== null) return
    setActionError('')
    setNotice('')
    setBusyProposalId(proposal.id)

    try {
      await apiRequest(`/api/proposals/${proposal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      })
      setNotice(`Marked ${proposal.freelancer_name} as ${nextStatus}.`)
      setFetchVersion((v) => v + 1)
    } catch (err) {
      setActionError(
        err?.status
          ? err.message
          : 'Could not update proposal status. Try again.'
      )
    } finally {
      setBusyProposalId(null)
    }
  }

  async function handleConfirmHire(proposal) {
    if (hiringId !== null) return
    setActionError('')
    setNotice('')
    setHiringId(proposal.id)

    try {
      const data = await apiRequest(`/api/proposals/${proposal.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({ createInitialMilestone }),
      })
      setConfirmHireId(null)
      onJobUpdated?.()
      onHired?.({
        project: data?.project,
        freelancerName: proposal.freelancer_name,
        milestone: data?.milestone || null,
      })
    } catch (err) {
      setActionError(
        err?.status
          ? err.message
          : 'Could not complete hiring. Confirm the backend is running and try again.'
      )
      setHiringId(null)
    }
  }

  const isJobOpen = job.status === 'Open'
  const isHourly = job.payment_type === 'Hourly'

  return (
    <motion.div
      className="applicants-drawer"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
    >
      <div className="applicants-drawer-head">
        <h3 className="drawer-section-title">
          Applicants ({proposals.length})
        </h3>
        <button
          type="button"
          className="row-link-btn"
          onClick={() => {
            setError('')
            setLoading(true)
            setFetchVersion((v) => v + 1)
          }}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {actionError ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{actionError}</span>
        </div>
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

      {loading ? (
        <div className="loading-row">
          <span className="spinner spinner-dark" aria-hidden="true" />
          <span className="drawer-meta-text">Loading applicants…</span>
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{error}</span>
        </div>
      ) : proposals.length === 0 ? (
        <p className="drawer-meta-text">
          No proposals yet. Freelancers browsing open jobs can apply here.
        </p>
      ) : (
        <ul className="applicants-list">
          {proposals.map((proposal) => {
            const isConfirmingHire = confirmHireId === proposal.id
            const isBusy = busyProposalId === proposal.id
            const isHiringThis = hiringId === proposal.id
            const isDownloading = downloadingResumeId === proposal.id
            const isProfileOpen = activeProfileId === proposal.id
            const canAct = isJobOpen && proposal.status !== 'Accepted'
            const canHire =
              isJobOpen &&
              (proposal.status === 'Pending' ||
                proposal.status === 'Shortlisted')
            const milestoneEstimate = computeInitialMilestoneDetails(
              job,
              proposal.proposed_amount
            )

            return (
              <li key={proposal.id} className="applicant-card">
                <div className="applicant-card-top">
                  <div className="applicant-identity">
                    <UserAvatar
                      userId={proposal.freelancer_id}
                      name={proposal.freelancer_name}
                      hasAvatar={proposal.freelancer_has_avatar}
                      avatarUrl={proposal.freelancer_avatar_url}
                      size="md"
                    />
                    <div className="applicant-identity-text">
                      <div className="applicant-name-row">
                        <span className="applicant-name">
                          {proposal.freelancer_name}
                        </span>
                        <span className="status-tag">{proposal.status}</span>
                      </div>
                      <p className="applicant-sub">
                        {proposal.freelancer_title
                          ? `${proposal.freelancer_title} · `
                          : ''}
                        {proposal.freelancer_availability || 'Available'}
                      </p>
                      <p className="applicant-stats tabular-nums">
                        {formatCount(
                          proposal.completed_projects_count,
                          'completed project',
                          'completed projects'
                        )}{' '}
                        ·{' '}
                        {formatCount(
                          proposal.approved_milestones_count,
                          'approved milestone',
                          'approved milestones'
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="applicant-quote">
                    <span className="applicant-quote-amount tabular-nums">
                      {formatCurrency(proposal.proposed_amount)}
                      {isHourly ? '/hr' : ''}
                    </span>
                    <span className="applicant-quote-days tabular-nums">
                      {formatCount(proposal.estimated_days, 'day', 'days')}
                    </span>
                    <span className="applicant-quote-date tabular-nums">
                      {formatShortDate(proposal.created_at)}
                    </span>
                  </div>
                </div>

                <p className="applicant-cover-letter">{proposal.cover_letter}</p>

                {proposal.has_resume && proposal.resume_url ? (
                  <div className="resume-attachment-row">
                    <button
                      type="button"
                      className="btn-utility btn-xs resume-download-btn"
                      onClick={() => handleDownloadResume(proposal)}
                      disabled={isDownloading}
                    >
                      <IconPaperclip size={13} />
                      <span>
                        {isDownloading ? 'Downloading…' : 'Download resume'}
                      </span>
                    </button>
                    <span className="resume-meta-text tabular-nums">
                      {proposal.resume_original_name || 'resume'}
                      {proposal.resume_size
                        ? ` (${formatFileSize(proposal.resume_size)})`
                        : ''}
                    </span>
                  </div>
                ) : null}

                <div className="applicant-actions-row">
                  <button
                    ref={(el) => {
                      profileTriggerRefs.current[proposal.id] = el
                    }}
                    type="button"
                    className="btn-utility btn-xs"
                    aria-expanded={isProfileOpen}
                    onClick={() =>
                      setActiveProfileId((prev) =>
                        prev === proposal.id ? null : proposal.id
                      )
                    }
                  >
                    {isProfileOpen ? 'Hide profile' : 'View profile'}
                  </button>

                  {canAct ? (
                    <>
                      {proposal.status !== 'Shortlisted' ? (
                        <button
                          type="button"
                          className="btn-utility btn-xs"
                          disabled={isBusy || hiringId !== null}
                          onClick={() =>
                            handleUpdateProposalStatus(proposal, 'Shortlisted')
                          }
                        >
                          Shortlist
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-utility btn-xs"
                          disabled={isBusy || hiringId !== null}
                          onClick={() =>
                            handleUpdateProposalStatus(proposal, 'Pending')
                          }
                        >
                          Move to pending
                        </button>
                      )}

                      {proposal.status !== 'Rejected' ? (
                        <button
                          type="button"
                          className="btn-utility btn-xs"
                          disabled={isBusy || hiringId !== null}
                          onClick={() =>
                            handleUpdateProposalStatus(proposal, 'Rejected')
                          }
                        >
                          Decline
                        </button>
                      ) : null}

                      {canHire ? (
                        <button
                          ref={(el) => {
                            hireTriggerRefs.current[proposal.id] = el
                          }}
                          type="button"
                          className="btn-primary btn-xs"
                          disabled={isBusy || hiringId !== null}
                          onClick={() => {
                            setActionError('')
                            setCreateInitialMilestone(true)
                            setConfirmHireId(proposal.id)
                          }}
                        >
                          <IconUserCheck size={14} />
                          <span>Hire</span>
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>

                <AnimatePresence>
                  {isProfileOpen ? (
                    <FreelancerProfilePanel
                      key={`profile-${proposal.id}`}
                      freelancerId={proposal.freelancer_id}
                      onClose={() => {
                        setActiveProfileId(null)
                        requestAnimationFrame(() =>
                          profileTriggerRefs.current[proposal.id]?.focus()
                        )
                      }}
                    />
                  ) : null}
                </AnimatePresence>

                <AnimatePresence>
                  {isConfirmingHire ? (
                    <motion.div
                      key={`hire-${proposal.id}`}
                      className="inline-confirm"
                      role="region"
                      aria-label={`Confirm hiring ${proposal.freelancer_name}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={TRANSITION_UI}
                    >
                      <p className="inline-confirm-copy">
                        Hire <strong>{proposal.freelancer_name}</strong> at{' '}
                        <span className="tabular-nums">
                          {formatCurrency(proposal.proposed_amount)}
                          {isHourly ? '/hr' : ''}
                        </span>
                        ? This creates a new project, marks this job as Hired,
                        and declines other open proposals.
                      </p>

                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={createInitialMilestone}
                          onChange={(e) =>
                            setCreateInitialMilestone(e.target.checked)
                          }
                          disabled={isHiringThis}
                        />
                        <span>
                          Create initial pending milestone —{' '}
                          <span className="tabular-nums">
                            {milestoneEstimate.label}
                          </span>
                        </span>
                      </label>

                      <p className="field-hint">
                        Escrow funding remains simulated and happens after
                        hiring.
                      </p>

                      <div className="inline-confirm-actions">
                        <button
                          ref={hireCancelRef}
                          type="button"
                          className="btn-utility"
                          disabled={isHiringThis}
                          onClick={() => {
                            setConfirmHireId(null)
                            requestAnimationFrame(() =>
                              hireTriggerRefs.current[proposal.id]?.focus()
                            )
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-primary btn-compact"
                          disabled={isHiringThis}
                          onClick={() => handleConfirmHire(proposal)}
                        >
                          {isHiringThis ? (
                            <>
                              <span className="spinner" aria-hidden="true" />
                              <span>Hiring…</span>
                            </>
                          ) : (
                            'Confirm hire'
                          )}
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}
    </motion.div>
  )
}

export function JobsView({
  searchQuery = '',
  onClearSearch,
  initialJobId = null,
  onConsumedInitialJob,
  onHired,
  onDataChanged,
}) {
  const postJobBtnRef = useRef(null)
  const deleteTriggerRefs = useRef({})
  const deleteCancelRef = useRef(null)

  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)

  const [showCreateJob, setShowCreateJob] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState(initialJobId || null)
  const [editingJobId, setEditingJobId] = useState(null)
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState(null)
  const [deletingJobId, setDeletingJobId] = useState(null)
  const [jobActionError, setJobActionError] = useState('')

  useEffect(() => {
    let cancelled = false

    apiRequest('/api/jobs/mine')
      .then((data) => {
        if (cancelled) return
        setJobs(Array.isArray(data) ? data : [])
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err?.status
            ? err.message
            : 'Could not load jobs. Confirm the backend is running and try again.'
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
  }, [fetchVersion])

  useEffect(() => {
    if (confirmDeleteJobId === null) return
    deleteCancelRef.current?.focus()
  }, [confirmDeleteJobId])

  useEffect(() => {
    if (confirmDeleteJobId === null || deletingJobId !== null) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        const id = confirmDeleteJobId
        setConfirmDeleteJobId(null)
        requestAnimationFrame(() => deleteTriggerRefs.current[id]?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmDeleteJobId, deletingJobId])

  function reloadJobs(silent = false) {
    if (silent) setRefreshing(true)
    else setLoading(true)
    setError('')
    setFetchVersion((v) => v + 1)
  }

  async function handleCreateJob(payload) {
    const data = await apiRequest('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setShowCreateJob(false)
    setNotice(`Posted job “${data?.job?.title || payload.title}”.`)
    reloadJobs(true)
    onDataChanged?.()
    requestAnimationFrame(() => postJobBtnRef.current?.focus())
  }

  async function handleUpdateJob(job, payload) {
    const data = await apiRequest(`/api/jobs/${job.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setEditingJobId(null)
    setNotice(`Updated job “${data?.job?.title || payload.title}”.`)
    reloadJobs(true)
    onDataChanged?.()
  }

  async function handleConfirmDeleteJob(job) {
    if (deletingJobId !== null) return
    setJobActionError('')
    setDeletingJobId(job.id)

    try {
      await apiRequest(`/api/jobs/${job.id}`, { method: 'DELETE' })
      setConfirmDeleteJobId(null)
      if (selectedJobId === job.id) setSelectedJobId(null)
      setNotice(`Deleted job “${job.title}”.`)
      reloadJobs(true)
      onDataChanged?.()
    } catch (err) {
      setJobActionError(
        err?.status
          ? err.message
          : 'Could not delete job. Confirm the backend is running.'
      )
    } finally {
      setDeletingJobId(null)
    }
  }

  const activeJob = selectedJobId
    ? jobs.find((item) => item.id === selectedJobId) || null
    : null

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredJobs = useMemo(() => {
    if (!normalizedQuery) return jobs
    return jobs.filter((job) => {
      const hay = [
        job.title,
        job.category,
        job.skills,
        job.description,
        job.status,
        job.payment_type,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(normalizedQuery)
    })
  }, [jobs, normalizedQuery])

  if (activeJob) {
    const isHired = activeJob.status === 'Hired'
    const isEditingThis = editingJobId === activeJob.id
    const isConfirmingDel = confirmDeleteJobId === activeJob.id
    const isDeletingThis = deletingJobId === activeJob.id

    return (
      <div className="workspace-page">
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

        {jobActionError ? (
          <div className="alert alert-error" role="alert">
            <span className="alert-text">{jobActionError}</span>
          </div>
        ) : null}

        <JobDetailView
          job={activeJob}
          role="client"
          backLabel="Back to jobs"
          onBack={() => {
            setSelectedJobId(null)
            setEditingJobId(null)
            setConfirmDeleteJobId(null)
            onConsumedInitialJob?.()
          }}
          headerActions={
            !isHired ? (
              <div className="page-header-actions">
                <button
                  type="button"
                  className="btn-utility btn-xs"
                  onClick={() => {
                    setConfirmDeleteJobId(null)
                    setEditingJobId((prev) =>
                      prev === activeJob.id ? null : activeJob.id
                    )
                  }}
                >
                  {isEditingThis ? 'Close edit' : 'Edit'}
                </button>
                <button
                  ref={(el) => {
                    deleteTriggerRefs.current[activeJob.id] = el
                  }}
                  type="button"
                  className="btn-utility btn-xs"
                  onClick={() => {
                    setEditingJobId(null)
                    setJobActionError('')
                    setConfirmDeleteJobId(activeJob.id)
                  }}
                >
                  Delete
                </button>
              </div>
            ) : null
          }
          applyFormSlot={
            <>
              <AnimatePresence>
                {isEditingThis ? (
                  <motion.div
                    key={`edit-detail-${activeJob.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={TRANSITION_UI}
                  >
                    <JobFormPanel
                      heading="Edit job"
                      subtitle="Update details, payment type, or switch between Open and Closed."
                      submitLabel="Save changes"
                      savingLabel="Saving…"
                      initialJob={activeJob}
                      onClose={() => setEditingJobId(null)}
                      onSubmitPayload={(payload) =>
                        handleUpdateJob(activeJob, payload)
                      }
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <AnimatePresence>
                {isConfirmingDel && !isHired ? (
                  <motion.div
                    key={`del-detail-${activeJob.id}`}
                    className="inline-confirm"
                    role="region"
                    aria-label={`Confirm deletion of ${activeJob.title}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={TRANSITION_UI}
                  >
                    <p className="inline-confirm-copy">
                      Delete job <strong>{activeJob.title}</strong> and its
                      proposals?
                    </p>
                    <div className="inline-confirm-actions">
                      <button
                        ref={deleteCancelRef}
                        type="button"
                        className="btn-utility"
                        disabled={isDeletingThis}
                        onClick={() => {
                          setConfirmDeleteJobId(null)
                          requestAnimationFrame(() =>
                            deleteTriggerRefs.current[activeJob.id]?.focus()
                          )
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={isDeletingThis}
                        onClick={() => handleConfirmDeleteJob(activeJob)}
                      >
                        {isDeletingThis ? (
                          <>
                            <span className="spinner" aria-hidden="true" />
                            <span>Deleting…</span>
                          </>
                        ) : (
                          'Confirm delete'
                        )}
                      </button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </>
          }
          clientExtraSlot={
            <section
              className="structured-card"
              aria-label="Job applicants"
            >
              <ApplicantsDrawer
                key={`drawer-${activeJob.id}`}
                job={activeJob}
                onJobUpdated={() => {
                  reloadJobs(true)
                  onDataChanged?.()
                }}
                onHired={onHired}
              />
            </section>
          }
        />
      </div>
    )
  }

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="section-heading-row">
            <h1 className="workspace-heading">Jobs</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {formatCount(jobs.length, 'job', 'jobs')}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            Post open work, review freelancer proposals, and hire into a
            milestone project.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={() => reloadJobs(true)}
            disabled={loading || refreshing}
          >
            <IconRefresh size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>

          {!showCreateJob ? (
            <button
              ref={postJobBtnRef}
              type="button"
              className="btn-primary btn-compact"
              onClick={() => {
                setEditingJobId(null)
                setConfirmDeleteJobId(null)
                setNotice('')
                setShowCreateJob(true)
              }}
            >
              <IconPlus size={15} />
              <span>Post job</span>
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

      {jobActionError ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{jobActionError}</span>
        </div>
      ) : null}

      <AnimatePresence>
        {showCreateJob ? (
          <motion.div
            key="create-job-panel"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TRANSITION_UI}
          >
            <JobFormPanel
              heading="Post a job"
              subtitle="Share scope, payment type, budget range, and optional deadline so registered freelancers can apply."
              submitLabel="Post job"
              savingLabel="Posting…"
              onClose={() => {
                setShowCreateJob(false)
                requestAnimationFrame(() => postJobBtnRef.current?.focus())
              }}
              onSubmitPayload={handleCreateJob}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <div className="milestone-cards-stack" aria-hidden="true">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{error}</span>
          <button
            type="button"
            className="btn-utility btn-xs"
            onClick={() => reloadJobs(false)}
          >
            Retry
          </button>
        </div>
      ) : jobs.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No jobs posted yet</h2>
          <p className="empty-state-copy">
            Post a job to receive proposals from registered freelancers, then
            hire into a project with milestones and simulated escrow.
          </p>
          {!showCreateJob ? (
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={() => setShowCreateJob(true)}
            >
              <IconPlus size={15} />
              <span>Post job</span>
            </button>
          ) : null}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No matching jobs</h2>
          <p className="empty-state-copy">
            No posted jobs match “{searchQuery}”.
          </p>
          <button
            type="button"
            className="btn-utility"
            onClick={onClearSearch}
          >
            Clear search
          </button>
        </div>
      ) : (
        <ul className="job-cards-stack">
          {filteredJobs.map((job) => {
            const isConfirmingDelete = confirmDeleteJobId === job.id
            const isDeleting = deletingJobId === job.id
            const isHired = job.status === 'Hired'
            const skillList = parseSkillsList(job.skills)
            const paymentType = job.payment_type || 'One-time'

            return (
              <li key={job.id} className="job-card">
                <div className="job-card-header">
                  <div className="job-card-title-group">
                    <h2 className="job-card-title">
                      <button
                        type="button"
                        className="job-card-title-btn"
                        onClick={() => setSelectedJobId(job.id)}
                      >
                        {job.title}
                      </button>
                    </h2>
                    <div className="job-card-meta-row">
                      <span>{job.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{paymentType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="status-tag">{job.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatCount(
                          job.proposal_count,
                          'applicant',
                          'applicants'
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="job-card-aside">
                    <span className="job-budget tabular-nums">
                      {formatBudgetRange(
                        job.budget_min,
                        job.budget_max,
                        paymentType
                      )}
                    </span>
                    <span className="job-deadline tabular-nums">
                      {job.deadline
                        ? `Due ${formatDateOnly(job.deadline)}`
                        : `Posted ${formatShortDate(job.created_at)}`}
                    </span>
                  </div>
                </div>

                <p className="job-card-description job-card-excerpt">
                  {job.description}
                </p>

                {paymentType === 'Hourly' && job.estimated_hours ? (
                  <p className="field-hint tabular-nums">
                    {formatPaymentEstimate(
                      job.budget_min,
                      job.budget_max,
                      paymentType,
                      job.estimated_hours
                    )}
                  </p>
                ) : null}

                {skillList.length > 0 ? (
                  <ul className="skill-tag-list" aria-label="Skills">
                    {skillList.map((skill) => (
                      <li key={skill} className="skill-tag">
                        {skill}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="job-card-footer">
                  <button
                    type="button"
                    className="btn-utility btn-xs"
                    onClick={() => setSelectedJobId(job.id)}
                  >
                    Open job &amp; applicants ({job.proposal_count})
                  </button>

                  {!isHired ? (
                    <div className="row-actions-group">
                      <button
                        type="button"
                        className="row-link-btn"
                        onClick={() => {
                          setSelectedJobId(job.id)
                          setEditingJobId(job.id)
                        }}
                      >
                        Edit
                      </button>
                      <button
                        ref={(el) => {
                          deleteTriggerRefs.current[job.id] = el
                        }}
                        type="button"
                        className="row-link-btn is-muted-danger"
                        onClick={() => {
                          setJobActionError('')
                          setConfirmDeleteJobId(job.id)
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>

                <AnimatePresence>
                  {isConfirmingDelete && !isHired ? (
                    <motion.div
                      key={`del-${job.id}`}
                      className="inline-confirm"
                      role="region"
                      aria-label={`Confirm deletion of ${job.title}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={TRANSITION_UI}
                    >
                      <p className="inline-confirm-copy">
                        Delete job <strong>{job.title}</strong> and its
                        proposals?
                      </p>
                      <div className="inline-confirm-actions">
                        <button
                          ref={deleteCancelRef}
                          type="button"
                          className="btn-utility"
                          disabled={isDeleting}
                          onClick={() => {
                            setConfirmDeleteJobId(null)
                            requestAnimationFrame(() =>
                              deleteTriggerRefs.current[job.id]?.focus()
                            )
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDeleteJob(job)}
                        >
                          {isDeleting ? (
                            <>
                              <span className="spinner" aria-hidden="true" />
                              <span>Deleting…</span>
                            </>
                          ) : (
                            'Confirm delete'
                          )}
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
