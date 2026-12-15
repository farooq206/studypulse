import React, { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { ChipSelect, DeveloperCard, DurationPicker, Field, Modal, Segmented, useConfirm } from './ui'
import { toLocalInput, todayKey, fmtHM, prettyDate, addDays } from '../lib/dates'
import { LEADS } from '../lib/reminders'

// ───────────── tasks (create + edit) ─────────────
export function TaskForm({ task, defaultDate, onSave, onClose }) {
  const editing = !!task
  const defDue = task ? toLocalInput(task.due) : `${defaultDate || todayKey()}T18:00`
  const [f, setF] = useState({ title: task?.title || '', subject: task?.subject === 'Personal' ? '' : task?.subject || '', priority: task?.priority || 'medium', due: defDue, remind: task?.remind == null ? '' : String(task.remind) })
  const [subs, setSubs] = useState((task?.subtasks || []).map((s) => ({ id: s.id, title: s.title })))
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const setSub = (i, title) => setSubs((l) => l.map((s, j) => (j === i ? { ...s, title } : s)))
  return <Modal title={editing ? 'Edit task' : 'Create a task'} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); onSave({ title: f.title, subject: f.subject, priority: f.priority, due: new Date(f.due).toISOString(), remind: f.remind === '' ? null : Number(f.remind) }, subs.filter((s) => s.title.trim())) }}>
      <Field label="Task title"><input required autoFocus value={f.title} onChange={set('title')} placeholder="e.g. Prepare DBMS assignment" maxLength={140} /></Field>
      <div className="form-two"><Field label="Subject"><input value={f.subject} onChange={set('subject')} placeholder="e.g. Database Systems" maxLength={60} /></Field>
        <Field label="Priority"><select value={f.priority} onChange={set('priority')}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></Field></div>
      <div className="form-two"><Field label="Due date & time"><input required type="datetime-local" value={f.due} onChange={set('due')} /></Field>
        <Field label="Reminder"><select value={f.remind} onChange={set('remind')}><option value="">Default (Settings)</option>{LEADS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
      <div className="field"><span>Subtasks</span>
        <div className="sub-edit">{subs.map((s, i) => <div className="sub-edit-row" key={s.id || `n${i}`}>
          <input value={s.title} onChange={(e) => setSub(i, e.target.value)} placeholder="Subtask" aria-label={`Subtask ${i + 1}`} maxLength={140} />
          <button type="button" className="icon-btn" aria-label="Remove subtask" onClick={() => setSubs((l) => l.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>)}
          <button type="button" className="btn ghost sm" onClick={() => setSubs((l) => [...l, { title: '' }])}><Plus size={14} /> Add subtask</button></div></div>
      <button className="btn primary modal-submit">{editing ? 'Save changes' : 'Save task'}</button>
    </form></Modal>
}

// ───────────── habits ─────────────
export function HabitForm({ habit, onSave, onClose }) {
  const [name, setName] = useState(habit?.name || '')
  return <Modal title={habit ? 'Edit habit' : 'Create a habit'} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(name) }}>
    <Field label="Habit name"><input required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Read 10 pages" maxLength={80} /></Field>
    <button className="btn primary modal-submit">{habit ? 'Save changes' : 'Save habit'}</button></form></Modal>
}

// ───────────── skills ─────────────
export function SkillForm({ skill, onSave, onClose }) {
  const [f, setF] = useState({ name: skill?.name || '', goal: skill?.goal ?? 50 })
  return <Modal title={skill ? 'Edit skill' : 'Add a skill'} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(f.name, f.goal) }}>
    <Field label="Skill name"><input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Python" maxLength={60} /></Field>
    <Field label="Goal (hours)" hint="Hours are counted automatically from the time you log for this skill. Use 0 for no goal."><input type="number" min="0" max="10000" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></Field>
    <button className="btn primary modal-submit">{skill ? 'Save changes' : 'Save skill'}</button></form></Modal>
}

