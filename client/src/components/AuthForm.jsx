import { useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiRequest } from '../api.js'
import { EASE_OUT, SPRING_NAV } from '../motionTokens.js'
import { BrandMark } from './BrandMark.jsx'
import { IconArrowLeft, IconMoon, IconSun } from './Icons.jsx'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 6
const MAX_PASSWORD_BYTES = 72
const textEncoder = new TextEncoder()

function getUtf8ByteLength(value) {
  return textEncoder.encode(value).length
}

function validateFields(mode, values) {
  const errors = {}
  const cleanName = values.name.trim()
  const cleanEmail = values.email.trim()

  if (mode === 'register' && !cleanName) {
    errors.name = 'Enter your full name.'
  }

  if (!cleanEmail) {
    errors.email = 'Enter your email address.'
  } else if (!EMAIL_PATTERN.test(cleanEmail)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!values.password) {
    errors.password = 'Enter your password.'
  } else if (mode === 'register') {
    if (values.password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    } else if (getUtf8ByteLength(values.password) > MAX_PASSWORD_BYTES) {
      errors.password = `Password must be ${MAX_PASSWORD_BYTES} bytes or fewer.`
    }
  }

  if (
    mode === 'register' &&
    values.role !== 'client' &&
    values.role !== 'freelancer'
  ) {
    errors.role = 'Choose Client or Freelancer.'
  }

  return errors
}

