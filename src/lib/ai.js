// Study Pilote helpers: (1) the snapshot of the student's real data sent with every question,
// (2) reading proposed changes out of a reply, (3) describing and APPLYING them only after the student approves.
import { estimateStudy } from './attachments'
import { cleanExam, daysUntil, nextExams } from './exams'
import { offlineDeck } from './decks'
import { dueText, fmtHM, isValidKey, lastNDays, longDate, parseDue, prettyDate, todayKey, weekDays, isoToKey, toLocalInput } from './dates'
import { habitBestStreak, habitStreak, minutesByDate, openTasksSorted, periodStats, skillMinutes, streaks, focusToday } from './stats'

const localStamp = (iso) => (iso ? toLocalInput(iso).replace('T', ' ') : null)

export function buildContext(data, now = new Date()) {
  const today = todayKey(), byDate = minutesByDate(data), sm = skillMinutes(data), st = streaks(data)
  const wk = periodStats(data, 'week', 0), pw = periodStats(data, 'week', -1), mo = periodStats(data, 'month', 0), pm = periodStats(data, 'month', -1)
  const week = weekDays(today), skillName = Object.fromEntries(data.skills.map((s) => [s.id, s.name]))
  const make = (lim) => ({
    now: now.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }), today,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    student: { name: data.profile.name, college: data.profile.college, course: data.profile.course, dailyFocusGoalMinutes: data.profile.dailyGoal },
    todaySummary: {
      focusMinutes: focusToday(data), studyMinutesLogged: byDate[today] || 0,
      tasksCompletedToday: data.tasks.filter((t) => t.done && isoToKey(t.completedAt) === today).length,
      habitsDone: data.habits.filter((h) => h.logs[today]).length, habitsTotal: data.habits.length,
    },
    streak: { currentDays: st.current, bestDays: st.best },
    progressMinutes: { thisWeek: wk.total, lastWeek: pw.total, thisMonth: mo.total, lastMonth: pm.total },
    openTasks: openTasksSorted(data).slice(0, lim.tasks).map((t) => ({
      id: t.id, title: t.title, subject: t.subject, priority: t.priority, due: localStamp(t.due), dueIn: dueText(t.due), overdue: new Date(t.due) < now,
      subtasks: t.subtasks.slice(0, 8).map((s) => ({ id: s.id, title: s.title, done: s.done })),
    })),
    recentlyCompletedTasks: data.tasks.filter((t) => t.done).sort((a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0)).slice(0, 8).map((t) => ({ id: t.id, title: t.title })),
    habits: data.habits.slice(0, 20).map((h) => ({ id: h.id, name: h.name, streakDays: habitStreak(h), bestStreak: habitBestStreak(h), doneToday: !!h.logs[today], thisWeekMonToSun: week.map((k) => (k > today ? null : !!h.logs[k])) })),
    skills: data.skills.map((s) => {
      const w = wk.perSkill.find((x) => x.id === s.id), p = pw.perSkill.find((x) => x.id === s.id)
      return { id: s.id, name: s.name, hours: +((sm[s.id] || 0) / 60).toFixed(1), goalHours: s.goal, percentOfGoal: s.goal ? Math.round(((sm[s.id] || 0) / 60 / s.goal) * 100) : null, thisWeekHours: +((w?.cur || 0) / 60).toFixed(1), lastWeekHours: +((p?.cur || 0) / 60).toFixed(1) }
    }),
    last14DaysStudyMinutes: lastNDays(14).map((k) => ({ date: k, minutes: byDate[k] || 0 })),
    recentActivities: data.activities.slice(0, lim.acts).map((a) => ({ id: a.id, title: a.title, category: a.category, minutes: a.minutes, date: a.date, skill: skillName[a.skillId] || null, fromFocusSession: !!a.sessionId })),
    exams: nextExams(data).slice(0, 8).map((e) => ({ id: e.id, title: e.title, date: e.date, daysLeft: daysUntil(e.date), topics: e.topics.slice(0, 20).map((t) => ({ title: t.title, hours: t.hours, done: t.done })), hoursNeeded: e.hoursNeeded })),
    todaysFocusSessions: data.sessions.filter((s) => s.date === today).map((s) => ({ id: s.id, minutes: s.minutes, skillIds: s.skillIds, taskIds: s.taskIds })),
  })
  for (const lim of [{ tasks: 40, acts: 25 }, { tasks: 25, acts: 12 }, { tasks: 12, acts: 6 }]) {
    const c = make(lim); if (JSON.stringify(c).length < 36000) return c
  }
  return make({ tasks: 8, acts: 4 })
}

