import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiRequest } from '../api.js'
import {
  formatBudgetRange,
  formatDateOnly,
  formatFileSize,
  formatPaymentEstimate,
  formatShortDate,
  parseSkillsList,
} from '../format.js'
import { TRANSITION_UI } from '../motionTokens.js'
import {
  IconPaperclip,
  IconRefresh,
  IconSearch,
  IconSend,
  IconX,
} from './Icons.jsx'
import { JobDetailView } from './JobDetailView.jsx'

const CATEGORY_OPTIONS = [
  'Web Development',
  'Design',
  'Writing',
  'Mobile',
  'Data',
  'Marketing',
  'Other',
]

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'budget_high', label: 'Highest budget' },
  { value: 'budget_low', label: 'Lowest budget' },
  { value: 'deadline', label: 'Soonest deadline' },
]

const MAX_AMOUNT = 999999.99
const MAX_DAYS = 3650
const MAX_COVER_LETTER = 3000
const MAX_RESUME_BYTES = 5 * 1024 * 1024
const ALLOWED_RESUME_EXTS = ['.pdf', '.doc', '.docx']

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

function getFileExtension(filename) {
  const idx = String(filename || '').lastIndexOf('.')
  if (idx === -1) return ''
  return filename.slice(idx).toLowerCase()
}

