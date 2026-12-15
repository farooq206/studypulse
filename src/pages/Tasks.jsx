import React, { useMemo, useState } from 'react'
import { Calendar, Check, ListTodo, Pencil, Plus, Trash2 } from 'lucide-react'
import { Empty, PageHeading, PanelTitle, Segmented, Stepper, useConfirm } from '../components/ui'
import { dateKey, fmtHM, isoToKey, longDate, monthLabel, relDateLabel, todayKey, dayName, addDays } from '../lib/dates'
import { taskFocusMinutes } from '../lib/stats'

const timeOf = (iso) => new Date(iso).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })

export function TaskRow({ task, onToggle, onEdit, onDelete, focusMins }) {
  const overdue = !task.done && new Date(task.due) < new Date()
  return <div className="task-row">
    <button className={`task-check ${task.done ? 'done' : ''}`} onClick={() => onToggle(task.id)} aria-label={task.done ? 'Mark as not done' : 'Mark as done'}>{task.done && <Check size={13} />}</button>
    <div className="task-info"><b className={task.done ? 'strike' : ''}>{task.title}</b>
      <small>{task.subject} · <span className={overdue ? 'overdue' : ''}>{overdue ? 'Overdue · ' : ''}{timeOf(task.due)}</span>{focusMins ? ` · ${fmtHM(Math.round(focusMins))} focused` : ''}</small></div>
    <span className={`pill ${task.priority}`}>{task.priority}</span>
    {onEdit && <button className="icon-btn" aria-label={`Edit ${task.title}`} onClick={() => onEdit(task)}><Pencil size={15} /></button>}
    {onDelete && <button className="icon-btn" aria-label={`Delete ${task.title}`} onClick={() => onDelete(task)}><Trash2 size={15} /></button>}
  </div>
}

