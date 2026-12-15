import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, CircleHelp, X, Github, Linkedin, Mail, Globe } from 'lucide-react'
import { DEVELOPER } from '../developer'
import { fmtHM } from '../lib/dates'

export const BrandMark = ({ size = 36 }) => <img className="brand-img" src="/logo-mark.png" width={size} height={size} alt="" />
export const Brand = ({ size = 36 }) => <div className="brand"><BrandMark size={size} /><span>Study<span className="brand-light">Pulse</span></span></div>
export const DevLogo = ({ height = 34 }) => <img className="dev-logo" src="/developer-mark.png" height={height} width={height} alt="" />
export const FullLogo = ({ kind = 'app', width = 220 }) => <img className="full-logo" src={kind === 'dev' ? '/developer-logo.png' : '/studypulse-logo.png'} width={width} alt={kind === 'dev' ? DEVELOPER.name : 'StudyPulse'} />

// Always visible, on every screen (login, dashboard, popups).
export function DevBar({ onAbout }) {
  return <div className="dev-bar" role="banner">
    <span className="dev-tag">Plan <i>·</i> Study <i>·</i> Achieve</span>
    <button className="dev-bar-btn" onClick={onAbout} aria-label={`About the developer, ${DEVELOPER.name}`}>
      <DevLogo height={36} />
      <span className="dev-text"><span className="dev-by">Developed by</span><b>{DEVELOPER.name}</b></span>
      <span className="dev-role">{DEVELOPER.role}</span>
    </button>
  </div>
}
export const devLinks = () => {
  const L = DEVELOPER.links
  return [[L.github, Github, 'GitHub'], [L.linkedin, Linkedin, 'LinkedIn'], [L.email && `mailto:${L.email}`, Mail, 'Email'], [L.website, Globe, 'Website']].filter(([href]) => href)
}
export function DeveloperCard({ children }) {
  const items = devLinks()
  return <div className="dev-card">
    <FullLogo kind="dev" width={230} />
    <h3>{DEVELOPER.name}</h3>
    <div className="eyebrow">{DEVELOPER.role.toUpperCase()}</div>
    <p>{DEVELOPER.about}</p>
    {items.length > 0 && <div className="dev-links">{items.map(([href, Icon, label]) => <a key={label} href={href} target="_blank" rel="noreferrer"><Icon size={15} /> {label}</a>)}</div>}
    {children}
  </div>
}

export function Modal({ title, onClose, children, locked, wide, small }) {
  useEffect(() => {
    if (locked) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [locked, onClose])
  return <div className="modal-backdrop" onMouseDown={(e) => !locked && e.target === e.currentTarget && onClose()}>
    <div className={`modal-card ${wide ? 'wide' : ''} ${small ? 'small' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-head"><h2>{title}</h2>{!locked && <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={19} /></button>}</div>
      {children}
    </div>
  </div>
}

// In-app confirmation dialog (replaces the browser's plain confirm box).
const ConfirmCtx = createContext(() => Promise.resolve(false))
export const useConfirm = () => useContext(ConfirmCtx)
export function ConfirmProvider({ children }) {
  const [st, setSt] = useState(null)
  const confirm = useCallback((o) => new Promise((res) => setSt({ ...o, res })), [])
  const close = (v) => { st.res(v); setSt(null) }
  return <ConfirmCtx.Provider value={confirm}>{children}
    {st && <Modal title={st.title} small onClose={() => close(false)}>
      <p className="confirm-msg">{st.message}</p>
      <div className="modal-actions"><button className="btn ghost" onClick={() => close(false)}>Cancel</button><button className={`btn ${st.danger ? 'danger' : 'primary'}`} autoFocus onClick={() => close(true)}>{st.confirmLabel || 'Confirm'}</button></div>
    </Modal>}
  </ConfirmCtx.Provider>
}

export const Field = ({ label, children, hint }) => <label className="field"><span>{label}</span>{children}{hint && <em className="field-hint">{hint}</em>}</label>
export const PageHeading = ({ eyebrow, title, subtitle, action }) => <div className="page-heading"><div className="ph-text"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>
export const PanelTitle = ({ title, subtitle, action }) => <div className="panel-title"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="panel-actions">{action}</div>}</div>
export const Stat = ({ icon: Icon, label, value, note, tone, onClick }) => <div className={`stat-card ${onClick ? 'clickable' : ''}`} onClick={onClick}><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></div>
export const Empty = ({ text, action, icon: Icon = CircleHelp }) => <div className="empty-state"><div className="empty-icon"><Icon size={20} /></div><p>{text}</p>{action}</div>
export const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'

export function Segmented({ value, onChange, options, size }) {
  return <div className={`seg ${size || ''}`} role="tablist">{options.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export function Stepper({ label, onPrev, onNext, nextDisabled, onToday }) {
  return <div className="stepper"><button className="icon-btn" onClick={onPrev} aria-label="Previous"><ChevronLeft size={18} /></button><span className="stepper-label">{label}</span><button className="icon-btn" onClick={onNext} disabled={nextDisabled} aria-label="Next"><ChevronRight size={18} /></button>{onToday && <button className="btn ghost sm" onClick={onToday}>Today</button>}</div>
}

// Easy duration input: quick buttons for common lengths + separate Hours / Minutes dropdowns (no tiny arrows to hold down).
const CHIPS = [15, 30, 45, 60, 90, 120, 180, 240]
export function DurationPicker({ value, onChange, chips = CHIPS, maxHours = 12 }) {
  const h = Math.floor(value / 60), m = value % 60
  const mins = [...new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, m])].sort((a, b) => a - b)
  const hours = Array.from({ length: Math.max(maxHours, h) + 1 }, (_, i) => i)
  return <div className="duration">
    <div className="chips tight" role="group" aria-label="Quick durations">{chips.map((c) => <button type="button" key={c} className={`chip ${value === c ? 'on' : ''}`} onClick={() => onChange(c)}>{fmtHM(c)}</button>)}</div>
    <div className="duration-row">
      <label>Hours<select value={h} onChange={(e) => onChange(Math.max(0, +e.target.value * 60 + m))}>{hours.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      <label>Minutes<select value={m} onChange={(e) => onChange(Math.max(0, h * 60 + +e.target.value))}>{mins.map((x) => <option key={x} value={x}>{String(x).padStart(2, '0')}</option>)}</select></label>
      <div className="duration-total"><small>Total</small><b>{value > 0 ? fmtHM(value) : '—'}</b></div>
    </div>
  </div>
}

// Multi-select chips (used for linking several skills / tasks at once).
export function ChipSelect({ items, selected, onToggle, empty }) {
  if (!items.length) return <p className="muted-note">{empty}</p>
  return <div className="chips tight">{items.map((it) => <button type="button" key={it.id} className={`chip ${selected.includes(it.id) ? 'on' : ''}`} style={selected.includes(it.id) && it.color ? { background: it.color, borderColor: it.color } : undefined} onClick={() => onToggle(it.id)} aria-pressed={selected.includes(it.id)}>{it.label}</button>)}</div>
}