function ApplyProposalForm({ job, onClose, onSubmitted }) {
  const idPrefix = useId()
  const isHourly = job.payment_type === 'Hourly'
  const amountRef = useRef(null)
  const daysRef = useRef(null)
  const coverRef = useRef(null)
  const resumeInputRef = useRef(null)

  const [proposedAmount, setProposedAmount] = useState(
    job.budget_max !== null && job.budget_max !== undefined
      ? String(job.budget_max)
      : job.budget_min !== null && job.budget_min !== undefined
      ? String(job.budget_min)
      : ''
  )
  const [estimatedDays, setEstimatedDays] = useState('')
  const [coverLetter, setCoverLetter] = useState('')
  const [resumeFile, setResumeFile] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const amountId = `${idPrefix}-amount`
  const daysId = `${idPrefix}-days`
  const coverId = `${idPrefix}-cover`
  const resumeId = `${idPrefix}-resume`

  useEffect(() => {
    amountRef.current?.focus()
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

  function handleResumeChange(event) {
    const file = event.target.files?.[0] || null
    clearError('resume')
    if (!file) {
      setResumeFile(null)
      return
    }
    const ext = getFileExtension(file.name)
    if (!ALLOWED_RESUME_EXTS.includes(ext)) {
      setResumeFile(null)
      setFieldErrors((prev) => ({
        ...prev,
        resume: 'Resume must be a PDF, DOC, or DOCX file.',
      }))
      if (resumeInputRef.current) resumeInputRef.current.value = ''
      return
    }
    if (file.size > MAX_RESUME_BYTES) {
      setResumeFile(null)
      setFieldErrors((prev) => ({
        ...prev,
        resume: 'Resume must be 5 MB or smaller.',
      }))
      if (resumeInputRef.current) resumeInputRef.current.value = ''
      return
    }
    setResumeFile(file)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const errors = {}

    const rawAmount = String(proposedAmount).trim()
    const parsedAmount = Number(rawAmount)
    if (!rawAmount) {
      errors.proposedAmount = isHourly
        ? 'Enter your proposed hourly rate.'
        : 'Enter your proposed amount in USD.'
    } else if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount < 0.01 ||
      parsedAmount > MAX_AMOUNT
    ) {
      errors.proposedAmount = 'Enter an amount between $0.01 and $999,999.99.'
    }

    const rawDays = String(estimatedDays).trim()
    const parsedDays = Number(rawDays)
    if (!rawDays) {
      errors.estimatedDays = 'Enter estimated delivery days.'
    } else if (
      !/^\d+$/.test(rawDays) ||
      !Number.isInteger(parsedDays) ||
      parsedDays < 1 ||
      parsedDays > MAX_DAYS
    ) {
      errors.estimatedDays = `Enter a whole number between 1 and ${MAX_DAYS}.`
    }

    const cleanCover = coverLetter.trim()
    if (!cleanCover) {
      errors.coverLetter = 'Include a brief cover letter for the client.'
    } else if (cleanCover.length > MAX_COVER_LETTER) {
      errors.coverLetter = `Keep your cover letter to ${MAX_COVER_LETTER} characters or fewer.`
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.proposedAmount) amountRef.current?.focus()
      else if (errors.estimatedDays) daysRef.current?.focus()
      else if (errors.coverLetter) coverRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    try {
      if (resumeFile) {
        const formData = new FormData()
        formData.append('proposedAmount', String(Number(parsedAmount.toFixed(2))))
        formData.append('estimatedDays', String(parsedDays))
        formData.append('coverLetter', cleanCover)
        formData.append('resume', resumeFile)

        await apiRequest(`/api/jobs/${job.id}/proposals`, {
          method: 'POST',
          body: formData,
        })
      } else {
        await apiRequest(`/api/jobs/${job.id}/proposals`, {
          method: 'POST',
          body: JSON.stringify({
            proposedAmount: Number(parsedAmount.toFixed(2)),
            estimatedDays: parsedDays,
            coverLetter: cleanCover,
          }),
        })
      }
      onSubmitted(job.id)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not submit proposal. Confirm the backend is running and try again.'
      )
      setSubmitting(false)
    }
  }

  return (
    <motion.form
      className="structured-card proposal-detail-form"
      onSubmit={handleSubmit}
      noValidate
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={TRANSITION_UI}
    >
      <div className="proposal-form-head">
        <div>
          <h2 className="structured-card-title">Submit proposal</h2>
          <p className="drawer-meta-text">
            Send your quote, timeline, cover letter, and optional resume.
          </p>
        </div>
        <button
          type="button"
          className="row-link-btn"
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

      <div className="create-form-grid">
        <div className="field-group">
          <label className="field-label" htmlFor={amountId}>
            {isHourly ? 'Proposed hourly rate ($/hr)' : 'Proposed total (USD)'}
          </label>
          <input
            ref={amountRef}
            id={amountId}
            name="proposedAmount"
            type="number"
            step="0.01"
            min="0.01"
            max={MAX_AMOUNT}
            inputMode="decimal"
            placeholder={isHourly ? '50.00' : '850.00'}
            className={`text-input tabular-nums${
              fieldErrors.proposedAmount ? ' is-invalid' : ''
            }`}
            value={proposedAmount}
            onChange={(e) => {
              setProposedAmount(e.target.value)
              clearError('proposedAmount')
            }}
            aria-invalid={fieldErrors.proposedAmount ? 'true' : undefined}
            disabled={submitting}
          />
          {fieldErrors.proposedAmount ? (
            <p className="field-error" role="alert">
              {fieldErrors.proposedAmount}
            </p>
          ) : null}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={daysId}>
            Estimated delivery (days)
          </label>
          <input
            ref={daysRef}
            id={daysId}
            name="estimatedDays"
            type="number"
            step="1"
            min="1"
            max={MAX_DAYS}
            inputMode="numeric"
            placeholder="14"
            className={`text-input tabular-nums${
              fieldErrors.estimatedDays ? ' is-invalid' : ''
            }`}
            value={estimatedDays}
            onChange={(e) => {
              setEstimatedDays(e.target.value)
              clearError('estimatedDays')
            }}
            aria-invalid={fieldErrors.estimatedDays ? 'true' : undefined}
            disabled={submitting}
          />
          {fieldErrors.estimatedDays ? (
            <p className="field-error" role="alert">
              {fieldErrors.estimatedDays}
            </p>
          ) : null}
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={coverId}>
          Cover letter
        </label>
        <textarea
          ref={coverRef}
          id={coverId}
          name="coverLetter"
          rows={4}
          placeholder="Outline your approach, relevant work, and any clarifying questions."
          className={`text-input textarea-input${
            fieldErrors.coverLetter ? ' is-invalid' : ''
          }`}
          value={coverLetter}
          onChange={(e) => {
            setCoverLetter(e.target.value)
            clearError('coverLetter')
          }}
          aria-invalid={fieldErrors.coverLetter ? 'true' : undefined}
          disabled={submitting}
        />
        <p className="field-hint tabular-nums">
          {coverLetter.trim().length}/{MAX_COVER_LETTER} characters
        </p>
        {fieldErrors.coverLetter ? (
          <p className="field-error" role="alert">
            {fieldErrors.coverLetter}
          </p>
        ) : null}
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={resumeId}>
          Resume <span className="label-optional">(optional)</span>
        </label>
        <div className="resume-upload-wrap">
          <input
            ref={resumeInputRef}
            id={resumeId}
            name="resume"
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="file-input"
            onChange={handleResumeChange}
            disabled={submitting}
          />
          {resumeFile ? (
            <div className="resume-selected-chip">
              <IconPaperclip size={13} />
              <span className="resume-selected-name tabular-nums">
                {resumeFile.name} ({formatFileSize(resumeFile.size)})
              </span>
              <button
                type="button"
                className="resume-clear-btn"
                onClick={() => {
                  setResumeFile(null)
                  clearError('resume')
                  if (resumeInputRef.current) resumeInputRef.current.value = ''
                }}
                aria-label="Remove selected resume"
                disabled={submitting}
              >
                <IconX size={13} />
              </button>
            </div>
          ) : null}
        </div>
        <p className="field-hint">
          PDF, DOC, or DOCX · max 5&nbsp;MB · visible to the hiring client only.
        </p>
        {fieldErrors.resume ? (
          <p className="field-error" role="alert">
            {fieldErrors.resume}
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
              <span>Submitting…</span>
            </>
          ) : (
            <>
              <IconSend size={14} />
              <span>Submit proposal</span>
            </>
          )}
        </button>
      </div>
    </motion.form>
  )
}

