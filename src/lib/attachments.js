// Reads files the student attaches to a chat, in the browser, so nothing is uploaded to a file server.
//  • PDF  → text of every page (pdf.js, loaded only when needed). Scanned PDFs with no text are sent as page pictures.
//  • Image → shrunk to a JPEG so it is small enough to send.
//  • Text / Markdown / CSV / JSON → read as text.
export const LIMITS = {
  files: 20,                       // files per message
  bytes: 200 * 1024 * 1024,        // per file (a few hundred pages of a textbook is ~20-60 MB)
  readChars: 4_000_000,            // the most text kept per file while reading (a very long book)
  budgetChars: 600_000,            // text sent per message; bigger material is condensed evenly (see condenseDocs)
  images: 8, scanPages: 8,
}
const TEXT_EXT = /\.(txt|md|markdown|csv|json|tex|rtf|log)$/i
const tick = () => new Promise((r) => setTimeout(r, 0)) // lets the page redraw while a big file is read

export const wordCount = (t) => (t.match(/\S+/g) || []).length
export const fmtSize = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : b < 1024 ** 3 ? `${(b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} MB` : `${(b / 1024 ** 3).toFixed(1)} GB`)

function blobToB64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob) })
}
function drawToJpeg(source, w0, h0, max, quality) {
  const k = Math.min(1, max / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(source, 0, 0, w, h)
  return new Promise((r) => c.toBlob(r, 'image/jpeg', quality))
}
async function shrinkImage(source, name, max = 1400, quality = 0.78) {
  const isCanvas = typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement
  const bmp = isCanvas ? source : await createImageBitmap(source)
  const blob = await drawToJpeg(bmp, bmp.width, bmp.height, max, quality); bmp.close?.()
  return { name, mime: 'image/jpeg', data: await blobToB64(blob) }
}
/** ~120px JPEG data URL (a few KB). Stored with the message so the file can still be recognised after a reload. */
export async function makeThumb(source) {
  try {
    const isCanvas = source instanceof HTMLCanvasElement, bmp = isCanvas ? source : await createImageBitmap(source)
    const blob = await drawToJpeg(bmp, bmp.width, bmp.height, 120, 0.6); bmp.close?.()
    const b = await blobToB64(blob); return b.length <= 30000 ? `data:image/jpeg;base64,${b}` : ''
  } catch { return '' }
}

async function loadPdf(file) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/build/pdf.min.mjs'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
}
async function renderPage(page, scale) {
  const vp = page.getViewport({ scale }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height)
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c
}

async function readPdf(file, onProgress) {
  const pdf = await loadPdf(file), parts = []; let chars = 0, stopped = false
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i), tc = await page.getTextContent()
    const t = tc.items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join(' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
    parts.push(t); chars += t.length; page.cleanup?.()
    if (chars > LIMITS.readChars) { stopped = true; break }
    if (i % 10 === 0) { onProgress?.({ name: file.name, page: i, pages: pdf.numPages }); await tick() }
  }
  const text = parts.map((t, i) => (t ? `[Page ${i + 1}]\n${t}` : '')).filter(Boolean).join('\n\n')
  const thumb = await makeThumb(await renderPage(await pdf.getPage(1), 0.4)).catch(() => '')
  if (text.replace(/\[Page \d+\]/g, '').trim().length >= 40 * Math.max(1, Math.min(pdf.numPages, 5))) return { pages: pdf.numPages, text, images: [], thumb, stopped }
  // Little or no text: probably a scan. Send the first pages as pictures instead.
  const images = []
  for (let i = 1; i <= Math.min(pdf.numPages, LIMITS.scanPages); i++) {
    onProgress?.({ name: file.name, page: i, pages: Math.min(pdf.numPages, LIMITS.scanPages), scan: true })
    images.push(await shrinkImage(await renderPage(await pdf.getPage(i), 1.4), `${file.name} p${i}`, 1300, 0.72))
  }
  return { pages: pdf.numPages, text, images, scanned: true, thumb }
}

/** Turns picked files into { docs, images, notes }. Never throws: problems become notes for the student.
 *  Each entry keeps its original `file` (for the preview) and a small `thumb`. */
