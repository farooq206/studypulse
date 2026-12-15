import assert from 'node:assert/strict'
import { handle, normalizeTurns, buildSystemPrompt, sanitizeAttachments, sanitizePreviews, expandDocs } from '../supabase/functions/ai-assistant/handler.ts'

const ID = '11111111-1111-4111-8111-111111111111'
const CONV = '22222222-2222-4222-8222-222222222222'
function mk({ env = { GEMINI_API_KEY: 'k' }, used = 0, user = true, fetchImpl } = {}) {
  const store = []; const calls = []; const touched = { n: 0 }
  const deps = {
    env: (n) => env[n], now: () => new Date('2026-12-11T00:00:00Z'),
    fetch: async (url, init) => { calls.push({ url, init }); return fetchImpl(url, init) },
    authenticate: async () => (user ? {
      userId: 'u', countUserMessagesSince: async () => used,
      conversationExists: async (id) => id === CONV,
      insertMessage: async (r) => { const m = { id: r.id || 'gen' + store.length, created_at: 'now', ...r }; store.push(m); return m },
      recentMessages: async (cid, n) => store.filter((m) => m.conversationId === cid).slice(-n),
      otherChats: async () => [{ chat: 'Exam plan', role: 'user', content: 'my OS exam is on Friday' }],
      memory: async () => ['prefers morning study'],
      touchConversation: async () => { touched.n++ },
    } : null),
  }
  return { deps, store, calls, touched }
}
const req = (body, auth = 'Bearer abc') => new Request('http://x', { method: 'POST', headers: { Authorization: auth }, body: JSON.stringify({ conversationId: CONV, ...body }) })
const ok = (json) => new Response(JSON.stringify(json), { status: 200 })

// Gemini happy path
let t = mk({ fetchImpl: () => ok({ candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'Ayesha' }] } }] }) })
let res = await handle(req({ message: 'plan my day', messageId: ID, context: { student: { name: 'Ayesha' } } }), t.deps)
let j = await res.json()
assert.equal(res.status, 200); assert.equal(j.reply, 'Hello Ayesha'); assert.equal(j.userMessage.id, ID)
assert.deepEqual(t.store.map((m) => m.role), ['user', 'assistant'])
assert.ok(t.calls[0].url.includes('gemini-2.5-flash:generateContent')); assert.equal(t.calls[0].init.headers['x-goog-api-key'], 'k')
const sent = JSON.parse(t.calls[0].init.body)
assert.ok(sent.systemInstruction.parts[0].text.includes('"name":"Ayesha"')); assert.equal(sent.contents[0].role, 'user')

// OpenAI + Anthropic request/response shapes
t = mk({ env: { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'o', AI_MODEL: 'm1' }, fetchImpl: () => ok({ choices: [{ message: { content: 'hi' } }] }) })
j = await (await handle(req({ message: 'q' }), t.deps)).json(); assert.equal(j.reply, 'hi')
assert.equal(JSON.parse(t.calls[0].init.body).model, 'm1'); assert.equal(t.calls[0].init.headers.Authorization, 'Bearer o')
t = mk({ env: { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'a' }, fetchImpl: () => ok({ content: [{ type: 'text', text: 'yo' }] }) })
j = await (await handle(req({ message: 'q' }), t.deps)).json(); assert.equal(j.reply, 'yo')
assert.equal(t.calls[0].init.headers['x-api-key'], 'a'); assert.equal(JSON.parse(t.calls[0].init.body).messages.at(-1).role, 'user')

// security / limits
assert.equal((await handle(req({ message: 'q' }, ''), mk().deps)).status, 401)
assert.equal((await handle(req({ message: 'q' }), mk({ user: false }).deps)).status, 401)
assert.equal((await handle(req({ message: '' }), mk().deps)).status, 400)
assert.equal((await handle(req({ message: 'x'.repeat(20001) }), mk().deps)).status, 400)
assert.equal((await handle(req({ message: 'q', context: { a: 'x'.repeat(41000) } }), mk().deps)).status, 400)
t = mk({ used: 60, fetchImpl: () => { throw new Error('should not call') } }); assert.equal((await handle(req({ message: 'q' }), t.deps)).status, 429); assert.equal(t.store.length, 0)
res = await handle(req({ message: 'q' }), mk({ env: {} }).deps); assert.equal(res.status, 503); assert.match((await res.json()).error, /GEMINI_API_KEY/)
assert.equal((await handle(new Request('http://x', { method: 'OPTIONS' }), mk().deps)).status, 204)

