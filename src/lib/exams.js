// Exam countdown + automatic study plan. Pure functions: everything is derived from the exam record,
// the activity log and today's date, so the plan re-balances itself every day (missed work is spread over the days left).
import { addDays, dateKey, isValidKey, parseDue, parseKey, todayKey, uid } from './dates'

export const daysUntil = (key, today = todayKey()) => Math.round((parseKey(key) - parseKey(today)) / 86400000)
export const examScopeHours = (e) => (e.topics?.length ? e.topics.reduce((t, x) => t + (Number(x.hours) || 0), 0) : Number(e.hoursNeeded) || 0)

export function examProgress(exam, data) {
  if (exam.topics?.length) {
    const total = examScopeHours(exam) || exam.topics.length
    const done = exam.topics.filter((t) => t.done).reduce((s, t) => s + (Number(t.hours) || (total === exam.topics.length ? 1 : 0)), 0)
    return Math.min(100, Math.round((done / total) * 100))
  }
  if (exam.skillId && exam.hoursNeeded) {
    const mins = data.activities.filter((a) => a.skillId === exam.skillId && a.date >= (exam.startDate || '0000')).reduce((s, a) => s + a.minutes, 0)
    return Math.min(100, Math.round((mins / 60 / exam.hoursNeeded) * 100))
  }
  return 0
}

/** Remaining study minutes for the exam. */
function remainingMinutes(exam, data) {
  if (exam.topics?.length) return Math.round(exam.topics.filter((t) => !t.done).reduce((s, t) => s + (Number(t.hours) || 1) * 60, 0))
  const need = (Number(exam.hoursNeeded) || 0) * 60
  if (!need) return 0
  const done = exam.skillId ? data.activities.filter((a) => a.skillId === exam.skillId && a.date >= (exam.startDate || '0000')).reduce((s, a) => s + a.minutes, 0) : 0
  return Math.max(0, Math.round(need - done))
}

/**
 * Day-by-day plan from `today` up to the day before the exam.
 * The last days (up to 3, only when 5+ days remain) are kept for revision, the rest is split evenly over the unfinished topics.
 */
export function buildPlan(exam, data, today = todayKey()) {
  const daysLeft = daysUntil(exam.date, today)
  const goal = data?.profile?.dailyGoal || 120
  const out = { daysLeft, days: [], dailyMinutes: 0, overGoal: false, noScope: false, remaining: 0, status: daysLeft < 0 ? 'past' : daysLeft === 0 ? 'today' : 'upcoming' }
  if (daysLeft <= 0) return out
  const remaining = remainingMinutes(exam, data); out.remaining = remaining
  const revise = daysLeft >= 5 ? Math.min(3, Math.floor(daysLeft * 0.2)) : 0
  const learnDays = daysLeft - revise
  const perDay = remaining ? Math.ceil(remaining / learnDays) : 0
  out.dailyMinutes = perDay; out.overGoal = perDay > goal; out.noScope = remaining === 0 && !exam.topics?.some((t) => t.done)
  const queue = exam.topics?.length ? exam.topics.filter((t) => !t.done).map((t) => ({ id: t.id, title: t.title, left: Math.round((Number(t.hours) || 1) * 60) })) : remaining ? [{ id: null, title: `Study ${exam.title}`, left: remaining }] : []
  for (let i = 0; i < daysLeft; i++) {
    const date = addDays(today, i)
    if (i >= learnDays) { out.days.push({ date, kind: 'revise', minutes: Math.min(goal, Math.max(30, Math.round(perDay * 0.7) || 30)), items: [{ topicId: null, title: 'Revise everything · practice questions', minutes: Math.min(goal, Math.max(30, Math.round(perDay * 0.7) || 30)) }] }); continue }
    let room = perDay; const items = []
    while (room > 0 && queue.length) {
      const q = queue[0], take = Math.min(room, q.left)
      items.push({ topicId: q.id, title: q.title, minutes: take }); q.left -= take; room -= take
      if (q.left <= 0) queue.shift()
    }
    out.days.push({ date, kind: 'learn', minutes: items.reduce((s, x) => s + x.minutes, 0), items })
  }
  return out
}

export const nextExams = (data, today = todayKey()) => (data.exams || []).filter((e) => daysUntil(e.date, today) >= 0).sort((a, b) => a.date.localeCompare(b.date))

/** What to study today across every upcoming exam. */
export function todaysPlan(data, today = todayKey()) {
  const rows = []
  for (const e of nextExams(data, today)) {
    const day = buildPlan(e, data, today).days[0]
    if (day && day.minutes) rows.push({ exam: e, ...day })
  }
  const planned = rows.reduce((s, r) => s + r.minutes, 0)
  const done = data.activities.filter((a) => a.date === today).reduce((s, a) => s + a.minutes, 0)
  return { rows, planned, done }
}

/** Turn the plan into ordinary tasks (due 18:00 each day) so they show up in Tasks and reminders. */
export function planToTasks(exam, plan) {
  return plan.days.filter((d) => d.items.length).flatMap((d) => d.items.map((it) => ({
    title: `${exam.title}: ${it.title}`.slice(0, 120), subject: exam.title.slice(0, 60), due: parseDue(d.date), priority: d.kind === 'revise' ? 'high' : 'medium', subtasks: [],
  }))).slice(0, 40)
}

/** Validate/clean an exam coming from a form, an AI action or a backup. Returns null when unusable. */
export function cleanExam(x, { keepId = true } = {}) {
  if (!x || typeof x !== 'object') return null
  const title = String(x.title || '').trim().slice(0, 120), date = String(x.date || '')
  if (!title || !isValidKey(date)) return null
  const hours = Math.max(0, Math.min(2000, Number(x.hoursNeeded ?? x.hours_needed) || 0))
  const topics = (Array.isArray(x.topics) ? x.topics : []).slice(0, 60).map((t) => {
    const o = typeof t === 'string' ? { title: t } : t || {}
    const tt = String(o.title || '').trim().slice(0, 120); if (!tt) return null
    return { id: keepId && o.id ? String(o.id) : uid(), title: tt, hours: Math.max(0.25, Math.min(100, Number(o.hours) || 1)), done: !!o.done }
  }).filter(Boolean)
  return { id: keepId && x.id ? String(x.id) : uid(), title, date, skillId: x.skillId || null, hoursNeeded: hours, topics, startDate: isValidKey(x.startDate) ? x.startDate : dateKey(), createdAt: x.createdAt || new Date().toISOString() }
}
