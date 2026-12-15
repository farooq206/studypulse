// Supabase adapter: loads everything for one logged-in user and writes every change back.
// Row-level security (see supabase/schema.sql) makes sure a user can only ever touch their own rows.
const PAGE = 1000
async function fetchAll(make) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await make().range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}
const check = ({ error }) => { if (error) throw error }

export async function loadAll(sb, userId) {
  const one = async (q) => { const r = await q; if (r.error) throw r.error; return r.data }
  const [profile, tasks, subtasks, habits, logs, skills, activities, sessions, convs, msgs, memory, exams, decks] = await Promise.all([
    one(sb.from('profiles').select('*').eq('id', userId).maybeSingle()),
    fetchAll(() => sb.from('tasks').select('*').order('created_at', { ascending: false })),
    fetchAll(() => sb.from('subtasks').select('*').order('created_at', { ascending: true })),
    one(sb.from('habits').select('*').eq('active', true).order('created_at', { ascending: true })),
    fetchAll(() => sb.from('habit_logs').select('habit_id, log_date').eq('completed', true).order('log_date', { ascending: false })),
    one(sb.from('skills').select('*').order('created_at', { ascending: true })),
    fetchAll(() => sb.from('activities').select('*').order('activity_date', { ascending: false }).order('created_at', { ascending: false })),
    fetchAll(() => sb.from('focus_sessions').select('*').order('started_at', { ascending: false })),
    one(sb.from('ai_conversations').select('*').order('updated_at', { ascending: false }).limit(200)),
    one(sb.from('ai_messages').select('id, conversation_id, role, content, created_at, meta').order('created_at', { ascending: false }).limit(600)),
    one(sb.from('ai_memory').select('*').order('created_at', { ascending: true }).limit(200)),
    one(sb.from('exams').select('*').order('exam_date', { ascending: true }).limit(200)),
    one(sb.from('decks').select('*').order('created_at', { ascending: false }).limit(200)),
  ])
  if (!profile) check(await sb.from('profiles').upsert({ id: userId }))
  const subsByTask = {}
  for (const s of subtasks) (subsByTask[s.task_id] ||= []).push({ id: s.id, title: s.title, done: s.completed })
  const logsByHabit = {}
  for (const l of logs) (logsByHabit[l.habit_id] ||= {})[l.log_date] = true
  const skillIds = new Set(skills.map((s) => s.id)), taskIds = new Set(tasks.map((t) => t.id))
  return {
    profile: {
      name: profile?.name || '', college: profile?.college || '', course: profile?.course || '',
      dailyGoal: profile?.daily_goal_minutes ?? 120,
    },
    tasks: tasks.map((t) => ({
      id: t.id, title: t.title, subject: t.subject || '', due: t.due_at, priority: t.priority,
      done: t.status === 'completed', completedAt: t.completed_at, remind: t.remind_min ?? null, subtasks: subsByTask[t.id] || [],
    })),
    habits: habits.map((h) => ({ id: h.id, name: h.name, logs: logsByHabit[h.id] || {} })),
    skills: skills.map((s) => ({ id: s.id, name: s.name, goal: Number(s.goal_hours) || 0, color: s.color || '#7868ef' })),
    activities: activities.map((a) => ({
      id: a.id, title: a.title, category: a.category, minutes: a.duration_minutes, date: a.activity_date,
      skillId: a.skill_id, sessionId: a.session_id || null,
    })),
    sessions: sessions.map((s) => ({
      id: s.id, minutes: s.duration_minutes, date: s.session_date,
      skillIds: (s.skill_ids?.length ? s.skill_ids : s.skill_id ? [s.skill_id] : []).filter((id) => skillIds.has(id)),
      taskIds: (s.task_ids?.length ? s.task_ids : s.task_id ? [s.task_id] : []).filter((id) => taskIds.has(id)),
    })),
    aiConversations: convs.map((c) => ({ id: c.id, title: c.title, createdAt: c.created_at, updatedAt: c.updated_at })),
    aiMessages: msgs.reverse().map((m) => ({ id: m.id, conversationId: m.conversation_id, role: m.role, content: m.content, createdAt: m.created_at, meta: m.meta || {} })),
    aiMemory: memory.map((m) => ({ id: m.id, text: m.content, createdAt: m.created_at })),
    exams: exams.map((e) => ({ id: e.id, title: e.title, date: e.exam_date, skillId: e.skill_id && skillIds.has(e.skill_id) ? e.skill_id : null, hoursNeeded: Number(e.hours_needed) || 0, topics: e.topics || [], startDate: e.start_date, createdAt: e.created_at })),
    decks: decks.map((k) => ({ id: k.id, title: k.title, kind: k.kind, items: k.items || [], source: k.source || '', bestScore: k.best_score, lastStudied: k.last_studied, createdAt: k.created_at })),
  }
}

