import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { apiDownload, apiRequest } from '../api.js'
import { EASE_OUT } from '../motionTokens.js'
import {
  formatDateTime,
  formatFileSize,
} from '../format.js'

const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]
const ACCEPT_ATTR = ALLOWED_EXTENSIONS.join(',')
const MAX_FILE_BYTES = 10 * 1024 * 1024

function getFileExtension(filename) {
  const index = filename.lastIndexOf('.')
  if (index === -1) return ''
  return filename.slice(index).toLowerCase()
}

function validateFile(file) {
  if (!file) {
    return 'Select a deliverable file to upload.'
  }
  const ext = getFileExtension(file.name)
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return 'Unsupported file type. Allowed: pdf, doc, docx, txt, png, jpg, jpeg, zip.'
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'File must be 10 MB or smaller.'
  }
  return ''
}

function ChevronIcon({ expanded }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`drawer-chevron${expanded ? ' is-open' : ''}`}
    >
      <path
        d="M6 3.5L10.5 8L6 12.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SubmissionUploadForm({ milestoneId, onUploaded }) {
  const idPrefix = useId()
  const fileInputRef = useRef(null)

  const [selectedFile, setSelectedFile] = useState(null)
  const [notes, setNotes] = useState('')
  const [fileError, setFileError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const fileId = `${idPrefix}-file`
  const fileHintId = `${idPrefix}-file-hint`
  const fileErrorId = `${idPrefix}-file-error`
  const notesId = `${idPrefix}-notes`

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null
    setSelectedFile(file)
    setSubmitError('')
    if (file) {
      setFileError(validateFile(file))
    } else {
      setFileError('')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const validationError = validateFile(selectedFile)
    if (validationError) {
      setFileError(validationError)
      fileInputRef.current?.focus()
      return
    }

    setFileError('')
    setSubmitting(true)

    const formData = new FormData()
    formData.append('file', selectedFile)
    const cleanNotes = notes.trim()
    if (cleanNotes) {
      formData.append('notes', cleanNotes)
    }

    try {
      await apiRequest(`/api/milestones/${milestoneId}/submissions`, {
        method: 'POST',
        body: formData,
      })

      setSelectedFile(null)
      setNotes('')
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      onUploaded()
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not upload deliverable. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const fileDescribedBy = [fileHintId, fileError ? fileErrorId : null]
    .filter(Boolean)
    .join(' ')

  return (
    <form className="drawer-form" onSubmit={handleSubmit} noValidate>
      <h5 className="drawer-form-title">Submit deliverable</h5>

      {submitError ? (
        <div className="alert alert-error drawer-alert" role="alert">
          <span className="alert-text">{submitError}</span>
        </div>
      ) : null}

      <div className="field-group">
        <label className="field-label" htmlFor={fileId}>
          Deliverable file
        </label>
        <input
          ref={fileInputRef}
          id={fileId}
          name="file"
          type="file"
          accept={ACCEPT_ATTR}
          className={`file-input${fileError ? ' is-invalid' : ''}`}
          onChange={handleFileChange}
          aria-invalid={fileError ? 'true' : undefined}
          aria-describedby={fileDescribedBy}
          disabled={submitting}
        />
        <p id={fileHintId} className="field-hint">
          Allowed: PDF, DOC, DOCX, TXT, PNG, JPG, JPEG, ZIP · Max 10&nbsp;MB.
          {selectedFile ? (
            <span className="selected-file-meta tabular-nums">
              {' '}
              Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
            </span>
          ) : null}
        </p>
        {fileError ? (
          <p id={fileErrorId} className="field-error" role="alert">
            {fileError}
          </p>
        ) : null}
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={notesId}>
          Notes <span className="label-optional">(optional)</span>
        </label>
        <textarea
          id={notesId}
          name="notes"
          rows={2}
          autoComplete="off"
          placeholder="Summarize what is included in this submission"
          className="text-input textarea-input"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={submitting}
        />
      </div>

      <div className="drawer-form-actions">
        <button
          type="submit"
          className="btn-primary btn-compact"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>Uploading…</span>
            </>
          ) : (
            'Upload deliverable'
          )}
        </button>
      </div>
    </form>
  )
}

