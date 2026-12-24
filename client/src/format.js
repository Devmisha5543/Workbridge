const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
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

const hoursFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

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

export function formatDateOnly(value) {
  if (!value) return '—'
  const raw = String(value).trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const localDate = new Date(year, month - 1, day)
    if (
      localDate.getFullYear() === year &&
      localDate.getMonth() === month - 1 &&
      localDate.getDate() === day
    ) {
      return dateFormatter.format(localDate)
    }
    return '—'
  }
  return formatShortDate(raw)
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

export function getProjectStatusTone(status) {
  if (status === 'Completed') return 'success'
  if (status === 'Cancelled') return 'muted'
  return 'info'
}

export function getMilestoneStatusTone(status) {
  if (status === 'Approved') return 'success'
  if (status === 'Revision Requested') return 'warning'
  if (status === 'Submitted') return 'purple'
  if (status === 'Funded') return 'info'
  return 'muted'
}

export function getReviewDecisionTone(decision) {
  if (decision === 'Approved') return 'success'
  if (decision === 'Revision Requested') return 'warning'
  return 'muted'
}

export function getEscrowStatusMeta(escrowStatus) {
  if (!escrowStatus) {
    return { label: 'Unfunded', tone: 'muted' }
  }
  if (escrowStatus === 'Funded') {
    return { label: 'Funded', tone: 'info' }
  }
  if (escrowStatus === 'Released') {
    return { label: 'Released', tone: 'success' }
  }
  if (escrowStatus === 'Refunded') {
    return { label: 'Refunded', tone: 'warning' }
  }
  return { label: escrowStatus, tone: 'muted' }
}
