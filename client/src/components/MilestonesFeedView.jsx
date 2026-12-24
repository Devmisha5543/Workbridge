import { useMemo } from 'react'
import {
  formatCurrency,
  formatDateOnly,
  getEscrowStatusLabel,
} from '../format.js'
import { IconAlert, IconFlag } from './Icons.jsx'

function getShortCue(milestone, isClient) {
  if (milestone.status === 'Pending' && !milestone.escrow_status) {
    return isClient ? 'Fund simulated escrow' : 'Awaiting client funding'
  }
  if (milestone.status === 'Funded') {
    return isClient ? 'Awaiting deliverable' : 'Upload deliverable'
  }
  if (milestone.status === 'Submitted') {
    return isClient ? 'Review submission' : 'Awaiting client review'
  }
  if (milestone.status === 'Revision Requested') {
    return isClient ? 'Awaiting revision' : 'Upload revision'
  }
  if (milestone.status === 'Approved') {
    return milestone.escrow_status === 'Released'
      ? 'Escrow released (simulated)'
      : 'Approved'
  }
  return ''
}

export function MilestonesFeedView({
  user,
  milestones,
  loading,
  error,
  partialErrorCount,
  searchQuery,
  onClearSearch,
  onSelectProjectId,
  onRetry,
}) {
  const isClient = user.role === 'client'
  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filtered = useMemo(() => {
    if (!normalizedQuery) return milestones
    return milestones.filter((item) => {
      const haystack = [
        item.title,
        item.description,
        item.project_title,
        item.status,
        item.escrow_status || 'unfunded',
        isClient ? item.freelancer_name : item.client_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalizedQuery)
    })
  }, [milestones, normalizedQuery, isClient])

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="page-heading-row">
            <h1 className="workspace-heading">Milestones</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {filtered.length !== milestones.length
                  ? `${filtered.length} of ${milestones.length}`
                  : `${milestones.length} ${
                      milestones.length === 1 ? 'milestone' : 'milestones'
                    }`}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            Cross-project ledger of milestones and simulated escrow states.
          </p>
        </div>
      </div>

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
            <div className="skeleton-row" />
          </div>
          <span className="sr-only">Loading milestones…</span>
        </div>
      ) : error ? (
        <section className="empty-state" role="alert">
          <h2 className="empty-state-title">Could not load milestones</h2>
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
      ) : milestones.length === 0 ? (
        <section className="empty-state">
          <span className="empty-icon-circle" aria-hidden="true">
            <IconFlag size={20} />
          </span>
          <h2 className="empty-state-title">No milestones yet</h2>
          <p className="empty-state-copy">
            {isClient
              ? 'Open a project to add milestones and fund simulated escrow.'
              : 'Milestones appear here once a client adds them to your projects.'}
          </p>
        </section>
      ) : filtered.length === 0 ? (
        <section className="empty-state">
          <h2 className="empty-state-title">No matching milestones</h2>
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
        <div className="surface-panel">
          <table className="data-table milestones-feed-table">
            <caption className="sr-only">
              Cross-project milestones ({filtered.length})
            </caption>
            <thead>
              <tr>
                <th scope="col">Milestone</th>
                <th scope="col">Status</th>
                <th scope="col">Simulated escrow</th>
                <th scope="col" className="col-amount">
                  Amount
                </th>
                <th scope="col">Due</th>
                <th scope="col" className="col-action">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="cell-primary" data-label="Milestone">
                    <button
                      type="button"
                      className="row-title-btn"
                      onClick={() => onSelectProjectId(item.project_id)}
                    >
                      {item.title}
                    </button>
                    <p className="row-submeta">
                      <span className="row-project-name">
                        {item.project_title}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{getShortCue(item, isClient)}</span>
                    </p>
                  </td>
                  <td data-label="Status">
                    <span className="status-tag">{item.status}</span>
                  </td>
                  <td className="cell-status-text" data-label="Simulated escrow">
                    {getEscrowStatusLabel(item.escrow_status)}
                  </td>
                  <td className="cell-amount tabular-nums" data-label="Amount">
                    {formatCurrency(item.amount)}
                  </td>
                  <td className="cell-date tabular-nums" data-label="Due">
                    {item.due_date ? formatDateOnly(item.due_date) : '—'}
                  </td>
                  <td className="cell-action">
                    <button
                      type="button"
                      className="btn-utility btn-row-open"
                      onClick={() => onSelectProjectId(item.project_id)}
                      aria-label={`Open project ${item.project_title}`}
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
