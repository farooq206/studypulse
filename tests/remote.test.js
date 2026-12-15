// Run: npm test   (bundles with esbuild, then runs in Node)
// Uses an in-memory fake of the Supabase query builder to prove the app saves to, and reloads from, an account.
import assert from 'node:assert/strict'
import { loadAll, remoteOps } from '../src/data/remote.js'

// Column defaults that Postgres applies (see supabase/schema.sql)
const DEFAULTS = { habits: { active: true } }
function fakeSupabase() {
  const db = {}
  const T = (n) => (db[n] ||= [])
  const from = (name) => {
    let op = 'select', rows = null, patch = null, filters = [], orders = [], lim = null, single = false, opts = {}
    const q = {
      select: () => q, insert: (r) => { op = 'insert'; rows = [].concat(r); return q },
      upsert: (r, o = {}) => { op = 'upsert'; rows = [].concat(r); opts = o; return q },
      update: (p) => { op = 'update'; patch = p; return q }, delete: () => { op = 'delete'; return q },
      eq: (k, v) => { filters.push([k, v]); return q }, order: (k, o) => { orders.push([k, o?.ascending !== false]); return q },
      range: (a, b) => { lim = [a, b]; return q }, limit: (n) => { lim = [0, n - 1]; return q }, maybeSingle: () => { single = true; return q },
      then: (res, rej) => Promise.resolve().then(() => {
        const match = (r) => filters.every(([k, v]) => r[k] === v)
        if (op === 'insert') { for (const r of rows) { if (T(name).some((x) => x.id && x.id === r.id)) return { error: { message: 'duplicate key' } }; T(name).push({ created_at: new Date().toISOString(), ...(DEFAULTS[name] || {}), ...r }) } return { error: null } }
        if (op === 'upsert') {
          const keys = (opts.onConflict || 'id').split(',')
          for (const r of rows) { const i = T(name).findIndex((x) => keys.every((k) => x[k] === r[k])); if (i >= 0) Object.assign(T(name)[i], r); else T(name).push({ created_at: new Date().toISOString(), ...r }) }
          return { error: null }
        }
        if (op === 'update') { T(name).filter(match).forEach((r) => Object.assign(r, patch)); return { error: null } }
        if (op === 'delete') { db[name] = T(name).filter((r) => !match(r)); return { error: null } }
        let out = T(name).filter(match)
        for (const [k, asc] of [...orders].reverse()) out = [...out].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (asc ? 1 : -1))
        if (lim) out = out.slice(lim[0], lim[1] + 1)
        return single ? { data: out[0] ?? null, error: null } : { data: out, error: null }
      }).then(res, rej),
    }
    return q
  }
  return { from, db }
}

const sb = fakeSupabase(), uid = 'user-1'
const ops = remoteOps(sb, uid)

// brand-new account: no profile row yet -> loadAll must create it and return an empty name (so the app asks for it)
let d = await loadAll(sb, uid)
assert.equal(d.profile.name, ''); assert.equal(sb.db.profiles.length, 1)

await ops.saveProfile({ name: 'MD Farooq Hussain', college: 'X', course: 'CS', dailyGoal: 90 })
await ops.addSkill({ id: 's1', name: 'React', goal: 100, color: '#7868ef' })
await ops.addTask({ id: 't1', title: 'Notes', subject: 'DBMS', due: '2026-12-12T10:00:00.000Z', priority: 'high', subtasks: [{ id: 'st1', title: 'Read', done: false }] })
await ops.setSubtaskDone('st1', true)
await ops.setTaskDone('t1', true, '2026-12-11T05:00:00.000Z')
await ops.addHabit({ id: 'h1', name: 'Revise' })
await ops.setHabitLog('h1', '2026-12-10', true); await ops.setHabitLog('h1', '2026-12-11', true); await ops.setHabitLog('h1', '2026-12-10', false)
await ops.addActivity({ id: 'a1', title: 'Hooks', category: 'Coding', minutes: 45, date: '2026-12-11', skillId: 's1' })
const sess = { id: 'f1', minutes: 25, date: '2026-12-11', skillIds: ['s1'], taskIds: ['t1'] }
await ops.saveSession(sess, [{ id: 'a2', sessionId: 'f1', title: 'Focus session', category: 'Focus', minutes: 25, date: '2026-12-11', skillId: 's1' }], true)

