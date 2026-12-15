import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, BellOff, Bot, CheckCircle2, GraduationCap, Layers, MoreHorizontal, LayoutDashboard, ListTodo, LogOut, Menu, Moon, Search, Settings, Sun, Timer, TrendingUp, X } from 'lucide-react'
import { supabase } from './supabase'
import { useStudyData } from './data/useStudyData'
import { useTimer } from './data/useTimer'
import { AI_NAME } from './brand'
import { Brand, ConfirmProvider, DevBar, initials } from './components/ui'
import AuthScreen from './components/AuthScreen'
import { AboutDeveloper, ActivityForm, ExamForm, GoalForm, HabitForm, MemoryModal, OnboardingForm, SessionForm, SkillForm, TaskForm } from './components/forms'
import Dashboard from './pages/Dashboard'
import TasksPage from './pages/Tasks'
import HabitsPage from './pages/Habits'
import SkillsPage from './pages/Skills'
import FocusPage from './pages/Focus'
import ActivityPage from './pages/Activity'
import StudyPilote from './pages/StudyPilote'
import SettingsPage from './pages/Settings'
import ExamsPage from './pages/Exams'
import FlashcardsPage from './pages/Flashcards'
import { getPrefs as getPrefsNow, setPrefs, usePrefs } from './lib/prefs'
import { runReminders } from './lib/reminders'

const NAV = [['Overview', LayoutDashboard], ['Tasks', ListTodo], ['Habits', CheckCircle2], ['Skills', TrendingUp], ['Exams', GraduationCap], ['Focus', Timer], ['Flashcards', Layers], ['Activity', Activity], [AI_NAME, Bot]]
const MOBILE_NAV = ['Overview', 'Tasks', 'Focus', AI_NAME]
const SHORT = { Overview: 'Home', [AI_NAME]: 'Pilote' }

const readAccent = () => { try { return localStorage.getItem('studypulse-accent') || 'aurora' } catch { return 'aurora' } }
const readTheme = () => { try { return localStorage.getItem('studypulse-theme') || 'system' } catch { return 'system' } }