export function remoteOps(sb, userId) {
  const w = (q) => q.then(check)
  const sessionRow = (s) => ({
    id: s.id, user_id: userId, skill_id: s.skillIds[0] || null, task_id: s.taskIds[0] || null, skill_ids: s.skillIds, task_ids: s.taskIds,
    duration_minutes: s.minutes, session_date: s.date,
  })
  const activityRow = (a) => ({
    id: a.id, user_id: userId, title: a.title, category: a.category, duration_minutes: a.minutes,
    skill_id: a.skillId || null, completed: true, activity_date: a.date, session_id: a.sessionId || null,
  })
  const examRow = (e) => ({ id: e.id, user_id: userId, title: e.title, exam_date: e.date, skill_id: e.skillId || null, hours_needed: e.hoursNeeded || 0, topics: e.topics || [], start_date: e.startDate })
  const deckRow = (d) => ({ id: d.id, user_id: userId, title: d.title, kind: d.kind, items: d.items, source: d.source || '', best_score: d.bestScore ?? null, last_studied: d.lastStudied || null, created_at: d.createdAt })
  const chunk = async (table, rows, size = 200) => { for (let i = 0; i < rows.length; i += size) await w(sb.from(table).insert(rows.slice(i, i + size))) }
  const ops = {
    saveProfile: (p) => w(sb.from('profiles').upsert({ id: userId, name: p.name, college: p.college, course: p.course, daily_goal_minutes: p.dailyGoal })),
    // tasks
    addTask: async (t) => {
      await w(sb.from('tasks').insert({ id: t.id, user_id: userId, title: t.title, subject: t.subject, due_at: t.due, priority: t.priority, remind_min: t.remind ?? null, status: 'pending' }))
      if (t.subtasks.length) await w(sb.from('subtasks').insert(t.subtasks.map((s) => ({ id: s.id, task_id: t.id, user_id: userId, title: s.title, completed: s.done }))))
    },
    updateTask: async (id, f, sub) => {
      await w(sb.from('tasks').update({ title: f.title, subject: f.subject, due_at: f.due, priority: f.priority, remind_min: f.remind ?? null }).eq('id', id))
      for (const s of sub.removed) await w(sb.from('subtasks').delete().eq('id', s.id))
      for (const s of sub.renamed) await w(sb.from('subtasks').update({ title: s.title }).eq('id', s.id))
      if (sub.added.length) await w(sb.from('subtasks').insert(sub.added.map((s) => ({ id: s.id, task_id: id, user_id: userId, title: s.title, completed: s.done }))))
    },
    setTaskDone: (id, done, completedAt) => w(sb.from('tasks').update({ status: done ? 'completed' : 'pending', completed_at: done ? completedAt : null }).eq('id', id)),
    deleteTask: (id) => w(sb.from('tasks').delete().eq('id', id)),
    addSubtask: (taskId, s) => w(sb.from('subtasks').insert({ id: s.id, task_id: taskId, user_id: userId, title: s.title, completed: s.done })),
    setSubtaskDone: (id, done) => w(sb.from('subtasks').update({ completed: done }).eq('id', id)),
    // habits
    addHabit: (h) => w(sb.from('habits').insert({ id: h.id, user_id: userId, name: h.name })),
    renameHabit: (id, name) => w(sb.from('habits').update({ name }).eq('id', id)),
    deleteHabit: (id) => w(sb.from('habits').delete().eq('id', id)),
    setHabitLog: (habitId, date, on) => on
      ? w(sb.from('habit_logs').upsert({ habit_id: habitId, user_id: userId, log_date: date, completed: true }, { onConflict: 'habit_id,log_date' }))
      : w(sb.from('habit_logs').delete().eq('habit_id', habitId).eq('log_date', date)),
    // skills
    addSkill: (s) => w(sb.from('skills').insert({ id: s.id, user_id: userId, name: s.name, goal_hours: s.goal, color: s.color })),
    updateSkill: (id, f) => w(sb.from('skills').update({ name: f.name, goal_hours: f.goal }).eq('id', id)),
    deleteSkill: (id) => w(sb.from('skills').delete().eq('id', id)),
    // activities
    addActivity: (a) => w(sb.from('activities').insert(activityRow(a))),
    updateActivity: (a) => w(sb.from('activities').update({ title: a.title, category: a.category, duration_minutes: a.minutes, skill_id: a.skillId || null, activity_date: a.date }).eq('id', a.id)),
    deleteActivity: (id) => w(sb.from('activities').delete().eq('id', id)),
    // focus sessions (a session owns its activities: they are rebuilt whenever the session changes)
    saveSession: async (s, acts, isNew) => {
      if (isNew) await w(sb.from('focus_sessions').insert({ ...sessionRow(s), started_at: new Date(Date.now() - s.minutes * 60000).toISOString(), completed_at: new Date().toISOString() }))
      else {
        const { id, user_id, ...fields } = sessionRow(s)
        await w(sb.from('focus_sessions').update(fields).eq('id', id))
        await w(sb.from('activities').delete().eq('session_id', id))
      }
      if (acts.length) await w(sb.from('activities').insert(acts.map(activityRow)))
    },
    deleteSession: (id) => w(sb.from('focus_sessions').delete().eq('id', id)), // its activities are removed by ON DELETE CASCADE
    // AI chats + memory
    createConversation: (c) => w(sb.from('ai_conversations').insert({ id: c.id, user_id: userId, title: c.title })),
    renameConversation: (id, title) => w(sb.from('ai_conversations').update({ title }).eq('id', id)),
    deleteConversation: (id) => w(sb.from('ai_conversations').delete().eq('id', id)),
    setMessageMeta: (id, meta) => w(sb.from('ai_messages').update({ meta }).eq('id', id)),
    addMemory: (m) => w(sb.from('ai_memory').insert({ id: m.id, user_id: userId, content: m.text })),
    deleteMemory: (id) => w(sb.from('ai_memory').delete().eq('id', id)),
    clearMemory: () => w(sb.from('ai_memory').delete().eq('user_id', userId)),
    // exams + decks
    addExam: (e) => w(sb.from('exams').insert(examRow(e))),
    updateExam: (e) => { const { id, user_id, ...f } = examRow(e); return w(sb.from('exams').update(f).eq('id', id)) },
    deleteExam: (id) => w(sb.from('exams').delete().eq('id', id)),
    addDeck: (d) => w(sb.from('decks').insert(deckRow(d))),
    updateDeck: (d) => { const { id, user_id, created_at, ...f } = deckRow(d); return w(sb.from('decks').update(f).eq('id', id)) },
    deleteDeck: (id) => w(sb.from('decks').delete().eq('id', id)),
    resetAll: async () => {
      for (const t of ['exams', 'decks', 'ai_conversations', 'ai_memory', 'activities', 'focus_sessions', 'habits', 'tasks', 'skills']) await w(sb.from(t).delete().eq('user_id', userId))
    },
    // Put a (validated, re-id'd) backup into an emptied account. Parents are written before children.
    restoreAll: async (d) => {
      await ops.saveProfile(d.profile)
      await chunk('skills', d.skills.map((x) => ({ id: x.id, user_id: userId, name: x.name, goal_hours: x.goal, color: x.color })))
      await chunk('tasks', d.tasks.map((t) => ({ id: t.id, user_id: userId, title: t.title, subject: t.subject, due_at: t.due, priority: t.priority, remind_min: t.remind ?? null, status: t.done ? 'completed' : 'pending', completed_at: t.done ? t.completedAt : null })))
      await chunk('subtasks', d.tasks.flatMap((t) => t.subtasks.map((s) => ({ id: s.id, task_id: t.id, user_id: userId, title: s.title, completed: s.done }))))
      await chunk('habits', d.habits.map((h) => ({ id: h.id, user_id: userId, name: h.name })))
      await chunk('habit_logs', d.habits.flatMap((h) => Object.keys(h.logs).map((k) => ({ habit_id: h.id, user_id: userId, log_date: k, completed: true }))), 500)
      const at = new Date().toISOString()
      await chunk('focus_sessions', d.sessions.map((s) => ({ ...sessionRow(s), started_at: at, completed_at: at })))
      await chunk('activities', d.activities.map(activityRow))
      await chunk('exams', (d.exams || []).map(examRow))
      await chunk('decks', (d.decks || []).map(deckRow))
      await chunk('ai_conversations', d.aiConversations.map((c) => ({ id: c.id, user_id: userId, title: c.title, created_at: c.createdAt, updated_at: c.updatedAt })))
      await chunk('ai_messages', d.aiMessages.map((m) => ({ id: m.id, user_id: userId, conversation_id: m.conversationId, role: m.role, content: m.content, created_at: m.createdAt, meta: m.meta || {} })))
      await chunk('ai_memory', d.aiMemory.map((m) => ({ id: m.id, user_id: userId, content: m.text, created_at: m.createdAt })))
    },
  }
  return ops
}