// ───────────── proposed changes ─────────────
const str = (v, max = 140) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const PRI = ['high', 'medium', 'low']
const CATS = ['Coding', 'Revision', 'Reading', 'Project', 'Study', 'Focus']
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 10) : undefined)

// Keep only known action types with sanitised fields. Anything else from the model is ignored.
export function normalizeAction(r) {
  if (!r || typeof r !== 'object') return null
  const t = r.type, id = str(r.id, 64)
  const date = isValidKey(r.date) ? r.date : undefined
  switch (t) {
    case 'add_task': return str(r.title) ? { type: t, title: str(r.title), subject: str(r.subject, 60), priority: PRI.includes(r.priority) ? r.priority : 'medium', due: parseDue(r.due) || parseDue(todayKey()), subtasks: Array.isArray(r.subtasks) ? r.subtasks.map((s) => str(s)).filter(Boolean).slice(0, 10) : [] } : null
    case 'update_task': return id ? { type: t, id, title: str(r.title) || undefined, subject: r.subject != null ? str(r.subject, 60) : undefined, priority: PRI.includes(r.priority) ? r.priority : undefined, due: r.due ? parseDue(r.due) || undefined : undefined, done: typeof r.done === 'boolean' ? r.done : undefined } : null
    case 'delete_task': case 'delete_habit': case 'delete_skill': case 'delete_activity': case 'delete_focus': return id ? { type: t, id } : null
    case 'add_subtask': return str(r.taskId, 64) && str(r.title) ? { type: t, taskId: str(r.taskId, 64), title: str(r.title) } : null
    case 'add_habit': return str(r.name, 80) ? { type: t, name: str(r.name, 80) } : null
    case 'update_habit': return id && str(r.name, 80) ? { type: t, id, name: str(r.name, 80) } : null
    case 'check_habit': return id ? { type: t, id, date, done: r.done === false ? false : true } : null
    case 'add_skill': return str(r.name, 60) ? { type: t, name: str(r.name, 60), goalHours: Math.max(0, num(r.goalHours) || 0) } : null
    case 'update_skill': return id ? { type: t, id, name: str(r.name, 60) || undefined, goalHours: num(r.goalHours) != null ? Math.max(0, num(r.goalHours)) : undefined } : null
    case 'log_activity': return str(r.title) && num(r.minutes) >= 1 ? { type: t, title: str(r.title), category: CATS.includes(r.category) ? r.category : 'Study', minutes: Math.min(1440, Math.round(num(r.minutes))), skillId: str(r.skillId, 64) || undefined, skillName: str(r.skillName, 60) || undefined, date } : null
    case 'update_activity': return id ? { type: t, id, title: str(r.title) || undefined, category: CATS.includes(r.category) ? r.category : undefined, minutes: num(r.minutes) >= 1 ? Math.min(1440, Math.round(num(r.minutes))) : undefined, skillId: r.skillId === null ? null : str(r.skillId, 64) || undefined, date } : null
    case 'log_focus': return num(r.minutes) >= 1 ? { type: t, minutes: Math.min(1440, Math.round(num(r.minutes))), skillIds: ids(r.skillIds), skillNames: Array.isArray(r.skillNames) ? r.skillNames.map((x) => str(x, 60)).filter(Boolean).slice(0, 10) : undefined, taskIds: ids(r.taskIds), date } : null
    case 'set_daily_goal': return num(r.minutes) >= 10 ? { type: t, minutes: Math.min(720, Math.round(num(r.minutes))) } : null
    case 'update_profile': return str(r.name, 60) || r.college != null || r.course != null ? { type: t, name: str(r.name, 60) || undefined, college: r.college != null ? str(r.college, 80) : undefined, course: r.course != null ? str(r.course, 80) : undefined } : null
    case 'add_exam': { const e = cleanExam({ title: r.title, date: r.date, skillId: str(r.skillId, 64) || null, hoursNeeded: r.hoursNeeded, topics: r.topics }, { keepId: false }); return e ? { type: t, title: e.title, date: e.date, skillId: e.skillId || undefined, hoursNeeded: e.hoursNeeded, topics: e.topics.map(({ title, hours }) => ({ title, hours })) } : null }
    case 'delete_exam': return id ? { type: t, id } : null
    case 'remember': return str(r.text, 300) ? { type: t, text: str(r.text, 300) } : null
    default: return null
  }
}

