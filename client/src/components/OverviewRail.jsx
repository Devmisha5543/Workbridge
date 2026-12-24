import {
  formatCompactCurrency,
  formatCurrency,
  formatHours,
  formatMonthDay,
  getProjectIcon,
} from '../format.js'
import { IconChevronDown, IconFlag, IconPanelRight, ProjectIcon } from './Icons.jsx'

const STATUS_BARS = [
  { key: 'Pending', label: 'Pend', full: 'Pending' },
  { key: 'Funded', label: 'Fund', full: 'Funded' },
  { key: 'Submitted', label: 'Subm', full: 'Submitted' },
  { key: 'Revision Requested', label: 'Rev', full: 'Revision Requested' },
  { key: 'Approved', label: 'Appr', full: 'Approved' },
]

function EscrowDistributionBar({ held, released, unfunded }) {
  const total = held + released + unfunded
  if (total <= 0) {
    return (
      <div className="mini-dist-wrap" aria-hidden="true">
        <svg viewBox="0 0 240 8" className="mini-dist-svg" preserveAspectRatio="none">
          <rect x="0" y="1" width="240" height="6" rx="3" className="svg-bar-track" />
        </svg>
      </div>
    )
  }

  const heldW = (held / total) * 240
  const relW = (released / total) * 240
  const unfW = Math.max(0, 240 - heldW - relW)

  return (
    <div className="mini-dist-wrap" aria-hidden="true">
      <svg viewBox="0 0 240 8" className="mini-dist-svg" preserveAspectRatio="none">
        <rect x="0" y="1" width="240" height="6" rx="3" className="svg-bar-track" />
        {heldW > 0 ? (
          <rect x="0" y="1" width={heldW} height="6" rx="2" className="svg-bar-strong" />
        ) : null}
        {relW > 0 ? (
          <rect x={heldW} y="1" width={relW} height="6" rx="2" className="svg-bar-mid" />
        ) : null}
        {unfW > 0 ? (
          <rect x={heldW + relW} y="1" width={unfW} height="6" rx="2" className="svg-bar-light" />
        ) : null}
      </svg>
    </div>
  )
}

function HoursMiniBars({ timeEntries }) {
  const recent = timeEntries.slice(0, 7).reverse()
  if (recent.length === 0) {
    return (
      <div className="mini-hours-wrap" aria-hidden="true">
        <svg viewBox="0 0 180 34" className="mini-hours-svg">
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
            <rect
              key={idx}
              x={idx * 26}
              y="28"
              width="18"
              height="4"
              rx="2"
              className="svg-bar-track"
            />
          ))}
        </svg>
      </div>
    )
  }

  const maxHours = Math.max(...recent.map((e) => Number(e.hours) || 0), 0.1)
  const slotWidth = 180 / Math.max(recent.length, 7)
  const barWidth = Math.min(20, slotWidth - 6)

  return (
    <div className="mini-hours-wrap" aria-hidden="true">
      <svg viewBox="0 0 180 34" className="mini-hours-svg">
        {recent.map((entry, idx) => {
          const val = Number(entry.hours) || 0
          const height = Math.max(4, Math.round((val / maxHours) * 28))
          const x = idx * slotWidth
          const isLatest = idx === recent.length - 1
          return (
            <rect
              key={entry.id}
              x={x}
              y={32 - height}
              width={barWidth}
              height={height}
              rx="2.5"
              className={isLatest ? 'svg-bar-strong' : 'svg-bar-mid'}
            />
          )
        })}
      </svg>
    </div>
  )
}