function ReviewForm({ milestoneId, onReviewed }) {
  const idPrefix = useId()
  const feedbackRef = useRef(null)

  const [decision, setDecision] = useState('Approved')
  const [feedback, setFeedback] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const feedbackId = `${idPrefix}-feedback`
  const feedbackErrorId = `${idPrefix}-feedback-error`

  const isRevision = decision === 'Revision Requested'

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const cleanFeedback = feedback.trim()

    if (isRevision && !cleanFeedback) {
      setFeedbackError('Provide feedback explaining the requested revision.')
      feedbackRef.current?.focus()
      return
    }

    setFeedbackError('')
    setSubmitting(true)

    try {
      await apiRequest(`/api/milestones/${milestoneId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          feedback: cleanFeedback,
        }),
      })

      setFeedback('')
      onReviewed(decision)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not submit review. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="drawer-form" onSubmit={handleSubmit} noValidate>
      <h5 className="drawer-form-title">Review submission</h5>

      {submitError ? (
        <div className="alert alert-error drawer-alert" role="alert">
          <span className="alert-text">{submitError}</span>
        </div>
      ) : null}

      <fieldset className="role-fieldset">
        <legend className="field-label">Decision</legend>
        <div className="role-options">
          <label
            className={`role-option${
              decision === 'Approved' ? ' is-selected' : ''
            }`}
          >
            <input
              type="radio"
              name={`decision-${idPrefix}`}
              value="Approved"
              checked={decision === 'Approved'}
              onChange={() => {
                setDecision('Approved')
                setFeedbackError('')
              }}
              className="role-radio"
              disabled={submitting}
            />
            <span className="role-copy">
              <span className="role-name">
                Approve &amp; release simulated escrow
              </span>
              <span className="role-desc">
                Marks milestone Approved and releases funded escrow
              </span>
            </span>
          </label>

          <label
            className={`role-option${
              decision === 'Revision Requested' ? ' is-selected' : ''
            }`}
          >
            <input
              type="radio"
              name={`decision-${idPrefix}`}
              value="Revision Requested"
              checked={decision === 'Revision Requested'}
              onChange={() => {
                setDecision('Revision Requested')
              }}
              className="role-radio"
              disabled={submitting}
            />
            <span className="role-copy">
              <span className="role-name">Request revision</span>
              <span className="role-desc">
                Returns milestone for an updated deliverable
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {decision === 'Approved' ? (
        <p className="review-warning-note">
          Approving this milestone marks it Approved and releases its funded
          simulated escrow record. No real money is transferred.
        </p>
      ) : null}

      <div className="field-group">
        <label className="field-label" htmlFor={feedbackId}>
          Feedback{' '}
          <span className="label-optional">
            {isRevision ? '(required)' : '(optional)'}
          </span>
        </label>
        <textarea
          ref={feedbackRef}
          id={feedbackId}
          name="feedback"
          rows={3}
          autoComplete="off"
          placeholder={
            isRevision
              ? 'Explain what needs to be updated before approval'
              : 'Add optional approval notes'
          }
          className={`text-input textarea-input${
            feedbackError ? ' is-invalid' : ''
          }`}
          value={feedback}
          onChange={(e) => {
            setFeedback(e.target.value)
            if (feedbackError) setFeedbackError('')
          }}
          aria-invalid={feedbackError ? 'true' : undefined}
          aria-describedby={feedbackError ? feedbackErrorId : undefined}
          disabled={submitting}
        />
        {feedbackError ? (
          <p id={feedbackErrorId} className="field-error" role="alert">
            {feedbackError}
          </p>
        ) : null}
      </div>

      <div className="drawer-form-actions">
        <button
          type="submit"
          className="btn-primary btn-compact"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>{isRevision ? 'Sending…' : 'Approving…'}</span>
            </>
          ) : isRevision ? (
            'Send revision request'
          ) : (
            'Confirm approval & release'
          )}
        </button>
      </div>
    </form>
  )
}

export function MilestoneDrawer({ milestone, user, onMilestoneUpdated }) {
  const idPrefix = useId()
  const panelId = `${idPrefix}-panel`
  const toggleBtnRef = useRef(null)
  const isClient = user.role === 'client'
  const isFreelancer = user.role === 'freelancer'
  const prefersReduced = useReducedMotion()

  const [isOpen, setIsOpen] = useState(false)
  const [submissions, setSubmissions] = useState([])
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reloadVersion, setReloadVersion] = useState(0)

  const [downloadingId, setDownloadingId] = useState(null)
  const [downloadErrors, setDownloadErrors] = useState({})
  const [drawerNotice, setDrawerNotice] = useState('')

  useEffect(() => {
    if (!isOpen) return

    let cancelled = false

    Promise.all([
      apiRequest(`/api/milestones/${milestone.id}/submissions`),
      apiRequest(`/api/milestones/${milestone.id}/reviews`),
    ])
      .then(([submissionsData, reviewsData]) => {
        if (cancelled) return
        setSubmissions(Array.isArray(submissionsData) ? submissionsData : [])
        setReviews(Array.isArray(reviewsData) ? reviewsData : [])
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err?.status
            ? err.message
            : 'Unable to load deliverables and reviews. Confirm the backend is running and retry.'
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
  }, [isOpen, milestone.id, reloadVersion])

  function handleToggle() {
    if (!isOpen) {
      setLoading(true)
      setError('')
      setDrawerNotice('')
      setIsOpen(true)
    } else {
      setIsOpen(false)
    }
  }

  function refreshDrawer() {
    setLoading(true)
    setError('')
    setReloadVersion((version) => version + 1)
  }

  async function handleDownload(submission) {
    if (downloadingId !== null) return

    setDownloadingId(submission.id)
    setDownloadErrors((prev) => {
      const next = { ...prev }
      delete next[submission.id]
      return next
    })

    try {
      await apiDownload(
        `/api/submissions/${submission.id}/download`,
        submission.original_name || 'download'
      )
    } catch (err) {
      setDownloadErrors((prev) => ({
        ...prev,
        [submission.id]: err?.status
          ? err.message
          : 'Download failed. Confirm the backend is running and retry.',
      }))
    } finally {
      setDownloadingId(null)
    }
  }

  function handleUploaded() {
    setDrawerNotice('Deliverable uploaded and milestone marked Submitted.')
    refreshDrawer()
    onMilestoneUpdated()
    requestAnimationFrame(() => {
      toggleBtnRef.current?.focus()
    })
  }

  function handleReviewed(decision) {
    setDrawerNotice(
      decision === 'Approved'
        ? 'Milestone approved and simulated escrow released.'
        : 'Revision request sent to the freelancer.'
    )
    refreshDrawer()
    onMilestoneUpdated()
    requestAnimationFrame(() => {
      toggleBtnRef.current?.focus()
    })
  }

  const canUpload =
    isFreelancer &&
    (milestone.status === 'Funded' ||
      milestone.status === 'Revision Requested')
  const canReview = isClient && milestone.status === 'Submitted'

  const actionHint = canUpload
    ? 'Submit deliverable'
    : canReview
    ? 'Review submission'
    : ''

  return (
    <div className="drawer-root">
      <div className="drawer-toggle-row">
        <button
          ref={toggleBtnRef}
          type="button"
          className="drawer-toggle-btn"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={handleToggle}
        >
          <ChevronIcon expanded={isOpen} />
          <span>Deliverables &amp; reviews</span>
          {actionHint ? (
            <span className="drawer-action-hint">{actionHint}</span>
          ) : null}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            key="drawer-body"
            id={panelId}
            className="drawer-body"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
          >
          {drawerNotice ? (
            <div className="inline-notice drawer-notice" role="status" aria-live="polite">
              <span>{drawerNotice}</span>
              <button
                type="button"
                className="notice-dismiss"
                onClick={() => setDrawerNotice('')}
                aria-label="Dismiss notification"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="drawer-loading" role="status" aria-live="polite">
              <span className="spinner spinner-dark" aria-hidden="true" />
              <span>Loading deliverables &amp; reviews…</span>
            </div>
          ) : error ? (
            <div className="drawer-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="btn-utility"
                onClick={refreshDrawer}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="drawer-sections">
              <section
                className="drawer-section"
                aria-label={`Work submissions for ${milestone.title}`}
              >
                <div className="drawer-section-header">
                  <h4 className="drawer-section-title">Work submissions</h4>
                  <span className="drawer-section-count tabular-nums">
                    {submissions.length}
                  </span>
                </div>

                {submissions.length === 0 ? (
                  <p className="drawer-empty">No deliverables uploaded yet.</p>
                ) : (
                  <ul className="submission-list">
                    {submissions.map((submission) => {
                      const isDownloading = downloadingId === submission.id
                      const rowError = downloadErrors[submission.id]

                      return (
                        <li key={submission.id} className="submission-item">
                          <div className="submission-row">
                            <div className="submission-info">
                              <p className="submission-name">
                                {submission.original_name}
                              </p>
                              <p className="submission-meta tabular-nums">
                                <span>
                                  {formatFileSize(submission.file_size)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{submission.freelancer_name}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {formatDateTime(submission.submitted_at)}
                                </span>
                              </p>
                            </div>

                            <button
                              type="button"
                              className="btn-utility btn-download"
                              onClick={() => handleDownload(submission)}
                              disabled={downloadingId !== null}
                              aria-label={`Download ${submission.original_name}`}
                            >
                              {isDownloading ? (
                                <>
                                  <span
                                    className="spinner spinner-dark"
                                    aria-hidden="true"
                                  />
                                  <span>Downloading…</span>
                                </>
                              ) : (
                                'Download'
                              )}
                            </button>
                          </div>

                          {submission.notes ? (
                            <p className="submission-notes">
                              {submission.notes}
                            </p>
                          ) : null}

                          {rowError ? (
                            <p className="field-error" role="alert">
                              {rowError}
                            </p>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                )}

                {canUpload ? (
                  <SubmissionUploadForm
                    milestoneId={milestone.id}
                    onUploaded={handleUploaded}
                  />
                ) : null}
              </section>

              <section
                className="drawer-section"
                aria-label={`Client reviews for ${milestone.title}`}
              >
                <div className="drawer-section-header">
                  <h4 className="drawer-section-title">Client reviews</h4>
                  <span className="drawer-section-count tabular-nums">
                    {reviews.length}
                  </span>
                </div>

                {reviews.length === 0 ? (
                  <p className="drawer-empty">No reviews yet.</p>
                ) : (
                  <ul className="review-list">
                    {reviews.map((review) => (
                      <li key={review.id} className="review-item">
                        <div className="review-row-top">
                          <span className="status-tag">{review.decision}</span>
                          <span className="submission-meta tabular-nums">
                            {review.client_name} ·{' '}
                            {formatDateTime(review.created_at)}
                          </span>
                        </div>
                        {review.feedback ? (
                          <p className="review-feedback">{review.feedback}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                {canReview ? (
                  <ReviewForm
                    milestoneId={milestone.id}
                    onReviewed={handleReviewed}
                  />
                ) : null}
              </section>
            </div>
          )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
