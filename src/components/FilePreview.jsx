import React, { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Loader2 } from 'lucide-react'
import { Modal } from './ui'
import { fmtSize } from '../lib/attachments'

// Look at an attached file: pictures full size, PDFs page by page, text in a box. Works from the original File while it is
// still in this browser; afterwards only the small saved thumbnail exists ("The original file isn't stored").
function PdfView({ file }) {
  const canvas = useRef(null), doc = useRef(null)
  const [page, setPage] = useState(1), [pages, setPages] = useState(0), [err, setErr] = useState(''), [busy, setBusy] = useState(true)
  useEffect(() => {
    let dead = false
    ;(async () => {
      try {
        const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/build/pdf.min.mjs'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
        if (dead) return; doc.current = pdf; setPages(pdf.numPages)
      } catch { if (!dead) setErr('Could not open this PDF.') }
    })()
    return () => { dead = true; doc.current?.destroy?.() }
  }, [file])
  useEffect(() => {
    if (!pages || !doc.current) return
    let dead = false, task
    ;(async () => {
      setBusy(true)
      try {
        const p = await doc.current.getPage(page), c = canvas.current; if (!c || dead) return
        const base = p.getViewport({ scale: 1 }), width = Math.min(820, (c.parentElement?.clientWidth || 700) - 4), vp = p.getViewport({ scale: width / base.width })
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        c.width = Math.round(vp.width * dpr); c.height = Math.round(vp.height * dpr); c.style.width = `${Math.round(vp.width)}px`
        task = p.render({ canvasContext: c.getContext('2d'), viewport: p.getViewport({ scale: (width / base.width) * dpr }) }); await task.promise
      } catch { /* cancelled */ }
      if (!dead) setBusy(false)
    })()
    return () => { dead = true; task?.cancel?.() }
  }, [page, pages])
  if (err) return <p className="muted-note">{err}</p>
  return <div className="pdf-view">
    <div className="pdf-bar"><button className="icon-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={18} /></button>
      <span>Page <b>{page}</b> of {pages || '…'}</span>
      <button className="icon-btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={18} /></button>
      {busy && <Loader2 size={15} className="spin" />}</div>
    <div className="pdf-canvas"><canvas ref={canvas} aria-label={`Page ${page}`} /></div></div>
}

export default function FilePreview({ file, onClose }) {
  // `file` = { name, kind, size?, pages?, words?, thumb?, file? (original File) }
  const f = file, orig = f.file
  const [url, setUrl] = useState(''), [text, setText] = useState('')
  const isImg = f.kind === 'image', isPdf = f.kind === 'pdf' || /\.pdf$/i.test(f.name)
  useEffect(() => {
    if (!orig) return
    const u = URL.createObjectURL(orig); setUrl(u)
    if (!isImg && !isPdf) orig.text().then((t) => setText(t.slice(0, 200000))).catch(() => {})
    return () => URL.revokeObjectURL(u)
  }, [orig, isImg, isPdf])
  const meta = [f.size ? fmtSize(f.size) : '', f.pages ? `${f.pages} pages` : '', f.words ? `${f.words.toLocaleString()} words` : ''].filter(Boolean).join(' · ')
  return <Modal title={f.name} wide onClose={onClose}>
    {meta && <p className="muted-note preview-meta">{meta}{f.condensed ? ' · condensed to fit' : ''}</p>}
    {orig && isImg && url && <img className="preview-img" src={url} alt={f.name} />}
    {orig && isPdf && <PdfView file={orig} />}
    {orig && !isImg && !isPdf && <pre className="preview-text">{text || 'Loading…'}</pre>}
    {!orig && <div className="preview-saved">
      {f.thumb ? <img className="preview-thumb" src={f.thumb} alt={`Small preview of ${f.name}`} /> : <div className="preview-icon"><FileText size={42} /></div>}
      <p className="muted-note">This is the small preview saved with your message. The original file isn’t stored, so attach it again if you want to look at it in full.</p></div>}
    {orig && url && <a className="btn secondary sm preview-open" href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open in a new tab</a>}
  </Modal>
}