export async function readAttachments(fileList, existing = { docs: [], images: [] }, { onProgress } = {}) {
  const docs = [], images = [], notes = []
  let count = existing.docs.length + existing.images.length
  for (const file of Array.from(fileList)) {
    if (count >= LIMITS.files) { notes.push(`Only ${LIMITS.files} files per message — “${file.name}” was skipped.`); continue }
    if (file.size > LIMITS.bytes) { notes.push(`“${file.name}” is ${fmtSize(file.size)}; the biggest file allowed is ${fmtSize(LIMITS.bytes)}.`); continue }
    onProgress?.({ name: file.name })
    try {
      if (file.type.startsWith('image/')) {
        if (existing.images.length + images.length >= LIMITS.images) { notes.push(`Up to ${LIMITS.images} images per message — “${file.name}” was skipped.`); continue }
        images.push({ ...(await shrinkImage(file, file.name)), size: file.size, file, thumb: await makeThumb(file) }); count++
      } else if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const r = await readPdf(file, onProgress)
        if (r.images.length) {
          if (existing.images.length + images.length + r.images.length > LIMITS.images) { notes.push(`“${file.name}” looks scanned (no selectable text) and is too long to send as pictures. Attach fewer pages as images.`); continue }
          images.push(...r.images.map((im, i) => ({ ...im, size: 0, file: i === 0 ? file : undefined, thumb: i === 0 ? r.thumb : '' })))
          notes.push(`“${file.name}” has no selectable text, so its first ${r.images.length} page(s) are sent as pictures.`)
        }
        if (r.text.trim()) {
          if (r.stopped) notes.push(`“${file.name}” is extremely long, so only its first ${r.pages ? 'pages' : 'part'} (about ${Math.round(LIMITS.readChars / 1000)}k characters) were read.`)
          docs.push({ name: file.name, kind: 'pdf', pages: r.pages, text: r.text, words: wordCount(r.text), size: file.size, file, thumb: r.thumb })
        } else if (!r.images.length) notes.push(`“${file.name}” has no readable text.`)
        count++
      } else if (file.type.startsWith('text/') || file.type === 'application/json' || TEXT_EXT.test(file.name)) {
        const raw = (await file.text()).slice(0, LIMITS.readChars)
        if (!raw.trim()) { notes.push(`“${file.name}” is empty.`); continue }
        docs.push({ name: file.name, kind: 'text', text: raw, words: wordCount(raw), size: file.size, file, thumb: '' }); count++
      } else notes.push(`“${file.name}” is not supported. Use PDF, images (JPG/PNG/WebP), or text files.`)
    } catch (e) { notes.push(`Could not read “${file.name}”${/password|encrypt/i.test(e?.message || '') ? ' (it is password protected)' : ''}.`) }
  }
  return { docs, images, notes }
}

const pagesOf = (d) => { const parts = d.text.split(/\n\n(?=\[Page \d+\])/); if (parts.length > 1 || /^\[Page \d+\]/.test(d.text)) return parts; const out = []; for (let i = 0; i < d.text.length; i += 2500) out.push(d.text.slice(i, i + 2500)); return out }
/**
 * Fits the attached text into `budget` characters WITHOUT dropping whole documents or the end of a book:
 * every page keeps its first `cap` characters (short pages stay complete), where `cap` is the largest value that still fits.
 * Returns docs ready to send ({name, pages, text, words, condensed}).
 */
export function condenseDocs(docs, budget = LIMITS.budgetChars) {
  const total = docs.reduce((t, d) => t + d.text.length, 0)
  const out = docs.map(({ name, pages, text, words }) => ({ name, pages, text, words: words ?? wordCount(text) }))
  if (total <= budget) return { docs: out, condensed: false, total }
  const chunks = docs.map(pagesOf); let lo = 0, hi = Math.max(...chunks.flat().map((c) => c.length))
  const used = (cap) => chunks.reduce((t, cs) => t + cs.reduce((u, c) => u + Math.min(c.length, cap), 0), 0)
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (used(mid) <= budget) lo = mid; else hi = mid - 1 }
  const cap = Math.max(40, lo)
  out.forEach((d, i) => { d.text = chunks[i].map((c) => (c.length > cap ? c.slice(0, cap) + ' …' : c)).join('\n\n'); d.condensed = true })
  return { docs: out, condensed: true, total }
}
/** Small previews to store with a sent message: [{name, thumb}]. */
export const previewsOf = ({ docs, images }) => [...docs, ...images].filter((f) => f.thumb).map((f) => ({ name: f.name, thumb: f.thumb }))

/** Rule-of-thumb study time for attached documents (the same method the AI is told to use). */
export function estimateStudy(docs, dailyMinutes = 120) {
  const rows = docs.map((d) => {
    const pages = d.pages || Math.max(1, Math.round(d.words / 300))
    const density = d.words / pages > 450 ? 5 : d.words / pages > 250 ? 3 : 2.5 // minutes per page
    const minutes = Math.round(pages * density * 1.4)
    return { name: d.name, pages, words: d.words, minutes }
  })
  const total = rows.reduce((t, r) => t + r.minutes, 0)
  return { rows, totalMinutes: total, days: Math.ceil(total / Math.max(30, dailyMinutes)) }
}
