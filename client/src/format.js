const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function formatShortDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function getProjectStatusTone(status) {
  if (status === 'Completed') return 'success'
  if (status === 'Cancelled') return 'muted'
  return 'info'
}
