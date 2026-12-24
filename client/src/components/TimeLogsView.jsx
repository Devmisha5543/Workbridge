import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from '../api.js'
import { formatDateOnly, formatHours } from '../format.js'
import { IconAlert, IconClock } from './Icons.jsx'
import { TimeEntryForm } from './TimeEntryForm.jsx'

export function TimeLogsView({
  user,
  timeEntries,
  loading,
  error,
  partialErrorCount,
  searchQuery,
  onClearSearch,
  onSelectProjectId,
  onTimeEntryChanged,
  onRetry,
}) {
  const isClient = user.role === 'client'
  const isFreelancer = user.role === 'freelancer'
  const normalizedQuery = searchQuery.trim().toLowerCase()

  const deleteTriggerRefs = useRef({})
  const deleteCancelRef = useRef(null)

  const [editingEntry, setEditingEntry] = useState(null)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (confirmingDeleteId === null) return
    deleteCancelRef.current?.focus()
  }, [confirmingDeleteId])

  useEffect(() => {
    if (confirmingDeleteId === null || deletingId !== null) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        const id = confirmingDeleteId
        setConfirmingDeleteId(null)
        requestAnimationFrame(() => deleteTriggerRefs.current[id]?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmingDeleteId, deletingId])

  const filtered = useMemo(() => {
    if (!normalizedQuery) return timeEntries
    return timeEntries.filter((entry) => {
      const haystack = [
        entry.description,
        entry.project_title,
        entry.work_date,
        isClient ? entry.freelancer_name : entry.client_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalizedQuery)
    })
  }, [timeEntries, normalizedQuery, isClient])

  const totalHours = useMemo(
    () => filtered.reduce((sum, entry) => sum + (Number(entry.hours) || 0), 0),
    [filtered]
  )

  const projectBreakdown = useMemo(() => {
    const map = new Map()
    filtered.forEach((entry) => {
      const current = map.get(entry.project_id) || {
        project_id: entry.project_id,
        project_title: entry.project_title,
        hours: 0,
        entries: 0,
      }
      current.hours += Number(entry.hours) || 0
      current.entries += 1
      map.set(entry.project_id, current)
    })
    return Array.from(map.values()).sort((a, b) => b.hours - a.hours)
  }, [filtered])

  async function handleSaveEdit(entry, payload) {
    await apiRequest(`/api/time-entries/${entry.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setEditingEntry(null)
    setNotice('Time entry updated.')
    setActionError('')
    await onTimeEntryChanged?.(entry.project_id)
  }

  async function handleConfirmDelete(entry) {
    if (deletingId !== null) return
    setDeletingId(entry.id)
    setActionError('')
    setNotice('')

    try {
      await apiRequest(`/api/time-entries/${entry.id}`, {
        method: 'DELETE',
      })
      setConfirmingDeleteId(null)
      setNotice('Time entry deleted.')
      await onTimeEntryChanged?.(entry.project_id)
    } catch (err) {
      setActionError(
        err?.status
          ? err.message
          : 'Could not delete time entry. Confirm the backend is running and try again.'
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="page-heading-row">
            <h1 className="workspace-heading">Time logs</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {formatHours(totalHours)}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            {isClient
              ? 'Hours recorded by freelancers across your projects.'
              : 'All hours you have logged across your assigned projects.'}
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

      {actionError ? (
        <div className="alert alert-error settings-alert" role="alert">
          <span className="alert-text">{actionError}</span>
        </div>
      ) : null}

      {partialErrorCount > 0 ? (
        <div className="partial-warning" role="status" aria-live="polite">
          <IconAlert size={15} />
          <span>
            Details could not be loaded for {partialErrorCount}{' '}
            {partialErrorCount === 1 ? 'project' : 'projects'}. Use Refresh to
            try again.
          </span>
        </div>
      ) : null}

      {loading ? (
        <div className="surface-panel" role="status" aria-live="polite">
          <div className="table-skeleton" aria-hidden="true">
            <div className="skeleton-header" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
          <span className="sr-only">Loading time logs…</span>
        </div>
      ) : error ? (
        <section className="empty-state" role="alert">
          <h2 className="empty-state-title">Could not load time logs</h2>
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
      ) : timeEntries.length === 0 ? (
        <section className="empty-state">
          <span className="empty-icon-circle" aria-hidden="true">
            <IconClock size={20} />
          </span>
          <h2 className="empty-state-title">No time entries yet</h2>
          <p className="empty-state-copy">
            {isClient
              ? 'Time entries appear here once your freelancer logs hours inside a project.'
              : 'Open a project and use Log time to record your hours.'}
          </p>
        </section>
      ) : filtered.length === 0 ? (
        <section className="empty-state">
          <h2 className="empty-state-title">No matching time entries</h2>
          <p className="empty-state-copy">
            Try a different search query or clear the current search.
          </p>
          <div className="empty-state-actions">
            <button type="button" className="btn-utility" onClick={onClearSearch}>
              Clear search
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="time-summary-card" aria-label="Logged time summary">
            <div className="time-summary-stats">
              <div>
                <p className="time-summary-label">Total logged</p>
                <p className="time-summary-value tabular-nums">
                  {formatHours(totalHours)}
                </p>
              </div>
              <div>
                <p className="time-summary-label">Entries</p>
                <p className="time-summary-value tabular-nums">
                  {filtered.length}
                </p>
              </div>
              <div>
                <p className="time-summary-label">Projects</p>
                <p className="time-summary-value tabular-nums">
                  {projectBreakdown.length}
                </p>
              </div>
            </div>

            {projectBreakdown.length > 1 && totalHours > 0 ? (
              <div className="breakdown-wrap">
                <div className="breakdown-bar" aria-hidden="true">
                  {projectBreakdown.map((item, index) => {
                    const widthPct = (item.hours / totalHours) * 100
                    const shadeClass =
                      index === 0
                        ? 'is-shade-1'
                        : index === 1
                        ? 'is-shade-2'
                        : 'is-shade-3'
                    return (
                      <span
                        key={item.project_id}
                        className={`breakdown-segment ${shadeClass}`}
                        style={{ width: `${widthPct}%` }}
                        title={`${item.project_title}: ${formatHours(item.hours)}`}
                      />
                    )
                  })}
                </div>
                <ul className="breakdown-legend">
                  {projectBreakdown.map((item, index) => {
                    const shadeClass =
                      index === 0
                        ? 'is-shade-1'
                        : index === 1
                        ? 'is-shade-2'
                        : 'is-shade-3'
                    return (
                      <li key={item.project_id}>
                        <button
                          type="button"
                          className="breakdown-legend-btn"
                          onClick={() => onSelectProjectId(item.project_id)}
                        >
                          <span
                            className={`legend-swatch ${shadeClass}`}
                            aria-hidden="true"
                          />
                          <span className="breakdown-name">
                            {item.project_title}
                          </span>
                          <span className="breakdown-hours tabular-nums">
                            {formatHours(item.hours)}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
          </section>

          {editingEntry ? (
            <TimeEntryForm
              key={editingEntry.id}
              heading="Edit time entry"
              subtitle={editingEntry.project_title}
              submitLabel="Save changes"
              savingLabel="Saving…"
              initialEntry={editingEntry}
              onCancel={() => setEditingEntry(null)}
              onSubmitPayload={(payload) =>
                handleSaveEdit(editingEntry, payload)
              }
            />
          ) : null}

          <div className="surface-panel">
            <table
              className={`data-table timelogs-table${
                isFreelancer ? ' has-row-actions' : ''
              }`}
            >
              <caption className="sr-only">
                Cross-project time entries ({formatHours(totalHours)} total)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Project</th>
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
                {filtered.map((entry) => {
                  const canManage =
                    isFreelancer && entry.freelancer_id === user.id
                  const isConfirmingDelete = confirmingDeleteId === entry.id
                  const isDeleting = deletingId === entry.id

                  return (
                    <Fragment key={entry.id}>
                      <tr>
                        <td className="cell-date tabular-nums" data-label="Date">
                          {formatDateOnly(entry.work_date)}
                        </td>
                        <td className="cell-project-link" data-label="Project">
                          <button
                            type="button"
                            className="inline-project-btn"
                            onClick={() => onSelectProjectId(entry.project_id)}
                          >
                            {entry.project_title}
                          </button>
                        </td>
                        <td className="cell-entry-desc" data-label="Description">
                          {entry.description}
                        </td>
                        <td className="cell-hours tabular-nums" data-label="Hours">
                          {formatHours(entry.hours)}
                        </td>
                        {isFreelancer ? (
                          <td className="cell-action">
                            {canManage && !isConfirmingDelete ? (
                              <div className="row-actions-group">
                                <button
                                  type="button"
                                  className="row-link-btn"
                                  onClick={() => {
                                    setConfirmingDeleteId(null)
                                    setActionError('')
                                    setNotice('')
                                    setEditingEntry(entry)
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  ref={(el) => {
                                    deleteTriggerRefs.current[entry.id] = el
                                  }}
                                  type="button"
                                  className="row-link-btn is-muted-danger"
                                  onClick={() => {
                                    setEditingEntry(null)
                                    setActionError('')
                                    setNotice('')
                                    setConfirmingDeleteId(entry.id)
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>

                      {canManage && isConfirmingDelete ? (
                        <tr className="inline-confirm-row">
                          <td colSpan={isFreelancer ? 5 : 4}>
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
                                  ref={deleteCancelRef}
                                  type="button"
                                  className="btn-utility"
                                  onClick={() => {
                                    setConfirmingDeleteId(null)
                                    requestAnimationFrame(() =>
                                      deleteTriggerRefs.current[entry.id]?.focus()
                                    )
                                  }}
                                  disabled={isDeleting}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-danger"
                                  onClick={() => handleConfirmDelete(entry)}
                                  disabled={isDeleting}
                                >
                                  {isDeleting ? (
                                    <>
                                      <span className="spinner" aria-hidden="true" />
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
                  <td colSpan={3} className="time-total-label">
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
        </>
      )}
    </div>
  )
}