// "logout / login on another device": a fresh load from the server must return exactly what was saved
d = await loadAll(sb, uid)
assert.deepEqual(d.profile, { name: 'MD Farooq Hussain', college: 'X', course: 'CS', dailyGoal: 90 })
assert.equal(d.tasks.length, 1); assert.equal(d.tasks[0].done, true); assert.equal(d.tasks[0].completedAt, '2026-12-11T05:00:00.000Z')
assert.deepEqual(d.tasks[0].subtasks, [{ id: 'st1', title: 'Read', done: true }])
assert.deepEqual(d.habits[0].logs, { '2026-12-11': true })
assert.equal(d.skills[0].goal, 100)
const a1 = d.activities.find((a) => a.id === 'a1'); assert.equal(a1.skillId, 's1'); assert.equal(a1.minutes, 45)
assert.deepEqual(d.sessions[0].taskIds, ['t1']); assert.deepEqual(d.sessions[0].skillIds, ['s1']); assert.equal(d.sessions[0].date, '2026-12-11')
assert.equal(d.activities.length, 2); assert.equal(d.activities.find((a) => a.id === 'a2').sessionId, 'f1')

// editing: task (rename, drop + add subtasks), habit, skill, activity, session (activities rebuilt)
await ops.updateTask('t1', { title: 'Notes v2', subject: 'OS', due: '2026-12-15T10:00:00.000Z', priority: 'low' }, { removed: [{ id: 'st1' }], renamed: [], added: [{ id: 'st2', title: 'Write', done: false }] })
await ops.renameHabit('h1', 'Revise daily'); await ops.updateSkill('s1', { name: 'React 19', goal: 120 })
await ops.updateActivity({ id: 'a1', title: 'Hooks II', category: 'Study', minutes: 60, skillId: null, date: '2026-12-10' })
d = await loadAll(sb, uid)
assert.equal(d.tasks[0].title, 'Notes v2'); assert.equal(d.tasks[0].priority, 'low'); assert.deepEqual(d.tasks[0].subtasks.map((x) => x.id), ['st2'])
assert.equal(d.habits[0].name, 'Revise daily'); assert.equal(d.skills[0].name, 'React 19'); assert.equal(d.skills[0].goal, 120)
const a1b = d.activities.find((a) => a.id === 'a1'); assert.equal(a1b.minutes, 60); assert.equal(a1b.skillId, null); assert.equal(a1b.date, '2026-12-10')
await ops.saveSession({ ...sess, minutes: 40 }, [{ id: 'a3', sessionId: 'f1', title: 'Focus session', category: 'Focus', minutes: 40, date: '2026-12-11', skillId: 's1' }], false)
d = await loadAll(sb, uid)
assert.equal(d.sessions[0].minutes, 40); assert.deepEqual(d.activities.filter((a) => a.sessionId === 'f1').map((a) => a.id), ['a3'])

// AI chats + memory persist per account
await ops.createConversation({ id: 'c1', title: 'Exam plan' }); await ops.renameConversation('c1', 'Exam plan 2')
await ops.addMemory({ id: 'm1', text: 'prefers mornings' }); await ops.addMemory({ id: 'm2', text: 'OS exam Friday' }); await ops.deleteMemory('m2')
d = await loadAll(sb, uid)
assert.equal(d.aiConversations[0].title, 'Exam plan 2'); assert.deepEqual(d.aiMemory.map((m) => m.text), ['prefers mornings'])
await ops.clearMemory(); d = await loadAll(sb, uid); assert.equal(d.aiMemory.length, 0)
await ops.deleteConversation('c1')

