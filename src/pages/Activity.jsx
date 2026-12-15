import React, { useMemo, useState } from 'react'
import { Activity as ActivityIcon, Clock3, Layers, Plus, Search, Trophy } from 'lucide-react'
import { Empty, PageHeading, PanelTitle, Stat } from '../components/ui'
import { ActivityRow, useActivityHandlers } from './shared'
import { addDays, fmtHM, relDateLabel, todayKey } from '../lib/dates'

const PERIODS = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['365', 'Last 12 months'], ['all', 'All time']]
const CAT_COLORS = ['#7868ef', '#35a58b', '#e6a23c', '#4a9be8', '#e06c75', '#c678dd']

export default function ActivityPage({ data, actions, openModal }) {
  const { edit, del } = useActivityHandlers(data, actions, openModal)
  const today = todayKey()
  const [q, setQ] = useState(''), [period, setPeriod] = useState('30'), [cat, setCat] = useState(''), [skill, setSkill] = useState(''), [limit, setLimit] = useState(40)
  const skillById = Object.fromEntries(data.skills.map((s) => [s.id, s]))
  const from = period === 'today' ? today : period === 'all' ? '0000-00-00' : addDays(today, -(Number(period) - 1))
  const cats = useMemo(() => [...new Set(data.activities.map((a) => a.category))].sort(), [data.activities])
  const list = data.activities.filter((a) => a.date >= from && (!cat || a.category === cat) && (!skill || (skill === '_none' ? !a.skillId : a.skillId === skill)) && (!q || (a.title + ' ' + a.category).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const total = list.reduce((t, a) => t + a.minutes, 0), days = new Set(list.map((a) => a.date)).size
  const bySkill = {}; for (const a of list) if (a.skillId) bySkill[a.skillId] = (bySkill[a.skillId] || 0) + a.minutes
  const top = Object.entries(bySkill).sort((a, b) => b[1] - a[1])[0]
  const byCat = {}; for (const a of list) byCat[a.category] = (byCat[a.category] || 0) + a.minutes
  const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1])
  const shown = list.slice(0, limit), groups = {}; for (const a of shown) (groups[a.date] ||= []).push(a)

  return <>
    <PageHeading eyebrow="YOUR WORK, RECORDED" title="Activity log" subtitle="Every study entry in one place. Filter it, correct it, and see where your time goes."
      action={<button className="btn primary" onClick={() => openModal('activity')}><Plus size={16} /> Log activity</button>} />
    <div className="stats-grid">
      <Stat icon={Clock3} label="Time logged" value={fmtHM(total)} note={PERIODS.find(([k]) => k === period)[1]} tone="purple" />
      <Stat icon={Layers} label="Entries" value={list.length} note={`${days} active day${days === 1 ? '' : 's'}`} tone="blue" />
      <Stat icon={ActivityIcon} label="Average per active day" value={fmtHM(days ? Math.round(total / days) : 0)} note="On days you studied" tone="green" />
      <Stat icon={Trophy} label="Top skill" value={top ? skillById[top[0]]?.name : '—'} note={top ? fmtHM(top[1]) : 'Link time to a skill'} tone="orange" />
    </div>
    <div className="activity-layout">
      <section className="panel">
        <div className="filters">
          <div className="searchbox wide"><Search size={16} /><input value={q} onChange={(e) => { setQ(e.target.value); setLimit(40) }} placeholder="Search activities…" aria-label="Search activities" /></div>
          <select value={period} onChange={(e) => { setPeriod(e.target.value); setLimit(40) }} aria-label="Period">{PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={skill} onChange={(e) => setSkill(e.target.value)} aria-label="Skill"><option value="">All skills</option>{data.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="_none">No skill</option></select>
        </div>
        {Object.keys(groups).map((k) => { const day = list.filter((a) => a.date === k).reduce((t, a) => t + a.minutes, 0)
          return <div className="date-group" key={k}><div className="date-head"><b>{relDateLabel(k, today)}</b><em>{fmtHM(day)}</em></div>
            {groups[k].map((a) => <ActivityRow key={a.id} a={a} showDate={false} skillName={skillById[a.skillId]?.name} color={skillById[a.skillId]?.color} onEdit={edit} onDelete={del} />)}</div> })}
        {!list.length && <Empty text={data.activities.length ? 'No activity matches these filters.' : 'Log your first study session to start building your activity history.'} />}
        {list.length > limit && <button className="btn secondary show-more" onClick={() => setLimit(limit + 40)}>Show more ({list.length - limit} left)</button>}
      </section>
      <aside className="panel"><PanelTitle title="Where your time went" subtitle="By category, for the filters above" />
        {catRows.map(([c, m], i) => <div className="bar-row" key={c}><div><span>{c}</span><b>{fmtHM(m)}</b></div><div className="progress-track"><div className="progress-fill" style={{ width: `${(m / catRows[0][1]) * 100}%`, background: CAT_COLORS[i % CAT_COLORS.length] }} /></div></div>)}
        {!catRows.length && <Empty text="No data for this view." />}</aside>
    </div></>
}
