import React from 'react'
import { Volume2 } from 'lucide-react'
import { BellOff, Pause, Pencil, Play, Plus, RotateCcw, Save, SkipForward, Sparkles, Trash2, Target } from 'lucide-react'
import { ChipSelect, Empty, PageHeading, PanelTitle, useConfirm } from '../components/ui'
import { fmtHM, todayKey } from '../lib/dates'
import { focusToday, openTasksSorted, sessionsOn } from '../lib/stats'
import { QUICK } from '../data/useTimer'
import { setPrefs, usePrefs } from '../lib/prefs'
import { SOUNDS, playSound } from '../lib/sound'

export default function FocusPage({ data, timer, actions, openModal, notify }) {
  const confirm = useConfirm(), prefs = usePrefs()
  const today = todayKey(), goal = data.profile.dailyGoal
  const saved = focusToday(data), live = timer.running || timer.leftMs !== undefined ? timer.elapsedMin : 0
  const total = saved + (timer.phase === 'focus' ? live : 0), pct = Math.min(100, Math.round((total / goal) * 100))
  const mm = String(Math.floor(timer.seconds / 60)).padStart(2, '0'), ss = String(timer.seconds % 60).padStart(2, '0')
  const R = 118, C = 2 * Math.PI * R, isBreak = timer.phase === 'break'
  const sessions = sessionsOn(data, today)
  const skillName = Object.fromEntries(data.skills.map((s) => [s.id, s.name])), taskTitle = Object.fromEntries(data.tasks.map((t) => [t.id, t.title]))
  const del = async (s) => { if (await confirm({ title: 'Delete focus session?', message: `This ${fmtHM(s.minutes)} session and the study time it added will be removed.`, confirmLabel: 'Delete', danger: true })) actions.deleteSession(s.id) }
  const num = (k, lo, hi) => <input type="number" min={lo} max={hi} disabled={timer.running} value={timer[k]} onChange={(e) => timer.setDurations({ [k]: e.target.value })} aria-label={k === 'focusMin' ? 'Focus minutes' : 'Break minutes'} />
  return <>
    <PageHeading eyebrow="PROTECT YOUR ATTENTION" title="Focus room" subtitle="Set any length you like. Finished sessions are saved to your skills, tasks and activity log." />
    <div className="focus-layout">
      <section className="panel timer-panel">
        <div className="chips center" role="group" aria-label="Timer presets">{QUICK.map(([l, f, b]) => <button key={l} className={`chip ${timer.focusMin === f && timer.breakMin === b ? 'on' : ''}`} disabled={timer.running} onClick={() => timer.setDurations({ focusMin: f, breakMin: b })}>{l} min</button>)}</div>
        <div className="timer-custom"><label>Focus <span className="num">{num('focusMin', 1, 240)}<em>min</em></span></label><label>Break <span className="num">{num('breakMin', 1, 60)}<em>min</em></span></label></div>
        <div className="timer-ring"><svg viewBox="0 0 260 260" aria-hidden="true"><circle cx="130" cy="130" r={R} className="ring-bg" /><circle cx="130" cy="130" r={R} className={`ring-fg ${isBreak ? 'brk' : ''}`} strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, Math.max(0, timer.progress)))} transform="rotate(-90 130 130)" /></svg>
          <div className="timer-inner"><div className="timer-mode">{isBreak ? 'BREAK TIME' : timer.running ? 'FOCUSING' : 'FOCUS SESSION'}</div><div className="timer-digits">{mm}:{ss}</div><div className="timer-caption">{isBreak ? 'Stretch, drink water, rest your eyes.' : "Stay present. You've got this."}</div></div></div>
        <div className="timer-controls">
          <button className="btn primary lg" onClick={timer.running ? timer.pause : timer.start}>{timer.running ? <Pause size={18} /> : <Play size={18} />} {timer.running ? 'Pause' : isBreak ? 'Start break' : timer.elapsedMin > 0 || timer.progress > 0 ? 'Resume' : 'Start focus'}</button>
          <button className="icon-btn outlined" onClick={timer.reset} aria-label="Reset timer"><RotateCcw size={18} /></button>
          {isBreak && <button className="icon-btn outlined" onClick={timer.skipBreak} aria-label="Skip break"><SkipForward size={18} /></button>}
          {!isBreak && timer.elapsedMin >= 1 && <button className="btn secondary" onClick={() => { const m = timer.finishEarly(); if (m) notify(`Saved ${fmtHM(m)} of focus time`) }}><Save size={16} /> Save {fmtHM(timer.elapsedMin)} now</button>}</div>
        <div className="timer-prefs">
          <label className="tp-item"><input type="checkbox" checked={prefs.sound.on} onChange={(e) => setPrefs({ sound: { ...prefs.sound, on: e.target.checked } })} /><Volume2 size={15} /> Sound when a session ends</label>
          {prefs.sound.on && <span className="tp-sound"><select value={prefs.sound.kind} onChange={(e) => { setPrefs({ sound: { ...prefs.sound, kind: e.target.value } }); playSound(e.target.value, prefs.sound.volume) }} aria-label="Timer sound">{SOUNDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button type="button" className="btn ghost sm" onClick={() => playSound(prefs.sound.kind, prefs.sound.volume)}>Preview</button></span>}
          <label className="tp-item"><input type="checkbox" checked={prefs.focusDnd} onChange={(e) => setPrefs({ focusDnd: e.target.checked })} /><BellOff size={15} /> Do not disturb while focusing <small>(reminders wait until the timer stops)</small></label>
        </div>
        <div className="timer-links">
          <div><span className="label">LINK TO SKILLS <em>(pick any)</em></span><ChipSelect items={data.skills.map((s) => ({ id: s.id, label: s.name, color: s.color }))} selected={timer.skillIds} onToggle={(id) => timer.toggleLink('skill', id)} empty="No skills yet — add one on the Skills page." /></div>
          <div><span className="label">LINK TO TASKS <em>(pick any)</em></span><ChipSelect items={openTasksSorted(data).slice(0, 12).map((t) => ({ id: t.id, label: t.title.length > 30 ? t.title.slice(0, 29) + '…' : t.title }))} selected={timer.taskIds} onToggle={(id) => timer.toggleLink('task', id)} empty="No open tasks." /></div>
          {timer.skillIds.length > 1 && <p className="muted-note">Time is shared equally between the selected skills.</p>}
        </div>
      </section>
      <aside className="focus-side">
        <div className="panel focus-today">
          <div className="eyebrow">TODAY’S FOCUS</div>
          <div className="big-time">{fmtHM(total)}</div>
          <p>{sessions.length} saved session{sessions.length === 1 ? '' : 's'}{live > 0 && timer.phase === 'focus' ? ` + ${fmtHM(live)} running now` : ''}</p>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          <div className="goal-row"><span><Target size={14} /> Goal {fmtHM(goal)} · {pct}%</span><button className="link-btn" onClick={() => openModal('goal')}><Pencil size={12} /> Edit goal</button></div>
        </div>
        <div className="panel">
          <PanelTitle title="Today’s sessions" subtitle="Edit the time or links, or add focus you did away from the timer" action={<button className="btn secondary sm" onClick={() => openModal('session')}><Plus size={14} /> Add</button>} />
          {sessions.map((s) => <div className="list-row" key={s.id}><div className="row-main"><b>{fmtHM(s.minutes)}</b><small>{[...s.skillIds.map((i) => skillName[i]), ...s.taskIds.map((i) => taskTitle[i])].filter(Boolean).join(' · ') || 'No skill or task linked'}</small></div>
            <button className="icon-btn" aria-label="Edit session" onClick={() => openModal('session', s)}><Pencil size={15} /></button><button className="icon-btn" aria-label="Delete session" onClick={() => del(s)}><Trash2 size={15} /></button></div>)}
          {!sessions.length && <Empty icon={Sparkles} text="No focus sessions yet today." />}
        </div>
      </aside>
    </div></>
}
