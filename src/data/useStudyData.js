import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { loadAll, remoteOps } from './remote'
import { localOps } from './localOps'
import { emptyData, sampleData } from '../lib/sample'
import { sessionActivities } from '../lib/sessions'
import { todayKey, uid } from '../lib/dates'
import { cleanExam } from '../lib/exams'
import { cleanDeck, cleanItem, reviewCard } from '../lib/decks'

const LS_KEY = 'studypulse-demo-v3'
export const COLORS = ['#7868ef', '#35a58b', '#e6a23c', '#e06c75', '#4a9be8', '#c678dd', '#14b8a6', '#f97316']
const clampMin = (m) => Math.min(1440, Math.max(1, Math.round(Number(m) || 0)))

function loadLocal() {
  try { const raw = JSON.parse(localStorage.getItem(LS_KEY)); if (raw?.profile) return { ...emptyData(), ...raw } } catch { /* fall through */ }
  return sampleData()
}

/**
 * One place that owns all of the student's data.
 *  - Logged in with Supabase  -> loaded from / saved to that email account.
 *  - No Supabase configured   -> demo mode, saved in this browser only.
 * Every action updates the screen immediately and then saves to the server (in order, one after another).
 * If a save fails, the data is reloaded from the server so the screen never shows something that was not stored.
 */
