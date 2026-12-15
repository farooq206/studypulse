import { uid } from './dates'

// A finished focus session becomes study activities (so skill hours, charts and heatmap include it).
// Minutes are shared equally between the linked skills so the total is never counted twice.
export function sessionActivities(session, skills, tasks) {
  const picked = (session.skillIds || []).map((id) => skills.find((s) => s.id === id)).filter(Boolean)
  const task = (session.taskIds || []).map((id) => tasks.find((t) => t.id === id)).filter(Boolean)
  const mk = (minutes, skill) => ({
    id: uid(), sessionId: session.id, category: 'Focus', minutes, date: session.date, skillId: skill?.id || null,
    title: `Focus session${task.length ? ' · ' + task.map((t) => t.title).join(', ').slice(0, 70) : skill ? ' · ' + skill.name : ''}`,
  })
  if (!picked.length) return [mk(session.minutes, null)]
  const base = Math.floor(session.minutes / picked.length), rem = session.minutes - base * picked.length
  return picked.map((s, i) => mk(base + (i < rem ? 1 : 0), s)).filter((a) => a.minutes > 0)
}
