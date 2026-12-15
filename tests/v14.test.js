// v1.4 logic: exam plan, reminders, decks, big-file condensing, backup of new data, AI exam actions.
import assert from 'node:assert/strict'
import { addDays, todayKey, parseKey } from '../src/lib/dates.js'
import { buildPlan, cleanExam, examProgress, planToTasks, todaysPlan } from '../src/lib/exams.js'
import { DEFAULT_PREFS, inQuietHours, isSilenced } from '../src/lib/prefs.js'
import { dueReminders } from '../src/lib/reminders.js'
import { cleanDeck, dueCards, offlineDeck, parseCardLines, parseDeck, reviewCard } from '../src/lib/decks.js'
import { condenseDocs, wordCount } from '../src/lib/attachments.js'
import { makeBackup, parseBackup, describeCounts } from '../src/lib/backup.js'
import { emptyData } from '../src/lib/sample.js'
import { normalizeAction, describeAction, parseActions, buildContext } from '../src/lib/ai.js'

const today = '2026-12-15'
const base = () => ({ ...emptyData(), profile: { name: 'A', college: '', course: '', dailyGoal: 120 } })
const exam = (o = {}) => cleanExam({ title: 'DBMS', date: addDays(today, 20), startDate: today, topics: [{ title: 'A', hours: 4 }, { title: 'B', hours: 4 }, { title: 'C', hours: 4 }], ...o })

// ── exam plan ──
let e = exam(), d = base(), plan = buildPlan(e, d, today)
assert.equal(plan.daysLeft, 20); assert.equal(plan.days.length, 20)
assert.equal(plan.days.filter((x) => x.kind === 'revise').length, 3)           // 20 days -> revision buffer capped at 3
assert.equal(plan.days.filter((x) => x.kind === 'learn').reduce((t, x) => t + x.minutes, 0), 720) // 12h of topics all scheduled
assert.ok(plan.days[0].date === today && plan.days.at(-1).date === addDays(today, 19))
assert.equal(plan.dailyMinutes, Math.ceil(720 / 17)); assert.equal(plan.overGoal, false)
// finishing a topic shrinks the plan; the rest is re-spread over the days left
e = exam({ topics: [{ title: 'A', hours: 4, done: true }, { title: 'B', hours: 4 }, { title: 'C', hours: 4 }] })
assert.equal(buildPlan(e, d, today).remaining, 480); assert.equal(examProgress(e, d), 33)
// close exam + big scope -> warns about the daily goal
assert.equal(buildPlan(exam({ date: addDays(today, 3) }), d, today).overGoal, true)
assert.equal(buildPlan(exam({ date: addDays(today, 3) }), d, today).days.some((x) => x.kind === 'revise'), false) // too short for a buffer
assert.equal(buildPlan(exam({ date: today }), d, today).status, 'today'); assert.equal(buildPlan(exam({ date: addDays(today, -2) }), d, today).status, 'past')
// no topics: hours needed minus hours logged on the linked skill
d.skills = [{ id: 's1', name: 'DB', goal: 0, color: '#000' }]; d.activities = [{ id: 'a', title: 'x', category: 'Study', minutes: 120, date: today, skillId: 's1' }]
const e2 = cleanExam({ title: 'Net', date: addDays(today, 10), startDate: today, skillId: 's1', hoursNeeded: 10, topics: [] })
assert.equal(buildPlan(e2, d, today).remaining, 480); assert.equal(examProgress(e2, d), 20)
assert.equal(buildPlan(cleanExam({ title: 'Z', date: addDays(today, 5), topics: [] }), d, today).noScope, true)
// today's plan + tasks from plan
d.exams = [e]; const tp = todaysPlan(d, today); assert.equal(tp.rows.length, 1); assert.equal(tp.done, 120)
const ts = planToTasks(e, buildPlan(e, d, today)); assert.ok(ts.length >= 8 && ts.every((t) => t.title.startsWith('DBMS:') && t.due))
// validation
assert.equal(cleanExam({ title: '', date: '2027-01-01' }), null); assert.equal(cleanExam({ title: 'x', date: '2027-13-40' }), null)
assert.equal(cleanExam({ title: 'x', date: '2027-01-01', topics: ['One', { title: '' }, { title: 'T', hours: 999 }] }).topics.length, 2)

