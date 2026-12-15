import React, { useState } from 'react'
import { Check, Flame, Pencil, Plus, Target, Trash2, Trophy } from 'lucide-react'
import { Empty, PageHeading, Stat, Stepper, useConfirm } from '../components/ui'
import { addDays, mondayOf, prettyDate, todayKey, weekDays } from '../lib/dates'
import { habitAtRisk, habitBestStreak, habitRate, habitStreak } from '../lib/stats'

const LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
export default function HabitsPage({ data, actions, openModal }) {
  const confirm = useConfirm()
  const today = todayKey(), [off, setOff] = useState(0)
  const start = addDays(mondayOf(today), off * 7), days = weekDays(start)
  const label = off === 0 ? 'This week' : `${prettyDate(days[0])} – ${prettyDate(days[6])}`
  const doneToday = data.habits.filter((h) => h.logs[today]).length
  const best = data.habits.reduce((m, h) => Math.max(m, habitStreak(h)), 0)
  const del = async (h) => { if (await confirm({ title: 'Delete habit?', message: `“${h.name}” and its whole check-in history (and streak) will be deleted.`, confirmLabel: 'Delete', danger: true })) actions.deleteHabit(h.id) }
  return <>
    <PageHeading eyebrow="BUILD YOUR ROUTINE" title="Daily habits" subtitle="Small actions, repeated often, become who you are. Tap a day to check in; you can also fix past days."
      action={<button className="btn primary" onClick={() => openModal('habit')}><Plus size={16} /> Add habit</button>} />
    <div className="stats-grid three">
      <Stat icon={Target} label="Checked today" value={`${doneToday}/${data.habits.length}`} note={data.habits.length && doneToday === data.habits.length ? 'All done — great!' : 'Keep going'} tone="blue" />
      <Stat icon={Flame} label="Longest running streak" value={`${best} day${best === 1 ? '' : 's'}`} note="Across your current habits" tone="orange" />
      <Stat icon={Trophy} label="Best ever" value={`${data.habits.reduce((m, h) => Math.max(m, habitBestStreak(h)), 0)} days`} note="Your record on any habit" tone="purple" />
    </div>
    <div className="toolbar"><Stepper label={label} onPrev={() => setOff(off - 1)} onNext={() => setOff(off + 1)} nextDisabled={off >= 0} onToday={off !== 0 ? () => setOff(0) : null} /></div>
    <div className="habit-list">{data.habits.map((h) => { const streak = habitStreak(h), risk = habitAtRisk(h, today)
      return <div className="panel habit-card" key={h.id}>
        <div className="habit-card-top"><div className="habit-symbol large"><Check size={17} /></div>
          <div className="habit-card-title"><b>{h.name}</b><small className={risk ? 'risk' : ''}><Flame size={12} /> {streak} day streak{risk ? ' · check in today to keep it' : ''}</small></div>
          <button className="icon-btn" aria-label={`Edit ${h.name}`} onClick={() => openModal('habit', h)}><Pencil size={16} /></button>
          <button className="icon-btn" aria-label={`Delete ${h.name}`} onClick={() => del(h)}><Trash2 size={16} /></button></div>
        <div className="week-row">{days.map((k, i) => <div className="week-day" key={k}><small className={k === today ? 'today' : ''}>{LABELS[i]}<br />{Number(k.slice(8))}</small>
          <button disabled={k > today} className={`week-check ${h.logs[k] ? 'checked' : ''}`} onClick={() => actions.toggleHabitDay(h.id, k)} aria-label={`${h.name}, ${prettyDate(k)}: ${h.logs[k] ? 'done' : 'not done'}`}>{h.logs[k] && <Check size={14} />}</button></div>)}</div>
        <div className="habit-stats"><div><b>{streak}</b><span>Current streak</span></div><div><b>{habitBestStreak(h)}</b><span>Best streak</span></div><div><b>{habitRate(h)}%</b><span>Last 30 days</span></div></div>
      </div> })}
      {!data.habits.length && <div className="panel"><Empty text="Create your first habit, like reading 10 pages or practicing code for 30 minutes." /></div>}</div>
    <p className="footnote">How streaks work: a streak counts the days in a row you checked in, up to today. If today isn’t checked yet your streak stays alive until midnight (shown as “check in today”); it resets only after a full day is missed.</p>
  </>
}
