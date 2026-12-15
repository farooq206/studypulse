import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Layers, ListChecks, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import { Empty, Field, Modal, PageHeading, useConfirm } from '../components/ui'
import { AI_NAME } from '../brand'
import { dueCards, parseCardLines } from '../lib/decks'

// ───────────── flashcard review (Leitner boxes: cards you know come back later) ─────────────
function Review({ deck, cards, actions, onDone }) {
  const [queue, setQueue] = useState(() => cards.map((c) => c.id)), [flip, setFlip] = useState(false), [stats, setStats] = useState({ known: 0, again: 0 })
  const [total] = useState(cards.length)
  const card = deck.items.find((c) => c.id === queue[0])
  const answer = (known) => {
    actions.reviewCard(deck.id, card.id, known); setFlip(false)
    setStats((s) => ({ known: s.known + (known ? 1 : 0), again: s.again + (known ? 0 : 1) }))
    setQueue((q) => (known ? q.slice(1) : [...q.slice(1), q[0]])) // missed cards come round again this session
  }
  useEffect(() => {
    const onKey = (e) => { if (!card || /input|textarea|select/i.test(e.target.tagName)) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlip((f) => !f) } else if (flip && e.key === '1') answer(false); else if (flip && e.key === '2') answer(true) }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  })
  if (!card) return <section className="panel quiz-done"><div className="done-ico"><Check size={28} /></div><h3>Session complete</h3><p>You knew {stats.known} card{stats.known === 1 ? '' : 's'} and needed another look at {stats.again} time{stats.again === 1 ? '' : 's'}. Cards you missed come back sooner.</p><button className="btn primary" onClick={onDone}>Back to deck</button></section>
  const done = total - new Set(queue).size
  return <section className="panel review">
    <div className="review-top"><span>{done} of {total} learned this round</span><div className="progress-track"><div className="progress-fill" style={{ width: `${(done / total) * 100}%` }} /></div></div>
    <button className={`flash ${flip ? 'flipped' : ''}`} onClick={() => setFlip(!flip)} aria-label={flip ? 'Showing answer. Tap to show the question' : 'Showing question. Tap to show the answer'}>
      <span className="flash-label">{flip ? 'ANSWER' : 'QUESTION'}</span><span className="flash-text">{flip ? card.a : card.q}</span><small>{flip ? '' : 'Tap or press space to flip'}</small></button>
    <div className="review-actions">{flip ? <><button className="btn secondary lg" onClick={() => answer(false)}><X size={17} /> Not yet <kbd>1</kbd></button><button className="btn primary lg" onClick={() => answer(true)}><Check size={17} /> I knew it <kbd>2</kbd></button></> : <button className="btn primary lg" onClick={() => setFlip(true)}>Show answer</button>}</div>
  </section>
}