export function useStudyData(user, notify) {
  const remoteMode = !!(supabase && user)
  const userId = user?.id
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [tick, setTick] = useState(0)
  const dataRef = useRef(null)
  const opsRef = useRef(localOps)
  const queue = useRef(Promise.resolve())

  useEffect(() => {
    let cancelled = false
    dataRef.current = null; setData(null); setStatus('loading'); setLoadError('')
    queue.current = Promise.resolve()
    if (!remoteMode) { opsRef.current = localOps; const d = loadLocal(); dataRef.current = d; setData(d); setStatus('ready'); return () => { cancelled = true } }
    opsRef.current = remoteOps(supabase, userId)
    loadAll(supabase, userId)
      .then((d) => { if (!cancelled) { dataRef.current = d; setData(d); setStatus('ready') } })
      .catch((e) => { if (!cancelled) { setLoadError(e?.message || 'Could not load your data.'); setStatus('error') } })
    return () => { cancelled = true }
  }, [remoteMode, userId, tick])

  useEffect(() => {
    if (!remoteMode && data) { try { localStorage.setItem(LS_KEY, JSON.stringify(data)) } catch { /* storage full/blocked */ } }
  }, [data, remoteMode])

  // dataRef is always the newest data (updated synchronously), so several actions can run back to back
  // (e.g. when the AI applies a batch of approved changes) and each one sees the result of the previous one.
  const commit = useCallback((fn) => {
    if (!dataRef.current) return
    const next = fn(dataRef.current); dataRef.current = next; setData(next)
  }, [])
  // Apply a change on screen at once, then store it. `mutate` must be pure (no ids/dates created inside).
  const act = useCallback((mutate, op) => {
    commit((d) => mutate(structuredClone(d)))
    const p = queue.current.then(op)
    queue.current = p.catch(() => {})
    return p.catch((e) => { notify?.(`Couldn't save that (${e?.message || 'network error'}). Reloading your saved data…`); setTick((t) => t + 1) })
  }, [notify, commit])

  const ops = () => opsRef.current
  const get = () => dataRef.current
  const A = {}

  // ── profile ──
  A.saveProfile = (patch) => {
    const cur = get().profile
    const next = { ...cur, ...patch, name: (patch.name ?? cur.name).trim(), dailyGoal: Math.min(720, Math.max(10, Math.round(Number(patch.dailyGoal ?? cur.dailyGoal) || 120))) }
    return act((d) => { d.profile = next; return d }, () => ops().saveProfile(next))
  }

  // ── tasks ──
  A.addTask = ({ title, subject, due, priority, remind = null, subtasks = [] }) => {
    const t = {
      id: uid(), title: title.trim(), subject: (subject || '').trim() || 'Personal',
      due: due || new Date(Date.now() + 86400000).toISOString(), priority: priority || 'medium', remind: Number.isInteger(remind) ? remind : null, done: false, completedAt: null,
      subtasks: subtasks.map((s) => (typeof s === 'string' ? s : s.title).trim()).filter(Boolean).map((s) => ({ id: uid(), title: s, done: false })),
    }
    act((d) => { d.tasks.unshift(t); return d }, () => ops().addTask(t))
    return t
  }
  // subs (optional) = the full subtask list after editing: [{id?, title}] (no id = new)
  A.updateTask = (id, f, subs) => {
    const t = get().tasks.find((x) => x.id === id); if (!t) return
    const fields = { title: (f.title ?? t.title).trim() || t.title, subject: (f.subject ?? t.subject).trim() || 'Personal', due: f.due ?? t.due, priority: f.priority ?? t.priority, remind: f.remind === undefined ? (t.remind ?? null) : (Number.isInteger(f.remind) ? f.remind : null) }
    let sub = { added: [], removed: [], renamed: [] }, finalSubs = t.subtasks
    if (subs) {
      const keep = new Map(subs.filter((s) => s.id).map((s) => [s.id, s.title.trim()]))
      sub.removed = t.subtasks.filter((s) => !keep.has(s.id))
      sub.renamed = t.subtasks.filter((s) => keep.get(s.id) && keep.get(s.id) !== s.title).map((s) => ({ id: s.id, title: keep.get(s.id) }))
      sub.added = subs.filter((s) => !s.id && s.title.trim()).map((s) => ({ id: uid(), title: s.title.trim(), done: false }))
      finalSubs = [...t.subtasks.filter((s) => keep.has(s.id)).map((s) => ({ ...s, title: keep.get(s.id) || s.title })), ...sub.added]
    }
    return act((d) => { const x = d.tasks.find((y) => y.id === id); Object.assign(x, fields); x.subtasks = structuredClone(finalSubs); return d }, () => ops().updateTask(id, fields, sub))
  }
  A.setTaskDone = (id, done) => {
    const t = get().tasks.find((x) => x.id === id); if (!t || t.done === done) return
    const at = done ? new Date().toISOString() : null
    return act((d) => { const x = d.tasks.find((y) => y.id === id); x.done = done; x.completedAt = at; return d }, () => ops().setTaskDone(id, done, at))
  }
  A.toggleTask = (id) => { const t = get().tasks.find((x) => x.id === id); if (t) return A.setTaskDone(id, !t.done) }
  A.deleteTask = (id) => act((d) => {
    d.tasks = d.tasks.filter((t) => t.id !== id)
    d.sessions.forEach((s) => { s.taskIds = (s.taskIds || []).filter((x) => x !== id) })
    return d
  }, () => ops().deleteTask(id))
  A.addSubtask = (taskId, title) => {
    if (!title.trim()) return
    const s = { id: uid(), title: title.trim(), done: false }
    return act((d) => { d.tasks.find((t) => t.id === taskId)?.subtasks.push(s); return d }, () => ops().addSubtask(taskId, s))
  }
  A.toggleSubtask = (taskId, subId) => {
    const s = get().tasks.find((t) => t.id === taskId)?.subtasks.find((x) => x.id === subId); if (!s) return
    const done = !s.done
    return act((d) => { d.tasks.find((t) => t.id === taskId).subtasks.find((x) => x.id === subId).done = done; return d }, () => ops().setSubtaskDone(subId, done))
  }

  // ── habits ──
  A.addHabit = (name) => {
    if (!name.trim()) return
    const h = { id: uid(), name: name.trim(), logs: {} }
    act((d) => { d.habits.push(h); return d }, () => ops().addHabit(h)); return h
  }
  A.updateHabit = (id, name) => { const n = name.trim(); if (!n) return; return act((d) => { d.habits.find((h) => h.id === id).name = n; return d }, () => ops().renameHabit(id, n)) }
  A.deleteHabit = (id) => act((d) => { d.habits = d.habits.filter((h) => h.id !== id); return d }, () => ops().deleteHabit(id))
  A.setHabitDay = (id, date, on) => {
    if (date > todayKey()) return
    const h = get().habits.find((x) => x.id === id); if (!h || !!h.logs[date] === on) return
    return act((d) => { const logs = d.habits.find((x) => x.id === id).logs; if (on) logs[date] = true; else delete logs[date]; return d }, () => ops().setHabitLog(id, date, on))
  }
  A.toggleHabitDay = (id, date) => { const h = get().habits.find((x) => x.id === id); if (h) return A.setHabitDay(id, date, !h.logs[date]) }

  // ── skills ──
  A.addSkill = (name, goal) => {
    if (!name.trim()) return
    const s = { id: uid(), name: name.trim(), goal: Math.max(0, Number(goal) || 0), color: COLORS[get().skills.length % COLORS.length] }
    act((d) => { d.skills.push(s); return d }, () => ops().addSkill(s)); return s
  }
  A.updateSkill = (id, f) => {
    const s = get().skills.find((x) => x.id === id); if (!s) return
    const next = { name: (f.name ?? s.name).trim() || s.name, goal: Math.max(0, Number(f.goal ?? s.goal) || 0) }
    return act((d) => { Object.assign(d.skills.find((x) => x.id === id), next); return d }, () => ops().updateSkill(id, next))
  }
  A.deleteSkill = (id) => act((d) => {
    d.skills = d.skills.filter((s) => s.id !== id)
    d.activities.forEach((a) => { if (a.skillId === id) a.skillId = null })
    d.sessions.forEach((s) => { s.skillIds = (s.skillIds || []).filter((x) => x !== id) })
    return d
  }, () => ops().deleteSkill(id))

  // ── activities ──
  A.addActivity = ({ title, category, minutes, skillId, date }) => {
    const a = { id: uid(), title: title.trim(), category: category || 'Study', minutes: clampMin(minutes), date: date || todayKey(), skillId: skillId || null, sessionId: null }
    act((d) => { d.activities.unshift(a); return d }, () => ops().addActivity(a)); return a
  }
  A.updateActivity = (id, f) => {
    const a = get().activities.find((x) => x.id === id); if (!a || a.sessionId) return
    const next = { ...a, title: (f.title ?? a.title).trim() || a.title, category: f.category ?? a.category, minutes: f.minutes != null ? clampMin(f.minutes) : a.minutes, date: f.date ?? a.date, skillId: f.skillId !== undefined ? (f.skillId || null) : a.skillId }
    return act((d) => { Object.assign(d.activities.find((x) => x.id === id), next); return d }, () => ops().updateActivity(next))
  }
  A.deleteActivity = (id) => act((d) => { d.activities = d.activities.filter((a) => a.id !== id); return d }, () => ops().deleteActivity(id))

  // ── focus sessions ──
  // A session is stored once, and also becomes study activities (so skill hours, charts and the heatmap include it).
  // Statistics read focus time from sessions and study time from activities, so nothing is counted twice.
  A.recordSession = ({ minutes, skillIds = [], taskIds = [], date }) => {
    if (!get() || !(minutes >= 1)) return
    const d0 = get()
    const s = { id: uid(), minutes: clampMin(minutes), date: date || todayKey(), skillIds: skillIds.filter((id) => d0.skills.some((k) => k.id === id)), taskIds: taskIds.filter((id) => d0.tasks.some((t) => t.id === id)) }
    const acts = sessionActivities(s, d0.skills, d0.tasks)
    act((d) => { d.sessions.unshift(s); d.activities.unshift(...acts); return d }, () => ops().saveSession(s, acts, true)); return s
  }
  A.updateSession = (id, f) => {
    const d0 = get(), old = d0.sessions.find((x) => x.id === id); if (!old) return
    const s = { ...old, minutes: f.minutes != null ? clampMin(f.minutes) : old.minutes, date: f.date ?? old.date, skillIds: (f.skillIds ?? old.skillIds).filter((x) => d0.skills.some((k) => k.id === x)), taskIds: (f.taskIds ?? old.taskIds).filter((x) => d0.tasks.some((t) => t.id === x)) }
    const acts = sessionActivities(s, d0.skills, d0.tasks)
    return act((d) => { d.sessions = d.sessions.map((x) => (x.id === id ? s : x)); d.activities = [...acts, ...d.activities.filter((a) => a.sessionId !== id)]; return d }, () => ops().saveSession(s, acts, false))
  }
  A.deleteSession = (id) => act((d) => { d.sessions = d.sessions.filter((s) => s.id !== id); d.activities = d.activities.filter((a) => a.sessionId !== id); return d }, () => ops().deleteSession(id))

  // ── AI chats + memory ──
  A.createConversation = async (title = 'New chat') => {
    const now = new Date().toISOString(), c = { id: uid(), title, createdAt: now, updatedAt: now }
    await act((d) => { d.aiConversations.unshift(c); return d }, () => ops().createConversation(c))
    return c
  }
  A.renameConversation = (id, title) => { const t = title.trim().slice(0, 80); if (!t) return; return act((d) => { const c = d.aiConversations.find((x) => x.id === id); if (c) c.title = t; return d }, () => ops().renameConversation(id, t)) }
  A.deleteConversation = (id) => act((d) => { d.aiConversations = d.aiConversations.filter((c) => c.id !== id); d.aiMessages = d.aiMessages.filter((m) => m.conversationId !== id); return d }, () => ops().deleteConversation(id))
  A.deleteAllConversations = async () => { for (const c of get().aiConversations) await A.deleteConversation(c.id) }
  // Messages are stored by the server function in real accounts; here we only mirror them on screen.
  A.pushAiMessage = (m) => commit((d) => {
    const convs = d.aiConversations.map((c) => (c.id === m.conversationId ? { ...c, updatedAt: m.createdAt } : c)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    return { ...d, aiConversations: convs, aiMessages: [...d.aiMessages.filter((x) => x.id !== m.id), m] }
  })
  A.dropAiMessage = (id) => commit((d) => ({ ...d, aiMessages: d.aiMessages.filter((x) => x.id !== id) }))
  A.setMessageMeta = (id, meta) => act((d) => { const m = d.aiMessages.find((x) => x.id === id); if (m) m.meta = { ...m.meta, ...meta }; return d }, () => ops().setMessageMeta(id, { ...(get().aiMessages.find((x) => x.id === id)?.meta || {}), ...meta }))
  A.addMemory = (text) => {
    const t = text.trim().slice(0, 300); if (!t || get().aiMemory.some((m) => m.text.toLowerCase() === t.toLowerCase())) return
    const m = { id: uid(), text: t, createdAt: new Date().toISOString() }
    return act((d) => { d.aiMemory.push(m); return d }, () => ops().addMemory(m))
  }
  A.deleteMemory = (id) => act((d) => { d.aiMemory = d.aiMemory.filter((m) => m.id !== id); return d }, () => ops().deleteMemory(id))
  A.clearMemory = () => act((d) => { d.aiMemory = []; return d }, () => ops().clearMemory())

  // ── exams + decks ──
  A.addExam = (x) => { const e = cleanExam({ ...x, id: null, startDate: undefined }, { keepId: false }); if (!e) return null; act((d) => { d.exams.push(e); d.exams.sort((a, b) => a.date.localeCompare(b.date)); return d }, () => ops().addExam(e)); return e }
  A.updateExam = (id, f) => {
    const old = get().exams.find((e) => e.id === id); if (!old) return
    const e = cleanExam({ ...old, ...f, id }, { keepId: true }); if (!e) return
    return act((d) => { d.exams = d.exams.map((x) => (x.id === id ? e : x)).sort((a, b) => a.date.localeCompare(b.date)); return d }, () => ops().updateExam(e))
  }
  A.toggleTopic = (examId, topicId) => { const e = get().exams.find((x) => x.id === examId); if (e) return A.updateExam(examId, { topics: e.topics.map((t) => (t.id === topicId ? { ...t, done: !t.done } : t)) }) }
  A.deleteExam = (id) => act((d) => { d.exams = d.exams.filter((e) => e.id !== id); return d }, () => ops().deleteExam(id))
  A.addDeck = (x) => { const k = cleanDeck({ ...x, id: null }, { keepId: false }); if (!k) return null; act((d) => { d.decks.unshift(k); return d }, () => ops().addDeck(k)); return k }
  A.updateDeck = (id, f) => { const old = get().decks.find((k) => k.id === id); if (!old) return; const k = cleanDeck({ ...old, ...f, id }); if (!k) return; return act((d) => { d.decks = d.decks.map((x) => (x.id === id ? k : x)); return d }, () => ops().updateDeck(k)) }
  A.addCards = (id, cards) => { const old = get().decks.find((k) => k.id === id); if (!old) return; const add = cards.map((c) => cleanItem(c, old.kind, { keepId: false })).filter(Boolean); if (add.length) return A.updateDeck(id, { items: [...old.items, ...add] }) }
  A.reviewCard = (deckId, cardId, known) => { const k = get().decks.find((x) => x.id === deckId); if (k) return A.updateDeck(deckId, { items: k.items.map((c) => (c.id === cardId ? reviewCard(c, known) : c)), lastStudied: new Date().toISOString() }) }
  A.recordQuiz = (deckId, pct) => { const k = get().decks.find((x) => x.id === deckId); if (k) return A.updateDeck(deckId, { bestScore: Math.max(k.bestScore ?? 0, pct), lastStudied: new Date().toISOString() }) }
  A.deleteDeck = (id) => act((d) => { d.decks = d.decks.filter((k) => k.id !== id); return d }, () => ops().deleteDeck(id))

  // Replace everything with a validated backup (see lib/backup.js). The backup's name is only used if the current one is empty.
  A.restoreBackup = (clean) => {
    const profile = { ...clean.profile, name: clean.profile.name || get().profile.name }
    const next = { ...clean, profile }
    return act(() => next, async () => { await ops().resetAll(); await ops().restoreAll(next) })
  }
  A.resetAll = () => act((d) => ({ ...emptyData(), profile: d.profile }), () => ops().resetAll())
  return { data, status, loadError, retry: () => setTick((t) => t + 1), actions: A, remoteMode, getData: get }
}
