// Supabase Edge Function entry point (Deno).  Deploy:  supabase functions deploy ai-assistant
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handle, type Deps } from './handler.ts'

const deps: Deps = {
  env: (n) => Deno.env.get(n),
  fetch,
  now: () => new Date(),
  authenticate: async (authHeader) => {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    // Client that acts AS the logged-in user, so row-level security applies to every query below.
    const db = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    // The public anon key is also a valid JWT, so we must confirm this is a real logged-in user.
    const { data, error } = await db.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
    if (error || !data?.user) return null
    const userId = data.user.id
    return {
      userId,
      countUserMessagesSince: async (iso) => {
        const { count, error } = await db.from('ai_messages').select('id', { count: 'exact', head: true }).eq('role', 'user').gte('created_at', iso)
        if (error) throw error
        return count ?? 0
      },
      conversationExists: async (id) => {
        const { data, error } = await db.from('ai_conversations').select('id').eq('id', id).maybeSingle()
        if (error) throw error
        return !!data
      },
      insertMessage: async (row) => {
        const { data, error } = await db.from('ai_messages')
          .insert({ id: row.id, conversation_id: row.conversationId, role: row.role, content: row.content, user_id: userId, doc_text: row.docs ?? null, meta: row.meta ?? {} }).select('id, created_at').single()
        if (error) throw error
        return data
      },
      recentMessages: async (conversationId, limit) => {
        const { data, error } = await db.from('ai_messages').select('id, role, content, created_at, doc_text')
          .eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit)
        if (error) throw error
        return (data ?? []).reverse().map((r: any) => ({ id: r.id, role: r.role, content: r.content, created_at: r.created_at, docs: Array.isArray(r.doc_text) ? r.doc_text : undefined }))
      },
      otherChats: async (conversationId, limit) => {
        const { data, error } = await db.from('ai_messages').select('role, content, conversation_id, ai_conversations(title)')
          .neq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit)
        if (error) throw error
        return (data ?? []).reverse().map((r: any) => ({ chat: r.ai_conversations?.title ?? 'Chat', role: r.role, content: r.content }))
      },
      memory: async (limit) => {
        const { data, error } = await db.from('ai_memory').select('content').order('created_at', { ascending: true }).limit(limit)
        if (error) throw error
        return (data ?? []).map((r: any) => r.content)
      },
      touchConversation: async (id) => {
        const { error } = await db.from('ai_conversations').update({ updated_at: new Date().toISOString() }).eq('id', id)
        if (error) throw error
      },
    }
  },
}

Deno.serve((req) => handle(req, deps))