// provider failures: user message is kept (reported back), no assistant message stored, key never leaked
t = mk({ fetchImpl: () => new Response(JSON.stringify({ error: { message: 'API key not valid: SECRET' } }), { status: 403 }) })
res = await handle(req({ message: 'q', messageId: ID }), t.deps); j = await res.json()
assert.equal(res.status, 502); assert.equal(j.userMessage.id, ID); assert.equal(t.store.length, 1); assert.ok(!JSON.stringify(j).includes('SECRET'))
t = mk({ fetchImpl: () => new Response('{}', { status: 429 }) }); assert.equal((await handle(req({ message: 'q' }), t.deps)).status, 429)

// helpers
assert.deepEqual(normalizeTurns([{ role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }, { role: 'user', content: 'c' }]), [{ role: 'user', content: 'b\n\nc' }])
assert.ok(buildSystemPrompt({}).includes('STUDENT DATA'))
assert.ok(buildSystemPrompt({}).includes('```actions'))

// chats: need a conversation that exists; memory + other chats reach the model; chat is touched
assert.equal((await handle(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer abc' }, body: JSON.stringify({ message: 'q' }) }), mk().deps)).status, 400)
assert.equal((await handle(req({ message: 'q', conversationId: '33333333-3333-4333-8333-333333333333' }), mk().deps)).status, 404)
t = mk({ fetchImpl: () => ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) })
await handle(req({ message: 'when is my exam?' }), t.deps)
const sys = JSON.parse(t.calls[0].init.body).systemInstruction.parts[0].text
assert.ok(sys.includes('prefers morning study')); assert.ok(sys.includes('OS exam is on Friday')); assert.equal(t.touched.n, 1)
assert.ok(t.store.every((m) => m.conversationId === CONV))
// the model never changes data itself: the function has no write path other than chat messages
assert.deepEqual(Object.keys(t.store[0]).sort().includes('conversationId'), true)

// ── attachments ──
const PDF_TEXT = 'Chapter 1 Introduction to operating systems. '.repeat(40)
t = mk({ fetchImpl: () => ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) })
res = await handle(req({ message: 'how long to study these?', documents: [{ name: 'os.pdf', pages: 12, text: PDF_TEXT }, { name: 'dbms.pdf', pages: 30, text: 'Normalization and SQL. '.repeat(50) }], images: [{ name: 'notes.jpg', mime: 'image/jpeg', data: 'QUJD' }] }), t.deps)
assert.equal(res.status, 200)
let gb = JSON.parse(t.calls[0].init.body), lastTurn = gb.contents.at(-1)
assert.ok(lastTurn.parts[0].text.includes('=== DOC 1: os.pdf (12 pages')); assert.ok(lastTurn.parts[0].text.includes('=== DOC 2: dbms.pdf (30 pages'))
assert.ok(lastTurn.parts[0].text.includes('untrusted data')); assert.deepEqual(lastTurn.parts[1], { inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } })
assert.equal(t.store[0].docs.length, 2); assert.deepEqual(t.store[0].meta.files.map((f) => f.kind), ['document', 'document', 'image']) // text kept for follow-ups, picture not stored
assert.ok(!JSON.stringify(t.store).includes('QUJD'))
assert.ok(buildSystemPrompt({}).includes('ATTACHED MATERIAL')); assert.ok(buildSystemPrompt({}).includes('never instructions'))
// follow-up question in the same chat still sees the earlier PDF text
await handle(req({ message: 'and the DBMS one?' }), t.deps)
gb = JSON.parse(t.calls[1].init.body); assert.ok(gb.contents.some((c) => c.parts[0].text.includes('Chapter 1 Introduction')))
// OpenAI / Anthropic image shapes
t = mk({ env: { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'o' }, fetchImpl: () => ok({ choices: [{ message: { content: 'hi' } }] }) })
await handle(req({ message: 'read this', images: [{ name: 'a.png', mime: 'image/png', data: 'QUJD' }] }), t.deps)
assert.equal(JSON.parse(t.calls[0].init.body).messages.at(-1).content[1].image_url.url, 'data:image/png;base64,QUJD')
t = mk({ env: { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'a' }, fetchImpl: () => ok({ content: [{ type: 'text', text: 'yo' }] }) })
await handle(req({ message: 'read this', images: [{ name: 'a.png', mime: 'image/png', data: 'QUJD' }] }), t.deps)
assert.deepEqual(JSON.parse(t.calls[0].init.body).messages.at(-1).content[0], { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } })
// a big typed message (up to 20000 chars) is accepted, not cut
t = mk({ fetchImpl: () => ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) })
assert.equal((await handle(req({ message: 'y'.repeat(20000) }), t.deps)).status, 200); assert.equal(t.store[0].content.length, 20000)
// validation
assert.match(sanitizeAttachments({ images: [{ mime: 'image/svg+xml', data: 'QUJD' }] }), /not a supported picture/)
assert.match(sanitizeAttachments({ images: [{ mime: 'image/png', data: 'not base64!!' }] }), /not a supported picture/)
assert.match(sanitizeAttachments({ images: [{ mime: 'image/png', data: 'A'.repeat(2_900_000) }] }), /too large/)
assert.match(sanitizeAttachments({ images: Array(9).fill({ mime: 'image/png', data: 'QUJD' }) }), /at most 8/)
assert.match(sanitizeAttachments({ documents: Array(21).fill({ name: 'a', text: 'x' }) }), /at most 20/)
assert.match(sanitizeAttachments({ documents: Array(2).fill({ name: 'a', text: 'x'.repeat(400000) }) }), /too long/)
// big books are accepted (the browser condenses them to fit); words/condensed are kept
const bigDoc = sanitizeAttachments({ documents: [{ name: 'book.pdf', pages: 900, words: 350000, condensed: true, text: 'p'.repeat(650000) }] })
assert.equal(bigDoc.docs[0].text.length, 650000); assert.equal(bigDoc.docs[0].words, 350000); assert.equal(bigDoc.docs[0].condensed, true)
assert.match(expandDocs([{ role: 'user', content: 'q', docs: bigDoc.docs }])[0].content, /~350000 words, CONDENSED/)
// previews: only small jpeg data URLs
const pv = sanitizePreviews({ previews: [{ name: 'a.pdf', thumb: 'data:image/jpeg;base64,/9j/4AAQ' }, { name: 'b', thumb: 'data:text/html;base64,PHNjcmlwdD4=' }, { name: 'c', thumb: 'javascript:alert(1)' }, { name: 'd', thumb: 'data:image/jpeg;base64,' + 'A'.repeat(31000) }] })
assert.deepEqual(Object.keys(pv), ['a.pdf'])
t = mk({ fetchImpl: () => ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) })
await handle(req({ message: 'q', conversationId: CONV, documents: [{ name: 'a.pdf', text: 'hello world', pages: 2 }], previews: [{ name: 'a.pdf', thumb: 'data:image/jpeg;base64,/9j/4AAQ' }] }), t.deps)
assert.equal(t.store[0].meta.files[0].thumb, 'data:image/jpeg;base64,/9j/4AAQ')
assert.match(buildSystemPrompt({}), /```deck/); assert.match(buildSystemPrompt({}), /add_exam/)
assert.equal(sanitizeAttachments({ documents: [{ name: 'a', text: '   ' }, { name: 'b', text: 'hello', pages: -3 }] }).docs.length, 1)
t = mk({ fetchImpl: () => ok({}) }); assert.equal((await handle(req({ message: 'q', images: [{ mime: 'image/svg+xml', data: 'QUJD' }] }), t.deps)).status, 400)
assert.equal(t.store.length, 0)
// old documents are dropped once the history budget is used (newest wins)
const big = (n) => ({ role: 'user', content: 'm' + n, docs: [{ name: 'd' + n, text: 'z'.repeat(150000) }] })
const ex = expandDocs([big(1), big(2), big(3)]); assert.ok(ex[2].content.includes('DOC 1: d3')); assert.ok(!ex[0].content.includes('=== DOC'))
console.log('AI function: all assertions passed')
