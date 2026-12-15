import React, { useMemo, useState } from 'react'
import { PanelTitle, Segmented, Stepper } from './ui'
import { addDays, dateKey, daysInMonth, fmtHM, longDate, monthLabel, monthShort, parseKey, todayKey } from '../lib/dates'
import { dayScores, levelOf } from '../lib/stats'

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dow = (d) => (d.getDay() + 6) % 7 // Monday = 0

// Consistency map with a Month (calendar) view and a Year (GitHub-style) view, with day and month labels.
export default function Heatmap({ data }) {
  const today = todayKey(), now = parseKey(today)
  const [mode, setMode] = useState('year')
  const [off, setOff] = useState(0)
  const [sel, setSel] = useState(null)
  const scores = useMemo(() => dayScores(data), [data])
  const info = (k) => scores[k] || { minutes: 0, habits: 0, tasks: 0 }
  const tip = (k) => { const s = info(k); return `${longDate(k)}: ${s.minutes ? fmtHM(s.minutes) + ' studied' : 'no study time'} · ${s.habits} habit${s.habits === 1 ? '' : 's'} · ${s.tasks} task${s.tasks === 1 ? '' : 's'} done` }

  const year = now.getFullYear() + (mode === 'year' ? off : 0)
  const mDate = new Date(now.getFullYear(), now.getMonth() + (mode === 'month' ? off : 0), 1)
  const range = mode === 'year' ? [`${year}-01-01`, `${year}-12-31`] : [dateKey(mDate), dateKey(new Date(mDate.getFullYear(), mDate.getMonth() + 1, 0))]
  const keys = []; for (let k = range[0]; k <= range[1]; k = addDays(k, 1)) keys.push(k)
  const past = keys.filter((k) => k <= today)
  const active = past.filter((k) => levelOf(scores[k]) > 0)
  const totals = past.reduce((t, k) => { const s = info(k); return { m: t.m + s.minutes, h: t.h + s.habits, t: t.t + s.tasks } }, { m: 0, h: 0, t: 0 })
  let best = 0, run = 0; for (const k of past) { run = levelOf(scores[k]) > 0 ? run + 1 : 0; best = Math.max(best, run) }

  // Year grid: columns = weeks (Mon-Sun), rows = weekdays
  let yearGrid = null
  if (mode === 'year') {
    const first = parseKey(range[0]), pad = dow(first), cells = [...Array(pad).fill(null), ...keys]
    while (cells.length % 7) cells.push(null)
    const weeks = cells.length / 7, monthCol = []
    for (let m = 0; m < 12; m++) monthCol.push([m, Math.floor((pad + (parseKey(`${year}-${String(m + 1).padStart(2, '0')}-01`) - first) / 86400000) / 7)])
    yearGrid = { cells, weeks, monthCol }
  }
  const lead = dow(mDate)

  return <section className="panel heatmap-panel" aria-label="Consistency map">
    <PanelTitle title="Consistency map" subtitle="Study time, habit check-ins and finished tasks — every active day counts"
      action={<><Segmented size="sm" value={mode} onChange={(v) => { setMode(v); setOff(0); setSel(null) }} options={[['month', 'Month'], ['year', 'Year']]} />
        <Stepper label={mode === 'year' ? String(year) : monthLabel(mDate.getFullYear(), mDate.getMonth())} onPrev={() => { setOff(off - 1); setSel(null) }} onNext={() => { setOff(off + 1); setSel(null) }} nextDisabled={off >= 0} onToday={off !== 0 ? () => { setOff(0); setSel(null) } : null} /></>} />

    <div className="hm-summary">
      <div><b>{active.length}</b><span>active days</span></div><div><b>{fmtHM(totals.m)}</b><span>studied</span></div>
      <div><b>{totals.h}</b><span>habit check-ins</span></div><div><b>{totals.t}</b><span>tasks done</span></div><div><b>{best}</b><span>longest streak</span></div>
    </div>

    {mode === 'year' && <div className="hm-scroll"><div className="hm-year" style={{ '--weeks': yearGrid.weeks }}>
      <div className="hm-months">{yearGrid.monthCol.map(([m, c]) => <span key={m} style={{ gridColumn: `${c + 1} / span 4` }}>{monthShort(m)}</span>)}</div>
      <div className="hm-body">
        <div className="hm-dow">{DOW.map((d, i) => <span key={d} style={{ visibility: i % 2 === 0 ? 'visible' : 'hidden' }}>{d}</span>)}</div>
        <div className="hm-cells">{yearGrid.cells.map((k, i) => k === null ? <i key={`p${i}`} className="hm-cell blank" /> :
          <button key={k} className={`hm-cell lvl-${k > today ? 0 : levelOf(scores[k])} ${k > today ? 'future' : ''} ${k === today ? 'today' : ''} ${sel === k ? 'sel' : ''}`} title={tip(k)} aria-label={tip(k)} disabled={k > today} onClick={() => setSel(k === sel ? null : k)} />)}</div>
      </div></div></div>}

    {mode === 'month' && <div className="hm-month">
      <div className="hm-mhead">{DOW.map((d) => <span key={d}>{d}</span>)}</div>
      <div className="hm-mgrid">{Array.from({ length: lead }, (_, i) => <i key={`b${i}`} />)}{keys.map((k) => { const lv = k > today ? 0 : levelOf(scores[k]), s = info(k)
        return <button key={k} disabled={k > today} className={`hm-day lvl-${lv} ${k === today ? 'today' : ''} ${sel === k ? 'sel' : ''}`} title={tip(k)} aria-label={tip(k)} onClick={() => setSel(k === sel ? null : k)}>
          <b>{Number(k.slice(8))}</b>{k <= today && s.minutes > 0 && <small>{fmtHM(s.minutes)}</small>}</button> })}</div></div>}

    <div className="hm-foot">
      <span className="hm-detail">{sel ? tip(sel) : 'Select a day to see what you did.'}</span>
      <span className="hm-legend">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`hm-cell lvl-${l}`} />)} More</span>
    </div>
  </section>
}
export { daysInMonth }
