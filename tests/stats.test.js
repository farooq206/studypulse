import assert from 'node:assert/strict'
import { habitStreak, habitBestStreak, habitRate, habitAtRisk, streaks, skillMinutes, weekChart, focusToday, periodStats, taskFocusMinutes, dayScores } from '../src/lib/stats.js'
import { addDays, dateKey } from '../src/lib/dates.js'
import { sessionActivities } from '../src/lib/sessions.js'
import { makeBackup, parseBackup, countsOf } from '../src/lib/backup.js'
import { estimateStudy } from '../src/lib/attachments.js'
import { sampleData } from '../src/lib/sample.js'
import { parseActions, normalizeAction, buildContext, describeAction, applyActions, offlineReply } from '../src/lib/ai.js'

const T = '2026-12-11'
const base = () => ({ profile: { name: 'A B', college: '', course: '', dailyGoal: 120 }, tasks: [], habits: [], skills: [{ id: 's', name: 'React', goal: 10, color: '#000' }, { id: 's2', name: 'SQL', goal: 5, color: '#111' }], activities: [], sessions: [], aiMessages: [], aiConversations: [], aiMemory: [] })

// habit streaks: today unchecked -> counts from yesterday, not broken, flagged at risk
let h = { id: 'h', name: 'x', logs: { [addDays(T, -1)]: true, [addDays(T, -2)]: true, [addDays(T, -4)]: true } }
assert.equal(habitStreak(h, T), 2); assert.ok(habitAtRisk(h, T))
h.logs[T] = true; assert.equal(habitStreak(h, T), 3); assert.ok(!habitAtRisk(h, T))
assert.equal(habitBestStreak(h), 3)
assert.equal(habitStreak({ logs: { [addDays(T, -3)]: true } }, T), 0) // a gap breaks it
assert.equal(habitBestStreak({ logs: { '2026-01-01': true, '2026-01-02': true, '2026-01-03': true, '2026-01-05': true } }), 3)
assert.equal(habitRate({ logs: {} }, 30, T), 0)
assert.equal(habitRate({ logs: { [T]: true, [addDays(T, -1)]: true } }, 30, T), 100) // never counts days before the first check-in

// linked hours: one activity feeds skill hours, weekly chart and streak
const d = base(); d.activities.push({ id: 'a', title: 't', category: 'Coding', minutes: 90, date: T, skillId: 's' }, { id: 'b', title: 't', category: 'Coding', minutes: 30, date: addDays(T, -1), skillId: null })
assert.equal(skillMinutes(d).s, 90)
assert.equal(weekChart(d, T).at(-1).hours, 1.5); assert.equal(weekChart(d, T).at(-2).hours, 0.5)
assert.deepEqual([streaks(d, T).current, streaks(d, T).best], [2, 2])
assert.ok(Object.keys(dayScores(d)).length >= 2)

// focus: sessions count as focus time; their activities carry sessionId and split minutes without losing any
const sess = { id: 'f', minutes: 25, date: T, skillIds: ['s', 's2'], taskIds: [] }
d.sessions.push(sess); assert.equal(focusToday(d, T), 25)
const acts = sessionActivities(sess, d.skills, d.tasks)
assert.equal(acts.length, 2); assert.equal(acts.reduce((t, a) => t + a.minutes, 0), 25); assert.ok(acts.every((a) => a.sessionId === 'f'))
assert.equal(sessionActivities({ ...sess, skillIds: [] }, d.skills, d.tasks).length, 1)
d.tasks.push({ id: 't1', title: 'T', done: false, subtasks: [], due: '2026-12-12T10:00' }, { id: 't2', title: 'U', done: false, subtasks: [], due: '2026-12-12T10:00' })
d.sessions.push({ id: 'g', minutes: 40, date: T, skillIds: [], taskIds: ['t1', 't2'] })
assert.equal(taskFocusMinutes(d).t1, 20)

// period progress (weekly / monthly / yearly)
const p = base(); p.activities.push({ id: '1', minutes: 60, date: '2026-12-10', skillId: 's' }, { id: '2', minutes: 30, date: '2026-12-02', skillId: 's' }, { id: '3', minutes: 120, date: '2026-11-20', skillId: 's2' })
const wk = periodStats(p, 'week', 0, T); assert.equal(wk.buckets.length, 7); assert.equal(wk.total, 60)
const mo = periodStats(p, 'month', 0, T); assert.equal(mo.buckets.length, 31); assert.equal(mo.total, 90); assert.equal(mo.prevTotal, 120); assert.equal(Math.round(mo.change), -25)
const yr = periodStats(p, 'year', 0, T); assert.equal(yr.buckets.length, 12); assert.equal(yr.total, 210)
assert.equal(periodStats(p, 'month', 0, T, 's2').total, 0)
assert.equal(periodStats(p, 'month', -1, T).total, 120)

// local date keys
assert.equal(dateKey(new Date(2026, 11, 11, 0, 30)), '2026-12-11')