export function AuthForm({
  onAuthSuccess,
  theme = 'light',
  onToggleTheme,
  initialMode = 'login',
  initialRole = null,
  notice = '',
  onNavigateHome,
  onModeChange,
}) {
  const idPrefix = useId()
  const nameRef = useRef(null)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const roleRef = useRef(null)

  const [mode, setMode] = useState(
    initialMode === 'register' ? 'register' : 'login'
  )
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState(
    initialRole === 'client' || initialRole === 'freelancer'
      ? initialRole
      : 'freelancer'
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isRegister = mode === 'register'

  const nameId = `${idPrefix}-name`
  const nameErrorId = `${idPrefix}-name-error`
  const emailId = `${idPrefix}-email`
  const emailErrorId = `${idPrefix}-email-error`
  const passwordId = `${idPrefix}-password`
  const passwordHintId = `${idPrefix}-password-hint`
  const passwordErrorId = `${idPrefix}-password-error`
  const roleErrorId = `${idPrefix}-role-error`
  const formHeadingId = `${idPrefix}-heading`

  function switchMode(nextMode) {
    if (nextMode === mode || submitting) return
    setMode(nextMode)
    setFieldErrors({})
    setFormError('')
    onModeChange?.(nextMode)
  }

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
    const allErrors = validateFields(mode, { name, email, password, role })
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (allErrors[field]) {
        next[field] = allErrors[field]
      } else {
        delete next[field]
      }
      return next
    })
  }

  function focusFirstError(errors) {
    if (isRegister && errors.name && nameRef.current) {
      nameRef.current.focus()
    } else if (errors.email && emailRef.current) {
      emailRef.current.focus()
    } else if (errors.password && passwordRef.current) {
      passwordRef.current.focus()
    } else if (isRegister && errors.role && roleRef.current) {
      roleRef.current.focus()
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setFormError('')
    const values = { name, email, password, role }
    const errors = validateFields(mode, values)

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      focusFirstError(errors)
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    const cleanEmail = email.trim().toLowerCase()
    const path = isRegister ? '/api/register' : '/api/login'
    const payload = isRegister
      ? { name: name.trim(), email: cleanEmail, password, role }
      : { email: cleanEmail, password }

    try {
      const data = await apiRequest(path, {
        method: 'POST',
        skipUnauthorizedHandler: true,
        body: JSON.stringify(payload),
      })

      if (!data?.token || !data?.user) {
        throw new Error('Unexpected response from server. Please try again.')
      }

      onAuthSuccess({ token: data.token, user: data.user })
    } catch (err) {
      setFormError(err?.message || 'Unable to complete request. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const passwordDescribedBy =
    [
      isRegister ? passwordHintId : null,
      fieldErrors.password ? passwordErrorId : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <main id="main-content" className="auth-shell">
      {onToggleTheme ? (
        <button
          type="button"
          className="btn-icon-utility auth-theme-toggle"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
        </button>
      ) : null}
      <div className={`auth-card${isRegister ? ' auth-card-wide' : ''}`}>
        {onNavigateHome ? (
          <button
            type="button"
            className="auth-back-link"
            onClick={onNavigateHome}
          >
            <IconArrowLeft size={15} />
            <span>Back to home</span>
          </button>
        ) : null}

        <div className="auth-brand">
          {onNavigateHome ? (
            <button
              type="button"
              className="header-brand-btn"
              onClick={onNavigateHome}
              aria-label="Workbridge — back to home"
            >
              <BrandMark size={24} />
              <span className="brand-wordmark" translate="no">
                Workbridge
              </span>
            </button>
          ) : (
            <>
              <BrandMark size={24} />
              <span className="brand-wordmark" translate="no">
                Workbridge
              </span>
            </>
          )}
        </div>

        <header className="auth-header">
          <h1 id={formHeadingId} className="auth-title">
            {isRegister ? 'Create account' : 'Sign in'}
          </h1>
          <p className="auth-subtitle">
            Direct client–freelancer milestones and simulated escrow workspace.
          </p>
        </header>

        <div
          className="segmented-control"
          role="group"
          aria-label="Authentication mode"
        >
          <button
            type="button"
            className={`segmented-btn${!isRegister ? ' is-selected' : ''}`}
            aria-pressed={!isRegister}
            onClick={() => switchMode('login')}
            disabled={submitting}
          >
            {!isRegister ? (
              <motion.span
                layoutId="auth-mode-indicator"
                className="segmented-active-pill"
                transition={SPRING_NAV}
                aria-hidden="true"
              />
            ) : null}
            <span className="segmented-btn-label">Sign in</span>
          </button>
          <button
            type="button"
            className={`segmented-btn${isRegister ? ' is-selected' : ''}`}
            aria-pressed={isRegister}
            onClick={() => switchMode('register')}
            disabled={submitting}
          >
            {isRegister ? (
              <motion.span
                layoutId="auth-mode-indicator"
                className="segmented-active-pill"
                transition={SPRING_NAV}
                aria-hidden="true"
              />
            ) : null}
            <span className="segmented-btn-label">Create account</span>
          </button>
        </div>

        <AnimatePresence mode="wait">
          {notice && !formError ? (
            <motion.div
              key="auth-notice"
              className="inline-notice auth-notice"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <span>{notice}</span>
            </motion.div>
          ) : formError ? (
            <motion.div
              key="auth-error"
              className="alert alert-error"
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <span className="alert-text">{formError}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <form
          className="auth-form"
          onSubmit={handleSubmit}
          aria-labelledby={formHeadingId}
          noValidate
        >
          {isRegister ? (
            <div className="field-group">
              <label className="field-label" htmlFor={nameId}>
                Full name
              </label>
              <input
                ref={nameRef}
                id={nameId}
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Alex Rivera"
                className={`text-input${fieldErrors.name ? ' is-invalid' : ''}`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  clearFieldError('name')
                }}
                onBlur={() => handleBlur('name')}
                aria-invalid={fieldErrors.name ? 'true' : undefined}
                aria-describedby={fieldErrors.name ? nameErrorId : undefined}
              />
              {fieldErrors.name ? (
                <p id={nameErrorId} className="field-error" role="alert">
                  {fieldErrors.name}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="field-group">
            <label className="field-label" htmlFor={emailId}>
              Email address
            </label>
            <input
              ref={emailRef}
              id={emailId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="you@example.com"
              className={`text-input${fieldErrors.email ? ' is-invalid' : ''}`}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                clearFieldError('email')
              }}
              onBlur={() => handleBlur('email')}
              aria-invalid={fieldErrors.email ? 'true' : undefined}
              aria-describedby={fieldErrors.email ? emailErrorId : undefined}
            />
            {fieldErrors.email ? (
              <p id={emailErrorId} className="field-error" role="alert">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={passwordId}>
              Password
            </label>
            <input
              ref={passwordRef}
              id={passwordId}
              name="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              placeholder={
                isRegister ? 'Create a password' : 'Enter your password'
              }
              className={`text-input${
                fieldErrors.password ? ' is-invalid' : ''
              }`}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                clearFieldError('password')
              }}
              onBlur={() => handleBlur('password')}
              aria-invalid={fieldErrors.password ? 'true' : undefined}
              aria-describedby={passwordDescribedBy}
            />
            {isRegister ? (
              <p id={passwordHintId} className="field-hint">
                At least {MIN_PASSWORD_LENGTH} characters ({MAX_PASSWORD_BYTES}{' '}
                bytes max).
              </p>
            ) : null}
            {fieldErrors.password ? (
              <p id={passwordErrorId} className="field-error" role="alert">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          {isRegister ? (
            <fieldset
              className="role-fieldset"
              aria-describedby={fieldErrors.role ? roleErrorId : undefined}
            >
              <legend className="field-label">Account role</legend>
              <div className="role-options">
                <label
                  className={`role-option${
                    role === 'freelancer' ? ' is-selected' : ''
                  }`}
                >
                  <input
                    ref={roleRef}
                    type="radio"
                    name="role"
                    value="freelancer"
                    checked={role === 'freelancer'}
                    onChange={() => {
                      setRole('freelancer')
                      clearFieldError('role')
                    }}
                    className="role-radio"
                  />
                  <span className="role-copy">
                    <span className="role-name">Freelancer</span>
                    <span className="role-desc">
                      Submit work &amp; log hours
                    </span>
                  </span>
                </label>

                <label
                  className={`role-option${
                    role === 'client' ? ' is-selected' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value="client"
                    checked={role === 'client'}
                    onChange={() => {
                      setRole('client')
                      clearFieldError('role')
                    }}
                    className="role-radio"
                  />
                  <span className="role-copy">
                    <span className="role-name">Client</span>
                    <span className="role-desc">
                      Fund escrow &amp; review work
                    </span>
                  </span>
                </label>
              </div>
              {fieldErrors.role ? (
                <p id={roleErrorId} className="field-error" role="alert">
                  {fieldErrors.role}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          <button
            type="submit"
            className="btn-primary auth-submit"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>
                  {isRegister ? 'Creating account…' : 'Signing in…'}
                </span>
              </>
            ) : isRegister ? (
              'Create account'
            ) : (
              'Sign in'
            )}
          </button>
        </form>

        <p className="auth-footnote">
          Escrow balances and releases in Workbridge are simulated for
          demonstration purposes.
        </p>
      </div>
    </main>
  )
}