function TaskCard({ task, actions, onEdit, onDelete, focusMins }) {
  const [draft, setDraft] = useState('')
  const done = task.subtasks.filter((s) => s.done).length
  return <div className="task-card">
    <TaskRow task={task} onToggle={actions.toggleTask} onEdit={onEdit} onDelete={onDelete} focusMins={focusMins} />
    <div className="subtasks">
      {task.subtasks.length > 0 && <><div className="subtask-head">Subtasks <span>{done}/{task.subtasks.length}</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${(done / task.subtasks.length) * 100}%` }} /></div>
        {task.subtasks.map((s) => <label className="subtask" key={s.id}><input type="checkbox" checked={s.done} onChange={() => actions.toggleSubtask(task.id, s.id)} /><span className={s.done ? 'strike' : ''}>{s.title}</span></label>)}</>}
      <form className="subtask-add" onSubmit={(e) => { e.preventDefault(); actions.addSubtask(task.id, draft); setDraft('') }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a subtask…" aria-label={`Add a subtask to ${task.title}`} maxLength={140} /><button className="btn primary sm" aria-label="Add subtask" disabled={!draft.trim()}><Plus size={14} /></button></form>
    </div></div>
}

export default function TasksPage({ data, query, actions, openModal }) {
  const confirm = useConfirm()
  const now = new Date()
  const [view, setView] = useState('list'), [status, setStatus] = useState('open'), [scope, setScope] = useState('month')
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [sel, setSel] = useState(todayKey())
  const today = todayKey(), tf = taskFocusMinutes(data), q = query.toLowerCase()
  const pad = (n) => String(n).padStart(2, '0'), prefix = `${ym.y}-${pad(ym.m + 1)}`
  const shift = (d) => { const x = new Date(ym.y, ym.m + d, 1); setYm({ y: x.getFullYear(), m: x.getMonth() }) }
  const goToday = () => { setYm({ y: now.getFullYear(), m: now.getMonth() }); setSel(today) }
  const onDelete = async (t) => { if (await confirm({ title: 'Delete task?', message: `“${t.title}” and its subtasks will be deleted.`, confirmLabel: 'Delete', danger: true })) actions.deleteTask(t.id) }
  const onEdit = (t) => openModal('task', t)

  const counts = useMemo(() => ({ open: data.tasks.filter((t) => !t.done).length, done: data.tasks.filter((t) => t.done).length }), [data.tasks])
  const filtered = data.tasks.filter((t) => (status === 'all' || (status === 'open') === !t.done) && (t.title + ' ' + t.subject).toLowerCase().includes(q))
  const inMonth = filtered.filter((t) => isoToKey(t.due).startsWith(prefix))

  // list view grouped by date
  const listTasks = scope === 'month' ? inMonth : filtered
  const groups = {}; for (const t of listTasks) (groups[isoToKey(t.due)] ||= []).push(t)
  const groupKeys = Object.keys(groups).sort()
  groupKeys.forEach((k) => groups[k].sort((a, b) => new Date(a.due) - new Date(b.due)))

  // calendar
  const first = new Date(ym.y, ym.m, 1), lead = (first.getDay() + 6) % 7, nDays = new Date(ym.y, ym.m + 1, 0).getDate()
  const byDay = {}; for (const t of inMonth) (byDay[isoToKey(t.due)] ||= []).push(t)
  const selKey = sel.startsWith(prefix) ? sel : `${prefix}-01`
  const selTasks = (byDay[selKey] || []).sort((a, b) => new Date(a.due) - new Date(b.due))

  return <>
    <PageHeading eyebrow="STAY ON TOP OF IT" title="Your tasks" subtitle="Switch between a dated list and a calendar to see what is due, day by day and month by month."
      action={<button className="btn primary" onClick={() => openModal('task', null, { date: view === 'calendar' ? selKey : today })}><Plus size={16} /> New task</button>} />
    <div className="toolbar">
      <Segmented value={view} onChange={setView} options={[['list', 'List'], ['calendar', 'Calendar']]} />
      <Segmented value={status} onChange={setStatus} options={[['open', `Open · ${counts.open}`], ['done', `Done · ${counts.done}`], ['all', 'All']]} />
      <div className="toolbar-grow" />
      {view === 'list' && <Segmented value={scope} onChange={setScope} options={[['month', 'By month'], ['all', 'All dates']]} />}
      {(view === 'calendar' || scope === 'month') && <Stepper label={monthLabel(ym.y, ym.m)} onPrev={() => shift(-1)} onNext={() => shift(1)} onToday={goToday} />}
    </div>

    {view === 'list' && <div className="panel">
      <PanelTitle title={scope === 'month' ? monthLabel(ym.y, ym.m) : 'All dates'} subtitle={`${listTasks.length} task${listTasks.length === 1 ? '' : 's'}${query ? ` matching “${query}”` : ''}`} />
      {groupKeys.map((k) => <div className="date-group" key={k}>
        <div className={`date-head ${k < today && status !== 'done' ? 'late' : ''}`}><b>{relDateLabel(k, today)}</b><span>{k === today || Math.abs((new Date(k) - new Date(today)) / 864e5) < 2 ? longDate(k) : ''}</span><em>{groups[k].length}</em></div>
        {groups[k].map((t) => <TaskCard key={t.id} task={t} actions={actions} onEdit={onEdit} onDelete={onDelete} focusMins={tf[t.id]} />)}</div>)}
      {!groupKeys.length && <Empty icon={ListTodo} text={data.tasks.length ? (scope === 'month' ? `No ${status === 'all' ? '' : status + ' '}tasks in ${monthLabel(ym.y, ym.m)}. Try another month or “All dates”.` : 'Nothing matches. Try another tab or search.') : 'No tasks yet. Create your first one.'} />}
    </div>}

    {view === 'calendar' && <div className="cal-layout">
      <div className="panel cal">
        <div className="cal-head">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}</div>
        <div className="cal-grid">{Array.from({ length: lead }, (_, i) => <i key={`b${i}`} className="cal-blank" />)}
          {Array.from({ length: nDays }, (_, i) => { const k = `${prefix}-${pad(i + 1)}`, list = byDay[k] || []
            return <button key={k} className={`cal-day ${k === today ? 'today' : ''} ${k === selKey ? 'sel' : ''}`} onClick={() => setSel(k)} aria-label={`${longDate(k)}, ${list.length} tasks`}>
              <b>{i + 1}</b>
              {list.slice(0, 2).map((t) => <span key={t.id} className={`cal-chip ${t.priority} ${t.done ? 'done' : ''}`}>{t.title}</span>)}
              {list.length > 2 && <span className="cal-more">+{list.length - 2} more</span>}</button> })}</div>
      </div>
      <div className="panel">
        <PanelTitle title={relDateLabel(selKey, today)} subtitle={longDate(selKey)} action={<button className="btn secondary sm" onClick={() => openModal('task', null, { date: selKey })}><Plus size={14} /> Add</button>} />
        {selTasks.map((t) => <TaskCard key={t.id} task={t} actions={actions} onEdit={onEdit} onDelete={onDelete} focusMins={tf[t.id]} />)}
        {!selTasks.length && <Empty icon={Calendar} text="No tasks on this day." />}
      </div>
    </div>}
  </>
}
export { dateKey, dayName, addDays }
