import { useEffect, useId, useRef, useState } from 'react'
import { apiRequest, setToken } from '../api.js'
import { isSafeHttpUrl } from '../format.js'
import { IconCheck, IconMoon, IconSun } from './Icons.jsx'
import { UserAvatar } from './UserAvatar.jsx'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 6
const MAX_PASSWORD_BYTES = 72
const MAX_NAME_LENGTH = 100
const MAX_TITLE_LENGTH = 100
const MAX_BIO_LENGTH = 500
const MAX_SKILLS_LENGTH = 255
const MAX_PORTFOLIO_URL_LENGTH = 255
const MAX_HOURLY_RATE = 9999.99
const AVAILABILITY_OPTIONS = ['Available', 'Limited', 'Unavailable']
const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_AVATAR_EXTS = ['.png', '.jpg', '.jpeg', '.webp']
const ALLOWED_AVATAR_MIMES = ['image/png', 'image/jpeg', 'image/webp']
const textEncoder = new TextEncoder()

function getUtf8ByteLength(value) {
  return textEncoder.encode(value).length
}

function getFileExtension(filename) {
  const index = String(filename || '').lastIndexOf('.')
  if (index === -1) return ''
  return filename.slice(index).toLowerCase()
}

function formatRoleLabel(role) {
  if (role === 'client') return 'Client'
  if (role === 'freelancer') return 'Freelancer'
  return role
}

function validateAvatarFile(file) {
  if (!file) return 'Choose an image file to upload.'
  const ext = getFileExtension(file.name)
  if (
    !ALLOWED_AVATAR_EXTS.includes(ext) ||
    (file.type && !ALLOWED_AVATAR_MIMES.includes(file.type))
  ) {
    return 'Avatar must be a PNG, JPG, JPEG, or WebP image (SVG is not allowed).'
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return 'Avatar must be 2 MB or smaller.'
  }
  return ''
}

function validateProfileForm(
  { name, email, title, bio, skills, portfolioUrl, hourlyRate, availability },
  isFreelancer
) {
  const errors = {}
  const cleanName = name.trim()
  const cleanEmail = email.trim()
  const cleanTitle = title.trim()
  const cleanBio = bio.trim()

  if (!cleanName) {
    errors.name = 'Enter your full name.'
  } else if (cleanName.length > MAX_NAME_LENGTH) {
    errors.name = `Keep your name to ${MAX_NAME_LENGTH} characters or fewer.`
  }

  if (!cleanEmail) {
    errors.email = 'Enter your email address.'
  } else if (cleanEmail.length > 255 || !EMAIL_PATTERN.test(cleanEmail)) {
    errors.email = 'Enter a valid email address.'
  }

  if (cleanTitle.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep your title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }

  if (cleanBio.length > MAX_BIO_LENGTH) {
    errors.bio = `Keep your bio to ${MAX_BIO_LENGTH} characters or fewer.`
  }

  if (isFreelancer) {
    const cleanSkills = String(skills || '').trim()
    if (cleanSkills.length > MAX_SKILLS_LENGTH) {
      errors.skills = `Keep skills to ${MAX_SKILLS_LENGTH} characters or fewer.`
    }

    const cleanUrl = String(portfolioUrl || '').trim()
    if (cleanUrl) {
      if (cleanUrl.length > MAX_PORTFOLIO_URL_LENGTH) {
        errors.portfolioUrl = `Keep your portfolio URL to ${MAX_PORTFOLIO_URL_LENGTH} characters or fewer.`
      } else if (!isSafeHttpUrl(cleanUrl)) {
        errors.portfolioUrl = 'Enter a valid URL starting with https:// or http://.'
      }
    }

    const rawRate = String(hourlyRate ?? '').trim()
    if (rawRate) {
      const parsedRate = Number(rawRate)
      if (!Number.isFinite(parsedRate) || parsedRate < 0.01 || parsedRate > MAX_HOURLY_RATE) {
        errors.hourlyRate = `Enter an hourly rate between $0.01 and $${MAX_HOURLY_RATE.toFixed(2)}.`
      }
    }

    if (availability && !AVAILABILITY_OPTIONS.includes(availability)) {
      errors.availability = 'Choose Available, Limited, or Unavailable.'
    }
  }

  return errors
}