// ───────────── activities (create + edit) ─────────────
const CATEGORIES = ['Coding', 'Revision', 'Reading', 'Project', 'Study']
export function ActivityForm({ activity, skills, defaultSkillId, onSave, onClose }) {
  const [f, setF] = useState({ title: activity?.title || '', category: activity?.category || 'Coding', date: activity?.date || todayKey(), skillId: activity ? activity.skillId || '' : defaultSkillId || skills[0]?.id || '', newSkill: '' })
  const [minutes, setMinutes] = useState(activity?.minutes || 30)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const cats = CATEGORIES.includes(f.category) ? CATEGORIES : [...CATEGORIES, f.category]
  return <Modal title={activity ? 'Edit activity' : 'Log learning time'} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (minutes >= 1) onSave({ title: f.title, category: f.category, date: f.date, skillId: f.skillId, newSkill: f.newSkill, minutes }) }}>
      <Field label="What did you work on?"><input required autoFocus value={f.title} onChange={set('title')} placeholder="e.g. Practiced array problems" maxLength={140} /></Field>
      <div className="field"><span>Duration</span><DurationPicker value={minutes} onChange={setMinutes} /></div>
      <div className="form-two"><Field label="Category"><select value={f.category} onChange={set('category')}>{cats.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Date"><input type="date" required max={todayKey()} value={f.date} onChange={set('date')} /></Field></div>
      <Field label="Skill" hint="Linking a skill adds this time to that skill's hours.">
        <select value={f.skillId} onChange={set('skillId')}><option value="">No skill</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="__new">＋ Add a new skill…</option></select></Field>
      {f.skillId === '__new' && <Field label="New skill name"><input required autoFocus value={f.newSkill} onChange={set('newSkill')} placeholder="e.g. Data Structures" maxLength={60} /></Field>}
      <button className="btn primary modal-submit" disabled={minutes < 1}>{activity ? 'Save changes' : 'Save activity'}</button></form></Modal>
}

// ───────────── focus sessions (create manually + edit) ─────────────
export function SessionForm({ session, skills, tasks, onSave, onClose }) {
  const [minutes, setMinutes] = useState(session?.minutes || 25)
  const [date, setDate] = useState(session?.date || todayKey())
  const [skillIds, setSkillIds] = useState(session?.skillIds || [])
  const [taskIds, setTaskIds] = useState(session?.taskIds || [])
  const toggle = (set) => (id) => set((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  const pickable = tasks.filter((t) => !t.done || taskIds.includes(t.id))
  return <Modal title={session ? 'Edit focus session' : 'Add focus time'} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (minutes >= 1) onSave({ minutes, date, skillIds, taskIds }) }}>
      <div className="field"><span>Focus time</span><DurationPicker value={minutes} onChange={setMinutes} chips={[15, 25, 30, 45, 50, 60, 90, 120]} /></div>
      <Field label="Date"><input type="date" required max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="field"><span>Skills (pick any)</span><ChipSelect items={skills.map((s) => ({ id: s.id, label: s.name, color: s.color }))} selected={skillIds} onToggle={toggle(setSkillIds)} empty="No skills yet — add one on the Skills page." /></div>
      <div className="field"><span>Tasks (pick any)</span><ChipSelect items={pickable.map((t) => ({ id: t.id, label: t.title.length > 34 ? t.title.slice(0, 33) + '…' : t.title }))} selected={taskIds} onToggle={toggle(setTaskIds)} empty="No open tasks." /></div>
      {skillIds.length > 1 && <p className="muted-note">Time is shared equally between the selected skills.</p>}
      <button className="btn primary modal-submit" disabled={minutes < 1}>{session ? 'Save changes' : 'Add focus time'}</button></form></Modal>
}

// ───────────── daily goal ─────────────
export function GoalForm({ goal, onSave, onClose }) {
  const [m, setM] = useState(goal)
  return <Modal title="Daily focus goal" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (m >= 10) onSave(m) }}>
    <p className="helper-text">How much focused time do you want each day? This drives the progress bars on your dashboard and in the Focus room.</p>
    <DurationPicker value={m} onChange={setM} chips={[30, 45, 60, 90, 120, 180, 240]} maxHours={12} />
    <button className="btn primary modal-submit" disabled={m < 10}>Save goal ({fmtHM(m)} / day)</button></form></Modal>
}

// ───────────── first login: ask for the name ─────────────
export function OnboardingForm({ profile, onSave }) {
  const [f, setF] = useState({ name: profile.name, college: profile.college, course: profile.course })
  return <Modal title="Welcome! What’s your name?" locked><form onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) onSave({ ...f, name: f.name.trim() }) }}>
    <p className="helper-text">We’ll show it on your dashboard so StudyPulse feels like yours. You can change it any time in Settings.</p>
    <Field label="Your name"><input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Ayesha Khan" maxLength={60} /></Field>
    <div className="form-two"><Field label="College (optional)"><input value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} /></Field><Field label="Course (optional)"><input value={f.course} onChange={(e) => setF({ ...f, course: e.target.value })} /></Field></div>
    <button className="btn primary modal-submit">Continue to my dashboard</button></form></Modal>
}