export function FindWorkView({
  initialJobId = null,
  onConsumedInitialJob,
  onOpenApplications,
  onDataChanged,
}) {
  const applyTriggerRef = useRef(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [category, setCategory] = useState('')
  const [minBudget, setMinBudget] = useState('')
  const [maxBudget, setMaxBudget] = useState('')
  const [sort, setSort] = useState('newest')

  const [jobs, setJobs] = useState([])
  const [directJob, setDirectJob] = useState(null)
  const [selectedJobId, setSelectedJobId] = useState(initialJobId || null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)
  const [showApplyForm, setShowApplyForm] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim())
    }, 260)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams()
    if (debouncedQuery) params.set('q', debouncedQuery)
    if (category) params.set('category', category)
    if (
      minBudget.trim() &&
      Number.isFinite(Number(minBudget)) &&
      Number(minBudget) >= 0
    ) {
      params.set('minBudget', minBudget.trim())
    }
    if (
      maxBudget.trim() &&
      Number.isFinite(Number(maxBudget)) &&
      Number(maxBudget) >= 0
    ) {
      params.set('maxBudget', maxBudget.trim())
    }
    if (sort) params.set('sort', sort)

    const qs = params.toString()
    const path = qs ? `/api/jobs?${qs}` : '/api/jobs'

    apiRequest(path)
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
            : 'Could not load open jobs. Confirm the backend is running and try again.'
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
  }, [debouncedQuery, category, minBudget, maxBudget, sort, fetchVersion])

  // If navigated via notification to a job not in the filtered list, fetch directly
  useEffect(() => {
    if (!selectedJobId) return undefined
    if (jobs.some((j) => j.id === selectedJobId)) return undefined
    let cancelled = false

    apiRequest(`/api/jobs/${selectedJobId}`)
      .then((data) => {
        if (!cancelled && data?.job) {
          setDirectJob(data.job)
        }
      })
      .catch(() => {
        if (!cancelled) setDirectJob(null)
      })

    return () => {
      cancelled = true
    }
  }, [selectedJobId, jobs])

  const hasActiveFilters = Boolean(
    query.trim() ||
      category ||
      minBudget.trim() ||
      maxBudget.trim() ||
      sort !== 'newest'
  )

  function handleClearFilters() {
    setQuery('')
    setDebouncedQuery('')
    setCategory('')
    setMinBudget('')
    setMaxBudget('')
    setSort('newest')
  }

  function handleProposalSubmitted(jobId) {
    setShowApplyForm(false)
    const patchJob = (job) =>
      job.id === jobId
        ? {
            ...job,
            has_applied: true,
            my_proposal_status: 'Pending',
            proposal_count: Number(job.proposal_count || 0) + 1,
          }
        : job
    setJobs((prev) => prev.map(patchJob))
    setDirectJob((prev) => (prev ? patchJob(prev) : prev))
    setNotice('Proposal submitted. Track its status in Applications.')
    onDataChanged?.()
  }

  const activeJob = useMemo(() => {
    if (!selectedJobId) return null
    return (
      jobs.find((j) => j.id === selectedJobId) ||
      (directJob?.id === selectedJobId ? directJob : null)
    )
  }, [selectedJobId, jobs, directJob])

  const moreOpenJobs = useMemo(() => {
    if (!activeJob) return []
    const others = jobs.filter(
      (j) => j.id !== activeJob.id && j.status === 'Open'
    )
    const sameCategory = others.filter(
      (j) =>
        String(j.category || '').toLowerCase() ===
        String(activeJob.category || '').toLowerCase()
    )
    const diffCategory = others.filter(
      (j) =>
        String(j.category || '').toLowerCase() !==
        String(activeJob.category || '').toLowerCase()
    )
    return [...sameCategory, ...diffCategory].slice(0, 3)
  }, [activeJob, jobs])

  if (activeJob) {
    return (
      <div className="workspace-page">
        {notice ? (
          <div className="inline-notice" role="status" aria-live="polite">
            <span>{notice}</span>
            <div className="notice-actions">
              <button
                type="button"
                className="notice-dismiss"
                onClick={onOpenApplications}
              >
                View Applications
              </button>
              <button
                type="button"
                className="notice-dismiss"
                onClick={() => setNotice('')}
                aria-label="Dismiss notification"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <JobDetailView
          job={activeJob}
          role="freelancer"
          backLabel="Back to Find Work"
          onBack={() => {
            setSelectedJobId(null)
            setShowApplyForm(false)
            setDirectJob(null)
            onConsumedInitialJob?.()
          }}
          headerActions={
            activeJob.has_applied ? (
              <div className="applied-status-row">
                <span className="status-tag">
                  Applied · {activeJob.my_proposal_status || 'Pending'}
                </span>
                <button
                  type="button"
                  className="btn-utility btn-xs"
                  onClick={onOpenApplications}
                >
                  View Applications
                </button>
              </div>
            ) : activeJob.status === 'Open' ? (
              <button
                ref={applyTriggerRef}
                type="button"
                className="btn-primary btn-compact"
                aria-expanded={showApplyForm}
                onClick={() => setShowApplyForm((prev) => !prev)}
              >
                {showApplyForm ? 'Close form' : 'Apply'}
              </button>
            ) : null
          }
          applyFormSlot={
            <AnimatePresence>
              {showApplyForm && !activeJob.has_applied ? (
                <ApplyProposalForm
                  key={`apply-detail-${activeJob.id}`}
                  job={activeJob}
                  onClose={() => {
                    setShowApplyForm(false)
                    requestAnimationFrame(() => applyTriggerRef.current?.focus())
                  }}
                  onSubmitted={handleProposalSubmitted}
                />
              ) : null}
            </AnimatePresence>
          }
          moreJobs={moreOpenJobs}
          onSelectOtherJob={(other) => {
            setShowApplyForm(false)
            setSelectedJobId(other.id)
            window.scrollTo({ top: 0 })
          }}
        />
      </div>
    )
  }

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="section-heading-row">
            <h1 className="workspace-heading">Find Work</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {formatCount(jobs.length, 'open job', 'open jobs')}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            Browse open client postings, inspect full details, and submit
            proposals with an optional resume.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={() => {
              setRefreshing(true)
              setError('')
              setFetchVersion((v) => v + 1)
            }}
            disabled={loading || refreshing}
          >
            <IconRefresh size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Monochrome search & compact objective filter bar */}
      <section className="job-filter-bar" aria-label="Filter open jobs">
        <div className="job-filter-search">
          <IconSearch size={15} className="topbar-search-icon" />
          <label htmlFor="find-work-search" className="sr-only">
            Search open jobs
          </label>
          <input
            id="find-work-search"
            type="search"
            autoComplete="off"
            placeholder="Search title, skills, or description…"
            className="text-input job-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="job-filter-controls">
          <div className="job-filter-field">
            <label htmlFor="find-work-category" className="sr-only">
              Category
            </label>
            <select
              id="find-work-category"
              className="text-input select-input job-filter-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORY_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="job-filter-field">
            <label htmlFor="find-work-min-budget" className="sr-only">
              Minimum budget
            </label>
            <input
              id="find-work-min-budget"
              type="number"
              min="0"
              step="50"
              inputMode="numeric"
              placeholder="Min $"
              className="text-input tabular-nums job-filter-budget"
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
            />
          </div>

          <div className="job-filter-field">
            <label htmlFor="find-work-max-budget" className="sr-only">
              Maximum budget
            </label>
            <input
              id="find-work-max-budget"
              type="number"
              min="0"
              step="50"
              inputMode="numeric"
              placeholder="Max $"
              className="text-input tabular-nums job-filter-budget"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
            />
          </div>

          <div className="job-filter-field">
            <label htmlFor="find-work-sort" className="sr-only">
              Sort jobs
            </label>
            <select
              id="find-work-sort"
              className="text-input select-input job-filter-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              className="row-link-btn job-filter-clear"
              onClick={handleClearFilters}
            >
              Clear
            </button>
          ) : null}
        </div>
      </section>

      {notice ? (
        <div className="inline-notice" role="status" aria-live="polite">
          <span>{notice}</span>
          <div className="notice-actions">
            <button
              type="button"
              className="notice-dismiss"
              onClick={onOpenApplications}
            >
              View Applications
            </button>
            <button
              type="button"
              className="notice-dismiss"
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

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
            onClick={() => {
              setLoading(true)
              setError('')
              setFetchVersion((v) => v + 1)
            }}
          >
            Retry
          </button>
        </div>
      ) : jobs.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">
            {hasActiveFilters ? 'No matching open jobs' : 'No open jobs yet'}
          </h2>
          <p className="empty-state-copy">
            {hasActiveFilters
              ? 'Try widening your search terms or clearing the budget and category filters.'
              : 'Open jobs posted by clients appear here as soon as they are published.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="btn-utility"
              onClick={handleClearFilters}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="job-cards-stack">
          {jobs.map((job) => {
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
                        onClick={() => {
                          setShowApplyForm(false)
                          setSelectedJobId(job.id)
                        }}
                      >
                        {job.title}
                      </button>
                    </h2>
                    <div className="job-card-meta-row">
                      <span>{job.client_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{paymentType}</span>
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
                  {job.has_applied ? (
                    <div className="applied-status-row">
                      <span className="status-tag">
                        Applied · {job.my_proposal_status || 'Pending'}
                      </span>
                      <button
                        type="button"
                        className="row-link-btn"
                        onClick={onOpenApplications}
                      >
                        View in Applications
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary btn-xs"
                      onClick={() => {
                        setSelectedJobId(job.id)
                        setShowApplyForm(true)
                      }}
                    >
                      Apply
                    </button>
                  )}

                  <button
                    type="button"
                    className="row-link-btn"
                    onClick={() => {
                      setShowApplyForm(false)
                      setSelectedJobId(job.id)
                    }}
                  >
                    View details
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