// unchecking / deleting
await ops.setTaskDone('t1', false, null); d = await loadAll(sb, uid)
assert.equal(d.tasks[0].done, false); assert.equal(d.tasks[0].completedAt, null)
await ops.deleteSession('f1'); await ops.deleteTask('t1'); await ops.deleteHabit('h1'); await ops.deleteActivity('a1'); await ops.deleteSkill('s1')
await ops.resetAll()
d = await loadAll(sb, uid)
assert.equal(d.tasks.length + d.habits.length + d.activities.length + d.skills.length + d.sessions.length + d.aiConversations.length, 0)
assert.equal(d.profile.name, 'MD Farooq Hussain') // reset keeps the account/profile

// restore a backup into a wiped account, then reload: everything must come back linked
import { parseBackup, makeBackup } from '../src/lib/backup.js'
import { sampleData } from '../src/lib/sample.js'
const src = sampleData(), restored = parseBackup(JSON.stringify(makeBackup(src, 'x'))).data
await ops.resetAll(); await ops.restoreAll(restored); d = await loadAll(sb, uid)
assert.equal(d.tasks.length, src.tasks.length); assert.equal(d.skills.length, src.skills.length); assert.equal(d.habits.length, src.habits.length)
assert.equal(d.activities.length, src.activities.length); assert.equal(d.sessions.length, src.sessions.length)
assert.deepEqual(d.habits.map((h) => Object.keys(h.logs).length).sort(), src.habits.map((h) => Object.keys(h.logs).length).sort())
assert.ok(d.activities.filter((a) => a.skillId).every((a) => d.skills.some((s) => s.id === a.skillId)))
assert.equal(d.tasks.filter((t) => t.done).length, src.tasks.filter((t) => t.done).length)
// v1.4: exams (with topics) and decks survive backup -> restore -> reload
assert.equal(d.exams.length, 1); assert.equal(d.exams[0].topics.length, src.exams[0].topics.length); assert.equal(d.exams[0].date, src.exams[0].date)
assert.equal(d.decks.length, 1); assert.equal(d.decks[0].items.length, src.decks[0].items.length)
// exams / decks / task reminders: add, edit, delete
await ops.addTask({ id: 't77', title: 'R', subject: 'S', due: '2026-12-20T10:00:00.000Z', priority: 'low', remind: 60, subtasks: [] })
await ops.updateTask('t77', { title: 'R', subject: 'S', due: '2026-12-20T10:00:00.000Z', priority: 'low', remind: -1 }, { added: [], removed: [], renamed: [] })
d = await loadAll(sb, uid); assert.equal(d.tasks.find((t) => t.id === 't77').remind, -1); assert.equal(d.tasks.find((t) => t.done === false && t.id !== 't77').remind, null)
await ops.addExam({ id: 'e9', title: 'Maths', date: '2027-01-10', skillId: null, hoursNeeded: 12, topics: [{ id: 'tp', title: 'Algebra', hours: 2, done: false }], startDate: '2026-12-15' })
await ops.updateExam({ id: 'e9', title: 'Maths II', date: '2027-01-11', skillId: null, hoursNeeded: 12, topics: [], startDate: '2026-12-15' })
await ops.addDeck({ id: 'k9', title: 'D', kind: 'quiz', items: [{ id: 'i', q: 'q', options: ['a', 'b'], answer: 1 }], source: '', bestScore: null, lastStudied: null, createdAt: new Date().toISOString() })
await ops.updateDeck({ id: 'k9', title: 'D', kind: 'quiz', items: [{ id: 'i', q: 'q', options: ['a', 'b'], answer: 1 }], source: '', bestScore: 80, lastStudied: null, createdAt: new Date().toISOString() })
d = await loadAll(sb, uid); assert.equal(d.exams.find((e) => e.id === 'e9').title, 'Maths II'); assert.equal(d.decks.find((k) => k.id === 'k9').bestScore, 80)
await ops.deleteExam('e9'); await ops.deleteDeck('k9'); d = await loadAll(sb, uid); assert.ok(!d.exams.some((e) => e.id === 'e9') && !d.decks.some((k) => k.id === 'k9'))

// failures surface as errors (so the UI can reload and tell the user)
await assert.rejects(() => ops.addSkill({ id: 's9', name: 'A', goal: 1, color: 'x' }).then(() => ops.addSkill({ id: 's9', name: 'A', goal: 1, color: 'x' })))
console.log('remote store: all assertions passed')
