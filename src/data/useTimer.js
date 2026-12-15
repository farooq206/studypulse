import { useCallback, useEffect, useRef, useState } from 'react'

import { getPrefs } from '../lib/prefs'
import { playSound } from '../lib/sound'
import { systemNotify } from '../lib/reminders'

const KEY = 'studypulse-timer-v3'
export const QUICK = [['25 / 5', 25, 5], ['45 / 10', 45, 10], ['50 / 10', 50, 10], ['90 / 15', 90, 15]]
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)))
const initial = () => ({ focusMin: 25, breakMin: 5, phase: 'focus', endsAt: null, leftMs: 25 * 60000, skillIds: [], taskIds: [] })

function load() {
  try {
    const s = { ...initial(), ...JSON.parse(localStorage.getItem(KEY)) }
    // A timer that finished long ago (browser closed) is dropped rather than logged: we can't know you were focusing.
    if (s.endsAt && s.endsAt < Date.now() - 2 * 60000) return { ...s, endsAt: null, leftMs: (s.phase === 'focus' ? s.focusMin : s.breakMin) * 60000 }
    return s
  } catch { return initial() }
}
/** Timer based on an end timestamp, so it stays correct in background tabs and survives a page refresh. */
export function useTimer(onFocusDone) {
  const [t, setT] = useState(load)
  const [, force] = useState(0)
  const ref = useRef(t); ref.current = t
  const cb = useRef(onFocusDone); cb.current = onFocusDone

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(t)) } catch { /* ignore */ } }, [t])

  const finish = useCallback(() => {
    const s = ref.current
    const prefs = getPrefs()
    if (prefs.sound.on) playSound(prefs.sound.kind, prefs.sound.volume)
    if (typeof document !== 'undefined' && document.hidden) systemNotify({ title: s.phase === 'focus' ? 'Focus session complete' : 'Break is over', body: s.phase === 'focus' ? `${s.focusMin} minutes saved. Time for a break.` : 'Ready for the next session?', tag: 'timer' }, prefs)
    if (s.phase === 'focus') { cb.current?.({ minutes: s.focusMin, skillIds: s.skillIds, taskIds: s.taskIds, completed: true }); setT({ ...s, phase: 'break', endsAt: null, leftMs: s.breakMin * 60000 }) }
    else setT({ ...s, phase: 'focus', endsAt: null, leftMs: s.focusMin * 60000 })
  }, [])

  useEffect(() => {
    if (!t.endsAt) return
    const id = setInterval(() => { if (ref.current.endsAt - Date.now() <= 0) finish(); else force((n) => n + 1) }, 250)
    return () => clearInterval(id)
  }, [t.endsAt, finish])

  const running = !!t.endsAt
  const leftMs = running ? Math.max(0, t.endsAt - Date.now()) : t.leftMs
  const total = (t.phase === 'focus' ? t.focusMin : t.breakMin) * 60000
  const elapsedMin = t.phase === 'focus' ? Math.floor((total - leftMs) / 60000) : 0
  const full = (s, phase = s.phase) => (phase === 'focus' ? s.focusMin : s.breakMin) * 60000
  return {
    ...t, running, seconds: Math.ceil(leftMs / 1000), progress: 1 - leftMs / total, elapsedMin,
    start: () => setT((s) => ({ ...s, endsAt: Date.now() + s.leftMs })),
    pause: () => setT((s) => ({ ...s, endsAt: null, leftMs: Math.max(0, s.endsAt - Date.now()) })),
    reset: () => setT((s) => ({ ...s, endsAt: null, leftMs: full(s) })),
    skipBreak: () => setT((s) => ({ ...s, phase: 'focus', endsAt: null, leftMs: full(s, 'focus') })),
    // Stop now and save the time focused so far (at least one full minute).
    finishEarly: () => {
      const s = ref.current, left = s.endsAt ? Math.max(0, s.endsAt - Date.now()) : s.leftMs
      const mins = Math.floor((full(s, 'focus') - left) / 60000)
      if (s.phase !== 'focus' || mins < 1) return 0
      cb.current?.({ minutes: mins, skillIds: s.skillIds, taskIds: s.taskIds, completed: false })
      setT({ ...s, endsAt: null, leftMs: full(s, 'focus') })
      return mins
    },
    // Any length the user wants: 1-240 min focus, 1-60 min break.
    setDurations: ({ focusMin, breakMin }) => setT((s) => {
      const f = focusMin != null ? clamp(focusMin, 1, 240) : s.focusMin, b = breakMin != null ? clamp(breakMin, 1, 60) : s.breakMin
      return { ...s, focusMin: f, breakMin: b, phase: 'focus', endsAt: null, leftMs: f * 60000 }
    }),
    toggleLink: (kind, id) => setT((s) => { const k = kind === 'skill' ? 'skillIds' : 'taskIds'; return { ...s, [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : [...s[k], id] } }),
  }
}