// ───────────── Study Pilote memory ─────────────
export function MemoryModal({ memory, aiName, onAdd, onDelete, onClear, onClose }) {
  const [text, setText] = useState('')
  const confirm = useConfirm()
  return <Modal title={`${aiName}’s memory`} onClose={onClose}>
    <p className="helper-text">Things {aiName} remembers in every chat. Add facts you want it to keep (like exam dates or how you like to study) or remove anything you don’t want remembered.</p>
    <form className="memory-add" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text); setText('') } }}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. I study best in the morning" maxLength={300} aria-label="New memory" /><button className="btn primary sm" disabled={!text.trim()}><Plus size={14} /> Add</button></form>
    <ul className="memory-list">{memory.map((m) => <li key={m.id}><span>{m.text}<small>{prettyDate(m.createdAt.slice(0, 10))}</small></span><button className="icon-btn" aria-label="Forget this" onClick={() => onDelete(m.id)}><Trash2 size={15} /></button></li>)}
      {!memory.length && <li className="memory-empty">Nothing saved yet. {aiName} will propose memories when you share lasting goals or preferences — you approve each one.</li>}</ul>
    {memory.length > 0 && <button className="btn ghost danger-text" onClick={async () => { if (await confirm({ title: 'Clear memory?', message: `${aiName} will forget everything saved here.`, confirmLabel: 'Clear memory', danger: true })) onClear() }}>Clear all memory</button>}
  </Modal>
}
export const AboutDeveloper = ({ onClose, onOpenPage }) => <Modal title="About the developer" onClose={onClose}><DeveloperCard>{onOpenPage && <button className="btn secondary" onClick={onOpenPage}>Open full developer page</button>}</DeveloperCard></Modal>
export { Segmented }

// ───────────── exams ─────────────
export function ExamForm({ exam, skills, onSave, onClose }) {
  const [f, setF] = useState({ title: exam?.title || '', date: exam?.date || addDays(todayKey(), 21), skillId: exam?.skillId || '', hoursNeeded: exam?.hoursNeeded || 20 })
  const [topics, setTopics] = useState((exam?.topics || []).map((t) => ({ ...t })))
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const setTopic = (i, patch) => setTopics((l) => l.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  const total = topics.reduce((t, x) => t + (Number(x.hours) || 0), 0)
  return <Modal title={exam ? 'Edit exam' : 'Add an exam'} wide onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); onSave({ ...f, skillId: f.skillId || null, hoursNeeded: Number(f.hoursNeeded) || 0, topics: topics.filter((t) => t.title.trim()).map((t) => ({ ...t, hours: Number(t.hours) || 1 })) }) }}>
      <div className="form-two"><Field label="Exam name"><input required autoFocus value={f.title} onChange={set('title')} placeholder="e.g. DBMS semester exam" maxLength={120} /></Field>
        <Field label="Exam date"><input required type="date" min={todayKey()} value={f.date} onChange={set('date')} /></Field></div>
      <div className="form-two"><Field label="Linked skill (optional)" hint="Hours you log for this skill count as progress."><select value={f.skillId} onChange={set('skillId')}><option value="">None</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        {!topics.length && <Field label="Total study hours needed" hint="Or add topics below and hours are added up for you."><input type="number" min="0" max="2000" step="0.5" value={f.hoursNeeded} onChange={set('hoursNeeded')} /></Field>}</div>
      <div className="field"><span>Topics / chapters {topics.length > 0 && <em className="field-hint">· {fmtHM(total * 60)} in total</em>}</span>
        <div className="sub-edit">{topics.map((t, i) => <div className="sub-edit-row topic-row" key={t.id || `n${i}`}>
          <input value={t.title} onChange={(e) => setTopic(i, { title: e.target.value })} placeholder="Topic name" aria-label={`Topic ${i + 1} name`} maxLength={120} />
          <input className="hrs" type="number" min="0.25" max="100" step="0.25" value={t.hours} onChange={(e) => setTopic(i, { hours: e.target.value })} aria-label={`Topic ${i + 1} hours`} /><em>h</em>
          <button type="button" className="icon-btn" aria-label="Remove topic" onClick={() => setTopics((l) => l.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>)}
          <button type="button" className="btn ghost sm" onClick={() => setTopics((l) => [...l, { title: '', hours: 2, done: false }])}><Plus size={14} /> Add topic</button></div></div>
      <button className="btn primary modal-submit">{exam ? 'Save changes' : 'Save exam'}</button>
    </form></Modal>
}
