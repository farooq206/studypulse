// Device preferences (sound, do-not-disturb, notifications). Stored on this device only, readable anywhere (timer, reminders).
import { useSyncExternalStore } from 'react'

const KEY = 'studypulse-prefs'
export const DEFAULT_PREFS = {
  sound: { on: true, kind: 'chime', volume: 0.6 },
  dnd: false,
  quiet: { on: false, from: '22:00', to: '07:00' },
  focusDnd: true,
  notify: { enabled: false, tasks: true, leadMin: 30, daily: true, dailyTime: '08:00', exams: true },
  lang: '',
}
const merge = (a, b) => ({ ...a, ...b, sound: { ...a.sound, ...b?.sound }, quiet: { ...a.quiet, ...b?.quiet }, notify: { ...a.notify, ...b?.notify } })
function read() { try { return merge(DEFAULT_PREFS, JSON.parse(localStorage.getItem(KEY)) || {}) } catch { return DEFAULT_PREFS } }
let state = read(); const subs = new Set()
export const getPrefs = () => state
export function setPrefs(patch) {
  state = merge(state, typeof patch === 'function' ? patch(state) : patch)
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  subs.forEach((f) => f())
}
export const usePrefs = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getPrefs, getPrefs)

const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0) }
export function inQuietHours(q, now = new Date()) {
  if (!q?.on) return false
  const n = now.getHours() * 60 + now.getMinutes(), a = mins(q.from), b = mins(q.to)
  return a === b ? false : a < b ? n >= a && n < b : n >= a || n < b
}
/** True when reminders should stay quiet: do-not-disturb is on, quiet hours are active, or a focus session is running. */
export const isSilenced = (p, { focusRunning = false, now = new Date() } = {}) => !!(p.dnd || inQuietHours(p.quiet, now) || (p.focusDnd && focusRunning))