export function OverviewRail({
  loading,
  collapsed,
  onToggleCollapse,
  heldInEscrow,
  releasedTotal,
  unfundedTotal,
  totalHours,
  allTimeEntries,
  allMilestones,
  keyMilestones,
  statusCounts,
  approvalPercent,
  onSelectProjectId,
}) {
  const maxStatusCount = Math.max(
    ...STATUS_BARS.map((bar) => statusCounts[bar.key] || 0),
    1
  )

  return (
    <aside
      id="workspace-overview"
      className={`overview-rail${collapsed ? ' is-collapsed' : ''}`}
      aria-label="Workspace overview"
    >
      <div className="rail-header">
        <div className="rail-header-text">
          <h2 className="rail-title">Overview</h2>
          <span className="rail-sim-label">Simulated escrow</span>
        </div>

        <button
          type="button"
          className="rail-collapse-btn"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-controls="workspace-overview-body"
          aria-label={collapsed ? 'Expand overview' : 'Collapse overview'}
          title={collapsed ? 'Expand overview' : 'Collapse overview'}
        >
          <IconPanelRight size={15} className="rail-icon-desktop" />
          <IconChevronDown
            size={15}
            className={`rail-icon-stacked${collapsed ? ' is-collapsed' : ''}`}
          />
        </button>
      </div>

      <div
        id="workspace-overview-body"
        className={`rail-body${collapsed ? ' is-collapsed' : ''}`}
      >

      {/* KPI Card 1: Simulated Escrow Held */}
      <section className="rail-card" aria-label="Simulated escrow held">
        <p className="rail-card-label">Simulated Escrow Held</p>
        {loading ? (
          <div className="rail-skeleton-line" aria-hidden="true" />
        ) : (
          <>
            <p className="rail-kpi-value tabular-nums">
              {formatCurrency(heldInEscrow)}
            </p>
            <p className="rail-kpi-sub tabular-nums">
              Released (simulated): {formatCompactCurrency(releasedTotal)}
            </p>
            <EscrowDistributionBar
              held={heldInEscrow}
              released={releasedTotal}
              unfunded={unfundedTotal}
            />
            <div className="rail-legend">
              <span>
                <span className="legend-swatch is-strong" aria-hidden="true" />
                Held
              </span>
              <span>
                <span className="legend-swatch is-mid" aria-hidden="true" />
                Released
              </span>
              <span>
                <span className="legend-swatch is-light" aria-hidden="true" />
                Unfunded
              </span>
            </div>
          </>
        )}
      </section>

      {/* KPI Card 2: Logged Hours */}
      <section className="rail-card" aria-label="Logged hours">
        <p className="rail-card-label">Logged Hours</p>
        {loading ? (
          <div className="rail-skeleton-line" aria-hidden="true" />
        ) : (
          <>
            <p className="rail-kpi-value tabular-nums">
              {formatHours(totalHours)}
            </p>
            <p className="rail-kpi-sub tabular-nums">
              {allTimeEntries.length}{' '}
              {allTimeEntries.length === 1 ? 'entry' : 'entries'} across projects
            </p>
            <HoursMiniBars timeEntries={allTimeEntries} />
          </>
        )}
      </section>

      {/* Key Milestones */}
      <section className="rail-card" aria-labelledby="rail-milestones-heading">
        <div className="rail-section-row">
          <h3 id="rail-milestones-heading" className="rail-card-label">
            Key Milestones
          </h3>
          {!loading && allMilestones.length > 0 ? (
            <span className="rail-section-count tabular-nums">
              {allMilestones.length}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="rail-skeleton-stack" aria-hidden="true">
            <div className="rail-skeleton-row" />
            <div className="rail-skeleton-row" />
          </div>
        ) : keyMilestones.length === 0 ? (
          <div className="rail-empty">
            <IconFlag size={15} />
            <p>No milestones created yet.</p>
          </div>
        ) : (
          <ul className="rail-milestone-list">
            {keyMilestones.map((item) => {
              const icon = getProjectIcon(item.project_id)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="rail-milestone-btn"
                    onClick={() => onSelectProjectId(item.project_id)}
                  >
                    <span className="rail-milestone-icon" aria-hidden="true">
                      <ProjectIcon icon={icon} size={14} />
                    </span>
                    <span className="rail-milestone-copy">
                      <span className="rail-milestone-title">{item.title}</span>
                      <span className="rail-milestone-meta">
                        <span className="rail-milestone-project">
                          {item.project_title}
                        </span>
                        <span className="rail-milestone-status">
                          {item.status}
                          {item.due_date ? (
                            <span className="rail-milestone-date tabular-nums">
                              {' · '}
                              {formatMonthDay(item.due_date)}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Neutral Approval Progress card (same surface tokens as rest of rail) */}
      <section className="rail-card" aria-label="Approval progress">
        <p className="rail-card-label">Approval Progress</p>
        {loading ? (
          <div className="rail-skeleton-line" aria-hidden="true" />
        ) : (
          <>
            <p className="rail-kpi-value tabular-nums">
              {approvalPercent === null ? '—' : `${approvalPercent}%`}
            </p>
            <p className="rail-kpi-sub tabular-nums">
              {allMilestones.length === 0
                ? 'No milestones to track yet'
                : `${statusCounts.Approved} of ${allMilestones.length} milestones approved`}
            </p>

            <div className="mono-bar-chart" role="list" aria-label="Milestone counts by status">
              {STATUS_BARS.map((bar) => {
                const count = statusCounts[bar.key] || 0
                const pct =
                  allMilestones.length === 0
                    ? 10
                    : count === 0
                    ? 8
                    : Math.max(18, Math.round((count / maxStatusCount) * 100))

                return (
                  <div
                    key={bar.key}
                    className="mono-bar-col"
                    role="listitem"
                    title={`${bar.full}: ${count}`}
                  >
                    <span className="mono-bar-count tabular-nums" aria-hidden="true">
                      {count}
                    </span>
                    <span className="mono-bar-track" aria-hidden="true">
                      <span
                        className={`mono-bar-fill${count > 0 ? ' is-filled' : ''}`}
                        style={{ height: `${pct}%` }}
                      />
                    </span>
                    <span className="mono-bar-label" aria-hidden="true">
                      {bar.label}
                    </span>
                    <span className="sr-only">
                      {bar.full}: {count}
                    </span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>
      </div>
    </aside>
  )
}
