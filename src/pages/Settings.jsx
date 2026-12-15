import React, { useRef, useState } from 'react'
import { Bell, Brain, Check, Database, Download, LogOut, Smartphone, Monitor, Moon, Palette, Sun, Trash2, Upload, User, Bot, Code2, Heart } from 'lucide-react'
import { DurationPicker, Field, FullLogo, PanelTitle, devLinks, initials, useConfirm } from '../components/ui'
import { AI_NAME, APP_NAME, APP_TAGLINE, APP_VERSION } from '../brand'
import { DEVELOPER } from '../developer'
import { fmtHM } from '../lib/dates'
import NotifySettings from '../components/NotifySettings'
import { LANGS, speechSupported } from '../lib/speech'
import { setPrefs, usePrefs } from '../lib/prefs'
import { useInstall } from '../lib/install'
import { countsOf, describeCounts, downloadBackup, parseBackup } from '../lib/backup'

const TABS = [['profile', 'Profile', User], ['preferences', 'Preferences', Palette], ['ai', AI_NAME, Bot], ['notifications', 'Notifications', Bell], ['account', 'Account & data', Database], ['developer', 'Developer', Code2]]

function Backup({ data, email, actions, notify }) {
  const confirm = useConfirm(), pick = useRef(null)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const counts = countsOf(data)
  const restore = async (file) => {
    setErr('')
    if (!file) return
    if (file.size > 40 * 1024 * 1024) return setErr('That file is too large to be a StudyPulse backup.')
    try {
      const b = parseBackup(await file.text())
      const ok = await confirm({ title: 'Restore this backup?', confirmLabel: 'Replace my data', danger: true,
        message: `The backup contains ${describeCounts(b.counts)}${b.exportedAt ? ` (saved ${new Date(b.exportedAt).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })})` : ''}. Your current data will be replaced by it. Tip: download a backup of your current data first.` })
      if (!ok) return
      setBusy(true); await actions.restoreBackup(b.data); notify('Backup restored'); 
    } catch (e) { setErr(e.message || 'Could not read that backup.') }
    setBusy(false)
  }
  return <section className="panel"><PanelTitle title="Backup & restore" subtitle="Keep a copy of everything you've saved" />
    <div className="setting-row"><div><b>Download a backup</b><small>{describeCounts(counts)}. Saved as a file you keep — your password is never included.</small></div>
      <button className="btn secondary sm" onClick={() => notify(`Backup saved as ${downloadBackup(data, email)}`)}><Download size={14} /> Download backup</button></div>
    <div className="setting-row"><div><b>Restore from a backup</b><small>Pick a StudyPulse backup file. It replaces your current data.</small></div>
      <button className="btn secondary sm" disabled={busy} onClick={() => pick.current?.click()}><Upload size={14} /> {busy ? 'Restoring…' : 'Restore backup'}</button>
      <input ref={pick} type="file" accept="application/json,.json" hidden onChange={(e) => { restore(e.target.files[0]); e.target.value = '' }} /></div>
    {err && <p className="coach-error" role="alert">{err}</p>}
  </section>
}

function DangerZone({ data, email, actions, notify }) {
  const confirm = useConfirm()
  const [typed, setTyped] = useState(''), [backup, setBackup] = useState(true), [busy, setBusy] = useState(false)
  const wipe = async () => {
    if (!(await confirm({ title: 'Delete all your data?', message: backup ? 'A backup file will be downloaded first, then everything will be deleted. This cannot be undone.' : 'You chose not to download a backup. Everything will be deleted and this cannot be undone.', confirmLabel: 'Delete everything', danger: true }))) return
    setBusy(true)
    const saved = backup ? downloadBackup(data, email) : null
    await actions.resetAll(); setTyped(''); setBusy(false)
    notify(saved ? `All data deleted. Your backup was saved as ${saved}` : 'All data deleted')
  }
  return <section className="panel danger-zone"><PanelTitle title="Danger zone" subtitle="This cannot be undone" />
    <p className="helper-text">Delete all your tasks, habits, skills, activities, focus sessions, exams, flashcard decks, chats and memory. Your profile and account stay.</p>
    <label className="check-row"><input type="checkbox" checked={backup} onChange={(e) => setBackup(e.target.checked)} /><span><b>Download a backup first</b><small>Recommended — you can restore it later from “Backup &amp; restore”.</small></span></label>
    <Field label="Type DELETE to confirm"><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" autoComplete="off" /></Field>
    <button className="btn danger" disabled={typed !== 'DELETE' || busy} onClick={wipe}><Trash2 size={15} /> {busy ? 'Working…' : 'Delete all my data'}</button></section>
}

