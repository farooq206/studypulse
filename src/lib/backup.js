// Backup & restore. A backup is a plain JSON file the student keeps. Restoring never trusts the file:
// every field is checked and rebuilt, and every record gets a fresh id.
import { isValidKey, todayKey, uid } from './dates'
import { cleanDeck } from './decks'
import { cleanExam } from './exams'

export const BACKUP_APP = 'StudyPulse'
export const BACKUP_VERSION = 1
const PRIORITIES = ['high', 'medium', 'low']
const CATEGORIES = ['Coding', 'Revision', 'Reading', 'Project', 'Study', 'Focus']

export const backupFileName = () => `StudyPulse-backup-${todayKey()}.json`
export const countsOf = (d) => ({
  tasks: d.tasks.length, habits: d.habits.length, skills: d.skills.length, activities: d.activities.length,
  sessions: d.sessions.length, exams: (d.exams || []).length, decks: (d.decks || []).length, chats: d.aiConversations.length, memories: d.aiMemory.length,
})
export const describeCounts = (c) => [
  [c.tasks, 'task'], [c.habits, 'habit'], [c.skills, 'skill'], [c.activities, 'activity entr', 'y', 'ies'],
  [c.sessions, 'focus session'], [c.exams || 0, 'exam'], [c.decks || 0, 'deck'], [c.chats, 'AI chat'], [c.memories, 'memor', 'y', 'ies'],
].map(([n, w, one, many]) => `${n} ${one ? w + (n === 1 ? one : many) : w + (n === 1 ? '' : 's')}`).join(' · ')

export function makeBackup(data, account) {
  const { profile, tasks, habits, skills, activities, sessions, aiConversations, aiMessages, aiMemory, exams = [], decks = [] } = data
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), account: account || 'demo', counts: countsOf(data),
    data: { profile, tasks, habits, skills, activities, sessions, aiConversations, aiMessages, aiMemory, exams, decks } }
}
export function downloadBackup(data, account) {
  const blob = new Blob([JSON.stringify(makeBackup(data, account), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = backupFileName(); document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return a.download
}

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const arr = (v, max = 20000) => (Array.isArray(v) ? v.slice(0, max) : [])
const iso = (v, fallback) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : fallback }
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

/** Validates and rebuilds a backup. Throws an Error with a plain message if it is not a StudyPulse backup. */
export function parseBackup(text) {
  let raw
  try { raw = JSON.parse(text) } catch { throw new Error('This file is not valid JSON, so it can’t be a StudyPulse backup.') }
  if (raw?.app !== BACKUP_APP || !raw.data || typeof raw.data !== 'object') throw new Error('This is not a StudyPulse backup file.')
  if (!(raw.version >= 1 && raw.version <= BACKUP_VERSION)) throw new Error('This backup was made by a newer version of StudyPulse. Update the app and try again.')
  const r = raw.data, now = new Date().toISOString()
  const map = { skills: new Map(), tasks: new Map(), sessions: new Map(), convs: new Map() }
  const fresh = (m, old) => { const id = uid(); m.set(String(old), id); return id }

  const skills = arr(r.skills, 500).filter((s) => str(s?.name, 60)).map((s) => ({ id: fresh(map.skills, s.id), name: str(s.name, 60), goal: Math.max(0, Number(s.goal) || 0), color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#7868ef' }))
  const tasks = arr(r.tasks, 5000).filter((t) => str(t?.title, 200)).map((t) => ({
    id: fresh(map.tasks, t.id), title: str(t.title, 200), subject: str(t.subject, 60) || 'Personal', due: iso(t.due, now),
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium', remind: Number.isInteger(t.remind) && t.remind >= -1 && t.remind <= 10080 ? t.remind : null, done: !!t.done, completedAt: t.done ? iso(t.completedAt, now) : null,
    subtasks: arr(t.subtasks, 50).filter((x) => str(x?.title, 200)).map((x) => ({ id: uid(), title: str(x.title, 200), done: !!x.done })),
  }))
  const habits = arr(r.habits, 200).filter((h) => str(h?.name, 80)).map((h) => ({ id: uid(), name: str(h.name, 80), logs: Object.fromEntries(Object.entries(obj(h.logs)).filter(([k, v]) => v && isValidKey(k))) }))
  const sessions = arr(r.sessions, 20000).filter((s) => isValidKey(s?.date) && Number(s.minutes) >= 1).map((s) => ({
    id: fresh(map.sessions, s.id), minutes: Math.min(1440, Math.round(Number(s.minutes))), date: s.date,
    skillIds: arr(s.skillIds, 20).map((x) => map.skills.get(String(x))).filter(Boolean), taskIds: arr(s.taskIds, 50).map((x) => map.tasks.get(String(x))).filter(Boolean),
  }))
  const activities = arr(r.activities, 50000).filter((a) => str(a?.title, 200) && isValidKey(a?.date) && Number(a.minutes) >= 1).map((a) => ({
    id: uid(), title: str(a.title, 200), category: CATEGORIES.includes(a.category) ? a.category : 'Study', minutes: Math.min(1440, Math.round(Number(a.minutes))), date: a.date,
    skillId: map.skills.get(String(a.skillId)) || null, sessionId: map.sessions.get(String(a.sessionId)) || null,
  }))
  const aiConversations = arr(r.aiConversations, 500).filter((c) => str(c?.title, 80)).map((c) => ({ id: fresh(map.convs, c.id), title: str(c.title, 80), createdAt: iso(c.createdAt, now), updatedAt: iso(c.updatedAt, now) }))
  const aiMessages = arr(r.aiMessages, 5000).filter((m) => map.convs.has(String(m?.conversationId)) && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content)
    .map((m) => ({ id: uid(), conversationId: map.convs.get(String(m.conversationId)), role: m.role, content: m.content.slice(0, 40000), createdAt: iso(m.createdAt, now), meta: {} }))
  const aiMemory = arr(r.aiMemory, 500).filter((m) => str(m?.text, 300)).map((m) => ({ id: uid(), text: str(m.text, 300), createdAt: iso(m.createdAt, now) }))
  const exams = arr(r.exams, 200).map((e) => cleanExam({ ...obj(e), skillId: map.skills.get(String(e?.skillId)) || null }, { keepId: false })).filter(Boolean)
  const decks = arr(r.decks, 200).map((k) => cleanDeck(k, { keepId: false })).filter(Boolean)
  const p = obj(r.profile)
  const profile = { name: str(p.name, 60), college: str(p.college, 80), course: str(p.course, 80), dailyGoal: Math.min(720, Math.max(10, Math.round(Number(p.dailyGoal) || 120))) }
  const data = { profile, tasks, habits, skills, activities, sessions, aiConversations, aiMessages, aiMemory, exams, decks }
  return { data, counts: countsOf(data), exportedAt: iso(raw.exportedAt, null) }
}
