/**
 * Kipros AI 2.0-Free — Supabase Database Integration
 * ====================================================
 * Drop-in replacement for local file-based user storage.
 * Enables cloud persistence for users, sessions, knowledge.
 *
 * Setup:
 *  1. Create project at supabase.com (free tier works)
 *  2. Run the SQL schema below in Supabase SQL editor
 *  3. Add to .env:
 *       SUPABASE_URL=https://xxxx.supabase.co
 *       SUPABASE_ANON_KEY=your-anon-key
 *       SUPABASE_SERVICE_KEY=your-service-role-key
 *  4. Set USE_SUPABASE=true in .env
 *
 * SQL Schema (run in Supabase):
 * ─────────────────────────────
 * create table users (
 *   id          uuid primary key default gen_random_uuid(),
 *   email       text unique not null,
 *   password    text not null,
 *   role        text default 'user',
 *   created_at  timestamptz default now()
 * );
 *
 * create table sessions (
 *   token       text primary key,
 *   user_id     text not null,
 *   created_at  timestamptz default now(),
 *   expires_at  timestamptz default now() + interval '30 days'
 * );
 *
 * create table knowledge_docs (
 *   id          uuid primary key default gen_random_uuid(),
 *   user_id     text not null,
 *   title       text,
 *   content     text not null,
 *   embedding   jsonb,
 *   metadata    jsonb default '{}',
 *   created_at  timestamptz default now()
 * );
 *
 * create table conversations (
 *   id          uuid primary key default gen_random_uuid(),
 *   session_id  text not null,
 *   user_id     text not null,
 *   role        text not null,
 *   content     text not null,
 *   created_at  timestamptz default now()
 * );
 *
 * Author: topr4kdev
 */

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const USE_SUPABASE = process.env.USE_SUPABASE === 'true' && SUPABASE_URL && SUPABASE_KEY;

if (USE_SUPABASE) {
  console.log('[Supabase] Connected to:', SUPABASE_URL);
} else {
  console.log('[Supabase] Not configured — using local file storage');
  console.log('[Supabase] To enable: set SUPABASE_URL, SUPABASE_SERVICE_KEY, USE_SUPABASE=true in .env');
}

// ─── Supabase REST client (no npm package needed) ─────────────
async function sbFetch(table, method = 'GET', body = null, query = '') {
  if (!USE_SUPABASE) throw new Error('Supabase not configured');
  const url = `${SUPABASE_URL}/rest/v1/${table}${query}`;
  const res  = await fetch(url, {
    method,
    headers: {
      'apikey':        SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type':  'application/json',
      'Prefer':        'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Supabase error ${res.status}: ${err}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// ─── User operations ─────────────────────────────────────────
export async function dbGetUser(email) {
  if (!USE_SUPABASE) return null;
  const rows = await sbFetch('users', 'GET', null, `?email=eq.${encodeURIComponent(email)}&limit=1`);
  return rows?.[0] || null;
}

export async function dbCreateUser(email, hashedPassword, id) {
  if (!USE_SUPABASE) return null;
  const rows = await sbFetch('users', 'POST', { id, email, password: hashedPassword, role: 'user' });
  return rows?.[0] || null;
}

// ─── Session operations ───────────────────────────────────────
export async function dbCreateSession(token, userId) {
  if (!USE_SUPABASE) return null;
  await sbFetch('sessions', 'POST', { token, user_id: userId });
}

export async function dbGetSession(token) {
  if (!USE_SUPABASE) return null;
  const rows = await sbFetch('sessions', 'GET', null, `?token=eq.${encodeURIComponent(token)}&expires_at=gt.${new Date().toISOString()}&limit=1`);
  return rows?.[0] || null;
}

export async function dbDeleteSession(token) {
  if (!USE_SUPABASE) return null;
  await sbFetch('sessions', 'DELETE', null, `?token=eq.${encodeURIComponent(token)}`);
}

// ─── Knowledge operations ─────────────────────────────────────
export async function dbSaveDocument(userId, title, content, metadata = {}) {
  if (!USE_SUPABASE) return null;
  const rows = await sbFetch('knowledge_docs', 'POST', {
    user_id: userId, title, content,
    metadata: JSON.stringify(metadata),
  });
  return rows?.[0] || null;
}

export async function dbGetDocuments(userId, limit = 50) {
  if (!USE_SUPABASE) return [];
  const rows = await sbFetch('knowledge_docs', 'GET', null,
    `?user_id=eq.${encodeURIComponent(userId)}&limit=${limit}&order=created_at.desc`);
  return rows || [];
}

// ─── Conversation history ────────────────────────────────────
export async function dbSaveMessage(sessionId, userId, role, content) {
  if (!USE_SUPABASE) return null;
  await sbFetch('conversations', 'POST', { session_id: sessionId, user_id: userId, role, content });
}

export async function dbGetHistory(sessionId, limit = 50) {
  if (!USE_SUPABASE) return [];
  const rows = await sbFetch('conversations', 'GET', null,
    `?session_id=eq.${encodeURIComponent(sessionId)}&limit=${limit}&order=created_at.asc`);
  return rows || [];
}

export { USE_SUPABASE };
