import React, { useState } from 'react'
import { Bell, BellOff, Moon, Play, Volume2 } from 'lucide-react'
import { PanelTitle } from './ui'
import { LEADS, askPermission, notificationsSupported, showNotification } from '../lib/reminders'
import { SOUNDS, playSound } from '../lib/sound'
import { setPrefs, usePrefs } from '../lib/prefs'

const Switch = ({ on, onChange, label }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><i /></button>
const Row = ({ title, hint, children }) => <div className="setting-row"><div><b>{title}</b>{hint && <small>{hint}</small>}</div><div className="setting-control">{children}</div></div>

export default function NotifySettings({ notify }) {
  const p = usePrefs(), n = p.notify
  const [perm, setPerm] = useState(() => (notificationsSupported() ? Notification.permission : 'unsupported'))
  const patchN = (x) => setPrefs({ notify: { ...n, ...x } })
  const enable = async () => { const r = await askPermission(); setPerm(r); if (r === 'granted') { patchN({ enabled: true }); notify('Notifications are on') } else notify(r === 'unsupported' ? 'This browser can’t show notifications' : 'Notifications were blocked. Allow them in your browser’s site settings.') }
  const test = () => showNotification({ title: 'StudyPulse test', body: 'Reminders will look like this.', tag: 'test' }, p, notify)
  return <>
    <section className="panel"><PanelTitle title="Do not disturb" subtitle="Silence reminders when you need quiet" />
      <Row title="Do not disturb" hint="Turns off every reminder and its sound until you switch it off. Your focus timer still works."><Switch on={p.dnd} onChange={(v) => setPrefs({ dnd: v })} label="Do not disturb" /></Row>
      <Row title="Do not disturb while focusing" hint="Reminders wait while the focus timer is running."><Switch on={p.focusDnd} onChange={(v) => setPrefs({ focusDnd: v })} label="Do not disturb while focusing" /></Row>
      <Row title="Quiet hours" hint="Reminders stay quiet in this time window every day."><Switch on={p.quiet.on} onChange={(v) => setPrefs({ quiet: { ...p.quiet, on: v } })} label="Quiet hours" /></Row>
      {p.quiet.on && <div className="setting-row"><div><b><Moon size={14} /> From / until</b></div><div className="setting-control"><input type="time" value={p.quiet.from} onChange={(e) => setPrefs({ quiet: { ...p.quiet, from: e.target.value } })} aria-label="Quiet hours start" /><span>to</span><input type="time" value={p.quiet.to} onChange={(e) => setPrefs({ quiet: { ...p.quiet, to: e.target.value } })} aria-label="Quiet hours end" /></div></div>}
    </section>
    <section className="panel"><PanelTitle title="Reminders" subtitle="Tasks, your daily study plan and exams" />
      <Row title="Browser notifications" hint={perm === 'unsupported' ? 'Not supported in this browser. You will still get in-app alerts and sound.' : perm === 'denied' ? 'Blocked. Allow notifications for this site in your browser settings.' : n.enabled && perm === 'granted' ? 'On — alerts appear on your device.' : 'Show alerts even when you are on another tab.'}>
        {n.enabled && perm === 'granted' ? <button className="btn secondary sm" onClick={() => patchN({ enabled: false })}><BellOff size={14} /> Turn off</button> : <button className="btn primary sm" disabled={perm === 'unsupported' || perm === 'denied'} onClick={enable}><Bell size={14} /> Turn on</button>}</Row>
      <Row title="Task reminders" hint="Before each task is due. You can change it per task."><Switch on={n.tasks} onChange={(v) => patchN({ tasks: v })} label="Task reminders" /></Row>
      <Row title="Default reminder time"><select value={n.leadMin} onChange={(e) => patchN({ leadMin: Number(e.target.value) })} aria-label="Default reminder time">{LEADS.filter(([v]) => v >= 0).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Row>
      <Row title="Daily study plan" hint="A morning nudge with today’s plan and tasks."><Switch on={n.daily} onChange={(v) => patchN({ daily: v })} label="Daily study plan reminder" />{n.daily && <input type="time" value={n.dailyTime} onChange={(e) => patchN({ dailyTime: e.target.value })} aria-label="Daily reminder time" />}</Row>
      <Row title="Exam countdown" hint="At 7, 3 and 1 days before an exam, and on the day."><Switch on={n.exams} onChange={(v) => patchN({ exams: v })} label="Exam reminders" /></Row>
      <Row title="Try it"><button className="btn secondary sm" onClick={test}><Play size={14} /> Send a test reminder</button></Row>
      <p className="muted-note honest">Reminders appear while StudyPulse is open in a browser tab or as an installed app (it can stay in the background). Alerts that arrive while the app is fully closed need a push server, which is not part of this version.</p>
    </section>
    <section className="panel"><PanelTitle title="Sounds" subtitle="Used by the focus timer and reminders" />
      <Row title="Sound"><Switch on={p.sound.on} onChange={(v) => setPrefs({ sound: { ...p.sound, on: v } })} label="Sound" /></Row>
      <Row title="Sound style"><div className="chips tight">{SOUNDS.map(([k, l]) => <button key={k} type="button" className={`chip ${p.sound.kind === k ? 'on' : ''}`} onClick={() => { setPrefs({ sound: { ...p.sound, kind: k } }); playSound(k, p.sound.volume) }}>{l}</button>)}</div></Row>
      <Row title="Volume"><input className="volume" type="range" min="0.1" max="1" step="0.05" value={p.sound.volume} onChange={(e) => setPrefs({ sound: { ...p.sound, volume: Number(e.target.value) } })} onPointerUp={() => playSound(p.sound.kind, p.sound.volume)} aria-label="Volume" /><Volume2 size={16} /></Row>
    </section>
  </>
}
