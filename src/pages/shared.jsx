import React from 'react'
import { Activity as ActivityIcon, Pencil, Timer, Trash2 } from 'lucide-react'
import { fmtHM, prettyDate } from '../lib/dates'
import { useConfirm } from '../components/ui'

// One row of the activity log, used on several pages. Time that came from a focus session is edited as a session.
export function ActivityRow({ a, skillName, color, onEdit, onDelete, showDate = true }) {
  return <div className="list-row">
    <div className="row-icon" style={color ? { background: color + '22', color } : undefined}>{a.sessionId ? <Timer size={16} /> : <ActivityIcon size={16} />}</div>
    <div className="row-main"><b>{a.title}</b><small>{a.category}{skillName ? ` · ${skillName}` : ''}{showDate ? ` · ${prettyDate(a.date)}` : ''}{a.sessionId ? ' · Focus session' : ''}</small></div>
    <span className="row-value">{fmtHM(a.minutes)}</span>
    <button className="icon-btn" aria-label={`Edit ${a.title}`} onClick={() => onEdit(a)}><Pencil size={15} /></button>
    <button className="icon-btn" aria-label={`Delete ${a.title}`} onClick={() => onDelete(a)}><Trash2 size={15} /></button>
  </div>
}

// Shared handlers for editing/deleting an activity (or the focus session behind it).
export function useActivityHandlers(data, actions, openModal) {
  const confirm = useConfirm()
  const edit = (a) => (a.sessionId ? openModal('session', data.sessions.find((s) => s.id === a.sessionId)) : openModal('activity', a))
  const del = async (a) => {
    if (a.sessionId) { if (await confirm({ title: 'Delete focus session?', message: 'This removes the whole focus session and the study time it added to your skills.', confirmLabel: 'Delete', danger: true })) actions.deleteSession(a.sessionId) }
    else if (await confirm({ title: 'Delete activity?', message: `“${a.title}” (${fmtHM(a.minutes)}) will be removed from your log and skill hours.`, confirmLabel: 'Delete', danger: true })) actions.deleteActivity(a.id)
  }
  return { edit, del }
}