// ───────────── quiz ─────────────
function Quiz({ deck, actions, onDone }) {
  const order = useMemo(() => deck.items.map((_, i) => i).sort(() => Math.random() - 0.5), [deck.id])
  const [i, setI] = useState(0), [pick, setPick] = useState(null), [score, setScore] = useState(0), [wrong, setWrong] = useState([])
  const q = deck.items[order[i]], finished = i >= order.length
  useEffect(() => { if (finished) actions.recordQuiz(deck.id, Math.round((score / order.length) * 100)) }, [finished]) // eslint-disable-line react-hooks/exhaustive-deps
  if (finished) { const pct = Math.round((score / order.length) * 100)
    return <section className="panel quiz-done"><div className={`score-ring ${pct >= 70 ? 'good' : ''}`}><b>{pct}%</b></div><h3>{pct >= 80 ? 'Excellent!' : pct >= 50 ? 'Good effort' : 'Keep practising'}</h3><p>{score} of {order.length} correct.</p>
      {wrong.length > 0 && <div className="wrong-list"><b>Review these:</b>{wrong.map((w, k) => <div key={k}><span>{w.q}</span><small>Answer: {w.options[w.answer]}{w.explain ? ` — ${w.explain}` : ''}</small></div>)}</div>}
      <div className="row-gap"><button className="btn secondary" onClick={onDone}>Back to deck</button><button className="btn primary" onClick={() => { setI(0); setPick(null); setScore(0); setWrong([]) }}><RotateCcw size={15} /> Try again</button></div></section> }
  const choose = (n) => { if (pick != null) return; setPick(n); if (n === q.answer) setScore((s) => s + 1); else setWrong((w) => [...w, q]) }
  return <section className="panel quiz">
    <div className="review-top"><span>Question {i + 1} of {order.length}</span><div className="progress-track"><div className="progress-fill" style={{ width: `${(i / order.length) * 100}%` }} /></div></div>
    <h3 className="quiz-q">{q.q}</h3>
    <div className="quiz-opts">{q.options.map((o, n) => <button key={n} className={`quiz-opt ${pick != null ? (n === q.answer ? 'right' : n === pick ? 'wrong' : 'dim') : ''}`} onClick={() => choose(n)} disabled={pick != null}><span>{String.fromCharCode(65 + n)}</span>{o}{pick != null && n === q.answer && <Check size={16} />}{pick === n && n !== q.answer && <X size={16} />}</button>)}</div>
    {pick != null && <div className={`quiz-explain ${pick === q.answer ? 'ok' : 'no'}`}><b>{pick === q.answer ? 'Correct!' : 'Not quite.'}</b> {q.explain || (pick === q.answer ? '' : `The answer is “${q.options[q.answer]}”.`)}</div>}
    {pick != null && <button className="btn primary" onClick={() => { setI(i + 1); setPick(null) }}>{i + 1 >= order.length ? 'See score' : 'Next question'}</button>}
  </section>
}

function NewDeck({ onSave, onClose }) {
  const [title, setTitle] = useState(''), [lines, setLines] = useState('')
  const cards = parseCardLines(lines)
  return <Modal title="New flashcard deck" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(title, cards) }}>
    <Field label="Deck name"><input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. SQL commands" maxLength={100} /></Field>
    <Field label="Cards" hint="One card per line: question :: answer"><textarea rows={7} value={lines} onChange={(e) => setLines(e.target.value)} placeholder={'What is a primary key? :: A column that uniquely identifies each row\nWhat does ACID stand for? :: Atomicity, Consistency, Isolation, Durability'} /></Field>
    <p className="muted-note">{cards.length} card{cards.length === 1 ? '' : 's'} ready. {AI_NAME} can also make decks from your PDFs.</p>
    <button className="btn primary modal-submit" disabled={!cards.length}>Create deck</button></form></Modal>
}

