// Everything the app shows is DERIVED from the raw records, never stored twice.
// Log an activity once and the skill hours, the charts, the heatmap and the streaks all follow from it.
import { addDays, daysInMonth, isoToKey, lastNDays, monthShort, mondayOf, parseKey, todayKey, dayName } from './dates'

export const skillMinutes = (data) => {
  const m = {}
  for (const a of data.activities) if (a.skillId) m[a.skillId] = (m[a.skillId] || 0) + a.minutes
  return m
}
// A session linked to several tasks shares its minutes between them equally.
export const taskFocusMinutes = (data) => {
  const m = {}
  for (const s of data.sessions) { const ids = s.taskIds || []; for (const id of ids) m[id] = (m[id] || 0) + s.minutes / ids.length }
  return m
}
export const minutesByDate = (data) => {
  const m = {}
  for (const a of data.activities) m[a.date] = (m[a.date] || 0) + a.minutes
  return m
}
export const focusOn = (data, key) => data.sessions.filter((s) => s.date === key).reduce((t, s) => t + s.minutes, 0)
export const focusToday = (data, today = todayKey()) => focusOn(data, today)
export const sessionsOn = (data, key) => data.sessions.filter((s) => s.date === key)
export const focusSessionsToday = (data, today = todayKey()) => sessionsOn(data, today).length

// ── habits ──
// Streak = consecutive days with a check-in counted back from today. If today is not checked yet the
// streak is "at risk" but not broken until the day ends, so counting starts from yesterday.
export function habitStreak(habit, today = todayKey()) {
  let key = habit.logs[today] ? today : addDays(today, -1), n = 0
  while (habit.logs[key]) { n++; key = addDays(key, -1) }
  return n
}
export function habitBestStreak(habit) {
  const keys = Object.keys(habit.logs).filter((k) => habit.logs[k]).sort()
  let best = 0, run = 0, prev = null
  for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k }
  return best
}
// Share of the last `days` days (never before the habit was first checked) that were checked.
export function habitRate(habit, days = 30, today = todayKey()) {
  const keys = Object.keys(habit.logs).filter((k) => habit.logs[k]).sort()
  if (!keys.length) return 0
  const win = lastNDays(days, today), first = keys[0]
  const span = win.filter((k) => k >= first)
  return span.length ? Math.round((span.filter((k) => habit.logs[k]).length / span.length) * 100) : 0
}
export const habitAtRisk = (habit, today = todayKey()) => !habit.logs[today] && habitStreak(habit, today) > 0

// ── daily activity score (study time + habit check-ins + finished tasks) ──
export function dayScores(data) {
  const map = {}
  const bump = (k, f, v) => { if (!k) return; (map[k] ||= { minutes: 0, habits: 0, tasks: 0 })[f] += v }
  for (const a of data.activities) bump(a.date, 'minutes', a.minutes)
  for (const h of data.habits) for (const k of Object.keys(h.logs)) if (h.logs[k]) bump(k, 'habits', 1)
  for (const t of data.tasks) if (t.done) bump(isoToKey(t.completedAt), 'tasks', 1)
  return map
}
export const levelOf = (s) => {
  if (!s) return 0
  const score = s.minutes / 30 + s.habits + s.tasks
  return score <= 0 ? 0 : score < 1.5 ? 1 : score < 3 ? 2 : score < 5 ? 3 : 4
}
export function streaks(data, today = todayKey()) {
  const scores = dayScores(data)
  const active = (k) => levelOf(scores[k]) > 0
  let current = 0, key = active(today) ? today : addDays(today, -1)
  while (active(key)) { current++; key = addDays(key, -1) }
  const keys = Object.keys(scores).filter(active).sort()
  let best = 0, run = 0, prev = null
  for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k }
  return { current, best: Math.max(best, current), activeDays: keys.length }
}

