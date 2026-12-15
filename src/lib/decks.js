// Flashcard + quiz decks: validation, parsing of AI replies, spaced repetition and an offline generator.
import { addDays, todayKey, uid } from './dates'

export const KINDS = ['flashcards', 'quiz']
export const BOX_DAYS = [0, 1, 3, 7, 16] // Leitner boxes: how many days until a card comes back
const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')

export function cleanItem(x, kind, { keepId = true } = {}) {
  if (!x || typeof x !== 'object') return null
  const q = s(x.q ?? x.question ?? x.front, 600); if (!q) return null
  const id = keepId && x.id ? String(x.id) : uid()
  if (kind === 'quiz') {
    const options = (Array.isArray(x.options) ? x.options : []).map((o) => s(String(o ?? ''), 300)).filter(Boolean).slice(0, 6)
    let answer = Number.isInteger(x.answer) ? x.answer : options.findIndex((o) => o === s(String(x.a ?? ''), 300))
    if (options.length < 2 || answer < 0 || answer >= options.length) return null
    return { id, q, options, answer, explain: s(x.explain ?? x.explanation, 600) }
  }
  const a = s(x.a ?? x.answer ?? x.back, 1200); if (!a) return null
  return { id, q, a, box: Math.min(4, Math.max(0, Math.round(Number(x.box) || 0))), due: /^\d{4}-\d{2}-\d{2}$/.test(x.due || '') ? x.due : todayKey() }
}
export function cleanDeck(x, { keepId = true } = {}) {
  if (!x || typeof x !== 'object') return null
  const kind = KINDS.includes(x.kind) ? x.kind : 'flashcards', title = s(x.title, 100) || 'Untitled deck'
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 300).map((i) => cleanItem(i, kind, { keepId })).filter(Boolean)
  if (!items.length) return null
  return { id: keepId && x.id ? String(x.id) : uid(), title, kind, items, source: s(x.source, 200), createdAt: x.createdAt || new Date().toISOString(), bestScore: Number.isFinite(+x.bestScore) && x.bestScore != null ? Math.max(0, Math.min(100, Math.round(+x.bestScore))) : null, lastStudied: x.lastStudied || null }
}

/** Finds a ```deck {...}``` block in an AI reply. Returns {deck, text} where text has the block removed. */
export function parseDeck(content) {
  const m = /```deck\s*([\s\S]*?)```/i.exec(content || '')
  if (!m) return { deck: null, text: content || '' }
  const text = (content.slice(0, m.index) + content.slice(m.index + m[0].length)).trim()
  try { return { deck: cleanDeck(JSON.parse(m[1]), { keepId: false }), text } } catch { return { deck: null, text } }
}

export const dueCards = (deck, today = todayKey()) => deck.items.filter((c) => (c.due || today) <= today)
export function reviewCard(card, known, today = todayKey()) {
  const box = known ? Math.min(4, (card.box || 0) + 1) : 0
  return { ...card, box, due: addDays(today, known ? BOX_DAYS[box] : 0) }
}

const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
/** Works without an AI key: picks "X is/are/means …" sentences from the text and turns them into cards or multiple-choice questions. */
export function offlineDeck(docs, kind = 'flashcards', n = 12, title = '') {
  const text = docs.map((d) => d.text || '').join('\n').replace(/\s+/g, ' ')
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/), found = [], seen = new Set()
  for (const sent of sentences) {
    const m = /^(?:[A-Z][\w-]*\s+)?([A-Za-z][\w\- ()/]{2,50}?)\s+(is|are|means|refers to|is defined as|is called)\s+(.{15,260}?)[.!]?$/.exec(sent.trim())
    if (!m || /^(this|that|it|there|these|those|which|what|here)\b/i.test(m[1])) continue
    const term = m[1].trim(); if (seen.has(term.toLowerCase())) continue
    seen.add(term.toLowerCase()); found.push({ term, def: `${term} ${m[2]} ${m[3]}`.replace(/\s+/g, ' ').trim(), part: m[3].trim() })
  }
  const pool = found.slice(0, 300), picked = pool.slice(0, Math.max(1, n))
  const label = title || (docs[0]?.name ? docs[0].name.replace(/\.[a-z0-9]+$/i, '') : 'My notes')
  if (kind === 'quiz' && pool.length >= 4) {
    const items = picked.map((f) => {
      const wrong = shuffle(pool.filter((x) => x !== f)).slice(0, 3).map((x) => x.part), options = shuffle([f.part, ...wrong])
      return { q: `Which statement correctly completes: “${f.term} ${f.def.slice(f.term.length).trim().split(' ')[0]} …”?`, options, answer: options.indexOf(f.part), explain: f.def }
    })
    return cleanDeck({ title: `${label} — quiz`, kind: 'quiz', items, source: 'Made without AI from the document text' }, { keepId: false })
  }
  const items = picked.map((f) => ({ q: `What ${/^(are|is)/.test(f.def.split(' ').slice(f.term.split(' ').length)[0] || '') && /are/.test(f.def.slice(f.term.length, f.term.length + 6)) ? 'are' : 'is'} ${f.term}?`, a: f.def }))
  return cleanDeck({ title: `${label} — flashcards`, kind: 'flashcards', items, source: 'Made without AI from the document text' }, { keepId: false })
}
/** Manual entry: one card per line, "question :: answer". */
export function parseCardLines(text) {
  return String(text || '').split('\n').map((l) => l.split('::')).filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join('::').trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join('::').trim() }))
}
