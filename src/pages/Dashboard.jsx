import React from 'react'
import { Activity as ActivityIcon, Bot, GraduationCap, Check, CheckCircle2, Clock3, Flame, Paperclip, Pencil, Plus, Sparkles, Target, Zap } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Empty, PageHeading, PanelTitle, Stat } from '../components/ui'
import { AI_NAME } from '../brand'
import Heatmap from '../components/Heatmap'
import { TaskRow } from './Tasks'
import { dueText, fmtHM, fmtHours, greeting, isoToKey, prettyDate, todayKey } from '../lib/dates'
import { daysUntil, nextExams, todaysPlan } from '../lib/exams'
import { focusSessionsToday, focusToday, habitStreak, openTasksSorted, skillMinutes, streaks, weekChart, weekMinutes } from '../lib/stats'

export default function Dashboard({ data, actions, onPage, onAddTask, onEditGoal, openModal }) {
  const today = todayKey(), st = streaks(data), open = openTasksSorted(data)
  const name = data.profile.name, goal = data.profile.dailyGoal, focus = focusToday(data)
  // "Today's tasks" = open tasks due today (or overdue). Later deadlines go in "Coming up".
  const dueToday = open.filter((t) => isoToKey(t.due) <= today), upcoming = open.filter((t) => isoToKey(t.due) > today)
  const habitsDone = data.habits.filter((h) => h.logs[today]).length
  const doneToday = data.tasks.filter((t) => t.done && isoToKey(t.completedAt) === today).length
  const chart = weekChart(data), recent = data.activities.slice(0, 4), skillName = Object.fromEntries(data.skills.map((s) => [s.id, s.name]))
  const dateText = new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()
  const pct = Math.min(100, Math.round((focus / goal) * 100))
  const exams = nextExams(data, today).slice(0, 3), plan = todaysPlan(data, today)
  return <>
    <PageHeading eyebrow={dateText} title={<span className="greet">{greeting()}, <span className="greet-name">{name}</span></span>} subtitle="A little progress each day adds up to big results." action={<button className="btn primary" onClick={onAddTask}><Plus size={16} /> Add task</button>} />
    <section className="hero"><div className="hero-main">
      <div className="hero-chip"><Sparkles size={13} /> TODAY’S FOCUS GOAL</div>
      <h2>{fmtHM(focus)} <span>of {fmtHM(goal)}</span></h2>
      <div className="hero-bar"><div style={{ width: `${pct}%` }} /></div>
      <p>{focus >= goal ? `Goal reached — wonderful work, ${name.split(' ')[0]}.` : `${fmtHM(goal - focus)} to go. ${focusSessionsToday(data) ? 'Keep the momentum.' : 'One focused session gets you started.'}`}</p>
      <div className="hero-actions"><button className="btn white" onClick={() => onPage('Focus')}>Start a focus session →</button><button className="btn glass" onClick={onEditGoal}><Pencil size={14} /> Edit goal</button></div></div>
      <div className="hero-art"><div className="orbit o1" /><div className="orbit o2" /><div className="art-core"><Zap size={34} /></div></div></section>

    <div className="stats-grid">
      <Stat icon={Clock3} label="Focus time today" value={fmtHM(focus)} note={`${focusSessionsToday(data)} session${focusSessionsToday(data) === 1 ? '' : 's'} · ${pct}% of goal`} tone="purple" onClick={() => onPage('Focus')} />
      <Stat icon={Flame} label="Activity streak" value={`${st.current} day${st.current === 1 ? '' : 's'}`} note={`Best ${st.best} · any study, habit or task`} tone="orange" />
      <Stat icon={CheckCircle2} label="Tasks done today" value={`${doneToday}`} note={`${dueToday.length} due today · ${open.length} open`} tone="green" onClick={() => onPage('Tasks')} />
      <Stat icon={Target} label="Habits checked today" value={`${habitsDone}/${data.habits.length}`} note={`${fmtHours(weekMinutes(data))}h studied in 7 days`} tone="blue" onClick={() => onPage('Habits')} />
    </div>

    {(exams.length > 0) && <div className="exam-strip">
      <section className="panel"><PanelTitle title="Exam countdown" subtitle="Days until your next exams" action={<button className="link-btn" onClick={() => onPage('Exams')}>Plan →</button>} />
        {exams.map((e) => { const d = daysUntil(e.date, today); return <div className="deadline-row" key={e.id}><div className="mini-count"><b>{d}</b><small>{d === 1 ? 'day' : 'days'}</small></div><div className="deadline-info"><b>{e.title}</b><small>{prettyDate(e.date)}</small></div></div> })}</section>
      <section className="panel"><PanelTitle title="Today’s study plan" subtitle={plan.planned ? `${fmtHM(Math.min(plan.done, plan.planned))} of ${fmtHM(plan.planned)} done` : 'Nothing planned today'} action={<button className="link-btn" onClick={() => onPage('Focus')}>Start focus →</button>} />
        {plan.rows.map((r) => <div className="plan-row" key={r.exam.id}><GraduationCap size={15} /><div><b>{r.exam.title}</b><small>{r.items.map((i) => i.title).join(' · ')}</small></div><span>{fmtHM(r.minutes)}</span></div>)}
        {plan.planned > 0 && <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, Math.round((plan.done / plan.planned) * 100))}%` }} /></div>}
        {!plan.rows.length && <Empty text="You’re clear today." />}</section>
    </div>}

    <div className="dash-grid">
      <section className="panel"><PanelTitle title="Today’s tasks" subtitle={dueToday.length ? 'Due today or overdue' : 'Nothing is due today'} action={<button className="link-btn" onClick={() => onPage('Tasks')}>All tasks →</button>} />
        {dueToday.slice(0, 5).map((t) => <TaskRow key={t.id} task={t} onToggle={actions.toggleTask} onEdit={() => openModal('task', t)} />)}
        {!dueToday.length && <Empty icon={CheckCircle2} text={upcoming.length ? `You’re clear for today. Next up: “${upcoming[0].title}” (${dueText(upcoming[0].due).toLowerCase()}).` : 'All caught up! Add a task when something new comes up.'} />}</section>
      <section className="panel"><PanelTitle title="Daily habits" subtitle="Tap to check in for today" action={<button className="link-btn" onClick={() => onPage('Habits')}>All habits →</button>} />
        {data.habits.slice(0, 5).map((h) => <div className="habit-compact" key={h.id}><div className="habit-symbol"><Check size={15} /></div><div className="habit-name">{h.name}<small><Flame size={11} /> {habitStreak(h)} day streak</small></div>
          <button className={`habit-check ${h.logs[today] ? 'checked' : ''}`} onClick={() => actions.toggleHabitDay(h.id, today)} aria-label={`Check in ${h.name}`}>{h.logs[today] && <Check size={14} />}</button></div>)}
        {!data.habits.length && <Empty text="Create a habit to start a streak." />}</section>
      <section className="panel"><PanelTitle title="Coming up" subtitle="Your next deadlines" action={<button className="link-btn" onClick={() => onPage('Tasks')}>Calendar →</button>} />
        {upcoming.slice(0, 5).map((t) => <div className="deadline-row" key={t.id}><i className={`dot ${t.priority}`} /><div className="deadline-info"><b>{t.title}</b><small>{t.subject} · {prettyDate(isoToKey(t.due))}</small></div><span className="countdown">{dueText(t.due)}</span></div>)}
        {!upcoming.length && <Empty text="No upcoming deadlines." />}</section>
      <section className="panel"><PanelTitle title="Study rhythm" subtitle="Hours logged, last 7 days" />
        <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} barSize={22}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} /><YAxis hide /><Tooltip cursor={{ fill: 'var(--soft)' }} formatter={(v) => [`${v} h`, 'Studied']} contentStyle={{ background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--text)' }} /><Bar dataKey="hours" fill="var(--brand)" radius={[6, 6, 2, 2]} /></BarChart></ResponsiveContainer></div></section>
      <section className="panel"><PanelTitle title="Skills at a glance" subtitle="Progress towards each skill goal" action={<button className="link-btn" onClick={() => onPage('Skills')}>Progress →</button>} />
        {data.skills.slice(0, 5).map((sk) => { const mins = skillMinutes(data)[sk.id] || 0, pc = sk.goal ? Math.min(100, Math.round(mins / 60 / sk.goal * 100)) : 0
          return <div className="bar-row" key={sk.id}><div><span><i className="dot-sq" style={{ background: sk.color }} />{sk.name}</span><b>{fmtHours(mins)}h{sk.goal ? ` / ${sk.goal}h` : ''}</b></div><div className="progress-track"><div className="progress-fill" style={{ width: `${pc}%`, background: sk.color }} /></div></div> })}
        {!data.skills.length && <Empty text="Add a skill to track your learning hours." />}</section>
      <section className="panel pilot-card"><div className="pilot-icon"><Bot size={22} /></div><h3>Ask {AI_NAME}</h3>
        <p>Attach your syllabus PDFs and get a study plan with the time you need, or just say “add task: revise chapter 3”. It asks before changing anything.</p>
        <div className="hero-actions"><button className="btn primary" onClick={() => onPage(AI_NAME)}><Sparkles size={15} /> Open {AI_NAME}</button><button className="btn secondary" onClick={() => onPage(AI_NAME)}><Paperclip size={15} /> Attach PDFs</button></div></section>
    </div>

    <Heatmap data={data} />

    <section className="panel"><PanelTitle title="Recent activity" subtitle="What you logged lately" action={<button className="link-btn" onClick={() => onPage('Activity')}>View all →</button>} />
      {recent.map((a) => <div className="list-row" key={a.id}><div className="row-icon"><ActivityIcon size={16} /></div><div className="row-main"><b>{a.title}</b><small>{a.category}{skillName[a.skillId] ? ` · ${skillName[a.skillId]}` : ''} · {prettyDate(a.date)}</small></div><span className="row-value">{fmtHM(a.minutes)}</span></div>)}
      {!recent.length && <Empty text="Log your first study session to see it here." />}</section>
  </>
}