// ── charts ──
export function weekChart(data, today = todayKey()) {
  const m = minutesByDate(data)
  return lastNDays(7, today).map((k) => ({ date: k, day: dayName(k), hours: Math.round(((m[k] || 0) / 60) * 10) / 10 }))
}
export const weekMinutes = (data, today = todayKey()) => { const m = minutesByDate(data); return lastNDays(7, today).reduce((t, k) => t + (m[k] || 0), 0) }
export const openTasksSorted = (data) => data.tasks.filter((t) => !t.done).sort((a, b) => new Date(a.due) - new Date(b.due))

// ── periods: week / month / year, navigable with an offset (0 = current, -1 = previous ...) ──
export function periodRange(period, offset = 0, today = todayKey()) {
  const t = parseKey(today)
  if (period === 'week') {
    const start = addDays(mondayOf(today), offset * 7), days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    const fmt = (k) => parseKey(k).toLocaleDateString('en', { day: 'numeric', month: 'short' })
    return { period, start, end: days[6], label: `${fmt(days[0])} – ${fmt(days[6])}, ${parseKey(days[6]).getFullYear()}`, buckets: days.map((k) => ({ key: k, label: dayName(k), from: k, to: k })) }
  }
  if (period === 'month') {
    const d = new Date(t.getFullYear(), t.getMonth() + offset, 1), y = d.getFullYear(), m = d.getMonth(), n = daysInMonth(y, m)
    const key = (i) => `${y}-${String(m + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`
    return { period, start: key(1), end: key(n), label: d.toLocaleDateString('en', { month: 'long', year: 'numeric' }), buckets: Array.from({ length: n }, (_, i) => ({ key: key(i + 1), label: String(i + 1), from: key(i + 1), to: key(i + 1) })) }
  }
  const y = t.getFullYear() + offset
  const mk = (m) => `${y}-${String(m + 1).padStart(2, '0')}`
  return { period: 'year', start: `${y}-01-01`, end: `${y}-12-31`, label: String(y), buckets: Array.from({ length: 12 }, (_, m) => ({ key: mk(m), label: monthShort(m), from: `${mk(m)}-01`, to: `${mk(m)}-31` })) }
}
export function periodStats(data, period, offset = 0, today = todayKey(), skillId = '') {
  const cur = periodRange(period, offset, today), prev = periodRange(period, offset - 1, today)
  const acts = data.activities.filter((a) => !skillId || a.skillId === skillId)
  const sum = (from, to, pick) => acts.filter((a) => a.date >= from && a.date <= to && (!pick || pick(a))).reduce((t, a) => t + a.minutes, 0)
  const buckets = cur.buckets.map((b) => {
    const row = { key: b.key, label: b.label, total: 0 }
    for (const a of acts) if (a.date >= b.from && a.date <= b.to) { const id = a.skillId || '_none'; row[id] = (row[id] || 0) + a.minutes; row.total += a.minutes }
    return row
  })
  const total = sum(cur.start, cur.end), prevTotal = sum(prev.start, prev.end)
  const activeDays = new Set(acts.filter((a) => a.date >= cur.start && a.date <= cur.end).map((a) => a.date)).size
  const perSkill = data.skills.map((s) => {
    const c = data.activities.filter((a) => a.skillId === s.id && a.date >= cur.start && a.date <= cur.end).reduce((t, a) => t + a.minutes, 0)
    const p = data.activities.filter((a) => a.skillId === s.id && a.date >= prev.start && a.date <= prev.end).reduce((t, a) => t + a.minutes, 0)
    return { id: s.id, name: s.name, color: s.color, cur: c, prev: p, change: p ? ((c - p) / p) * 100 : c ? null : 0 }
  })
  const best = buckets.reduce((b, x) => (x.total > (b?.total || 0) ? x : b), null)
  return {
    range: cur, prevLabel: prev.label, buckets, total, prevTotal,
    change: prevTotal ? ((total - prevTotal) / prevTotal) * 100 : null,
    activeDays, avgPerActiveDay: activeDays ? total / activeDays : 0, best, perSkill,
  }
}
