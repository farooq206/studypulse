import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bot, Brain, Check, FileText, Image as ImageIcon, Layers, ListChecks, Loader2, MessageSquarePlus, Mic, Paperclip, PanelLeftClose, PanelLeftOpen, Pencil, Send, ShieldCheck, Sparkles, Trash2, UploadCloud, X } from 'lucide-react'
import { useConfirm } from '../components/ui'
import { supabase } from '../supabase'
import { AI_NAME } from '../brand'
import { applyActions, buildContext, describeAction, offlineReply, parseActions } from '../lib/ai'
import { uid } from '../lib/dates'
import { condenseDocs, fmtSize, previewsOf, readAttachments } from '../lib/attachments'
import { parseDeck } from '../lib/decks'
import { speechSupported, useSpeech } from '../lib/speech'
import { usePrefs } from '../lib/prefs'
import FilePreview from '../components/FilePreview'

// Tiny, safe markdown: **bold**, "- " / "1. " lists, paragraphs. Nothing is injected as HTML.
const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p))
export function Markdown({ text }) {
  const out = []; let list = null
  const flush = () => { if (list) { out.push(list.ordered ? <ol key={out.length}>{list.items}</ol> : <ul key={out.length}>{list.items}</ul>); list = null } }
  text.split('\n').forEach((line, i) => {
    const m = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(line)
    if (m) { const ordered = !!m[2]; if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] } } list.items.push(<li key={i}>{inline(m[3])}</li>) }
    else { flush(); if (line.trim()) out.push(<p key={`p${i}`}>{inline(line)}</p>) }
  }); flush()
  return <>{out}</>
}