function Developer({ onOpenAI }) {
  const links = devLinks()
  return <>
    <section className="dev-hero">
      <FullLogo kind="dev" width={210} />
      <div className="dev-hero-text">
        <div className="eyebrow">{DEVELOPER.role.toUpperCase()}</div>
        <h2>{DEVELOPER.name}</h2>
        <p className="dev-tagline">{DEVELOPER.tagline}</p>
        <p>{DEVELOPER.about}</p>
        {links.length > 0 && <div className="dev-links start">{links.map(([href, Icon, label]) => <a key={label} href={href} target="_blank" rel="noreferrer"><Icon size={15} /> {label}</a>)}</div>}
      </div>
    </section>
    <section className="panel"><PanelTitle title="About this app" subtitle={`${APP_NAME} · v${APP_VERSION} · ${APP_TAGLINE}`} />
      <div className="about-grid">
        <div><b>Your data, your account</b><p>Everything is saved to your email account with row-level security, so only you can read it — and it is still there after you sign out.</p></div>
        <div><b>{AI_NAME}</b><p>An AI mentor that reads your PDFs, remembers your chats and manages your tasks — only after you approve each change.</p></div>
        <div><b>Works everywhere</b><p>Installable as an app on phone and desktop, with light and dark themes.</p></div>
      </div>
      <div className="eyebrow stack-label">BUILT WITH</div>
      <div className="chips tight">{DEVELOPER.stack.map((s) => <span className="tech" key={s}>{s}</span>)}</div></section>
    <p className="made-with"><Heart size={14} /> Made with care by {DEVELOPER.name}. Found a bug or have an idea? Tell the developer — or ask {AI_NAME} to remember it for you.</p>
  </>
}

const ACCENTS = [['aurora', 'Aurora', 'linear-gradient(135deg,#6755e0,#14b8c4)'], ['ocean', 'Ocean', 'linear-gradient(135deg,#2563eb,#06b6d4)'], ['emerald', 'Emerald', 'linear-gradient(135deg,#0f9d77,#84cc16)'], ['sunset', 'Sunset', 'linear-gradient(135deg,#e8590c,#e11d74)'], ['rose', 'Rose', 'linear-gradient(135deg,#d6336c,#8b5cf6)']]

function InstallCard({ notify }) {
  const ins = useInstall()
  return <section className="panel"><PanelTitle title="Install as an app" subtitle="Open StudyPulse from your home screen, full screen, like a normal app" />
    <div className="setting-row"><div><b>{ins.installed ? 'Installed' : 'Install StudyPulse'}</b><small>{ins.installed ? 'You are using the installed app.' : ins.canPrompt ? 'One tap. Works offline for the pages you have opened.' : ins.ios ? 'On iPhone/iPad: tap the Share button in Safari, then “Add to Home Screen”.' : 'Use your browser menu → “Install app” (Chrome/Edge) or “Add to Home screen” (Android).'}</small></div>
      {ins.canPrompt && <button className="btn primary sm" onClick={async () => { if (await ins.install()) notify('StudyPulse installed') }}><Smartphone size={14} /> Install</button>}</div></section>
}