export default function App() {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [page, setPage] = useState('Overview')
  const [theme, setThemeState] = useState(readTheme)
  const [modal, setModal] = useState(null) // { type, data, opts }
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const [menu, setMenu] = useState(false)
  const [settingsTab, setSettingsTab] = useState('profile')
  const [accent, setAccentState] = useState(readAccent), [deckId, setDeckId] = useState(null), prefs = usePrefs()
  const setAccent = (a) => { setAccentState(a); try { localStorage.setItem('studypulse-accent', a) } catch { /* ignore */ } }
  useEffect(() => { document.documentElement.dataset.accent = accent; document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#6755e0') }, [accent, theme])
  const notify = useCallback((m) => setToast(m), [])
  const setTheme = (t) => { setThemeState(t); try { localStorage.setItem('studypulse-theme', t) } catch { /* ignore */ } }

  // light / dark / follow the device
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && !!mq?.matches))
    apply(); mq?.addEventListener?.('change', apply); return () => mq?.removeEventListener?.('change', apply)
  }, [theme])
  const isDark = () => document.documentElement.classList.contains('dark')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user || null); setAuthReady(true) })
    const { data: l } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user || null))
    return () => l.subscription.unsubscribe()
  }, [])
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(''), 3400); return () => clearTimeout(id) }, [toast])

  const { data, status, loadError, retry, actions, remoteMode, getData } = useStudyData(user, notify)
  const timer = useTimer(({ minutes, skillIds, taskIds, completed }) => { actions.recordSession({ minutes, skillIds, taskIds }); if (completed) notify(`Focus session complete — ${minutes} minutes saved. Great work!`) })
  useEffect(() => {
    const mm = String(Math.floor(timer.seconds / 60)).padStart(2, '0'), ss = String(timer.seconds % 60).padStart(2, '0')
    document.title = timer.running ? `${mm}:${ss} · ${timer.phase === 'focus' ? 'Focus' : 'Break'} · StudyPulse` : 'StudyPulse'
  }, [timer.running, timer.seconds, timer.phase])
  // Reminder engine: checks every 30 s while the app is open (see Settings → Notifications).
  const timerRunning = useRef(false); timerRunning.current = timer.running
  useEffect(() => {
    if (status !== 'ready' || !data) return
    const tick = () => { const d = getData(); if (d) runReminders({ data: d, prefs: getPrefsNow(), focusRunning: timerRunning.current, toast: notify }) }
    tick(); const id = setInterval(tick, 30000); document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [status, !!data, getData, notify]) // eslint-disable-line react-hooks/exhaustive-deps
  const mainRef = useRef(null)
  const go = (p) => { setPage(p); setMenu(false); mainRef.current?.scrollTo?.(0, 0); window.scrollTo(0, 0) }

  const openModal = (type, d = null, opts = {}) => setModal({ type, data: d, opts })
  const close = () => setModal(null)
  const logout = async () => { close(); setMenu(false); setPage('Overview'); await supabase?.auth.signOut(); setToast('Signed out. Your data is saved to your account.') }

  let body
  if (!authReady) body = <div className="center-screen"><div className="spinner" />Loading…</div>
  else if (supabase && !user) body = <AuthScreen />
  else if (status === 'error') body = <div className="center-screen"><p>We couldn’t load your data: {loadError}</p>{/schema cache|does not exist|relation/i.test(String(loadError)) && <p className="muted-note">Your database is missing the v1.4 tables. Open Supabase → SQL Editor and run <b>supabase/schema.sql</b> once, then press Try again.</p>}<div className="row-gap"><button className="btn primary" onClick={retry}>Try again</button><button className="btn secondary" onClick={logout}>Sign out</button></div></div>
  else if (status !== 'ready' || !data) body = <div className="center-screen"><div className="spinner" />Loading your data…</div>
  else {
    const p = data.profile, A = actions, m = modal
    const saveActivity = (v) => {
      let skillId = v.skillId
      if (skillId === '__new') skillId = A.addSkill(v.newSkill, 0)?.id || ''
      const body = { title: v.title, category: v.category, minutes: v.minutes, date: v.date, skillId }
      if (m.data) A.updateActivity(m.data.id, body); else A.addActivity(body)
      close(); notify(m.data ? 'Activity updated' : 'Activity logged')
    }
    const openMemory = () => openModal('memory')
    body = <div className="app-shell">
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="side-top"><Brand size={36} /><button className="icon-btn side-close" onClick={() => setMenu(false)} aria-label="Close menu"><X size={19} /></button></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav aria-label="Main">{NAV.map(([name, Icon]) => <button key={name} className={`nav-item ${page === name ? 'active' : ''}`} onClick={() => go(name)} aria-current={page === name ? 'page' : undefined}><Icon size={18} /><span>{name === 'Focus' ? 'Focus room' : name}</span>{name === 'Tasks' && <span className="nav-count">{data.tasks.filter((t) => !t.done).length}</span>}</button>)}</nav>
        <div className="sidebar-bottom">
          <button className={`nav-item ${page === 'Settings' ? 'active' : ''}`} onClick={() => go('Settings')}><Settings size={18} /><span>Settings</span></button>
          <button className="nav-item theme-row" onClick={() => setPrefs({ dnd: !prefs.dnd })} role="switch" aria-checked={prefs.dnd} aria-label="Do not disturb"><BellOff size={18} /><span>Do not disturb</span><span className={`switch ${prefs.dnd ? 'on' : ''}`}><i /></span></button>
          <button className="nav-item theme-row" onClick={() => setTheme(isDark() ? 'light' : 'dark')} aria-label="Toggle light and dark mode">{isDark() ? <Sun size={18} /> : <Moon size={18} />}<span>{isDark() ? 'Light mode' : 'Dark mode'}</span><span className={`switch ${isDark() ? 'on' : ''}`}><i /></span></button>
          <div className="user-card"><div className="avatar">{initials(p.name)}</div><div className="pm-text"><b>{p.name}</b><small>{user?.email || 'Demo mode'}</small></div></div>
          {remoteMode ? <button className="btn secondary signout" onClick={logout}><LogOut size={16} /> Sign out</button> : <p className="demo-note">Demo mode — connect Supabase to sign in and save to an email account.</p>}
        </div>
      </aside>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <main className={`main-area ${page === AI_NAME ? 'is-chat' : ''}`} ref={mainRef}>
        <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="crumb"><span>Workspace</span><i>/</i><b>{page === 'Focus' ? 'Focus room' : page}</b></div>
          <div className="searchbox"><Search size={16} /><input value={query} onChange={(e) => { setQuery(e.target.value); if (e.target.value) go('Tasks') }} placeholder="Search tasks…" aria-label="Search tasks" /></div></header>
        <div className={`content ${page === AI_NAME ? 'content-chat' : ''}`} data-page={page}>
          {page === 'Overview' && <Dashboard data={data} actions={A} onPage={go} onAddTask={() => openModal('task')} onEditGoal={() => openModal('goal')} openModal={openModal} />}
          {page === 'Tasks' && <TasksPage data={data} query={query} actions={A} openModal={openModal} />}
          {page === 'Habits' && <HabitsPage data={data} actions={A} openModal={openModal} />}
          {page === 'Skills' && <SkillsPage data={data} actions={A} openModal={openModal} />}
          {page === 'Exams' && <ExamsPage data={data} actions={A} openModal={openModal} onPage={go} notify={notify} />}
          {page === 'Flashcards' && <FlashcardsPage data={data} actions={A} openId={deckId} setOpenId={setDeckId} onPage={go} notify={notify} />}
          {page === 'Focus' && <FocusPage data={data} timer={timer} actions={A} openModal={openModal} notify={notify} />}
          {page === 'Activity' && <ActivityPage data={data} actions={A} openModal={openModal} />}
          {page === AI_NAME && <StudyPilote data={data} getData={getData} actions={A} remoteMode={remoteMode} openMemory={openMemory} notify={notify} onOpenDeck={(id) => { setDeckId(id); go('Flashcards') }} />}
          {page === 'Settings' && <SettingsPage accent={accent} setAccent={setAccent} data={data} email={user?.email} remoteMode={remoteMode} theme={theme} setTheme={setTheme} actions={A} notify={notify} onLogout={logout} openMemory={openMemory} tab={settingsTab} setTab={setSettingsTab} />}
        </div>
        <nav className="mobile-nav" aria-label="Quick navigation">{MOBILE_NAV.map((name) => { const Icon = NAV.find(([n]) => n === name)[1]; return <button key={name} className={page === name ? 'selected' : ''} onClick={() => go(name)}><Icon size={22} /><span>{SHORT[name] || name}</span></button> })}<button className={!MOBILE_NAV.includes(page) ? 'selected' : ''} onClick={() => setMenu(true)} aria-label="More pages"><MoreHorizontal size={22} /><span>More</span></button></nav>
      </main>

      {!p.name.trim() && <OnboardingForm profile={p} onSave={(f) => { A.saveProfile(f); notify(`Welcome, ${f.name}!`) }} />}
      {m?.type === 'task' && <TaskForm task={m.data} defaultDate={m.opts.date} onClose={close} onSave={(f, subs) => { if (m.data) A.updateTask(m.data.id, f, subs); else A.addTask({ ...f, subtasks: subs.map((s) => s.title) }); close(); notify(m.data ? 'Task updated' : 'Task added') }} />}
      {m?.type === 'exam' && <ExamForm exam={m.data} skills={data.skills} onClose={close} onSave={(v) => { if (m.data) A.updateExam(m.data.id, v); else A.addExam(v); close(); notify(m.data ? 'Exam updated' : 'Exam added — your study plan is ready') }} />}
      {m?.type === 'habit' && <HabitForm habit={m.data} onClose={close} onSave={(n) => { if (m.data) A.updateHabit(m.data.id, n); else A.addHabit(n); close(); notify(m.data ? 'Habit updated' : 'Habit created') }} />}
      {m?.type === 'skill' && <SkillForm skill={m.data} onClose={close} onSave={(n, g) => { if (m.data) A.updateSkill(m.data.id, { name: n, goal: g }); else A.addSkill(n, g); close(); notify(m.data ? 'Skill updated' : 'Skill added') }} />}
      {m?.type === 'activity' && <ActivityForm activity={m.data} skills={data.skills} defaultSkillId={m.opts.skillId} onClose={close} onSave={saveActivity} />}
      {m?.type === 'session' && <SessionForm session={m.data} skills={data.skills} tasks={data.tasks} onClose={close} onSave={(v) => { if (m.data) A.updateSession(m.data.id, v); else A.recordSession(v); close(); notify(m.data ? 'Focus session updated' : 'Focus time added') }} />}
      {m?.type === 'goal' && <GoalForm goal={p.dailyGoal} onClose={close} onSave={(g) => { A.saveProfile({ dailyGoal: g }); close(); notify('Daily goal updated') }} />}
      {m?.type === 'memory' && <MemoryModal memory={data.aiMemory} aiName={AI_NAME} onAdd={A.addMemory} onDelete={A.deleteMemory} onClear={A.clearMemory} onClose={close} />}
    </div>
  }
  return <ConfirmProvider>
    <DevBar onAbout={() => openModal('about')} />
    {body}
    {modal?.type === 'about' && <AboutDeveloper onClose={close} onOpenPage={status === 'ready' && (user || !supabase) ? () => { close(); setSettingsTab('developer'); go('Settings') } : null} />}
    {toast && <div className="toast" role="status"><CheckCircle2 size={17} />{toast}</div>}
  </ConfirmProvider>
}
