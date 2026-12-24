import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiRequest } from '../api.js'
import { formatCurrency, formatFileSize, formatShortDate } from '../format.js'
import { TRANSITION_UI } from '../motionTokens.js'
import { IconPaperclip, IconRefresh } from './Icons.jsx'

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

export function ApplicationsView({ onOpenFindWork, onOpenProjects }) {
  const withdrawTriggerRefs = useRef({})
  const withdrawCancelRef = useRef(null)

  const [proposals, setProposals] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [fetchVersion, setFetchVersion] = useState(0)
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null)
  const [withdrawingId, setWithdrawingId] = useState(null)

  useEffect(() => {
    let cancelled = false

    apiRequest('/api/proposals/mine')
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
            : 'Could not load your applications. Confirm the backend is running and try again.'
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
    if (confirmWithdrawId === null) return
    withdrawCancelRef.current?.focus()
  }, [confirmWithdrawId])

  useEffect(() => {
    if (confirmWithdrawId === null || withdrawingId !== null) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        const id = confirmWithdrawId
        setConfirmWithdrawId(null)
        requestAnimationFrame(() => withdrawTriggerRefs.current[id]?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmWithdrawId, withdrawingId])

  function reloadProposals(silent = false) {
    if (silent) setRefreshing(true)
    else setLoading(true)
    setError('')
    setFetchVersion((v) => v + 1)
  }

  async function handleConfirmWithdraw(proposal) {
    if (withdrawingId !== null) return
    setActionError('')
    setNotice('')
    setWithdrawingId(proposal.id)

    try {
      await apiRequest(`/api/proposals/${proposal.id}`, { method: 'DELETE' })
      setConfirmWithdrawId(null)
      setNotice(`Withdrew your proposal for “${proposal.job_title}”.`)
      reloadProposals(true)
    } catch (err) {
      setActionError(
        err?.status
          ? err.message
          : 'Could not withdraw proposal. Confirm the backend is running and try again.'
      )
    } finally {
      setWithdrawingId(null)
    }
  }

  return (
    <div className="workspace-page">
      <div className="page-header">
        <div>
          <div className="section-heading-row">
            <h1 className="workspace-heading">Applications</h1>
            {!loading && !error ? (
              <span className="count-text tabular-nums">
                {formatCount(proposals.length, 'proposal', 'proposals')}
              </span>
            ) : null}
          </div>
          <p className="page-subtitle">
            Track proposals you submitted, review client decisions, or withdraw
            open applications.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-utility"
            onClick={() => reloadProposals(true)}
            disabled={loading || refreshing}
          >
            <IconRefresh size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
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
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{actionError}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="milestone-cards-stack" aria-hidden="true">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-text">{error}</span>
          <button
            type="button"
            className="btn-utility btn-xs"
            onClick={() => reloadProposals(false)}
          >
            Retry
          </button>
        </div>
      ) : proposals.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">No applications yet</h2>
          <p className="empty-state-copy">
            When you apply to open jobs, your quotes, timelines, and status
            updates appear here.
          </p>
          <button
            type="button"
            className="btn-primary btn-compact"
            onClick={onOpenFindWork}
          >
            Browse Find Work
          </button>
        </div>
      ) : (
        <ul className="application-list">
          {proposals.map((proposal) => {
            const isHourly = proposal.payment_type === 'Hourly'
            const canWithdraw =
              proposal.status === 'Pending' ||
              proposal.status === 'Shortlisted'
            const isAccepted = proposal.status === 'Accepted'
            const isConfirming = confirmWithdrawId === proposal.id
            const isWithdrawing = withdrawingId === proposal.id

            return (
              <li key={proposal.id} className="application-row">
                <div className="application-row-top">
                  <div className="application-title-group">
                    <h2 className="application-job-title">
                      {proposal.job_title}
                    </h2>
                    <p className="application-meta">
                      <span>{proposal.client_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proposal.job_category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proposal.payment_type || 'One-time'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Job: {proposal.job_status}</span>
                    </p>
                  </div>

                  <div className="application-quote">
                    <span className="applicant-quote-amount tabular-nums">
                      {formatCurrency(proposal.proposed_amount)}
                      {isHourly ? '/hr' : ' fixed'}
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

                {proposal.has_resume ? (
                  <p className="resume-readonly-note tabular-nums">
                    <IconPaperclip size={13} />
                    <span>
                      Resume attached:{' '}
                      {proposal.resume_original_name || 'resume'}
                      {proposal.resume_size
                        ? ` (${formatFileSize(proposal.resume_size)})`
                        : ''}{' '}
                      · Client access only
                    </span>
                  </p>
                ) : null}

                <div className="application-row-footer">
                  <span className="status-tag">{proposal.status}</span>

                  {isAccepted ? (
                    <div className="application-accepted-cue">
                      <span>
                        Accepted — open Projects to manage milestones &amp;
                        deliverables.
                      </span>
                      <button
                        type="button"
                        className="btn-utility btn-xs"
                        onClick={onOpenProjects}
                      >
                        Open Projects
                      </button>
                    </div>
                  ) : canWithdraw ? (
                    <button
                      ref={(el) => {
                        withdrawTriggerRefs.current[proposal.id] = el
                      }}
                      type="button"
                      className="row-link-btn is-muted-danger"
                      onClick={() => {
                        setActionError('')
                        setConfirmWithdrawId(proposal.id)
                      }}
                    >
                      Withdraw
                    </button>
                  ) : null}
                </div>

                <AnimatePresence>
                  {isConfirming && canWithdraw ? (
                    <motion.div
                      key={`withdraw-${proposal.id}`}
                      className="inline-confirm"
                      role="region"
                      aria-label={`Confirm withdrawing proposal for ${proposal.job_title}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={TRANSITION_UI}
                    >
                      <p className="inline-confirm-copy">
                        Withdraw your proposal for{' '}
                        <strong>{proposal.job_title}</strong>? You can re-apply
                        while the job remains open.
                      </p>
                      <div className="inline-confirm-actions">
                        <button
                          ref={withdrawCancelRef}
                          type="button"
                          className="btn-utility"
                          disabled={isWithdrawing}
                          onClick={() => {
                            setConfirmWithdrawId(null)
                            requestAnimationFrame(() =>
                              withdrawTriggerRefs.current[proposal.id]?.focus()
                            )
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={isWithdrawing}
                          onClick={() => handleConfirmWithdraw(proposal)}
                        >
                          {isWithdrawing ? (
                            <>
                              <span className="spinner" aria-hidden="true" />
                              <span>Withdrawing…</span>
                            </>
                          ) : (
                            'Confirm withdraw'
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
