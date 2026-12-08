// Date helpers. Messages arrive as UTC ISO strings; the browser shows them in the phone's own time zone.
const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat([], { weekday: 'long', month: 'short', day: 'numeric' })

export const formatTime = (iso) => time.format(new Date(iso))

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export function dayLabel(iso) {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return day.format(d)
}

export const sameDay = (a, b) => startOfDay(new Date(a)) === startOfDay(new Date(b))

/** Short time for the chat list: "9:41 AM" today, "Yesterday", or a weekday/date. */
export function listTime(iso) {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000)
  if (diff === 0) return formatTime(iso)
  if (diff === 1) return 'Yesterday'
  return new Intl.DateTimeFormat([], { month: 'short', day: 'numeric' }).format(d)
}
