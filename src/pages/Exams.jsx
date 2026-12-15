import React, { useState } from 'react'
import { AlertTriangle, CalendarPlus, CheckCircle2, GraduationCap, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { Empty, PageHeading, useConfirm } from '../components/ui'
import { buildPlan, examProgress, nextExams, planToTasks } from '../lib/exams'
import { fmtHM, longDate, relDateLabel, todayKey, parseKey } from '../lib/dates'

function ExamCard({ exam, data, actions, openModal, onPage, notify }) {
  const confirm = useConfirm(), [all, setAll] = useState(false)
  const today = todayKey(), plan = buildPlan(exam, data, today), pct = examProgress(exam, data), d = plan.daysLeft
  const shown = all ? plan.days : plan.days.slice(0, 5)
  const del = async () => { if (await confirm({ title: 'Delete exam?', message: `“${exam.title}” and its study plan will be removed. Tasks already created from it stay.`, confirmLabel: 'Delete', danger: true })) actions.deleteExam(exam.id) }
  const makeTasks = async () => {
    const n = planToTasks(exam, plan); if (!n.length) return notify('Nothing to schedule yet. Add topics or study hours first.')
    if (await confirm({ title: 'Create tasks from the plan?', message: `This adds ${n.length} task${n.length === 1 ? '' : 's'} (one per planned study block, due 6 pm that day). You can edit or delete them later.`, confirmLabel: 'Create tasks' })) { n.forEach((t) => actions.addTask(t)); notify(`${n.length} tasks added`) }
  }
  return <section className={`panel exam-card ${d <= 3 && d >= 0 ? 'soon' : ''}`}>
    <div className="exam-top">
      <div className="countdown-badge"><b>{d < 0 ? '—' : d}</b><small>{d === 0 ? 'today' : d === 1 ? 'day left' : d < 0 ? 'over' : 'days left'}</small></div>
      <div className="exam-title"><h3>{exam.title}</h3><p>{longDate(exam.date)}{exam.skillId ? ` · ${data.skills.find((s) => s.id === exam.skillId)?.name || ''}` : ''}</p>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div><small className="muted-note">{pct}% prepared{plan.remaining ? ` · ${fmtHM(plan.remaining)} of study left` : ''}</small></div>
      <div className="exam-actions"><button className="icon-btn" aria-label="Edit exam" onClick={() => openModal('exam', exam)}><Pencil size={16} /></button><button className="icon-btn" aria-label="Delete exam" onClick={del}><Trash2 size={16} /></button></div>
    </div>
    {exam.topics.length > 0 && <div className="topics">{exam.topics.map((t) => <label key={t.id} className={`topic ${t.done ? 'done' : ''}`}><input type="checkbox" checked={t.done} onChange={() => actions.toggleTopic(exam.id, t.id)} /><span>{t.title}</span><small>{t.hours}h</small></label>)}</div>}
    {plan.status === 'upcoming' && <>
      {plan.noScope ? <p className="plan-note">Add topics (or the total hours needed) and StudyPulse will build your daily plan.</p>
        : plan.remaining === 0 ? <p className="plan-note ok"><CheckCircle2 size={15} /> Everything is covered. Keep revising until exam day.</p>
        : <p className="plan-note"><b>{fmtHM(plan.dailyMinutes)} per day</b> keeps you on track.{plan.overGoal && <span className="warn"><AlertTriangle size={14} /> That is more than your daily goal ({fmtHM(data.profile.dailyGoal)}). Start earlier or cut topics.</span>}</p>}
      {plan.days.length > 0 && <div className="plan-list">{shown.map((day) => <div key={day.date} className={`plan-day ${day.date === today ? 'today' : ''} ${day.kind}`}>
        <div className="plan-date"><b>{relDateLabel(day.date, today).split(',')[0]}</b><small>{parseKey(day.date).toLocaleDateString('en', { day: 'numeric', month: 'short' })}</small></div>
        <div className="plan-items">{day.items.length ? day.items.map((it, i) => <span key={i}>{it.title} <small>{fmtHM(it.minutes)}</small></span>) : <span className="muted-note">Rest day</span>}</div>
        <span className="plan-total">{day.kind === 'revise' ? 'Revision' : fmtHM(day.minutes)}</span></div>)}
        {plan.days.length > 5 && <button className="link-btn" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${plan.days.length} days`}</button>}</div>}
      <div className="exam-foot"><button className="btn primary sm" onClick={() => onPage('Focus')}><Play size={14} /> Start focus</button><button className="btn secondary sm" onClick={makeTasks}><CalendarPlus size={14} /> Create tasks from plan</button></div></>}
    {plan.status === 'today' && <p className="plan-note"><b>Exam day.</b> Eat well, stay calm, trust your preparation.</p>}
  </section>
}

export default function ExamsPage({ data, actions, openModal, onPage, notify }) {
  const today = todayKey(), upcoming = nextExams(data, today), past = data.exams.filter((e) => !upcoming.includes(e))
  return <>
    <PageHeading eyebrow="PLAN BACKWARDS FROM THE DATE" title="Exams" subtitle="Add an exam and its topics. StudyPulse works out what to study every day and rebalances the plan if you fall behind." action={<button className="btn primary" onClick={() => openModal('exam')}><Plus size={16} /> Add exam</button>} />
    {upcoming.map((e) => <ExamCard key={e.id} exam={e} data={data} actions={actions} openModal={openModal} onPage={onPage} notify={notify} />)}
    {!upcoming.length && <section className="panel"><Empty icon={GraduationCap} text="No upcoming exams. Add one to get a countdown and a daily study plan." action={<button className="btn primary sm" onClick={() => openModal('exam')}><Plus size={14} /> Add exam</button>} /></section>}
    {past.length > 0 && <section className="panel"><h3 className="past-title">Past exams</h3>{past.map((e) => <div className="list-row" key={e.id}><div className="row-icon"><GraduationCap size={16} /></div><div className="row-main"><b>{e.title}</b><small>{longDate(e.date)}</small></div><button className="icon-btn" aria-label="Delete exam" onClick={() => actions.deleteExam(e.id)}><Trash2 size={15} /></button></div>)}</section>}
  </>
}