// ── do-not-disturb + reminders ──
const P = () => JSON.parse(JSON.stringify(DEFAULT_PREFS))
const at = (h, m = 0) => { const x = parseKey(today); x.setHours(h, m, 0, 0); return x }
let p = P(); assert.equal(isSilenced(p, { now: at(12) }), false)
p.dnd = true; assert.equal(isSilenced(p, { now: at(12) }), true); p.dnd = false
assert.equal(isSilenced(p, { focusRunning: true, now: at(12) }), true); p.focusDnd = false; assert.equal(isSilenced(p, { focusRunning: true, now: at(12) }), false)
p.quiet = { on: true, from: '22:00', to: '07:00' }; assert.equal(inQuietHours(p.quiet, at(23)), true); assert.equal(inQuietHours(p.quiet, at(6, 59)), true); assert.equal(inQuietHours(p.quiet, at(7)), false); assert.equal(inQuietHours(p.quiet, at(15)), false)
p = P(); d = base()
const due = at(18).toISOString()
d.tasks = [{ id: 't1', title: 'Read', subject: 'OS', due, priority: 'high', done: false, subtasks: [] }, { id: 't2', title: 'Done', due, done: true, subtasks: [] }, { id: 't3', title: 'Never', due, remind: -1, done: false, subtasks: [] }, { id: 't4', title: 'Day before', due, remind: 1440, done: false, subtasks: [] }]
p.notify.daily = false; p.notify.exams = false
assert.equal(dueReminders({ data: d, prefs: p, now: at(17, 0) }).length, 0)                       // default lead 30 min: not yet
let r = dueReminders({ data: d, prefs: p, now: at(17, 35) }); assert.deepEqual(r.map((x) => x.key.split(':')[1]).sort(), ['t1'])   // t1 is due 17:30; t4 (1 day before) was due yesterday 18:00, too old to replay
assert.equal(dueReminders({ data: d, prefs: p, now: at(17, 35), fired: Object.fromEntries(r.map((x) => [x.key, 1])) }).length, 0) // not twice
assert.equal(dueReminders({ data: d, prefs: p, now: at(21, 0) }).length, 0)                      // too old: skipped, not replayed
p.notify.tasks = false; assert.equal(dueReminders({ data: d, prefs: p, now: at(17, 35) }).length, 0)
p = P(); p.notify.tasks = false; d.exams = [cleanExam({ title: 'Final', date: addDays(today, 3), topics: [{ title: 'A', hours: 2 }] })]
r = dueReminders({ data: d, prefs: p, now: at(9) }); assert.ok(r.some((x) => x.kind === 'daily')); assert.ok(r.some((x) => x.kind === 'exam' && /3 days/.test(x.title)))
assert.equal(dueReminders({ data: d, prefs: p, now: at(7) }).filter((x) => x.kind === 'exam').length, 0) // exam reminders start at 08:00

// ── decks ──
assert.equal(cleanDeck({ title: 't', items: [] }), null)
const q = cleanDeck({ title: 'Q', kind: 'quiz', items: [{ q: 'a?', options: ['x', 'y', 'z', 'w'], answer: 2, explain: 'e' }, { q: 'bad', options: ['x'], answer: 0 }, { q: 'bad2', options: ['x', 'y'], answer: 5 }] })
assert.equal(q.items.length, 1); assert.equal(q.items[0].answer, 2)
const pd = parseDeck('Here you go.\n```deck\n{"title":"SQL","kind":"flashcards","items":[{"q":"PK?","a":"Unique id"},{"q":"","a":"x"}]}\n```')
assert.equal(pd.deck.items.length, 1); assert.equal(pd.text, 'Here you go.'); assert.equal(parseDeck('```deck\n{oops\n```').deck, null)
let card = pd.deck.items[0]; assert.equal(dueCards(pd.deck).length, 1)
card = reviewCard(card, true, today); assert.equal(card.box, 1); assert.equal(card.due, addDays(today, 1)); card = reviewCard(reviewCard(card, true, today), true, today); assert.equal(card.due, addDays(today, 7))
assert.equal(reviewCard(card, false, today).box, 0)
assert.deepEqual(parseCardLines('a :: b\nbad line\nc :: d :: e'), [{ q: 'a', a: 'b' }, { q: 'c', a: 'd :: e' }])
const text = 'Normalization is the process of organizing data to reduce redundancy. A primary key is a column that uniquely identifies every row. An index is a structure that speeds up searching in a table. A transaction is a unit of work that is done completely or not at all. A foreign key is a column that links to the primary key of another table.'
const off = offlineDeck([{ name: 'db.pdf', text }], 'flashcards', 10); assert.ok(off.items.length >= 4); assert.ok(off.items.every((i) => i.q && i.a))
const oq = offlineDeck([{ name: 'db.pdf', text }], 'quiz', 4); assert.equal(oq.kind, 'quiz'); assert.ok(oq.items.every((i) => i.options.length === 4 && i.options[i.answer]))
assert.equal(offlineDeck([{ name: 'x', text: 'hello there' }]), null)