// AI actions: parsing + sanitising (the model is never trusted)
const r = parseActions('Plan:\n- a\n```actions\n[{"type":"add_task","title":"Read ch1","priority":"high"},{"type":"add_task","title":""},{"type":"nuke_everything"},{"type":"add_task","title":"x","priority":"bogus"},{"type":"delete_task","id":"t1"}]\n```')
assert.equal(r.actions.length, 3); assert.equal(r.actions[1].priority, 'medium'); assert.ok(!r.text.includes('```'))
assert.deepEqual(parseActions('hello ```actions\n{bad json```').actions, [])
assert.equal(normalizeAction({ type: 'log_activity', title: 'x', minutes: 0 }), null)
assert.equal(normalizeAction({ type: 'log_activity', title: 'x', minutes: 99999 }).minutes, 1440)
assert.equal(normalizeAction({ type: 'update_task' }), null)
assert.equal(parseActions('x ```actions\n' + JSON.stringify(Array.from({ length: 40 }, () => ({ type: 'remember', text: 'a' }))) + '\n```').actions.length, 15)

// describe + apply only touches what the user approves
const ctx = buildContext(d); assert.equal(ctx.student.name, 'A B'); assert.ok(JSON.stringify(ctx).includes('"s"'))
assert.equal(describeAction({ type: 'delete_task', id: 'nope' }, d).ok, false)
assert.equal(describeAction({ type: 'delete_task', id: 't1' }, d).ok, true)
const calls = []
const A = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, ...a]); return { id: 'new' } } })
await applyActions([{ type: 'add_task', title: 'Z', priority: 'low', due: '2026-12-12T09:00', subtasks: [] }, { type: 'remember', text: 'likes mornings' }], A, () => d)
assert.equal(calls.length, 2)
assert.match(offlineReply('add task: buy book', d).text + JSON.stringify(offlineReply('add task: buy book', d)), /add_task|buy book/)

// study-time estimate for attached documents
const est = estimateStudy([{ name: 'a.pdf', pages: 10, words: 3000 }, { name: 'b.pdf', pages: 20, words: 12000 }], 120)
assert.equal(est.rows.length, 2); assert.ok(est.rows[1].minutes > est.rows[0].minutes); assert.equal(est.totalMinutes, est.rows[0].minutes + est.rows[1].minutes); assert.equal(est.days, Math.ceil(est.totalMinutes / 120))
assert.match(offlineReply('analyze', d, [{ name: 'a.pdf', pages: 10, words: 3000 }]), /a\.pdf.*10 pages/)

// backup: round trip keeps everything, links stay intact, ids are fresh; hostile files are rejected or cleaned
const src = sampleData(); src.aiConversations.push({ id: 'c1', title: 'Chat', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }); src.aiMessages.push({ id: 'm1', conversationId: 'c1', role: 'user', content: 'hi', createdAt: '2026-12-01T00:00:00Z', meta: {} }); src.aiMemory.push({ id: 'k1', text: 'likes mornings', createdAt: '2026-12-01T00:00:00Z' })
const json = JSON.stringify(makeBackup(src, 'a@b.c')), back = parseBackup(json)
assert.deepEqual(back.counts, countsOf(src)); assert.equal(back.data.profile.name, src.profile.name)
const ids = new Set(src.skills.map((x) => x.id)); assert.ok(back.data.skills.every((x) => !ids.has(x.id)))
assert.ok(back.data.activities.filter((a) => a.skillId).every((a) => back.data.skills.some((x) => x.id === a.skillId)))
assert.ok(back.data.sessions.every((x) => x.skillIds.every((i) => back.data.skills.some((sk) => sk.id === i))))
assert.equal(back.data.aiMessages[0].conversationId, back.data.aiConversations[0].id)
assert.deepEqual(back.data.habits.map((h) => Object.keys(h.logs).length), src.habits.map((h) => Object.keys(h.logs).length))
assert.throws(() => parseBackup('nope'), /not valid JSON/); assert.throws(() => parseBackup('{"app":"Other","data":{}}'), /not a StudyPulse backup/)
assert.throws(() => parseBackup(JSON.stringify({ app: 'StudyPulse', version: 99, data: {} })), /newer version/)
const evil = parseBackup(JSON.stringify({ app: 'StudyPulse', version: 1, data: { profile: { name: 'x'.repeat(500), dailyGoal: 99999 }, tasks: [{ title: 'ok', priority: 'urgent', due: 'garbage', subtasks: 'no' }, { title: '' }], activities: [{ title: 'a', minutes: -4, date: '2026-01-01' }, { title: 'b', minutes: 5, date: 'bad' }, { title: 'c', minutes: 99999, date: '2026-01-01', skillId: 'ghost' }], aiMessages: [{ conversationId: 'none', role: 'user', content: 'x' }] } }))
assert.equal(evil.data.profile.name.length, 60); assert.equal(evil.data.profile.dailyGoal, 720); assert.equal(evil.data.tasks.length, 1); assert.equal(evil.data.tasks[0].priority, 'medium'); assert.deepEqual(evil.data.tasks[0].subtasks, [])
assert.equal(evil.data.activities.length, 1); assert.equal(evil.data.activities[0].minutes, 1440); assert.equal(evil.data.activities[0].skillId, null); assert.equal(evil.data.aiMessages.length, 0)
console.log('stats / AI helpers: all assertions passed')
