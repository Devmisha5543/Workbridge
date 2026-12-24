import { useEffect, useId, useRef, useState } from 'react'
import { getTodayDateInput } from '../format.js'

const MAX_HOURS = 999.99
const MAX_DESC_LENGTH = 255

function validateTimeEntry({ workDate, hours, description }) {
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
  } else if (cleanDescription.length > MAX_DESC_LENGTH) {
    errors.description = `Keep the description to ${MAX_DESC_LENGTH} characters or fewer.`
  }

  return errors
}

function normalizeDateInput(value) {
  if (!value) return getTodayDateInput()
  const raw = String(value).trim()
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw)
  return match ? match[1] : getTodayDateInput()
}

export function TimeEntryForm({
  heading,
  subtitle,
  submitLabel,
  savingLabel,
  initialEntry,
  onCancel,
  onSubmitPayload,
}) {
  const idPrefix = useId()
  const workDateRef = useRef(null)
  const hoursRef = useRef(null)
  const descriptionRef = useRef(null)

  const [workDate, setWorkDate] = useState(() =>
    initialEntry ? normalizeDateInput(initialEntry.work_date) : getTodayDateInput()
  )
  const [hours, setHours] = useState(() =>
    initialEntry ? String(Number(initialEntry.hours)) : ''
  )
  const [description, setDescription] = useState(
    () => initialEntry?.description || ''
  )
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
        onCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onCancel, submitting])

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
    const errors = validateTimeEntry({ workDate, hours, description })
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (errors[field]) next[field] = errors[field]
      else delete next[field]
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitError('')
    const errors = validateTimeEntry({ workDate, hours, description })

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.workDate) workDateRef.current?.focus()
      else if (errors.hours) hoursRef.current?.focus()
      else if (errors.description) descriptionRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const payload = {
      workDate: workDate.trim(),
      hours: Number(Number(hours).toFixed(2)),
      description: description.trim(),
    }

    try {
      await onSubmitPayload(payload)
    } catch (err) {
      setSubmitError(
        err?.status
          ? err.message
          : 'Could not save time entry. Confirm the backend is running and try again.'
      )
      setSubmitting(false)
    }
  }

  return (
    <section className="create-panel" aria-labelledby={headingId}>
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
          onClick={onCancel}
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
            onClick={onCancel}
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