export default function FlashcardsPage({ data, actions, openId, setOpenId, onPage, notify }) {
  const confirm = useConfirm()
  const [mode, setMode] = useState(null), [adding, setAdding] = useState(false), [more, setMore] = useState('')
  const deck = data.decks.find((d) => d.id === openId) || null
  useEffect(() => { setMode(null) }, [openId])
  const create = (title, cards) => { const d = actions.addDeck({ title, kind: 'flashcards', items: cards, source: 'Typed by me' }); setAdding(false); if (d) { setOpenId(d.id); notify('Deck created') } }
  const del = async (d) => { if (await confirm({ title: 'Delete deck?', message: `“${d.title}” and its ${d.items.length} cards will be deleted.`, confirmLabel: 'Delete', danger: true })) { actions.deleteDeck(d.id); setOpenId(null) } }

  if (deck) {
    const due = dueCards(deck), isQuiz = deck.kind === 'quiz'
    return <>
      <button className="link-btn back-link" onClick={() => setOpenId(null)}><ArrowLeft size={15} /> All decks</button>
      <PageHeading eyebrow={isQuiz ? 'QUIZ' : 'FLASHCARDS'} title={deck.title} subtitle={`${deck.items.length} ${isQuiz ? 'questions' : 'cards'}${isQuiz ? (deck.bestScore != null ? ` · best score ${deck.bestScore}%` : '') : ` · ${due.length} due today`}${deck.source ? ` · ${deck.source}` : ''}`} action={<button className="btn ghost" onClick={() => del(deck)}><Trash2 size={15} /> Delete</button>} />
      {mode === 'review' && <Review deck={deck} cards={mode === 'review' ? (due.length ? due : deck.items) : []} actions={actions} onDone={() => setMode(null)} />}
      {mode === 'quiz' && <Quiz deck={deck} actions={actions} onDone={() => setMode(null)} />}
      {!mode && <>
        <section className="panel deck-start"><div className="deck-ico big">{isQuiz ? <ListChecks size={26} /> : <Layers size={26} />}</div>
          <div><h3>{isQuiz ? 'Ready for a quiz?' : due.length ? `${due.length} card${due.length === 1 ? '' : 's'} due` : 'Nothing due — all caught up'}</h3><p>{isQuiz ? 'Answer multiple-choice questions and see your score.' : due.length ? 'Cards you know come back later; cards you miss come back sooner.' : 'You can still practise every card in this deck.'}</p></div>
          <button className="btn primary lg" onClick={() => setMode(isQuiz ? 'quiz' : 'review')}>{isQuiz ? 'Start quiz' : due.length ? 'Study due cards' : 'Practise all cards'}</button></section>
        <section className="panel"><h3 className="past-title">{isQuiz ? 'Questions' : 'Cards'}</h3>
          {deck.items.map((c) => <div className="card-row" key={c.id}><b>{c.q}</b><span>{isQuiz ? c.options[c.answer] : c.a}</span></div>)}
          {!isQuiz && <>{adding ? <form className="add-cards" onSubmit={(e) => { e.preventDefault(); const cs = parseCardLines(more); if (cs.length) { actions.addCards(deck.id, cs); setMore(''); setAdding(false); notify(`${cs.length} card${cs.length === 1 ? '' : 's'} added`) } }}><textarea rows={4} autoFocus value={more} onChange={(e) => setMore(e.target.value)} placeholder="question :: answer (one per line)" /><div className="row-gap"><button className="btn primary sm" disabled={!parseCardLines(more).length}>Add cards</button><button type="button" className="btn ghost sm" onClick={() => setAdding(false)}>Cancel</button></div></form>
            : <button className="btn secondary sm" onClick={() => setAdding(true)}><Plus size={14} /> Add cards</button>}</>}
        </section></>}
    </>
  }
  return <>
    <PageHeading eyebrow="REMEMBER MORE, FORGET LESS" title="Flashcards & quizzes" subtitle={`Decks made by ${AI_NAME} from your PDFs, or typed by you. Spaced repetition shows each card just before you would forget it.`}
      action={<><button className="btn secondary" onClick={() => setAdding(true)}><Plus size={16} /> New deck</button><button className="btn primary" onClick={() => onPage(AI_NAME)}><Sparkles size={16} /> Create with {AI_NAME}</button></>} />
    <div className="deck-grid">{data.decks.map((d) => { const due = d.kind === 'quiz' ? null : dueCards(d).length, Icon = d.kind === 'quiz' ? ListChecks : Layers
      return <button className="panel deck-tile" key={d.id} onClick={() => setOpenId(d.id)}><div className="deck-ico"><Icon size={18} /></div><b>{d.title}</b><small>{d.items.length} {d.kind === 'quiz' ? 'questions' : 'cards'}</small>
        {d.kind === 'quiz' ? <span className="pill">{d.bestScore != null ? `Best ${d.bestScore}%` : 'Not taken'}</span> : <span className={`pill ${due ? 'hot' : ''}`}>{due ? `${due} due` : 'Up to date'}</span>}</button> })}</div>
    {!data.decks.length && <section className="panel"><Empty icon={Layers} text={`No decks yet. Attach a PDF in ${AI_NAME} and ask for flashcards or a quiz, or create a deck yourself.`} action={<button className="btn primary sm" onClick={() => onPage(AI_NAME)}><Sparkles size={14} /> Open {AI_NAME}</button>} />
    </section>}
    {adding && <NewDeck onSave={create} onClose={() => setAdding(false)} />}
  </>
}
