import { getInitials } from '../format.js'
import { IconCheck, IconMoon, IconSun } from './Icons.jsx'

function formatRoleLabel(role) {
  if (role === 'client') return 'Client'
  if (role === 'freelancer') return 'Freelancer'
  return role
}

export function SettingsView({ user, theme, onChangeTheme }) {
  return (
    <div className="workspace-page settings-page">
      <div className="page-header">
        <div>
          <h1 className="workspace-heading">Settings</h1>
          <p className="page-subtitle">
            Manage workspace appearance and review your account details.
          </p>
        </div>
      </div>

      <section className="settings-section" aria-labelledby="appearance-heading">
        <div className="settings-section-head">
          <h2 id="appearance-heading" className="section-title">
            Appearance
          </h2>
          <p className="settings-section-copy">
            Choose how Workbridge looks on this browser. Your preference is
            saved locally.
          </p>
        </div>

        <div
          className="theme-options-grid"
          role="group"
          aria-label="Theme preference"
        >
          <button
            type="button"
            className={`theme-choice-card${theme === 'light' ? ' is-selected' : ''}`}
            aria-pressed={theme === 'light'}
            onClick={() => onChangeTheme('light')}
          >
            <span className="theme-preview theme-preview-light" aria-hidden="true">
              <span className="theme-preview-bar" />
              <span className="theme-preview-body">
                <span className="theme-preview-line is-short" />
                <span className="theme-preview-line" />
              </span>
            </span>
            <span className="theme-choice-footer">
              <span className="theme-choice-label">
                <IconSun size={15} />
                <span>Light</span>
              </span>
              {theme === 'light' ? <IconCheck size={15} /> : null}
            </span>
          </button>

          <button
            type="button"
            className={`theme-choice-card${theme === 'dark' ? ' is-selected' : ''}`}
            aria-pressed={theme === 'dark'}
            onClick={() => onChangeTheme('dark')}
          >
            <span className="theme-preview theme-preview-dark" aria-hidden="true">
              <span className="theme-preview-bar" />
              <span className="theme-preview-body">
                <span className="theme-preview-line is-short" />
                <span className="theme-preview-line" />
              </span>
            </span>
            <span className="theme-choice-footer">
              <span className="theme-choice-label">
                <IconMoon size={15} />
                <span>Dark</span>
              </span>
              {theme === 'dark' ? <IconCheck size={15} /> : null}
            </span>
          </button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="account-heading">
        <div className="settings-section-head">
          <h2 id="account-heading" className="section-title">
            Account
          </h2>
          <p className="settings-section-copy">
            Read-only account summary loaded from your active session.
          </p>
        </div>

        <div className="account-summary-card">
          <div className="account-summary-identity">
            <span className="avatar-circle avatar-lg" aria-hidden="true">
              {getInitials(user.name)}
            </span>
            <div className="account-summary-meta">
              <p className="account-summary-name">{user.name}</p>
              <p className="account-summary-role">{formatRoleLabel(user.role)}</p>
            </div>
          </div>

          <dl className="account-fields">
            <div className="account-field-row">
              <dt>Full name</dt>
              <dd>{user.name}</dd>
            </div>
            <div className="account-field-row">
              <dt>Email address</dt>
              <dd>{user.email}</dd>
            </div>
            <div className="account-field-row">
              <dt>Role</dt>
              <dd>{formatRoleLabel(user.role)}</dd>
            </div>
          </dl>

          <p className="account-readonly-note">
            Profile editing, avatar upload, password changes, and account
            deletion will be enabled once the account endpoints are wired.
          </p>
        </div>
      </section>
    </div>
  )
}