export default function SettingsPage({ accent, setAccent, data, email, remoteMode, theme, setTheme, actions, notify, onLogout, openMemory, tab, setTab }) {
  const confirm = useConfirm(), prefs = usePrefs()
  const p = data.profile
  const [f, setF] = useState({ name: p.name, college: p.college, course: p.course })
  const [goal, setGoal] = useState(p.dailyGoal)
  const dirty = f.name.trim() !== p.name || f.college !== p.college || f.course !== p.course
  const THEMES = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]]
  return <>
    <div className="page-heading"><div className="ph-text"><div className="eyebrow">YOUR WORKSPACE</div><h1>Settings</h1><p>Manage your profile, appearance, {AI_NAME}, your data and your account.</p></div></div>
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings sections">{TABS.map(([k, l, Icon]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}><Icon size={17} />{l}</button>)}</nav>
      <div className="settings-body">
        {tab === 'profile' && <section className="panel"><PanelTitle title="Profile" subtitle="Your name appears on the dashboard and in the sidebar" />
          <div className="profile-hero"><div className="avatar xl">{initials(f.name)}</div><div><b>{f.name || 'Your name'}</b><small>{email || 'Demo mode'}</small></div></div>
          <form onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) { actions.saveProfile(f); notify('Profile saved') } }}>
            <Field label="Name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} /></Field>
            <div className="form-two"><Field label="College"><input value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} maxLength={80} /></Field><Field label="Course"><input value={f.course} onChange={(e) => setF({ ...f, course: e.target.value })} maxLength={80} /></Field></div>
            <button className="btn primary" disabled={!dirty || !f.name.trim()}>Save profile</button></form></section>}

        {tab === 'preferences' && <><section className="panel"><PanelTitle title="Appearance" subtitle="Choose how StudyPulse looks" />
          <div className="theme-cards">{THEMES.map(([k, l, Icon]) => <button key={k} className={`theme-card ${theme === k ? 'on' : ''}`} onClick={() => setTheme(k)} aria-pressed={theme === k}><Icon size={20} /><b>{l}</b>{theme === k && <Check size={14} className="tick" />}</button>)}</div></section>
          <section className="panel"><PanelTitle title="Colour theme" subtitle="Pick the accent colour used across the app" />
            <div className="swatches" role="group" aria-label="Accent colour">{ACCENTS.map(([k, l, g]) => <button key={k} className={`swatch ${accent === k ? 'on' : ''}`} onClick={() => setAccent(k)} aria-pressed={accent === k}><i style={{ background: g }} />{l}</button>)}</div></section>
          <InstallCard notify={notify} />
          <section className="panel"><PanelTitle title="Daily focus goal" subtitle="Drives the progress bars on your dashboard and in the Focus room" />
            <DurationPicker value={goal} onChange={setGoal} chips={[30, 45, 60, 90, 120, 180, 240]} />
            <button className="btn primary" disabled={goal < 10 || goal === p.dailyGoal} onClick={() => { actions.saveProfile({ dailyGoal: goal }); notify(`Daily goal set to ${fmtHM(goal)}`) }}>Save goal</button></section></>}

        {tab === 'ai' && <section className="panel"><PanelTitle title={AI_NAME} subtitle="Memory, chats and permissions" />
          <div className="setting-row"><div><b>Memory</b><small>{data.aiMemory.length} fact{data.aiMemory.length === 1 ? '' : 's'} remembered across all chats</small></div><button className="btn secondary sm" onClick={openMemory}><Brain size={14} /> Manage memory</button></div>
          <div className="setting-row"><div><b>Chats</b><small>{data.aiConversations.length} saved chat{data.aiConversations.length === 1 ? '' : 's'}</small></div>
            <button className="btn secondary sm danger-text" disabled={!data.aiConversations.length} onClick={async () => { if (await confirm({ title: 'Delete all chats?', message: `Every ${AI_NAME} conversation will be deleted. Saved memory is kept.`, confirmLabel: 'Delete all chats', danger: true })) { await actions.deleteAllConversations(); notify('All chats deleted') } }}><Trash2 size={14} /> Delete all chats</button></div>
          <div className="setting-row"><div><b>Voice input</b><small>{speechSupported() ? 'Tap the microphone in the chat and speak. Your browser (Chrome sends it to Google) turns speech into text; StudyPulse never records audio.' : 'Not supported in this browser. Try Chrome or Edge.'}</small></div>
            <select value={prefs.lang} onChange={(e) => setPrefs({ lang: e.target.value })} aria-label="Voice language">{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="setting-row"><div><b>Permission</b><small>{AI_NAME} can propose changes to tasks, habits, skills, activities, focus time and your profile. Nothing changes until you press Approve.</small></div></div>
          <div className="setting-row"><div><b>Files you attach</b><small>PDFs and text are read in your browser; the text is sent to the AI only when you send the message. Pictures are used for that one question and not stored (only a tiny preview is kept so you can recognise the file later).</small></div></div></section>}

        {tab === 'notifications' && <NotifySettings notify={notify} />}

        {tab === 'account' && <><section className="panel"><PanelTitle title="Account" subtitle={remoteMode ? 'Your data is saved to this email account' : 'Demo mode — data is saved in this browser only'} />
          <div className="setting-row"><div><b>Email</b><small>{email || 'Not signed in (demo mode)'}</small></div>{remoteMode && <button className="btn secondary sm" onClick={onLogout}><LogOut size={14} /> Sign out</button>}</div></section>
          <Backup data={data} email={email} actions={actions} notify={notify} />
          <DangerZone data={data} email={email} actions={actions} notify={notify} /></>}

        {tab === 'developer' && <Developer />}
      </div>
    </div></>
}
