const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const shortMonthDayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const compactCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const hoursFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const PROJECT_ICONS = ['briefcase', 'layers', 'clock', 'file', 'check', 'grid']

export function getProjectIcon(projectId) {
  const index = Math.abs(Math.floor(Number(projectId) || 0)) % PROJECT_ICONS.length
  return PROJECT_ICONS[index]
}

export function getInitials(name) {
  const cleaned = String(name || '').trim()
  if (!cleaned) return '?'
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function formatShortDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return dateTimeFormatter.format(date)
}

function parseDateParts(value) {
  if (!value) return null
  const raw = String(value).trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const localDate = new Date(year, month - 1, day)
  if (
    localDate.getFullYear() === year &&
    localDate.getMonth() === month - 1 &&
    localDate.getDate() === day
  ) {
    return localDate
  }
  return null
}

export function formatDateOnly(value) {
  if (!value) return '—'
  const local = parseDateParts(value)
  if (local) return dateFormatter.format(local)
  return formatShortDate(value)
}

export function formatMonthDay(value) {
  if (!value) return '—'
  const local = parseDateParts(value)
  if (local) return shortMonthDayFormatter.format(local)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return shortMonthDayFormatter.format(date)
}

export function getTodayDateInput() {
  const now = new Date()
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatCurrency(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '$0.00'
  return currencyFormatter.format(numeric)
}

export function formatCompactCurrency(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '$0'
  return compactCurrencyFormatter.format(numeric)
}

export function formatHours(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '0.00 hrs'
  const formatted = hoursFormatter.format(numeric)
  return numeric === 1 ? `${formatted} hr` : `${formatted} hrs`
}

export function formatFileSize(bytes) {
  const numeric = Number(bytes)
  if (!Number.isFinite(numeric) || numeric < 0) return '—'
  if (numeric < 1024) return `${Math.round(numeric)} B`
  if (numeric < 1024 * 1024) return `${(numeric / 1024).toFixed(1)} KB`
  return `${(numeric / (1024 * 1024)).toFixed(1)} MB`
}

export function getEscrowStatusLabel(escrowStatus) {
  if (!escrowStatus) return 'Unfunded'
  return escrowStatus
}

export function milestoneNeedsAction(milestone, role) {
  if (!milestone) return false
  if (role === 'client') {
    return (
      milestone.status === 'Submitted' ||
      (milestone.status === 'Pending' && !milestone.escrow_status)
    )
  }
  if (role === 'freelancer') {
    return (
      milestone.status === 'Funded' ||
      milestone.status === 'Revision Requested'
    )
  }
  return false
}

export function getProjectProgress(milestones) {
  const list = Array.isArray(milestones) ? milestones : []
  const total = list.length
  if (total === 0) {
    return { total: 0, approved: 0, percent: null }
  }
  const approved = list.filter((item) => item.status === 'Approved').length
  return {
    total,
    approved,
    percent: Math.round((approved / total) * 100),
  }
}

export function getNextMilestoneDueDate(milestones) {
  const list = Array.isArray(milestones) ? milestones : []
  const dates = list
    .filter((item) => item.status !== 'Approved' && item.due_date)
    .map((item) => String(item.due_date).slice(0, 10))
    .filter((val) => /^\d{4}-\d{2}-\d{2}$/.test(val))
    .sort()
  return dates.length > 0 ? dates[0] : null
}

export function formatBudgetRange(min, max) {
  const hasMin = min !== null && min !== undefined && min !== ''
  const hasMax = max !== null && max !== undefined && max !== ''
  const minVal = hasMin ? Number(min) : NaN
  const maxVal = hasMax ? Number(max) : NaN
  const validMin = Number.isFinite(minVal) && minVal > 0
  const validMax = Number.isFinite(maxVal) && maxVal > 0

  if (validMin && validMax) {
    if (minVal === maxVal) return formatCompactCurrency(minVal)
    return `${formatCompactCurrency(minVal)} – ${formatCompactCurrency(maxVal)}`
  }
  if (validMin) return `From ${formatCompactCurrency(minVal)}`
  if (validMax) return `Up to ${formatCompactCurrency(maxVal)}`
  return 'Budget negotiable'
}

export function formatHourlyRate(rate) {
  if (rate === null || rate === undefined || rate === '') return null
  const numeric = Number(rate)
  if (!Number.isFinite(numeric) || numeric <= 0) return null
  return `${formatCurrency(numeric)}/hr`
}

export function parseSkillsList(skillsString) {
  if (!skillsString || typeof skillsString !== 'string') return []
  const seen = new Set()
  const result = []
  for (const part of skillsString.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false
  const trimmed = url.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