function ProfileSection({ user, avatarVersion, onUserUpdated, onAvatarUpdated }) {
  const isFreelancer = user.role === 'freelancer'
  const idPrefix = useId()
  const fileInputRef = useRef(null)
  const removeTriggerRef = useRef(null)
  const removeCancelRef = useRef(null)
  const nameRef = useRef(null)
  const emailRef = useRef(null)
  const titleRef = useRef(null)
  const bioRef = useRef(null)
  const skillsRef = useRef(null)
  const portfolioRef = useRef(null)
  const hourlyRateRef = useRef(null)
  const availabilityRef = useRef(null)

  const [avatarError, setAvatarError] = useState('')
  const [avatarNotice, setAvatarNotice] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const [removingAvatar, setRemovingAvatar] = useState(false)

  const [name, setName] = useState(user.name || '')
  const [email, setEmail] = useState(user.email || '')
  const [title, setTitle] = useState(user.title || '')
  const [bio, setBio] = useState(user.bio || '')
  const [skills, setSkills] = useState(user.skills || '')
  const [portfolioUrl, setPortfolioUrl] = useState(user.portfolio_url || '')
  const [hourlyRate, setHourlyRate] = useState(
    user.hourly_rate !== null && user.hourly_rate !== undefined
      ? String(user.hourly_rate)
      : ''
  )
  const [availability, setAvailability] = useState(
    user.availability || 'Available'
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const avatarInputId = `${idPrefix}-avatar`
  const avatarHintId = `${idPrefix}-avatar-hint`
  const avatarErrorId = `${idPrefix}-avatar-error`
  const nameId = `${idPrefix}-name`
  const nameErrorId = `${idPrefix}-name-error`
  const emailId = `${idPrefix}-email`
  const emailErrorId = `${idPrefix}-email-error`
  const titleId = `${idPrefix}-title`
  const titleHintId = `${idPrefix}-title-hint`
  const titleErrorId = `${idPrefix}-title-error`
  const bioId = `${idPrefix}-bio`
  const bioHintId = `${idPrefix}-bio-hint`
  const bioErrorId = `${idPrefix}-bio-error`
  const skillsId = `${idPrefix}-skills`
  const skillsHintId = `${idPrefix}-skills-hint`
  const skillsErrorId = `${idPrefix}-skills-error`
  const portfolioId = `${idPrefix}-portfolio`
  const portfolioHintId = `${idPrefix}-portfolio-hint`
  const portfolioErrorId = `${idPrefix}-portfolio-error`
  const hourlyRateId = `${idPrefix}-hourly-rate`
  const hourlyRateErrorId = `${idPrefix}-hourly-rate-error`
  const availabilityId = `${idPrefix}-availability`
  const availabilityErrorId = `${idPrefix}-availability-error`

  useEffect(() => {
    if (!confirmingRemove) return
    removeCancelRef.current?.focus()
  }, [confirmingRemove])

  useEffect(() => {
    if (!confirmingRemove || removingAvatar) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setConfirmingRemove(false)
        requestAnimationFrame(() => removeTriggerRef.current?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmingRemove, removingAvatar])

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0] || null
    if (!file) return

    setAvatarError('')
    setAvatarNotice('')
    setConfirmingRemove(false)

    const validationError = validateAvatarFile(file)
    if (validationError) {
      setAvatarError(validationError)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setUploadingAvatar(true)
    const formData = new FormData()
    formData.append('avatar', file)

    try {
      const data = await apiRequest('/api/me/avatar', {
        method: 'POST',
        body: formData,
      })
      if (data?.user) {
        onAvatarUpdated(data.user)
      }
      setAvatarNotice('Profile photo updated.')
    } catch (err) {
      setAvatarError(
        err?.status
          ? err.message
          : 'Could not upload photo. Confirm the backend is running and try again.'
      )
    } finally {
      setUploadingAvatar(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleConfirmRemoveAvatar() {
    if (removingAvatar) return
    setAvatarError('')
    setAvatarNotice('')
    setRemovingAvatar(true)

    try {
      const data = await apiRequest('/api/me/avatar', { method: 'DELETE' })
      if (data?.user) {
        onAvatarUpdated(data.user)
      }
      setConfirmingRemove(false)
      setAvatarNotice('Profile photo removed.')
    } catch (err) {
      setAvatarError(
        err?.status
          ? err.message
          : 'Could not remove photo. Confirm the backend is running and try again.'
      )
    } finally {
      setRemovingAvatar(false)
    }
  }

  function clearFieldError(field) {
    if (!fieldErrors[field]) return
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function handleSaveProfile(event) {
    event.preventDefault()
    if (savingProfile) return

    setProfileError('')
    setProfileNotice('')
    const errors = validateProfileForm(
      { name, email, title, bio, skills, portfolioUrl, hourlyRate, availability },
      isFreelancer
    )

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.name) nameRef.current?.focus()
      else if (errors.email) emailRef.current?.focus()
      else if (errors.title) titleRef.current?.focus()
      else if (errors.bio) bioRef.current?.focus()
      else if (errors.skills) skillsRef.current?.focus()
      else if (errors.portfolioUrl) portfolioRef.current?.focus()
      else if (errors.hourlyRate) hourlyRateRef.current?.focus()
      else if (errors.availability) availabilityRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSavingProfile(true)

    const payload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      title: title.trim(),
      bio: bio.trim(),
    }

    if (isFreelancer) {
      payload.skills = skills.trim()
      payload.portfolioUrl = portfolioUrl.trim()
      const trimmedRate = String(hourlyRate ?? '').trim()
      payload.hourlyRate = trimmedRate
        ? Number(Number(trimmedRate).toFixed(2))
        : null
      payload.availability = availability
    }

    try {
      const data = await apiRequest('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      if (data?.token) {
        setToken(data.token)
      }
      if (data?.user) {
        setName(data.user.name || '')
        setEmail(data.user.email || '')
        setTitle(data.user.title || '')
        setBio(data.user.bio || '')
        setSkills(data.user.skills || '')
        setPortfolioUrl(data.user.portfolio_url || '')
        setHourlyRate(
          data.user.hourly_rate !== null && data.user.hourly_rate !== undefined
            ? String(data.user.hourly_rate)
            : ''
        )
        setAvailability(data.user.availability || 'Available')
        onUserUpdated(data.user)
      }
      setProfileNotice('Profile saved.')
    } catch (err) {
      setProfileError(
        err?.status
          ? err.message
          : 'Could not update profile. Confirm the backend is running and try again.'
      )
    } finally {
      setSavingProfile(false)
    }
  }

  return (
    <section className="settings-section" aria-labelledby="profile-heading">
      <div className="settings-section-head">
        <h2 id="profile-heading" className="section-title">
          Profile
        </h2>
        <p className="settings-section-copy">
          Update your display photo, contact details, title, and bio.
        </p>
      </div>

      {/* Avatar uploader */}
      <div className="avatar-settings-block">
        <UserAvatar
          userId={user.id}
          name={user.name}
          hasAvatar={user.has_avatar}
          avatarUrl={user.avatar_url}
          version={avatarVersion}
          size="lg"
        />

        <div className="avatar-settings-controls">
          <div className="avatar-button-row">
            <label
              htmlFor={avatarInputId}
              className={`btn-utility avatar-upload-label${
                uploadingAvatar || removingAvatar ? ' is-disabled' : ''
              }`}
            >
              {uploadingAvatar ? (
                <>
                  <span className="spinner spinner-dark" aria-hidden="true" />
                  <span>Uploading…</span>
                </>
              ) : (
                <span>Upload photo</span>
              )}
            </label>
            <input
              ref={fileInputRef}
              id={avatarInputId}
              name="avatar"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar || removingAvatar}
              aria-describedby={
                avatarError ? `${avatarHintId} ${avatarErrorId}` : avatarHintId
              }
            />

            {user.has_avatar && !confirmingRemove ? (
              <button
                ref={removeTriggerRef}
                type="button"
                className="btn-utility"
                onClick={() => {
                  setAvatarError('')
                  setAvatarNotice('')
                  setConfirmingRemove(true)
                }}
                disabled={uploadingAvatar || removingAvatar}
              >
                Remove photo
              </button>
            ) : null}
          </div>

          <p id={avatarHintId} className="field-hint">
            PNG, JPG, or WebP · max 2&nbsp;MB.
          </p>

          {confirmingRemove ? (
            <div className="inline-confirm" role="region" aria-label="Confirm photo removal">
              <p className="inline-confirm-copy">
                Remove your profile photo? Your account falls back to initials.
              </p>
              <div className="inline-confirm-actions">
                <button
                  ref={removeCancelRef}
                  type="button"
                  className="btn-utility"
                  onClick={() => {
                    setConfirmingRemove(false)
                    requestAnimationFrame(() => removeTriggerRef.current?.focus())
                  }}
                  disabled={removingAvatar}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={handleConfirmRemoveAvatar}
                  disabled={removingAvatar}
                >
                  {removingAvatar ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      <span>Removing…</span>
                    </>
                  ) : (
                    'Confirm remove'
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {avatarError ? (
            <p id={avatarErrorId} className="field-error" role="alert">
              {avatarError}
            </p>
          ) : null}
          {avatarNotice ? (
            <p className="inline-feedback-text" role="status" aria-live="polite">
              {avatarNotice}
            </p>
          ) : null}
        </div>
      </div>

      {/* Editable profile fields */}
      <form className="settings-form" onSubmit={handleSaveProfile} noValidate>
        {profileError ? (
          <div className="alert alert-error settings-alert" role="alert">
            <span className="alert-text">{profileError}</span>
          </div>
        ) : null}
        {profileNotice ? (
          <div className="inline-notice" role="status" aria-live="polite">
            <span>{profileNotice}</span>
            <button
              type="button"
              className="notice-dismiss"
              onClick={() => setProfileNotice('')}
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <div className="create-form-grid">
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
              className={`text-input${fieldErrors.name ? ' is-invalid' : ''}`}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                clearFieldError('name')
                if (profileNotice) setProfileNotice('')
              }}
              aria-invalid={fieldErrors.name ? 'true' : undefined}
              aria-describedby={fieldErrors.name ? nameErrorId : undefined}
            />
            {fieldErrors.name ? (
              <p id={nameErrorId} className="field-error" role="alert">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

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
              className={`text-input${fieldErrors.email ? ' is-invalid' : ''}`}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                clearFieldError('email')
                if (profileNotice) setProfileNotice('')
              }}
              aria-invalid={fieldErrors.email ? 'true' : undefined}
              aria-describedby={fieldErrors.email ? emailErrorId : undefined}
            />
            {fieldErrors.email ? (
              <p id={emailErrorId} className="field-error" role="alert">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>
        </div>

        <div className="create-form-grid">
          <div className="field-group">
            <label className="field-label" htmlFor={titleId}>
              Title <span className="label-optional">(optional)</span>
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              autoComplete="organization-title"
              placeholder={
                user.role === 'freelancer'
                  ? 'Product Designer'
                  : 'Operations Lead'
              }
              className={`text-input${fieldErrors.title ? ' is-invalid' : ''}`}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                clearFieldError('title')
                if (profileNotice) setProfileNotice('')
              }}
              aria-invalid={fieldErrors.title ? 'true' : undefined}
              aria-describedby={
                fieldErrors.title ? `${titleHintId} ${titleErrorId}` : titleHintId
              }
            />
            <p id={titleHintId} className="field-hint tabular-nums">
              {title.trim().length}/{MAX_TITLE_LENGTH} characters
            </p>
            {fieldErrors.title ? (
              <p id={titleErrorId} className="field-error" role="alert">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <span className="field-label">Role</span>
            <div className="readonly-field">{formatRoleLabel(user.role)}</div>
            <p className="field-hint">Account roles cannot be changed.</p>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={bioId}>
            Bio <span className="label-optional">(optional)</span>
          </label>
          <textarea
            ref={bioRef}
            id={bioId}
            name="bio"
            rows={3}
            autoComplete="off"
            placeholder="Brief summary of your work or focus areas"
            className={`text-input textarea-input${
              fieldErrors.bio ? ' is-invalid' : ''
            }`}
            value={bio}
            onChange={(e) => {
              setBio(e.target.value)
              clearFieldError('bio')
              if (profileNotice) setProfileNotice('')
            }}
            aria-invalid={fieldErrors.bio ? 'true' : undefined}
            aria-describedby={
              fieldErrors.bio ? `${bioHintId} ${bioErrorId}` : bioHintId
            }
          />
          <p id={bioHintId} className="field-hint tabular-nums">
            {bio.trim().length}/{MAX_BIO_LENGTH} characters
          </p>
          {fieldErrors.bio ? (
            <p id={bioErrorId} className="field-error" role="alert">
              {fieldErrors.bio}
            </p>
          ) : null}
        </div>

        {isFreelancer ? (
          <>
            <div className="create-form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor={skillsId}>
                  Skills <span className="label-optional">(optional)</span>
                </label>
                <input
                  ref={skillsRef}
                  id={skillsId}
                  name="skills"
                  type="text"
                  autoComplete="off"
                  placeholder="React, Node.js, MySQL"
                  className={`text-input${
                    fieldErrors.skills ? ' is-invalid' : ''
                  }`}
                  value={skills}
                  onChange={(e) => {
                    setSkills(e.target.value)
                    clearFieldError('skills')
                    if (profileNotice) setProfileNotice('')
                  }}
                  aria-invalid={fieldErrors.skills ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.skills
                      ? `${skillsHintId} ${skillsErrorId}`
                      : skillsHintId
                  }
                />
                <p id={skillsHintId} className="field-hint tabular-nums">
                  e.g., React, Node.js, MySQL · {skills.length}/
                  {MAX_SKILLS_LENGTH}
                </p>
                {fieldErrors.skills ? (
                  <p id={skillsErrorId} className="field-error" role="alert">
                    {fieldErrors.skills}
                  </p>
                ) : null}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor={portfolioId}>
                  Portfolio URL{' '}
                  <span className="label-optional">(optional)</span>
                </label>
                <input
                  ref={portfolioRef}
                  id={portfolioId}
                  name="portfolioUrl"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  spellCheck={false}
                  placeholder="https://example.com"
                  className={`text-input${
                    fieldErrors.portfolioUrl ? ' is-invalid' : ''
                  }`}
                  value={portfolioUrl}
                  onChange={(e) => {
                    setPortfolioUrl(e.target.value)
                    clearFieldError('portfolioUrl')
                    if (profileNotice) setProfileNotice('')
                  }}
                  aria-invalid={fieldErrors.portfolioUrl ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.portfolioUrl
                      ? `${portfolioHintId} ${portfolioErrorId}`
                      : portfolioHintId
                  }
                />
                <p id={portfolioHintId} className="field-hint">
                  Starts with https:// or http://
                </p>
                {fieldErrors.portfolioUrl ? (
                  <p id={portfolioErrorId} className="field-error" role="alert">
                    {fieldErrors.portfolioUrl}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="create-form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor={hourlyRateId}>
                  Hourly rate (USD){' '}
                  <span className="label-optional">(optional)</span>
                </label>
                <input
                  ref={hourlyRateRef}
                  id={hourlyRateId}
                  name="hourlyRate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={MAX_HOURLY_RATE}
                  inputMode="decimal"
                  placeholder="65.00"
                  className={`text-input tabular-nums${
                    fieldErrors.hourlyRate ? ' is-invalid' : ''
                  }`}
                  value={hourlyRate}
                  onChange={(e) => {
                    setHourlyRate(e.target.value)
                    clearFieldError('hourlyRate')
                    if (profileNotice) setProfileNotice('')
                  }}
                  aria-invalid={fieldErrors.hourlyRate ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.hourlyRate ? hourlyRateErrorId : undefined
                  }
                />
                {fieldErrors.hourlyRate ? (
                  <p
                    id={hourlyRateErrorId}
                    className="field-error"
                    role="alert"
                  >
                    {fieldErrors.hourlyRate}
                  </p>
                ) : null}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor={availabilityId}>
                  Availability
                </label>
                <select
                  ref={availabilityRef}
                  id={availabilityId}
                  name="availability"
                  className={`text-input select-input${
                    fieldErrors.availability ? ' is-invalid' : ''
                  }`}
                  value={availability}
                  onChange={(e) => {
                    setAvailability(e.target.value)
                    clearFieldError('availability')
                    if (profileNotice) setProfileNotice('')
                  }}
                  aria-invalid={fieldErrors.availability ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.availability ? availabilityErrorId : undefined
                  }
                >
                  {AVAILABILITY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                {fieldErrors.availability ? (
                  <p
                    id={availabilityErrorId}
                    className="field-error"
                    role="alert"
                  >
                    {fieldErrors.availability}
                  </p>
                ) : null}
              </div>
            </div>
          </>
        ) : null}

        <div className="settings-form-actions">
          <button
            type="submit"
            className="btn-primary btn-compact"
            disabled={savingProfile}
          >
            {savingProfile ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>Saving…</span>
              </>
            ) : (
              'Save profile'
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

function PasswordSection() {
  const idPrefix = useId()
  const currentRef = useRef(null)
  const newRef = useRef(null)
  const confirmRef = useRef(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const currentId = `${idPrefix}-current-password`
  const currentErrorId = `${idPrefix}-current-error`
  const newId = `${idPrefix}-new-password`
  const newHintId = `${idPrefix}-new-hint`
  const newErrorId = `${idPrefix}-new-error`
  const confirmId = `${idPrefix}-confirm-password`
  const confirmErrorId = `${idPrefix}-confirm-error`

  function clearFieldError(field) {
    if (!fieldErrors[field]) return
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setFormError('')
    setNotice('')

    const errors = {}
    if (!currentPassword) {
      errors.currentPassword = 'Enter your current password.'
    }
    if (!newPassword) {
      errors.newPassword = 'Enter a new password.'
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      errors.newPassword = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    } else if (getUtf8ByteLength(newPassword) > MAX_PASSWORD_BYTES) {
      errors.newPassword = `Password must be ${MAX_PASSWORD_BYTES} bytes or fewer.`
    }
    if (!confirmPassword) {
      errors.confirmPassword = 'Confirm your new password.'
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'New passwords do not match.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      if (errors.currentPassword) currentRef.current?.focus()
      else if (errors.newPassword) newRef.current?.focus()
      else if (errors.confirmPassword) confirmRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    try {
      await apiRequest('/api/me/password', {
        method: 'PATCH',
        skipUnauthorizedHandler: true,
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Password updated.')
    } catch (err) {
      setFormError(
        err?.status
          ? err.message
          : 'Could not update password. Confirm the backend is running and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="settings-section" aria-labelledby="password-heading">
      <div className="settings-section-head">
        <h2 id="password-heading" className="section-title">
          Password
        </h2>
        <p className="settings-section-copy">
          Change your password using your current credentials.
        </p>
      </div>

      <form className="settings-form" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error settings-alert" role="alert">
            <span className="alert-text">{formError}</span>
          </div>
        ) : null}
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

        <div className="field-group">
          <label className="field-label" htmlFor={currentId}>
            Current password
          </label>
          <input
            ref={currentRef}
            id={currentId}
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            className={`text-input${
              fieldErrors.currentPassword ? ' is-invalid' : ''
            }`}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value)
              clearFieldError('currentPassword')
              if (notice) setNotice('')
            }}
            aria-invalid={fieldErrors.currentPassword ? 'true' : undefined}
            aria-describedby={
              fieldErrors.currentPassword ? currentErrorId : undefined
            }
          />
          {fieldErrors.currentPassword ? (
            <p id={currentErrorId} className="field-error" role="alert">
              {fieldErrors.currentPassword}
            </p>
          ) : null}
        </div>

        <div className="create-form-grid">
          <div className="field-group">
            <label className="field-label" htmlFor={newId}>
              New password
            </label>
            <input
              ref={newRef}
              id={newId}
              name="newPassword"
              type="password"
              autoComplete="new-password"
              className={`text-input${
                fieldErrors.newPassword ? ' is-invalid' : ''
              }`}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value)
                clearFieldError('newPassword')
                if (notice) setNotice('')
              }}
              aria-invalid={fieldErrors.newPassword ? 'true' : undefined}
              aria-describedby={
                fieldErrors.newPassword
                  ? `${newHintId} ${newErrorId}`
                  : newHintId
              }
            />
            <p id={newHintId} className="field-hint">
              At least {MIN_PASSWORD_LENGTH} characters ({MAX_PASSWORD_BYTES}{' '}
              bytes max).
            </p>
            {fieldErrors.newPassword ? (
              <p id={newErrorId} className="field-error" role="alert">
                {fieldErrors.newPassword}
              </p>
            ) : null}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={confirmId}>
              Confirm new password
            </label>
            <input
              ref={confirmRef}
              id={confirmId}
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              className={`text-input${
                fieldErrors.confirmPassword ? ' is-invalid' : ''
              }`}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                clearFieldError('confirmPassword')
                if (notice) setNotice('')
              }}
              aria-invalid={fieldErrors.confirmPassword ? 'true' : undefined}
              aria-describedby={
                fieldErrors.confirmPassword ? confirmErrorId : undefined
              }
            />
            {fieldErrors.confirmPassword ? (
              <p id={confirmErrorId} className="field-error" role="alert">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>
        </div>

        <div className="settings-form-actions">
          <button
            type="submit"
            className="btn-primary btn-compact"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>Updating…</span>
              </>
            ) : (
              'Update password'
            )}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteAccountSection({ user, onAccountDeleted }) {
  const idPrefix = useId()
  const triggerRef = useRef(null)
  const passwordRef = useRef(null)

  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const passwordId = `${idPrefix}-delete-password`
  const passwordErrorId = `${idPrefix}-delete-error`
  const isClient = user.role === 'client'

  useEffect(() => {
    if (!confirming) return
    passwordRef.current?.focus()
  }, [confirming])

  useEffect(() => {
    if (!confirming || deleting) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setConfirming(false)
        setPassword('')
        setError('')
        requestAnimationFrame(() => triggerRef.current?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirming, deleting])

  async function handleConfirmDelete(event) {
    event.preventDefault()
    if (deleting) return

    if (!password) {
      setError('Enter your password to confirm permanent deletion.')
      passwordRef.current?.focus()
      return
    }

    setError('')
    setDeleting(true)

    try {
      await apiRequest('/api/me', {
        method: 'DELETE',
        skipUnauthorizedHandler: true,
        body: JSON.stringify({ password }),
      })
      onAccountDeleted()
    } catch (err) {
      setError(
        err?.status
          ? err.message
          : 'Could not delete account. Confirm the backend is running and try again.'
      )
      setDeleting(false)
    }
  }

  return (
    <section
      className="settings-section settings-danger-section"
      aria-labelledby="delete-account-heading"
    >
      <div className="settings-section-head">
        <h2 id="delete-account-heading" className="section-title">
          Delete account
        </h2>
        <p className="settings-section-copy">
          {isClient
            ? 'Deleting your account permanently removes your projects, milestones, submissions, reviews, and time logs. Blocked while any milestone holds funded simulated escrow.'
            : 'Deleting your account is blocked while you are assigned to any project.'}
        </p>
      </div>

      {!confirming ? (
        <div className="danger-trigger-row">
          <button
            ref={triggerRef}
            type="button"
            className="btn-danger-outline"
            onClick={() => {
              setError('')
              setPassword('')
              setConfirming(true)
            }}
          >
            Delete account
          </button>
        </div>
      ) : (
        <form
          className="danger-confirm-form"
          onSubmit={handleConfirmDelete}
          noValidate
        >
          {error ? (
            <div className="alert alert-error settings-alert" role="alert">
              <span className="alert-text">{error}</span>
            </div>
          ) : null}

          <div className="field-group">
            <label className="field-label" htmlFor={passwordId}>
              Confirm with your password
            </label>
            <input
              ref={passwordRef}
              id={passwordId}
              name="deletePassword"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className={`text-input${error ? ' is-invalid' : ''}`}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (error) setError('')
              }}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? passwordErrorId : undefined}
              disabled={deleting}
            />
            {error ? (
              <span id={passwordErrorId} className="sr-only">
                {error}
              </span>
            ) : null}
          </div>

          <div className="danger-confirm-actions">
            <button
              type="button"
              className="btn-utility"
              onClick={() => {
                setConfirming(false)
                setPassword('')
                setError('')
                requestAnimationFrame(() => triggerRef.current?.focus())
              }}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-danger"
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  <span>Deleting…</span>
                </>
              ) : (
                'Confirm permanent deletion'
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

export function SettingsView({
  user,
  theme,
  avatarVersion,
  onChangeTheme,
  onUserUpdated,
  onAvatarUpdated,
  onAccountDeleted,
}) {
  return (
    <div className="workspace-page settings-page">
      <div className="page-header">
        <div>
          <h1 className="workspace-heading">Settings</h1>
          <p className="page-subtitle">
            Manage workspace appearance, profile details, password, and account
            lifecycle.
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

        <div className="appearance-switch-row">
          <div>
            <p className="appearance-switch-title">Dark mode</p>
            <p className="field-hint">
              Switch between calm Light and stepped Dark monochrome surfaces.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label="Dark mode"
            className={`theme-switch${theme === 'dark' ? ' is-dark' : ''}`}
            onClick={() => onChangeTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <span className="theme-switch-icon is-sun" aria-hidden="true">
              <IconSun size={11} />
            </span>
            <span className="theme-switch-icon is-moon" aria-hidden="true">
              <IconMoon size={11} />
            </span>
            <span className="theme-switch-thumb" aria-hidden="true" />
          </button>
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

      <ProfileSection
        user={user}
        avatarVersion={avatarVersion}
        onUserUpdated={onUserUpdated}
        onAvatarUpdated={onAvatarUpdated}
      />

      <PasswordSection />

      <DeleteAccountSection user={user} onAccountDeleted={onAccountDeleted} />
    </div>
  )
}
