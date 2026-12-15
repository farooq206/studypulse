// Decides WHICH reminders are due right now (pure), and shows them (browser notification + sound + toast).
import { daysUntil, nextExams, todaysPlan } from './exams'
import { dateKey, fmtHM } from './dates'
import { isSilenced } from './prefs'
import { playSound } from './sound'

export const LEADS = [[-1, 'No reminder'], [0, 'At due time'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [180, '3 hours before'], [1440, '1 day before']]
export const leadLabel = (v) => (v == null ? 'Default' : (LEADS.find(([k]) => k === v) || [0, `${v} min before`])[1])
const WINDOW_MS = 90 * 60000 // a reminder is shown only if we are still within 90 min of its due moment; older ones are skipped, not replayed

/** → [{key, title, body, kind}] for everything that should fire at `now` and has not fired before. */
export function dueReminders({ data, prefs, now = new Date(), fired = {} }) {
  const out = [], n = prefs.notify, t = now.getTime(), today = dateKey(now)
  if (n.tasks) for (const task of data.tasks) {
    if (task.done || !task.due) continue
    const lead = task.remind == null ? n.leadMin : task.remind; if (lead < 0) continue
    const at = new Date(task.due).getTime() - lead * 60000
    if (t >= at && t < at + WINDOW_MS + lead * 0) {
      const key = `task:${task.id}:${task.due}:${lead}`
      if (!fired[key]) out.push({ key, kind: 'task', title: lead ? `Due ${lead >= 1440 ? 'tomorrow' : lead >= 60 ? `in ${lead / 60}h` : `in ${lead} min`}: ${task.title}` : `Due now: ${task.title}`, body: task.subject || 'Open StudyPulse to get it done.' })
    }
  }
  if (n.daily) {
    const [h, m] = String(n.dailyTime).split(':').map(Number), at = new Date(now); at.setHours(h || 0, m || 0, 0, 0)
    const key = `daily:${today}`
    if (t >= at.getTime() && t < at.getTime() + 4 * 3600000 && !fired[key]) {
      const plan = todaysPlan(data, today), dueToday = data.tasks.filter((x) => !x.done && x.due && dateKey(new Date(x.due)) === today).length
      if (plan.planned || dueToday) out.push({ key, kind: 'daily', title: 'Your study plan for today', body: [plan.planned ? `${fmtHM(plan.planned)} planned for exams` : '', dueToday ? `${dueToday} task${dueToday === 1 ? '' : 's'} due today` : ''].filter(Boolean).join(' · ') })
    }
  }
  if (n.exams) for (const e of nextExams(data, today)) {
    const d = daysUntil(e.date, today), key = `exam:${e.id}:${d}`
    if ([7, 3, 1, 0].includes(d) && now.getHours() >= 8 && !fired[key]) out.push({ key, kind: 'exam', title: d === 0 ? `${e.title} is today. Good luck!` : `${e.title} in ${d} day${d === 1 ? '' : 's'}`, body: d === 0 ? 'Stay calm, you have prepared for this.' : 'Open your study plan for today.' })
  }
  return out
}

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window
export async function askPermission() { if (!notificationsSupported()) return 'unsupported'; try { return await Notification.requestPermission() } catch { return Notification.permission } }

/** Browser notification only (no sound, no toast). */
export async function systemNotify({ title, body, tag }, prefs) {
  if (notificationsSupported() && Notification.permission === 'granted' && prefs.notify.enabled) {
    const opts = { body, tag, icon: '/pwa-192.png', badge: '/pwa-192.png' }
    try { const reg = await navigator.serviceWorker?.getRegistration?.(); if (reg?.showNotification) return await reg.showNotification(title, opts); new Notification(title, opts) } catch { /* the toast still shows */ }
  }
}
export async function showNotification(n, prefs, toast) {
  if (prefs.sound.on) playSound(prefs.sound.kind, prefs.sound.volume)
  toast?.(`${n.title}${n.body ? ' — ' + n.body : ''}`)
  return systemNotify(n, prefs)
}

const FIRED = 'studypulse-fired'
export const loadFired = () => { try { return JSON.parse(localStorage.getItem(FIRED)) || {} } catch { return {} } }
export function saveFired(f) {
  const cutoff = Date.now() - 30 * 86400000, keep = Object.fromEntries(Object.entries(f).filter(([, v]) => v > cutoff))
  try { localStorage.setItem(FIRED, JSON.stringify(keep)) } catch { /* ignore */ }
  return keep
}
/** One tick of the engine. While silenced nothing is marked as fired, so it still shows once the quiet period ends (if still inside its window). */
export function runReminders({ data, prefs, focusRunning, toast, now = new Date() }) {
  if (!data?.tasks) return 0
  if (isSilenced(prefs, { focusRunning, now })) return 0
  const fired = loadFired(), due = dueReminders({ data, prefs, now, fired })
  if (!due.length) return 0
  for (const r of due) { fired[r.key] = now.getTime(); showNotification({ title: r.title, body: r.body, tag: r.key }, prefs, toast) }
  saveFired(fired); return due.length
}
