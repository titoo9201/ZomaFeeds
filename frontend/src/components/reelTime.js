// Helpers shared by the reel comments sheet (C-06) — kept out of the component files so
// react-refresh only sees components there.

const DAY_MONTH = { day: 'numeric', month: 'short' }

// "just now" · "2m ago" · "3h ago" · "4d ago" · then a short date ("2 Dec", or "2 Dec 2025" in another year).
export const formatTimeAgo = (value, now = Date.now()) => {
  if (!value) return ''
  const date = new Date(value)
  const seconds = Math.max(0, (now - date.getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatShortDate(value, now)
}

export const formatShortDate = (value, now = Date.now()) => {
  if (!value) return ''
  const date = new Date(value)
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString('en-IN', sameYear ? DAY_MONTH : { ...DAY_MONTH, year: 'numeric' })
}

// "Aarav Mehta" → "AM" (first + last word), single word → first letter.
export const getInitials = name => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'U'
  const letters = words.length === 1 ? words[0][0] : words[0][0] + words[words.length - 1][0]
  return letters.toUpperCase()
}
