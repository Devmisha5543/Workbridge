import {
  formatBudgetRange,
  formatDateOnly,
  formatPaymentEstimate,
  formatShortDate,
  parseSkillsList,
} from '../format.js'
import {
  IconArrowLeft,
  IconBriefcase,
  IconCalendar,
  IconClock,
  IconDollarSign,
  IconFlag,
  IconShield,
  IconTag,
  IconUsers,
} from './Icons.jsx'

function formatCount(count, singular, plural) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`
}

function formatHoursLabel(hours) {
  const num = Number(hours)
  if (!Number.isFinite(num) || num <= 0) return null
  const formatted = Number.isInteger(num) ? num : Number(num.toFixed(2))
  return `${formatted} ${num === 1 ? 'hr' : 'hrs'}`
}

export function JobDetailView({
  job,
  role,
  onBack,
  backLabel = 'Back to jobs',
  headerActions = null,
  applyFormSlot = null,
  clientExtraSlot = null,
  moreJobs = [],
  onSelectOtherJob = null,
}) {
  const isFreelancer = role === 'freelancer'
  const paymentType = job.payment_type || 'One-time'
  const isHourly = paymentType === 'Hourly'
  const skills = parseSkillsList(job.skills)
  const estHoursLabel = isHourly ? formatHoursLabel(job.estimated_hours) : null
  const paragraphs = String(job.description || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  return (
    <div className="job-detail-shell">
      <div className="detail-topbar">
        <button type="button" className="detail-back-btn" onClick={onBack}>
          <IconArrowLeft size={16} />
          <span>{backLabel}</span>
        </button>
      </div>

      {/* Structured Header Bar */}
      <header className="job-detail-header">
        <div className="job-detail-header-left">
          <span className="job-detail-icon-box" aria-hidden="true">
            <IconBriefcase size={20} />
          </span>

          <div className="job-detail-title-wrap">
            <h1 className="job-detail-title">{job.title}</h1>
            <div className="job-detail-meta-row">
              <span>{job.client_name}</span>
              <span aria-hidden="true">·</span>
              <span className="status-tag">{job.status}</span>
              <span aria-hidden="true">·</span>
              <span className="job-detail-date tabular-nums">
                Posted: {formatShortDate(job.created_at)}
              </span>
            </div>
          </div>
        </div>

        {headerActions ? (
          <div className="job-detail-header-actions">{headerActions}</div>
        ) : null}
      </header>

      {/* Inline Apply Form (freelancer) */}
      {applyFormSlot}

      {/* 2-Column Structured Body */}
      <div className="job-detail-grid">
        <div className="job-detail-main">
          <section className="structured-card" aria-labelledby="job-desc-heading">
            <div className="structured-card-head">
              <h2 id="job-desc-heading" className="structured-card-title">
                Description
              </h2>
              <p className="structured-card-sub">About this role</p>
            </div>
            <div className="structured-prose">
              {paragraphs.length > 0 ? (
                paragraphs.map((para, idx) => <p key={idx}>{para}</p>)
              ) : (
                <p>No description provided.</p>
              )}
            </div>
          </section>

          {skills.length > 0 ? (
            <section
              className="structured-card"
              aria-labelledby="job-skills-heading"
            >
              <div className="structured-card-head">
                <h2 id="job-skills-heading" className="structured-card-title">
                  Skills
                </h2>
              </div>
              <ul className="skill-tag-list" aria-label="Requested skills">
                {skills.map((skill) => (
                  <li key={skill} className="skill-tag">
                    {skill}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section
            className="structured-card"
            aria-labelledby="job-engagement-heading"
          >
            <div className="structured-card-head">
              <h2
                id="job-engagement-heading"
                className="structured-card-title"
              >
                Engagement details
              </h2>
            </div>

            <dl className="kv-list">
              <div className="kv-row">
                <dt>Payment arrangement</dt>
                <dd>
                  <IconDollarSign size={14} className="kv-icon" />
                  <span>{paymentType}</span>
                </dd>
              </div>
              <div className="kv-row">
                <dt>Deadline</dt>
                <dd className="tabular-nums">
                  <IconCalendar size={14} className="kv-icon" />
                  <span>
                    {job.deadline
                      ? formatDateOnly(job.deadline)
                      : 'Flexible / not specified'}
                  </span>
                </dd>
              </div>
              <div className="kv-row">
                <dt>Client</dt>
                <dd>
                  <IconUsers size={14} className="kv-icon" />
                  <span>{job.client_name || '—'}</span>
                </dd>
              </div>
              <div className="kv-row">
                <dt>Escrow workflow</dt>
                <dd>
                  <IconShield size={14} className="kv-icon" />
                  <span>Simulated escrow funded per milestone after hiring</span>
                </dd>
              </div>
            </dl>
          </section>

          {clientExtraSlot}
        </div>

        <aside className="job-detail-aside" aria-label="Job summary">
          <section className="structured-card job-pay-card">
            <h2 className="job-pay-eyebrow">Pay</h2>
            <p className="job-pay-figure tabular-nums">
              {formatBudgetRange(job.budget_min, job.budget_max, paymentType)}
            </p>
            <p className="job-pay-sub tabular-nums">
              {formatPaymentEstimate(
                job.budget_min,
                job.budget_max,
                paymentType,
                job.estimated_hours
              )}
            </p>
          </section>

          <section
            className="structured-card"
            aria-labelledby="job-facts-heading"
          >
            <div className="structured-card-head">
              <h2 id="job-facts-heading" className="structured-card-title">
                Job details
              </h2>
            </div>

            <dl className="kv-list kv-list-compact">
              <div className="kv-row">
                <dt>
                  <IconTag size={14} className="kv-icon" />
                  <span>Category</span>
                </dt>
                <dd>{job.category}</dd>
              </div>
              <div className="kv-row">
                <dt>
                  <IconDollarSign size={14} className="kv-icon" />
                  <span>Payment type</span>
                </dt>
                <dd>{paymentType}</dd>
              </div>
              <div className="kv-row">
                <dt>
                  <IconCalendar size={14} className="kv-icon" />
                  <span>Deadline</span>
                </dt>
                <dd className="tabular-nums job-detail-date">
                  {job.deadline ? formatDateOnly(job.deadline) : 'Not set'}
                </dd>
              </div>
              {estHoursLabel ? (
                <div className="kv-row">
                  <dt>
                    <IconClock size={14} className="kv-icon" />
                    <span>Est. hours</span>
                  </dt>
                  <dd className="tabular-nums">{estHoursLabel}</dd>
                </div>
              ) : null}
              <div className="kv-row">
                <dt>
                  <IconUsers size={14} className="kv-icon" />
                  <span>Proposals</span>
                </dt>
                <dd className="tabular-nums">
                  {formatCount(job.proposal_count, 'proposal', 'proposals')}
                </dd>
              </div>
              <div className="kv-row">
                <dt>
                  <IconFlag size={14} className="kv-icon" />
                  <span>Status</span>
                </dt>
                <dd>{job.status}</dd>
              </div>
            </dl>
          </section>

          {isFreelancer && moreJobs.length > 0 ? (
            <section
              className="structured-card"
              aria-labelledby="more-jobs-heading"
            >
              <div className="structured-card-head">
                <h2 id="more-jobs-heading" className="structured-card-title">
                  More open jobs
                </h2>
              </div>

              <ul className="more-jobs-list">
                {moreJobs.map((other) => (
                  <li key={other.id}>
                    <button
                      type="button"
                      className="more-job-item"
                      onClick={() => onSelectOtherJob?.(other)}
                    >
                      <span className="more-job-title">{other.title}</span>
                      <span className="more-job-meta tabular-nums">
                        {formatBudgetRange(
                          other.budget_min,
                          other.budget_max,
                          other.payment_type || 'One-time'
                        )}
                        {' · '}
                        {other.category}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
