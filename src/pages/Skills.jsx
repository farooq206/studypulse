import React, { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, BookOpen, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty, PageHeading, PanelTitle, Segmented, Stepper, useConfirm } from '../components/ui'
import { ActivityRow, useActivityHandlers } from './shared'
import { fmtHM } from '../lib/dates'
import { periodStats, skillMinutes } from '../lib/stats'

const UNIT = { week: 'week', month: 'month', year: 'year' }
function Change({ pct, has }) {
  if (pct == null) return <span className="chg flat"><Minus size={13} /> {has ? 'New' : '—'}</span>
  const up = pct > 0.5, down = pct < -0.5, Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return <span className={`chg ${up ? 'up' : down ? 'down' : 'flat'}`}><Icon size={13} /> {up ? '+' : ''}{Math.round(pct)}%</span>
}

export default function SkillsPage({ data, actions, openModal }) {
  const confirm = useConfirm(), { edit, del } = useActivityHandlers(data, actions, openModal)
  const [period, setPeriod] = useState('week'), [off, setOff] = useState(0), [skill, setSkill] = useState(''), [filter, setFilter] = useState('')
  const sm = skillMinutes(data), skillById = Object.fromEntries(data.skills.map((s) => [s.id, s]))
  const st = useMemo(() => periodStats(data, period, off, undefined, skill), [data, period, off, skill])
  const chart = st.buckets.map((b) => { const r = { label: b.label }; for (const k of Object.keys(b)) if (!['key', 'label', 'total'].includes(k)) r[k] = +(b[k] / 60).toFixed(2); return r })
  const bars = skill ? [{ id: skill, name: skillById[skill]?.name, color: skillById[skill]?.color }] : [...data.skills.map((s) => ({ id: s.id, name: s.name, color: s.color })), { id: '_none', name: 'No skill', color: '#a8a6bd' }]
  const acts = data.activities.filter((a) => !filter || a.skillId === filter).slice(0, 8)
  const delSkill = async (s) => { if (await confirm({ title: 'Delete skill?', message: `“${s.name}” will be deleted. Time you logged for it stays in your activity log but is no longer linked to a skill.`, confirmLabel: 'Delete', danger: true })) actions.deleteSkill(s.id) }
  const unit = UNIT[period]

  return <>
    <PageHeading eyebrow="INVEST IN YOURSELF" title="Skills & learning" subtitle="Hours add up automatically from the time you log and the focus sessions you link to a skill."
      action={<><button className="btn secondary" onClick={() => openModal('activity')}><Plus size={16} /> Log time</button><button className="btn primary" onClick={() => openModal('skill')}><Plus size={16} /> Add skill</button></>} />

    <div className="skills-grid">{data.skills.map((s) => { const h = (sm[s.id] || 0) / 60, pct = s.goal ? Math.min(100, (h / s.goal) * 100) : 0
      return <div className="panel skill-card" key={s.id}>
        <div className="skill-top"><div className="skill-badge" style={{ background: s.color + '22', color: s.color }}><BookOpen size={19} /></div>
          <div className="skill-btns"><button className="icon-btn" aria-label={`Edit ${s.name}`} onClick={() => openModal('skill', s)}><Pencil size={15} /></button><button className="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => delSkill(s)}><Trash2 size={15} /></button></div></div>
        <h3>{s.name}</h3><div className="skill-hours">{h.toFixed(1)}<small> hrs{s.goal ? ` of ${s.goal}` : ''}</small></div>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%`, background: s.color }} /></div>
        <div className="skill-foot"><span>{s.goal ? `${Math.round((h / s.goal) * 100)}% of goal` : 'No goal set'}</span><button className="link-btn" onClick={() => openModal('activity', null, { skillId: s.id })}>+ Log time</button></div></div> })}
      {!data.skills.length && <div className="panel"><Empty text="Add a skill (like React or Python), then log time against it to track your progress." /></div>}</div>

    <section className="panel">
      <PanelTitle title="Progress over time" subtitle={`How much you studied — ${st.range.label} — compared with the previous ${unit} (${st.prevLabel})`}
        action={<><select className="select-sm" value={skill} onChange={(e) => setSkill(e.target.value)} aria-label="Skill filter"><option value="">All skills</option>{data.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <Segmented size="sm" value={period} onChange={(v) => { setPeriod(v); setOff(0) }} options={[['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']]} />
          <Stepper label={st.range.label} onPrev={() => setOff(off - 1)} onNext={() => setOff(off + 1)} nextDisabled={off >= 0} onToday={off !== 0 ? () => setOff(0) : null} /></>} />
      <div className="kpis">
        <div className="kpi"><span>Total time</span><b>{fmtHM(st.total)}</b><Change pct={st.change} has={st.total > 0} /><small>vs {fmtHM(st.prevTotal)} last {unit}</small></div>
        <div className="kpi"><span>Active days</span><b>{st.activeDays}</b><small>{period === 'year' ? 'in the year' : `this ${unit}`}</small></div>
        <div className="kpi"><span>Average per active day</span><b>{fmtHM(Math.round(st.avgPerActiveDay))}</b><small>on days you studied</small></div>
        <div className="kpi"><span>Best {period === 'year' ? 'month' : 'day'}</span><b>{st.best ? fmtHM(st.best.total) : '—'}</b><small>{st.best ? st.best.label : 'No data yet'}</small></div>
      </div>
      <div className="chart-wrap tall"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} barCategoryGap={period === 'month' ? 2 : '22%'}>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" /><XAxis dataKey="label" axisLine={false} tickLine={false} interval={period === 'month' ? 2 : 0} tick={{ fill: 'var(--muted)', fontSize: 12 }} /><YAxis axisLine={false} tickLine={false} width={34} tick={{ fill: 'var(--muted)', fontSize: 12 }} unit="h" />
        <Tooltip cursor={{ fill: 'var(--soft)' }} formatter={(v, n) => [`${v} h`, n]} contentStyle={{ background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--text)' }} />
        {bars.map((b) => <Bar key={b.id} dataKey={b.id} name={b.name} stackId="a" fill={b.color} radius={[3, 3, 0, 0]} />)}</BarChart></ResponsiveContainer></div>
      {data.skills.length > 0 && <div className="table-wrap"><table className="tbl"><thead><tr><th>Skill</th><th>This {unit}</th><th>Last {unit}</th><th>Change</th><th>All-time</th></tr></thead>
        <tbody>{st.perSkill.map((s) => <tr key={s.id}><td><i className="dot-sq" style={{ background: s.color }} />{s.name}</td><td>{fmtHM(s.cur)}</td><td>{fmtHM(s.prev)}</td><td><Change pct={s.change} has={s.cur > 0} /></td><td>{((sm[s.id] || 0) / 60).toFixed(1)} h</td></tr>)}</tbody></table></div>}
    </section>

    <section className="panel">
      <PanelTitle title="Recent learning activity" subtitle="Every entry here adds to a skill’s hours — edit or delete an entry to correct them" action={<select className="select-sm" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by skill"><option value="">All skills</option>{data.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>} />
      {acts.map((a) => <ActivityRow key={a.id} a={a} skillName={skillById[a.skillId]?.name} color={skillById[a.skillId]?.color} onEdit={edit} onDelete={del} />)}
      {!acts.length && <Empty text="Nothing logged yet. Use “Log time” to add your first entry." />}
    </section>
  </>
}