// ── big files: condensing keeps EVERY page, drops only the tails ──
const mk = (n, len) => Array.from({ length: n }, (_, i) => `[Page ${i + 1}]\n` + `w${i + 1} `.repeat(Math.ceil(len / 4))).join('\n\n')
const book = { name: 'book.pdf', pages: 400, text: mk(400, 4000), words: 1 }
const small = { name: 'notes.pdf', pages: 3, text: mk(3, 300) }
let c = condenseDocs([small], 600000); assert.equal(c.condensed, false); assert.equal(c.docs[0].text, small.text)
c = condenseDocs([book, small], 100000); assert.equal(c.condensed, true); assert.ok(c.docs.reduce((t, x) => t + x.text.length, 0) <= 100000 + 400 * 4 + 50)
for (const n of [1, 200, 400]) assert.ok(c.docs[0].text.includes(`[Page ${n}]`), `page ${n} kept`)       // the end of the book is still there
assert.ok(c.docs[1].text.includes('[Page 3]')); assert.ok(c.docs.every((x) => x.condensed)); assert.equal(c.docs[0].words, 1)
const plainText = { name: 'n.txt', text: 'word '.repeat(300000) }; c = condenseDocs([plainText], 50000); assert.ok(c.docs[0].text.length <= 50000 + 4000); assert.ok(c.docs[0].text.length > 40000)
assert.equal(wordCount('a b  c\nd'), 4)

// ── backup carries exams, decks, reminder minutes ──
d = base(); d.exams = [exam()]; d.decks = [q]; d.tasks = [{ id: 't', title: 'T', subject: 'S', due, priority: 'low', done: false, completedAt: null, remind: 30, subtasks: [] }]
const bk = parseBackup(JSON.stringify(makeBackup(d, 'me')))
assert.equal(bk.data.exams.length, 1); assert.equal(bk.data.exams[0].topics.length, 3); assert.notEqual(bk.data.exams[0].id, d.exams[0].id); assert.equal(bk.data.decks[0].items.length, 1); assert.equal(bk.data.tasks[0].remind, 30)
assert.match(describeCounts(bk.counts), /1 exam · 1 deck/)
assert.equal(parseBackup(JSON.stringify({ app: 'StudyPulse', version: 1, data: { exams: [{ title: 'x', date: 'nope' }], decks: [{ title: 'x', items: [] }] } })).data.exams.length, 0) // an old v1.3 backup (no exams) also works

// ── AI: exam actions + context ──
const ax = normalizeAction({ type: 'add_exam', title: 'Physics', date: addDays(todayKey(), 30), topics: [{ title: 'Optics', hours: 3 }, 'Waves'] })
assert.equal(ax.topics.length, 2); assert.equal(normalizeAction({ type: 'add_exam', title: 'x', date: 'soon' }), null)
assert.match(describeAction(ax, base()).title, /Physics/); assert.equal(describeAction({ type: 'delete_exam', id: 'nope' }, base()).ok, false)
assert.equal(parseActions('ok\n```actions\n[{"type":"delete_exam","id":"e1"}]\n```').actions.length, 1)
d = base(); d.exams = [exam({ date: addDays(todayKey(), 12) })]; assert.equal(buildContext(d).exams[0].daysLeft, 12)
console.log('v1.4 features: all assertions passed')
