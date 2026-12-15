// All day keys are LOCAL dates ("YYYY-MM-DD"). The old code used toISOString(), which is UTC
// and shows the wrong day for users in India between 00:00 and 05:30.
const pad = (n) => String(n).padStart(2, '0')
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayKey = () => dateKey()
export const parseKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (key, n) => { const d = parseKey(key); d.setDate(d.getDate() + n); return dateKey(d) }
export const lastNDays = (n, end = todayKey()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
export const mondayOf = (key = todayKey()) => { const d = parseKey(key); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return dateKey(d) }
export const weekDays = (key = todayKey()) => { const m = mondayOf(key); return Array.from({ length: 7 }, (_, i) => addDays(m, i)) }
export const isoToKey = (iso) => (iso ? dateKey(new Date(iso)) : '')
export const fmtHours = (mins) => ((mins || 0) / 60).toFixed(1)
export const dayName = (key) => parseKey(key).toLocaleDateString('en', { weekday: 'short' })
export const prettyDate = (key) => parseKey(key).toLocaleDateString('en', { day: 'numeric', month: 'short' })
export const greeting = (d = new Date()) => { const h = d.getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night' }
export const dueText = (iso, now = Date.now()) => {
  const ms = new Date(iso) - now
  if (ms < 0) return 'Overdue'
  const days = Math.floor(ms / 86400000), hours = Math.floor((ms % 86400000) / 3600000)
  return days ? `In ${days}d ${hours}h` : hours ? `In ${hours}h` : 'Due soon'
}
export const uid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate()
export const monthLabel = (y, m) => new Date(y, m, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' })
export const monthShort = (m) => new Date(2000, m, 1).toLocaleDateString('en', { month: 'short' })
export const longDate = (key) => parseKey(key).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })
export const relDateLabel = (key, today = todayKey()) => key === today ? 'Today' : key === addDays(today, 1) ? 'Tomorrow' : key === addDays(today, -1) ? 'Yesterday' : longDate(key)
export const toLocalInput = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }
// "2026-12-20" -> 18:00 local that day; "2026-12-20T09:30" -> exact time. Returns ISO or null.
export const parseDue = (v) => {
  if (!v || typeof v !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v.trim()); if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 18, m[5] ? +m[5] : 0, 0, 0)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
export const isValidKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k
export const fmtHM = (mins) => { mins = Math.round(mins || 0); const h = Math.floor(mins / 60), m = mins % 60; return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m` }
