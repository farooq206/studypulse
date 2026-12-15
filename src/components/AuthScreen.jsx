import React, { useState } from 'react'
import { BookOpenCheck, Bot, Eye, EyeOff, MailCheck, ShieldCheck, Timer } from 'lucide-react'
import { supabase } from '../supabase'
import { AI_NAME, APP_TAGLINE } from '../brand'
import { DEVELOPER } from '../developer'
import { BrandMark, DevLogo, Field, FullLogo } from './ui'

const POINTS = [
  [BookOpenCheck, 'Plan and track', 'Tasks, habits and skills linked together, with a consistency map that shows your real progress.'],
  [Timer, 'Focus your way', 'Set any timer length and link several skills and tasks to one session.'],
  [Bot, AI_NAME, 'An AI mentor that reads your PDFs, remembers your chats and changes things only with your approval.'],
  [ShieldCheck, 'Saved to your account', 'Your data stays on your email account — still there after you log out, on any device.'],
]

export default function AuthScreen() {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ name: '', college: '', course: '', email: '', password: '' })
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // {type:'error'|'info', text}
  const [sentTo, setSentTo] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    const email = f.email.trim()
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        setMsg({ type: 'info', text: 'Password reset link sent. Check your email.' })
      } else if (mode === 'signup') {
        // The details typed here are stored with the account, so the profile is filled in from the first login.
        const { data, error } = await supabase.auth.signUp({ email, password: f.password, options: { emailRedirectTo: window.location.origin, data: { full_name: f.name.trim(), college: f.college.trim(), course: f.course.trim() } } })
        if (error) throw error
        // If email confirmation is ON there is no session yet: the user must click the link first.
        if (!data.session) setSentTo(email)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: f.password })
        if (error) throw error
      }
    } catch (err) { setMsg({ type: 'error', text: err.message || 'Something went wrong. Try again.' }) }
    setBusy(false)
  }
  const switchMode = (m) => { setMode(m); setMsg(null) }

  const dev = <div className="auth-dev"><DevLogo height={40} /><div><small>Designed &amp; developed by</small><b>{DEVELOPER.name}</b></div></div>

  if (sentTo) return <div className="auth-screen single"><div className="auth-card auth-center">
    <div className="auth-mail"><MailCheck size={30} /></div>
    <h1>Check your email</h1>
    <p className="auth-sub">We sent a confirmation link to <b>{sentTo}</b>. Open it, then come back here and sign in. Your name and details are already saved with your account.</p>
    <button className="btn primary lg auth-submit" onClick={() => { setSentTo(''); setMode('login') }}>Go to sign in</button>
    <div className="auth-card-dev">{dev}</div>
  </div></div>

  const signup = mode === 'signup'
  const title = signup ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome back'
  const sub = signup ? 'Tell us about yourself once — it fills in your profile and dashboard.' : mode === 'reset' ? 'We’ll email you a secure password reset link.' : 'Sign in to pick up where you left off.'
  return <div className="auth-screen">
    <aside className="auth-hero">
      <FullLogo width={250} />
      <h2>Study with intention.<br /><span>{APP_TAGLINE}.</span></h2>
      <ul className="auth-points">{POINTS.map(([Icon, t, d]) => <li key={t}><span><Icon size={18} /></span><div><b>{t}</b><p>{d}</p></div></li>)}</ul>
      {dev}
    </aside>
    <div className="auth-side"><div className="auth-card">
      <div className="auth-brand"><BrandMark size={44} /><div><b>Study<span>Pulse</span></b><small>{APP_TAGLINE}</small></div></div>
      <h1>{title}</h1><p className="auth-sub">{sub}</p>
      <form onSubmit={submit}>
        {signup && <>
          <Field label="Full name"><input required autoComplete="name" value={f.name} onChange={set('name')} placeholder="e.g. Ayesha Khan" maxLength={60} /></Field>
          <div className="form-two"><Field label="College (optional)"><input autoComplete="organization" value={f.college} onChange={set('college')} maxLength={80} placeholder="Your college" /></Field>
            <Field label="Course (optional)"><input value={f.course} onChange={set('course')} maxLength={80} placeholder="e.g. B.Tech CSE" /></Field></div></>}
        <Field label="Email address"><input required type="email" autoComplete="email" value={f.email} onChange={set('email')} placeholder="you@college.edu" /></Field>
        {mode !== 'reset' && <Field label="Password"><div className="pw-wrap"><input required type={show ? 'text' : 'password'} minLength={8} autoComplete={signup ? 'new-password' : 'current-password'} value={f.password} onChange={set('password')} placeholder="At least 8 characters" />
          <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field>}
        <button className="btn primary lg auth-submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}</button>
        {mode === 'login' && <button type="button" className="auth-link" onClick={() => switchMode('reset')}>Forgot password?</button>}
        {mode === 'reset' && <button type="button" className="auth-link" onClick={() => switchMode('login')}>Back to sign in</button>}
      </form>
      {msg && <p className={`auth-toast ${msg.type}`} role="status">{msg.text}</p>}
      {mode !== 'reset' && <div className="auth-switch">{signup ? 'Already have an account?' : 'New to StudyPulse?'} <button onClick={() => switchMode(signup ? 'login' : 'signup')}>{signup ? 'Sign in' : 'Create an account'}</button></div>}
      <div className="auth-card-dev">{dev}</div>
    </div></div>
  </div>
}
