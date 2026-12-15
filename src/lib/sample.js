// Demo-mode starter data (only used when Supabase is NOT configured). Real accounts start empty.
import { addDays, todayKey, uid } from './dates'
import { sessionActivities } from './sessions'

const at = (offsetDays, hour) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); d.setHours(hour, 0, 0, 0); return d.toISOString() }

export const emptyData = () => ({
  profile: { name: '', college: '', course: '', dailyGoal: 120 },
  tasks: [], habits: [], skills: [], activities: [], sessions: [],
  aiConversations: [], aiMessages: [], aiMemory: [], exams: [], decks: [],
})

export function sampleData() {
  const today = todayKey()
  const react = { id: uid(), name: 'React', goal: 100, color: '#7868ef' }
  const java = { id: uid(), name: 'Java', goal: 50, color: '#35a58b' }
  const sql = { id: uid(), name: 'SQL', goal: 30, color: '#e6a23c' }
  const skills = [react, java, sql]
  const cats = [['React hooks practice', 'Coding', react], ['Java problem solving', 'Coding', java], ['SQL joins revision', 'Revision', sql]]
  const activities = []
  // Deterministic history so the demo heatmap/streak look alive and stay stable between reloads.
  for (let i = 0; i < 150; i++) {
    if ((i * 7 + 3) % 5 === 4) continue // a few rest days
    const [title, category, skill] = cats[i % 3]
    activities.push({ id: uid(), title, category, minutes: 25 + ((i * 13) % 5) * 15, date: addDays(today, -i), skillId: skill.id })
  }
  const t1 = uid(), t2 = uid()
  const tasks = [
    { id: t1, title: 'Finish database normalization notes', subject: 'DBMS', due: at(0, 18), priority: 'high', done: false, completedAt: null, subtasks: [{ id: uid(), title: 'Review 1NF–3NF', done: true }, { id: uid(), title: 'Solve practice questions', done: false }] },
    { id: t2, title: 'Build React components', subject: 'Web Development', due: at(1, 12), priority: 'medium', done: false, completedAt: null, subtasks: [{ id: uid(), title: 'Create reusable cards', done: false }, { id: uid(), title: 'Test responsive layout', done: false }] },
    { id: uid(), title: 'Submit CN lab record', subject: 'Networks', due: at(3, 16), priority: 'high', done: false, completedAt: null, subtasks: [] },
    { id: uid(), title: 'Prepare OS viva questions', subject: 'Operating Systems', due: at(9, 11), priority: 'medium', done: false, completedAt: null, subtasks: [] },
    { id: uid(), title: 'Read OS scheduling chapter', subject: 'Operating Systems', due: at(-1, 10), priority: 'low', done: true, completedAt: at(-1, 9), subtasks: [] },
  ]
  const session = { id: uid(), minutes: 50, date: today, skillIds: [react.id], taskIds: [t2] }
  activities.unshift(...sessionActivities(session, skills, tasks))
  const habit = (name, pattern) => ({ id: uid(), name, logs: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [addDays(today, -i), pattern(i)]).filter(([, v]) => v)) })
  return {
    profile: { name: '', college: '', course: '', dailyGoal: 120 },
    tasks, skills, activities, sessions: [session],
    habits: [habit('Morning revision', (i) => i % 7 !== 3), habit('Code for 30 minutes', (i) => i % 4 !== 2), habit('Read 10 pages', (i) => i % 3 !== 1)],
    aiConversations: [], aiMessages: [], aiMemory: [],
    exams: [{ id: uid(), title: 'DBMS semester exam', date: addDays(today, 18), skillId: null, hoursNeeded: 0, startDate: today, createdAt: new Date().toISOString(), topics: [['Normalization', 3], ['Transactions & ACID', 2], ['SQL joins', 3], ['Indexing', 2], ['ER diagrams', 1.5]].map(([title, hours]) => ({ id: uid(), title, hours, done: title === 'ER diagrams' })) }],
    decks: [{ id: uid(), title: 'SQL basics — sample cards', kind: 'flashcards', source: 'Sample', createdAt: new Date().toISOString(), bestScore: null, lastStudied: null, items: [['What does a primary key do?', 'It uniquely identifies each row in a table.'], ['What is an INNER JOIN?', 'It returns only the rows that have matching values in both tables.'], ['What does ACID stand for?', 'Atomicity, Consistency, Isolation, Durability.']].map(([q, a]) => ({ id: uid(), q, a, box: 0, due: today })) }],
  }
}