export function parseActions(text) {
  const re = /```actions\s*([\s\S]*?)```/i
  const m = re.exec(text)
  const clean = text.replace(/```actions[\s\S]*?(```|$)/i, '').trim()
  if (!m) return { text: clean, actions: [] }
  try {
    const arr = JSON.parse(m[1])
    return { text: clean, actions: (Array.isArray(arr) ? arr : []).slice(0, 15).map(normalizeAction).filter(Boolean) }
  } catch { return { text: clean, actions: [] } }
}

// Human-readable line for the approval card. ok=false means the target no longer exists / can't be changed.
export function describeAction(a, data) {
  const task = (id) => data.tasks.find((t) => t.id === id), habit = (id) => data.habits.find((h) => h.id === id)
  const skill = (id) => data.skills.find((s) => s.id === id), act = (id) => data.activities.find((x) => x.id === id)
  const missing = (what) => ({ ok: false, kind: 'edit', title: what, detail: 'This item no longer exists, so it will be skipped.' })
  const due = (iso) => new Date(iso).toLocaleString('en', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  switch (a.type) {
    case 'add_task': return { ok: true, kind: 'add', title: `Add task “${a.title}”`, detail: [a.subject, a.priority, `due ${due(a.due)}`, a.subtasks.length ? `${a.subtasks.length} subtasks` : ''].filter(Boolean).join(' · ') }
    case 'update_task': { const t = task(a.id); if (!t) return missing('Update a task')
      const ch = [a.title && `title → “${a.title}”`, a.subject != null && `subject → ${a.subject}`, a.priority && `priority → ${a.priority}`, a.due && `due → ${due(a.due)}`, a.done != null && (a.done ? 'mark as done' : 'mark as not done')].filter(Boolean)
      return { ok: true, kind: 'edit', title: `Update task “${t.title}”`, detail: ch.join(' · ') } }
    case 'delete_task': { const t = task(a.id); return t ? { ok: true, kind: 'delete', danger: true, title: `Delete task “${t.title}”`, detail: 'Its subtasks are deleted too.' } : missing('Delete a task') }
    case 'add_subtask': { const t = task(a.taskId); return t ? { ok: true, kind: 'add', title: `Add subtask “${a.title}”`, detail: `to “${t.title}”` } : missing('Add a subtask') }
    case 'add_habit': return { ok: true, kind: 'add', title: `Add habit “${a.name}”`, detail: '' }
    case 'update_habit': { const h = habit(a.id); return h ? { ok: true, kind: 'edit', title: `Rename habit “${h.name}”`, detail: `→ “${a.name}”` } : missing('Rename a habit') }
    case 'delete_habit': { const h = habit(a.id); return h ? { ok: true, kind: 'delete', danger: true, title: `Delete habit “${h.name}”`, detail: 'Its check-in history and streak are deleted too.' } : missing('Delete a habit') }
    case 'check_habit': { const h = habit(a.id); if (!h) return missing('Check a habit'); const d = a.date || todayKey()
      return d > todayKey() ? { ok: false, kind: 'edit', title: `Check “${h.name}”`, detail: 'Future dates can’t be checked.' } : { ok: true, kind: 'check', title: `${a.done ? 'Check in' : 'Un-check'} “${h.name}”`, detail: d === todayKey() ? 'today' : prettyDate(d) } }
    case 'add_skill': return { ok: true, kind: 'add', title: `Add skill “${a.name}”`, detail: a.goalHours ? `${a.goalHours} hour goal` : '' }
    case 'update_skill': { const s = skill(a.id); if (!s) return missing('Update a skill'); return { ok: true, kind: 'edit', title: `Update skill “${s.name}”`, detail: [a.name && `name → ${a.name}`, a.goalHours != null && `goal → ${a.goalHours}h`].filter(Boolean).join(' · ') } }
    case 'delete_skill': { const s = skill(a.id); return s ? { ok: true, kind: 'delete', danger: true, title: `Delete skill “${s.name}”`, detail: 'Logged time stays in your activity log but is unlinked from the skill.' } : missing('Delete a skill') }
    case 'log_activity': { const sk = skill(a.skillId) || data.skills.find((s) => s.name.toLowerCase() === (a.skillName || '').toLowerCase())
      return { ok: true, kind: 'add', title: `Log ${fmtHM(a.minutes)} · ${a.title}`, detail: [a.category, sk ? sk.name : a.skillName ? `${a.skillName} (new)` : '', a.date ? prettyDate(a.date) : 'today'].filter(Boolean).join(' · ') } }
    case 'update_activity': { const x = act(a.id); if (!x) return missing('Update an activity'); if (x.sessionId) return { ok: false, kind: 'edit', title: `Update “${x.title}”`, detail: 'This came from a focus session — edit it in the Focus room.' }
      return { ok: true, kind: 'edit', title: `Update activity “${x.title}”`, detail: [a.title && `title → ${a.title}`, a.minutes && `time → ${fmtHM(a.minutes)}`, a.category && `category → ${a.category}`, a.date && `date → ${prettyDate(a.date)}`, a.skillId !== undefined && `skill → ${skill(a.skillId)?.name || 'none'}`].filter(Boolean).join(' · ') } }
    case 'delete_activity': { const x = act(a.id); return x ? { ok: true, kind: 'delete', danger: true, title: `Delete activity “${x.title}”`, detail: fmtHM(x.minutes) + ' · ' + prettyDate(x.date) } : missing('Delete an activity') }
    case 'log_focus': { const names = [...(a.skillIds || []).map((i) => skill(i)?.name), ...(a.skillNames || [])].filter(Boolean)
      return { ok: true, kind: 'add', title: `Log ${fmtHM(a.minutes)} of focus time`, detail: [names.join(', '), (a.taskIds || []).map((i) => task(i)?.title).filter(Boolean).join(', '), a.date ? prettyDate(a.date) : 'today'].filter(Boolean).join(' · ') } }
    case 'delete_focus': { const s = data.sessions.find((x) => x.id === a.id); return s ? { ok: true, kind: 'delete', danger: true, title: `Delete focus session (${fmtHM(s.minutes)})`, detail: prettyDate(s.date) } : missing('Delete a focus session') }
    case 'set_daily_goal': return { ok: true, kind: 'edit', title: `Set daily focus goal to ${fmtHM(a.minutes)}`, detail: `now ${fmtHM(data.profile.dailyGoal)}` }
    case 'update_profile': return { ok: true, kind: 'edit', title: 'Update your profile', detail: [a.name && `name → ${a.name}`, a.college != null && `college → ${a.college || '—'}`, a.course != null && `course → ${a.course || '—'}`].filter(Boolean).join(' · ') }
    case 'add_exam': return { ok: true, kind: 'add', title: `Add exam “${a.title}”`, detail: [prettyDate(a.date), a.topics.length ? `${a.topics.length} topics` : a.hoursNeeded ? `${a.hoursNeeded}h of study` : ''].filter(Boolean).join(' · ') }
    case 'delete_exam': { const e = (data.exams || []).find((x) => x.id === a.id); return e ? { ok: true, kind: 'delete', danger: true, title: `Delete exam “${e.title}”`, detail: 'Its study plan is removed.' } : missing('Delete an exam') }
    case 'remember': return { ok: true, kind: 'memory', title: 'Remember this for future chats', detail: `“${a.text}”` }
    default: return { ok: false, kind: 'edit', title: 'Unknown change', detail: '' }
  }
}

const settle = () => new Promise((r) => setTimeout(r, 0))
// Runs the approved actions through the SAME code the screens use, so everything is saved to the account.
// Returns {applied, skipped}. Called only after the student presses "Approve".
export async function applyActions(list, A, getData) {
  let applied = 0, skipped = 0
  for (const a of list) {
    const data = getData(), d = describeAction(a, data)
    if (!d.ok) { skipped++; continue }
    try {
      const byName = (n) => getData().skills.find((s) => s.name.toLowerCase() === n.toLowerCase())?.id
      switch (a.type) {
        case 'add_task': await A.addTask({ title: a.title, subject: a.subject, due: a.due, priority: a.priority, subtasks: a.subtasks }); break
        case 'update_task': { const f = { title: a.title, subject: a.subject, priority: a.priority, due: a.due }; if (Object.values(f).some((v) => v !== undefined)) await A.updateTask(a.id, f); if (a.done != null) await A.setTaskDone(a.id, a.done); break }
        case 'delete_task': await A.deleteTask(a.id); break
        case 'add_subtask': await A.addSubtask(a.taskId, a.title); break
        case 'add_habit': await A.addHabit(a.name); break
        case 'update_habit': await A.updateHabit(a.id, a.name); break
        case 'delete_habit': await A.deleteHabit(a.id); break
        case 'check_habit': await A.setHabitDay(a.id, a.date || todayKey(), a.done); break
        case 'add_skill': await A.addSkill(a.name, a.goalHours); break
        case 'update_skill': await A.updateSkill(a.id, { name: a.name, goal: a.goalHours }); break
        case 'delete_skill': await A.deleteSkill(a.id); break
        case 'log_activity': { let skillId = getData().skills.some((s) => s.id === a.skillId) ? a.skillId : a.skillName ? byName(a.skillName) : undefined
          if (!skillId && a.skillName) skillId = A.addSkill(a.skillName, 0)?.id
          await A.addActivity({ title: a.title, category: a.category, minutes: a.minutes, skillId, date: a.date }); break }
        case 'update_activity': await A.updateActivity(a.id, { title: a.title, category: a.category, minutes: a.minutes, skillId: a.skillId, date: a.date }); break
        case 'delete_activity': await A.deleteActivity(a.id); break
        case 'log_focus': { const skillIds = [...(a.skillIds || []), ...(a.skillNames || []).map(byName)].filter(Boolean); await A.recordSession({ minutes: a.minutes, skillIds, taskIds: a.taskIds || [], date: a.date }); break }
        case 'delete_focus': await A.deleteSession(a.id); break
        case 'set_daily_goal': await A.saveProfile({ dailyGoal: a.minutes }); break
        case 'update_profile': { const p = {}; if (a.name) p.name = a.name; if (a.college != null) p.college = a.college; if (a.course != null) p.course = a.course; await A.saveProfile(p); break }
        case 'add_exam': await A.addExam({ title: a.title, date: a.date, skillId: getData().skills.some((s) => s.id === a.skillId) ? a.skillId : null, hoursNeeded: a.hoursNeeded, topics: a.topics }); break
        case 'delete_exam': await A.deleteExam(a.id); break
        case 'remember': await A.addMemory(a.text); break
        default: skipped++; continue
      }
      applied++
    } catch { skipped++ }
    await settle()
  }
  return { applied, skipped }
}

// Demo mode has no server, so this tiny offline coach answers from the same data. It can propose a few simple
// changes too, which lets you try the approval flow. Real accounts use the AI function.
export function offlineReply(message, data, docs = []) {
  const ctx = buildContext(data), q = message.toLowerCase().trim(), name = data.profile.name.split(' ')[0] || 'there'
  const wantsQuiz = /quiz|test me|mcq/.test(message.toLowerCase()), wantsCards = /flash ?card/.test(message.toLowerCase())
  if (docs.length && (wantsQuiz || wantsCards)) {
    const deck = offlineDeck(docs, wantsQuiz ? 'quiz' : 'flashcards', 12)
    if (!deck) return `I couldn't find clear definitions (“X is …”) in that text to build ${wantsQuiz ? 'a quiz' : 'flashcards'} offline. Connect the AI function for full-quality decks from any material.`
    return `Here is ${wantsQuiz ? 'a quiz' : 'a flashcard deck'} with ${deck.items.length} items made from your text (demo mode builds it from definitions only; the AI makes better ones).\n\n` + '```deck\n' + JSON.stringify({ title: deck.title, kind: deck.kind, items: deck.items }) + '\n```'
  }
  if (docs.length) {
    const est = estimateStudy(docs, data.profile.dailyGoal)
    return `I read ${docs.length} document${docs.length === 1 ? '' : 's'}, ${name}. A rule-of-thumb estimate to study ${docs.length === 1 ? 'it' : 'them'} properly (reading, notes and revision):\n\n${est.rows.map((r) => `- **${r.name}** — ${r.pages} pages, ~${r.words} words → about **${fmtHM(r.minutes)}**`).join('\n')}\n\n**Total: about ${fmtHM(est.totalMinutes)}**. At your daily goal of ${fmtHM(data.profile.dailyGoal)} that is roughly **${est.days} day${est.days === 1 ? '' : 's'}**.\n\n(Demo mode gives this offline estimate only. Connect the AI function to get summaries, answers and a full study plan from your documents.)`
  }
  const block = (arr) => '\n\n```actions\n' + JSON.stringify(arr) + '\n```'
  let m = /^(?:please\s+)?add (?:a )?task[:\s]+(.+)$/i.exec(message.trim())
  if (m) return `Sure, ${name}. I've prepared this task for your approval.` + block([{ type: 'add_task', title: m[1], priority: 'medium', due: todayKey() }])
  m = /^(?:please\s+)?add (?:a )?habit[:\s]+(.+)$/i.exec(message.trim())
  if (m) return `Done thinking — I've prepared a new habit for your approval.` + block([{ type: 'add_habit', name: m[1] }])
  m = /^remember[:\s]+(.+)$/i.exec(message.trim())
  if (m) return `I can remember that for future chats once you approve.` + block([{ type: 'remember', text: m[1] }])
  if (/plan|today|focus on|what should|schedule/.test(q)) {
    const open = ctx.openTasks
    if (!open.length) return `You have no open tasks, ${name}. Add one, or use today for a skill you want to grow.`
    const goal = ctx.student.dailyFocusGoalMinutes, done = ctx.todaySummary.focusMinutes
    return `Here is a plan for today, ${name}:\n\n${open.slice(0, 4).map((t, i) => `${i + 1}. **${t.title}** (${t.priority}, ${t.dueIn})`).join('\n')}\n\nYou have focused ${fmtHM(done)} of your ${fmtHM(goal)} goal. ${done >= goal ? 'Goal reached — nice work.' : `Aim for ${fmtHM(goal - done)} more, starting with #1.`}`
  }
  if (/week|summary|progress|how am i/.test(q)) {
    const p = ctx.progressMinutes, diff = p.lastWeek ? Math.round(((p.thisWeek - p.lastWeek) / p.lastWeek) * 100) : null
    return `This week you logged **${fmtHM(p.thisWeek)}**${diff != null ? ` (${diff >= 0 ? '+' : ''}${diff}% vs last week)` : ''}. Current streak: **${ctx.streak.currentDays} days** (best ${ctx.streak.bestDays}).${ctx.skills.length ? ' Skills: ' + ctx.skills.map((s) => `${s.name} ${s.hours}h`).join(', ') + '.' : ''}`
  }
  return `I'm the offline mentor (demo mode), so I answer from your data only. Try “plan my day”, “summarize my week”, “add task: read chapter 3”, “add habit: drink water” or “remember: exams start 15 Jan”. Connect the AI function (see README) for full AI answers and changes to all features.`
}
export { longDate }