const SUGGESTIONS = [
  ['Plan my day', 'Plan my day'], ['Summarize my week', 'Summarize my week and how I improved'],
  ['Add a task', 'Add a task to revise chapter 3 for tomorrow'], ['Log my study', 'Log 45 minutes of studying today'],
  ['Explain a topic', 'Explain a topic to me'],
]
const ACTIVE_KEY = 'studypulse-active-chat'
const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d` }

const MAX_CHARS = 20000     // typed message (the server allows the same)
const PASTE_TO_FILE = 8000  // a bigger paste becomes an attachment, so nothing is ever cut off
const DEFAULT_ASK = 'Please analyze the attached material. Summarize it and tell me how much time I need to study it completely.'
const isWide = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)').matches
const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n))

// Files sent in this browser session keep their original File here, so they can be opened full size afterwards.
const SENT = new Map() // messageId -> [{name, file}]

function FileChip({ f, onRemove, onOpen, busy }) {
  const Icon = f.kind === 'image' ? ImageIcon : FileText
  const meta = f.kind === 'image' ? (f.size ? fmtSize(f.size) : 'image') : [f.pages ? `${f.pages} page${f.pages === 1 ? '' : 's'}` : null, f.words ? `${k(f.words)} words` : null, f.condensed ? 'condensed' : null].filter(Boolean).join(' · ')
  const body = <>{f.thumb ? <img className="file-thumb" src={f.thumb} alt="" /> : <Icon size={15} />}<span className="file-name">{f.name}</span>{meta && <small>{meta}</small>}</>
  return <span className="file-chip" title={f.name}>{onOpen ? <button type="button" className="file-open" onClick={() => onOpen(f)} aria-label={`Preview ${f.name}`}>{body}</button> : body}{onRemove && <button type="button" className="icon-btn" onClick={onRemove} disabled={busy} aria-label={`Remove ${f.name}`}><X size={13} /></button>}</span>
}

// A flashcard deck / quiz written by Study Pilote. Saving is the student's choice.
function DeckCard({ msg, deck, data, actions, onOpenDeck, notify }) {
  const saved = data.decks.find((d) => d.id === msg.meta?.deckSaved)
  const Icon = deck.kind === 'quiz' ? ListChecks : Layers
  const save = () => { const d = actions.addDeck(deck); if (!d) return null; actions.setMessageMeta(msg.id, { deckSaved: d.id }); return d }
  return <div className="deck-card"><div className="deck-ico"><Icon size={18} /></div>
    <div className="deck-info"><b>{deck.title}</b><small>{deck.items.length} {deck.kind === 'quiz' ? 'quiz questions' : 'flashcards'}</small></div>
    <div className="deck-actions">
      <button className="btn primary sm" onClick={() => { const d = saved || save(); if (d) onOpenDeck(d.id) }}>Study now</button>
      {saved ? <span className="deck-saved"><Check size={14} /> Saved</span> : <button className="btn secondary sm" onClick={() => { if (save()) notify('Deck saved to Flashcards') }}>Save to my decks</button>}</div></div>
}

// The approval card: nothing in it happens until the student presses Approve.
function ApprovalCard({ msg, parsed, data, getData, actions, notify }) {
  const items = useMemo(() => parsed.map((a) => ({ a, d: describeAction(a, data) })), [parsed, data])
  const [picked, setPicked] = useState(() => new Set(items.map((_, i) => i).filter((i) => items[i].d.ok)))
  const [busy, setBusy] = useState(false)
  const status = msg.meta?.actionsStatus
  const toggle = (i) => setPicked((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n })
  const approve = async () => {
    setBusy(true)
    const list = items.filter((_, i) => picked.has(i)).map((x) => x.a)
    const r = await applyActions(list, actions, getData)
    await actions.setMessageMeta(msg.id, { actionsStatus: 'applied', applied: r.applied, skipped: r.skipped })
    setBusy(false); notify(`${r.applied} change${r.applied === 1 ? '' : 's'} applied${r.skipped ? ` · ${r.skipped} skipped` : ''}`)
  }
  if (status === 'applied') return <div className="approval done"><Check size={15} /> {msg.meta.applied} change{msg.meta.applied === 1 ? '' : 's'} applied{msg.meta.skipped ? ` · ${msg.meta.skipped} skipped` : ''}</div>
  if (status === 'dismissed') return <div className="approval dismissed"><X size={15} /> Proposed changes dismissed — nothing was changed.</div>
  const n = picked.size, hasDanger = items.some((x, i) => picked.has(i) && x.d.danger)
  return <div className="approval">
    <div className="approval-head"><ShieldCheck size={16} /><div><b>{items.length} proposed change{items.length === 1 ? '' : 's'}</b><small>Nothing is changed until you approve.</small></div></div>
    <ul>{items.map(({ a, d }, i) => <li key={i} className={`${d.danger ? 'danger' : ''} ${d.ok ? '' : 'bad'}`}>
      <input type="checkbox" checked={picked.has(i)} disabled={!d.ok || busy} onChange={() => toggle(i)} aria-label={d.title} />
      <div><b>{d.title}</b>{d.detail && <small>{d.detail}</small>}</div><span className={`kind ${d.kind}`}>{d.danger ? 'Deletes' : d.kind === 'add' ? 'Adds' : d.kind === 'memory' ? 'Memory' : d.kind === 'check' ? 'Check-in' : 'Edits'}</span></li>)}</ul>
    <div className="approval-actions">
      <button className={`btn ${hasDanger ? 'danger' : 'primary'} sm`} disabled={!n || busy} onClick={approve}><Check size={14} /> {busy ? 'Applying…' : `Approve ${n} change${n === 1 ? '' : 's'}`}</button>
      <button className="btn ghost sm" disabled={busy} onClick={() => actions.setMessageMeta(msg.id, { actionsStatus: 'dismissed' })}>Dismiss</button></div>
  </div>
}

export default function StudyPilote({ data, getData, actions, remoteMode, openMemory, notify, onOpenDeck }) {
  const prefs = usePrefs(), [preview, setPreview] = useState(null), [progress, setProgress] = useState(null)
  const confirm = useConfirm()
  const [activeId, setActiveId] = useState(() => { try { return localStorage.getItem(ACTIVE_KEY) || null } catch { return null } })
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [rename, setRename] = useState(null)
  const [side, setSide] = useState(isWide)                  // chat list open/closed (button in the header)
  const [files, setFiles] = useState({ docs: [], images: [] }), [reading, setReading] = useState(false), [notes, setNotes] = useState([]), [drag, setDrag] = useState(false)
  const end = useRef(null), feedRef = useRef(null), inputRef = useRef(null), fileRef = useRef(null), dragDepth = useRef(0)
  const convs = data.aiConversations
  const active = convs.find((c) => c.id === activeId) || null
  const msgs = useMemo(() => data.aiMessages.filter((m) => m.conversationId === active?.id), [data.aiMessages, active])
  const first = data.profile.name.split(' ')[0]
  const attached = files.docs.length + files.images.length
  useEffect(() => { try { active ? localStorage.setItem(ACTIVE_KEY, active.id) : localStorage.removeItem(ACTIVE_KEY) } catch { /* ignore */ } }, [active])
  useEffect(() => { const f = feedRef.current; if (f) f.scrollTop = f.scrollHeight }, [msgs.length, busy, active?.id])
  // The message box grows with the text (up to a limit, then it scrolls).
  useLayoutEffect(() => { const el = inputRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 240) + 'px' }, [text])
  const closeIfNarrow = () => { if (!isWide()) setSide(false) }
  const select = (id) => { setActiveId(id); setError(''); closeIfNarrow() }
  const newChat = () => { setActiveId(null); setError(''); closeIfNarrow(); setText(''); setFiles({ docs: [], images: [] }); setNotes([]); setTimeout(() => inputRef.current?.focus(), 0) }

  const addFiles = async (list) => {
    if (!list?.length || busy) return
    setReading(true); setNotes([])
    const r = await readAttachments(list, files, { onProgress: setProgress })
    setProgress(null)
    setFiles((f) => ({ docs: [...f.docs, ...r.docs], images: [...f.images, ...r.images] })); setNotes(r.notes); setReading(false)
  }
  const onPaste = (e) => {
    const cd = e.clipboardData; if (!cd) return
    if (cd.files?.length) { e.preventDefault(); addFiles(cd.files); return }
    const t = cd.getData('text')
    if (t.length > PASTE_TO_FILE) { e.preventDefault(); addFiles([new File([t], `Pasted text ${files.docs.length + 1}.txt`, { type: 'text/plain' })]); notify('Long text attached as a file so nothing is cut off') }
  }
  const dragProps = {
    onDragEnter: (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); dragDepth.current++; setDrag(true) } },
    onDragOver: (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault() },
    onDragLeave: () => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDrag(false) },
    onDrop: (e) => { e.preventDefault(); dragDepth.current = 0; setDrag(false); addFiles(e.dataTransfer.files) },
  }

  const send = async (msg) => {
    const typed = (msg ?? text).trim(), sent = files
    const m = typed || (sent.docs.length || sent.images.length ? DEFAULT_ASK : '')
    if (!m || busy || reading) return
    speech.stop()
    if (m.length > MAX_CHARS) { setError(`That message is ${m.length - MAX_CHARS} characters over the limit. Attach it as a file instead.`); return }
    setText(''); setError(''); setNotes([]); setFiles({ docs: [], images: [] }); setBusy(true)
    const packed = condenseDocs(sent.docs)
    const meta = { files: [...packed.docs.map((d, i) => ({ name: d.name, kind: sent.docs[i].kind, pages: d.pages, words: d.words, condensed: d.condensed, thumb: sent.docs[i].thumb || undefined })), ...sent.images.map((i) => ({ name: i.name, kind: 'image', thumb: i.thumb || undefined }))] }
    const restore = () => { setText(typed); setFiles(sent) }
    try {
      let cid = active?.id
      if (!cid) { const c = await actions.createConversation(m.length > 44 ? m.slice(0, 43).replace(/\s+\S*$/, '') + '…' : m); cid = c.id; setActiveId(cid) }
      const id = uid()
      const keep = [...sent.docs, ...sent.images].filter((f) => f.file).map((f) => ({ name: f.name, file: f.file })); if (keep.length) SENT.set(id, keep)
      actions.pushAiMessage({ id, conversationId: cid, role: 'user', content: m, createdAt: new Date().toISOString(), meta: meta.files.length ? meta : {} })
      if (!remoteMode) {
        await new Promise((r) => setTimeout(r, 450))
        actions.pushAiMessage({ id: uid(), conversationId: cid, role: 'assistant', content: offlineReply(m, getData(), sent.docs), createdAt: new Date().toISOString(), meta: {} })
      } else {
        const body = { message: m, messageId: id, conversationId: cid, context: buildContext(getData()),
          documents: packed.docs.map(({ name, pages, text: t, words, condensed }) => ({ name, pages, text: t, words, condensed })), previews: previewsOf(sent), images: sent.images.map(({ name, mime, data: d }) => ({ name, mime, data: d })) }
        const { data: res, error: err } = await supabase.functions.invoke('ai-assistant', { body })
        if (err) {
          let msgText = `Could not reach ${AI_NAME}. Make sure the ai-assistant function is deployed (see README).`, stored = false
          try { const j = await err.context.json(); if (j?.error) msgText = j.error; stored = !!j?.userMessage } catch { /* network error */ }
          if (!stored) { actions.dropAiMessage(id); restore() }
          setError(msgText)
        } else actions.pushAiMessage({ id: res.assistantMessage.id, conversationId: cid, role: 'assistant', content: res.reply, createdAt: res.assistantMessage.created_at, meta: {} })
      }
    } catch (e) { setError(e?.message || 'Something went wrong.'); restore() }
    setBusy(false)
  }
  const del = async (c) => { if (await confirm({ title: 'Delete chat?', message: `“${c.title}” and its messages will be deleted.`, confirmLabel: 'Delete', danger: true })) { if (c.id === activeId) setActiveId(null); actions.deleteConversation(c.id) } }
  const speech = useSpeech({ lang: prefs.lang, getText: () => inputRef.current?.value || '', onText: setText })
  const over = text.length > MAX_CHARS, canSend = !busy && !reading && !over && (text.trim() || attached)

  return <div className={`mentora ${side ? 'side-open' : 'side-closed'}`}>
    <aside className={`m-side ${side ? 'open' : ''}`} aria-hidden={!side}>
      <button className="btn primary m-new" onClick={newChat}><MessageSquarePlus size={16} /> New chat</button>
      <div className="m-list-label">Chats</div>
      <div className="m-list">{convs.map((c) => <div key={c.id} className={`m-item ${c.id === active?.id ? 'on' : ''}`}>
        {rename === c.id ? <form onSubmit={(e) => { e.preventDefault(); actions.renameConversation(c.id, e.target.t.value); setRename(null) }}><input name="t" autoFocus defaultValue={c.title} onBlur={() => setRename(null)} maxLength={80} aria-label="Chat title" /></form>
          : <button className="m-open" onClick={() => select(c.id)}><span>{c.title}</span><small>{ago(c.updatedAt)}</small></button>}
        <div className="m-item-btns"><button className="icon-btn" aria-label="Rename chat" onClick={() => setRename(c.id)}><Pencil size={13} /></button><button className="icon-btn" aria-label="Delete chat" onClick={() => del(c)}><Trash2 size={13} /></button></div></div>)}
        {!convs.length && <p className="m-empty">Your chats will appear here.</p>}</div>
      <button className="m-memory" onClick={openMemory}><Brain size={16} /><span><b>Memory</b><small>{data.aiMemory.length} saved · shared by all chats</small></span></button>
    </aside>
    {side && <div className="m-scrim" onClick={() => setSide(false)} />}

    <section className="m-main" {...dragProps}>
      {drag && <div className="m-drop"><UploadCloud size={34} /><b>Drop to attach</b><small>PDF, images or text files</small></div>}
      <header className="m-head">
        <button className="icon-btn m-toggle" onClick={() => setSide((v) => !v)} aria-label={side ? 'Hide chats' : 'Show chats'} aria-expanded={side} title={side ? 'Hide chats' : 'Show chats'}>{side ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}</button>
        <div className="m-title"><div className="coach-bot sm"><Sparkles size={14} /></div><div><b>{active?.title || 'New chat'}</b><small>{AI_NAME} · reads your PDFs &amp; images, remembers your chats, changes things only with your approval</small></div></div>
        <button className="btn secondary sm" onClick={newChat}><MessageSquarePlus size={14} /> New chat</button>
      </header>
      <div className="m-feed" aria-live="polite" ref={feedRef}>
        {!msgs.length && <div className="m-welcome"><div className="coach-bot"><Bot size={26} /></div><h3>Hi {first}, I’m {AI_NAME}.</h3>
          <p>I can see your tasks, deadlines, habits, streaks, skills and focus time. Attach PDFs, photos of notes or long text and I’ll read them, answer your questions and tell you how long your syllabus will take. I always ask before changing anything.{!remoteMode && ' (Demo mode: simple offline answers only.)'}</p>
          <div className="chips center">{SUGGESTIONS.map(([l, q]) => <button className="chip" key={l} onClick={() => send(q)}>{l}</button>)}
            <button className="chip" onClick={() => fileRef.current?.click()}><Paperclip size={13} /> Attach syllabus PDFs</button>
            <button className="chip" onClick={() => send('Make flashcards about the most important topics I am studying')}><Layers size={13} /> Make flashcards</button>
            <button className="chip" onClick={() => send('Quiz me with 10 multiple-choice questions on my weakest topic')}><ListChecks size={13} /> Quiz me</button></div></div>}
        {msgs.map((m) => {
          if (m.role === 'user') return <div className="msg me" key={m.id}><div className="bubble">{m.content}{m.meta?.files?.length > 0 && <div className="bubble-files">{m.meta.files.map((f, i) => <FileChip key={i} f={f} onOpen={(x) => setPreview({ ...x, file: SENT.get(m.id)?.find((s) => s.name === x.name)?.file })} />)}</div>}</div></div>
          const { text: body0, actions: acts } = parseActions(m.content), { deck, text: body } = parseDeck(body0)
          return <div className="msg ai" key={m.id}><div className="coach-bot sm"><Sparkles size={14} /></div><div className="bubble"><Markdown text={body} />
            {deck && <DeckCard msg={m} deck={deck} data={data} actions={actions} onOpenDeck={onOpenDeck} notify={notify} />}
            {acts.length > 0 && <ApprovalCard msg={m} parsed={acts} data={data} getData={getData} actions={actions} notify={notify} />}</div></div> })}
        {busy && <div className="msg ai"><div className="coach-bot sm"><Sparkles size={14} /></div><div className="bubble typing" aria-label={`${AI_NAME} is thinking`}><i /><i /><i /></div></div>}
        {error && <div className="coach-error" role="alert">{error}</div>}
        <div ref={end} />
      </div>
      <form className="m-input" onSubmit={(e) => { e.preventDefault(); send() }}>
        {(attached > 0 || reading || notes.length > 0) && <div className="m-attachments">
          {files.docs.map((d, i) => <FileChip key={'d' + i} f={d} busy={busy} onOpen={setPreview} onRemove={() => setFiles((f) => ({ ...f, docs: f.docs.filter((_, j) => j !== i) }))} />)}
          {files.images.map((im, i) => <FileChip key={'i' + i} f={{ ...im, kind: 'image' }} busy={busy} onOpen={setPreview} onRemove={() => setFiles((f) => ({ ...f, images: f.images.filter((_, j) => j !== i) }))} />)}
          {reading && <span className="file-chip reading"><Loader2 size={15} className="spin" /> {progress?.page ? `Reading “${progress.name.length > 24 ? progress.name.slice(0, 23) + '…' : progress.name}” — page ${progress.page}/${progress.pages}` : 'Reading files…'}</span>}
          {attached > 0 && !busy && <span className="quick-asks"><button type="button" className="chip sm" onClick={() => send('Make flashcards from the attached files')}><Layers size={12} /> Flashcards from these</button><button type="button" className="chip sm" onClick={() => send('Make a 10-question multiple-choice quiz from the attached files')}><ListChecks size={12} /> Quiz me on these</button></span>}
          {notes.map((n, i) => <p className="attach-note" key={i} role="status">{n}</p>)}
        </div>}
        <div className={`m-box ${over ? 'over' : ''}`}>
          <input ref={fileRef} type="file" hidden multiple accept="application/pdf,.pdf,image/*,text/plain,.txt,.md,.csv,.json" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <button type="button" className="icon-btn m-attach" onClick={() => fileRef.current?.click()} disabled={busy || reading} aria-label="Attach PDF, image or text file" title="Attach PDF, image or text file"><Paperclip size={19} /></button>
          <textarea ref={inputRef} rows={1} value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} placeholder={attached ? 'Ask something about the attached files, or just press send…' : `Message ${AI_NAME}…`} aria-label={`Message ${AI_NAME}`} />
          {speechSupported() ? <button type="button" className={`icon-btn m-mic ${speech.listening ? 'on' : ''}`} onClick={speech.toggle} disabled={busy} aria-pressed={speech.listening} aria-label={speech.listening ? 'Stop voice input' : 'Speak your message'} title={speech.listening ? 'Stop listening' : 'Speak your message'}><Mic size={19} /></button>
            : <button type="button" className="icon-btn m-mic" disabled title="Voice input isn’t supported in this browser (try Chrome or Edge)" aria-label="Voice input not supported"><Mic size={19} /></button>}
          <button className="btn primary m-send" disabled={!canSend} aria-label="Send"><Send size={16} /></button>
        </div>
        {speech.listening && <p className="m-count listening"><i className="rec-dot" /> Listening… speak now. Press the microphone again to stop.</p>}
        {speech.error && <p className="m-count bad" role="alert">{speech.error}</p>}
        {text.length > 12000 && <p className={`m-count ${over ? 'bad' : ''}`}>{text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters{over ? ' — too long, attach it as a file instead' : ''}</p>}
      </form>
      {preview && <FilePreview file={preview} onClose={() => setPreview(null)} />}
      <p className="m-foot">{AI_NAME} can make mistakes. Check important details. Changes only happen when you approve them.</p>
    </section>
  </div>
}
