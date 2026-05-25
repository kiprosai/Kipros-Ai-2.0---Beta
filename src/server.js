/**
 * Kipros AI 2.0 — Server with Ollama + Real-time steps + Per-user isolation
 * Author: topr4kdev
 */
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs';
import compression from 'compression';
import cors from 'cors';
import { randomUUID, createHash } from 'crypto';
import { detectIntent } from './core/brain.js';
import { VectorStore, ConversationMemory } from './core/knowledge.js';
import { CodingIntelligence } from './coding/intelligence.js';
import { getToolRegistry } from './plugins/pluginSystem.js';
import { sanitizeInput, detectInjection, RateLimiter } from './security/security.js';
import { smartResponder } from './core/responder.js';
import { detectBackend, listModels, pullModel, webSearch } from './core/llm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.join(__dirname, '..');
const PORT      = process.env.PORT || 3000;

// Dirs
['./data/users','./data/uploads','./data/knowledge','./models'].forEach(d => mkdirSync(d, { recursive: true }));

// ─── User store ───────────────────────────────────────────────────
const USERS_FILE = './data/users/users.json';
const loadUsers  = () => { try { return JSON.parse(readFileSync(USERS_FILE,'utf-8')); } catch { return {}; } };
const saveUsers  = u  => writeFileSync(USERS_FILE, JSON.stringify(u,null,2));
const hashPw     = pw => createHash('sha256').update(pw+'kipros-salt-2024').digest('hex');

// ─── Sessions & per-user stores ───────────────────────────────────
const sessions    = new Map();
const userStores  = new Map();
const userConvs   = new Map();

function getUserStore(userId) {
  if (!userStores.has(userId)) {
    const p = `./data/vectors/${userId}`;
    mkdirSync(p, { recursive: true });
    const store = new VectorStore(p);
    userStores.set(userId, store);
    seedUserKnowledge(userId, store);
  }
  return userStores.get(userId);
}

function getUserConv(userId, sessionId) {
  const key = `${userId}:${sessionId}`;
  if (!userConvs.has(key)) userConvs.set(key, new ConversationMemory(20, 10));
  return userConvs.get(key);
}

function makeToken(userId, email) {
  const token = randomUUID();
  sessions.set(token, { userId, email, at: Date.now() });
  return token;
}

// ─── Seed per-user knowledge from .md files ───────────────────────
function seedUserKnowledge(userId, store) {
  if (store.stats.chunks > 20) return;
  const dir = './data/knowledge';
  if (!existsSync(dir)) return;
  try {
    const files = readdirSync(dir).filter(f => f.endsWith('.md'));
    for (const f of files) {
      const txt   = readFileSync(`${dir}/${f}`, 'utf-8');
      const title = f.replace('.md','').replace(/-/g,' ');
      store.addDocument(txt, { title, source:'built-in', file:f });
    }
    console.log(`[Server] Seeded ${files.length} docs for ${userId}`);
  } catch(e) { console.warn('[Server] Seed error:', e.message); }
}

// ─── Rate limiter ─────────────────────────────────────────────────
const rl = new RateLimiter({ maxTokens: 120, refillRate: 10 });

// ─── App ──────────────────────────────────────────────────────────
const app  = express();
const http = createServer(app);
app.use(compression());
app.use(cors({ origin:'*' }));
app.use(express.json({ limit:'30mb' }));
app.use(express.static(path.join(ROOT,'public')));

// ─── Auth middleware ──────────────────────────────────────────────
function auth(req, res, next) {
  const tok  = req.headers['x-auth-token'] || req.query.token;
  const sess = sessions.get(tok);
  if (!sess) return res.status(401).json({ error:'Not authenticated', code:'AUTH_REQUIRED' });
  req.userId = sess.userId;
  req.email  = sess.email;
  req.token  = tok;
  next();
}

// ══ AUTH ROUTES ═══════════════════════════════════════════════════

app.post('/api/auth/signup', (req, res) => {
  try {
    const { email, password, confirmPassword } = req.body;
    if (!email?.trim() || !password) return res.status(400).json({ error:'Email and password required' });
    if (password.length < 6) return res.status(400).json({ error:'Password must be 6+ characters' });
    if (confirmPassword && password !== confirmPassword) return res.status(400).json({ error:'Passwords do not match' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error:'Invalid email format' });
    const users = loadUsers();
    const uid   = email.toLowerCase().trim();
    if (users[uid]) return res.status(409).json({ error:'Email already registered' });
    const id    = randomUUID();
    users[uid]  = { id, email:uid, password:hashPw(password), role:'user', createdAt:new Date().toISOString() };
    saveUsers(users);
    getUserStore(id); // init store + seed
    const token = makeToken(id, uid);
    res.json({ success:true, token, user:{ id, email:uid, role:'user' } });
  } catch(e) { res.status(500).json({ error:'Server error' }); }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error:'Email and password required' });
    const users = loadUsers();
    const uid   = email.toLowerCase().trim();
    const user  = users[uid];
    if (!user || user.password !== hashPw(password)) return res.status(401).json({ error:'Invalid email or password' });
    getUserStore(user.id);
    const token = makeToken(user.id, uid);
    res.json({ success:true, token, user:{ id:user.id, email:uid, role:user.role } });
  } catch(e) { res.status(500).json({ error:'Server error' }); }
});

app.post('/api/auth/logout', auth, (req, res) => {
  sessions.delete(req.token);
  res.json({ success:true });
});

app.get('/api/auth/me', auth, (req, res) => {
  const u = loadUsers()[req.email];
  if (!u) return res.status(404).json({ error:'User not found' });
  res.json({ id:u.id, email:u.email, role:u.role });
});

// ══ LLM STATUS ════════════════════════════════════════════════════

app.get('/api/llm/status', auth, async (req, res) => {
  const info = await detectBackend();
  res.json(info);
});

app.get('/api/llm/models', auth, async (req, res) => {
  const models = await listModels();
  res.json(models);
});

app.post('/api/llm/pull', auth, async (req, res) => {
  const { model } = req.body;
  if (!model) return res.status(400).json({ error:'model required' });
  res.json({ started:true, model });
  // Pull in background — client polls /api/llm/status
  pullModel(model, p => console.log(`[Pull ${model}]`, p.status)).catch(console.error);
});

// ══ KNOWLEDGE ═════════════════════════════════════════════════════

app.post('/api/knowledge/add', auth, (req, res) => {
  const { text, title, tags } = req.body;
  if (!text?.trim()) return res.status(400).json({ error:'text required' });
  const store  = getUserStore(req.userId);
  const result = store.addDocument(text, { title:title||'Untitled', tags:tags||[], userId:req.userId });
  res.json({ success:true, ...result, stats:store.stats });
});

app.get('/api/knowledge/search', auth, (req, res) => {
  const { q, k=6 } = req.query;
  if (!q) return res.status(400).json({ error:'q required' });
  const store = getUserStore(req.userId);
  res.json({ results:store.search(q, parseInt(k)), stats:store.stats });
});

app.get('/api/knowledge/stats', auth, (req, res) => {
  res.json(getUserStore(req.userId).stats);
});

app.delete('/api/knowledge/clear', auth, (req, res) => {
  getUserStore(req.userId).clear();
  res.json({ success:true });
});

// ══ URL FETCH ═════════════════════════════════════════════════════

app.post('/api/fetch-url', auth, async (req, res) => {
  const { url } = req.body;
  if (!url?.startsWith('http')) return res.status(400).json({ error:'Invalid URL' });
  const { fetchURL } = await import('./core/llm.js');
  const result = await fetchURL(url);
  if (result.ok) {
    const store = getUserStore(req.userId);
    const r = store.addDocument(result.content, { title:url, source:'web-fetch', url });
    res.json({ ok:true, content:result.content, chunkCount:r.chunkCount, url });
  } else {
    res.json({ ok:false, error:result.error, url });
  }
});

// ══ WEB SEARCH ════════════════════════════════════════════════════

app.get('/api/search', auth, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error:'q required' });
  const result = await webSearch(q);
  res.json(result);
});

// ══ MISC ══════════════════════════════════════════════════════════

app.get('/api/health', (req, res) => {
  res.json({ status:'ok', version:'2.0.0', founder:'topr4kdev', uptime:process.uptime() });
});

app.post('/api/code/analyze', auth, (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error:'code required' });
  const lang = CodingIntelligence.detectLanguage(code);
  res.json({ language:lang, bugs:CodingIntelligence.detectBugs(code,lang), structure:CodingIntelligence.parseCodeStructure(code,lang), refactoring:CodingIntelligence.suggestRefactoring(code,lang) });
});

// ══ WEBSOCKET ═════════════════════════════════════════════════════
const wss = new WebSocketServer({ server:http, path:'/ws' });

wss.on('connection', ws => {
  let userId = null, userEmail = null;
  const send = d => { if(ws.readyState===1) ws.send(JSON.stringify(d)); };
  send({ type:'connected' });

  ws.on('message', async raw => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { return; }

    // Auth handshake
    if (msg.type === 'auth') {
      const sess = sessions.get(msg.token);
      if (sess) { userId = sess.userId; userEmail = sess.email; send({ type:'auth_ok', userId }); }
      else send({ type:'auth_fail', error:'Invalid token' });
      return;
    }

    if (!userId) { send({ type:'error', message:'Authentication required' }); return; }

    // Chat
    if (msg.type === 'chat') {
      const { message, sessionId='default', fileContent, fileType, fileName, imageData, personality='default' } = msg;

      const check = rl.check(userId, 1);
      if (!check.allowed) { send({ type:'error', message:`Rate limit — wait ${check.retryAfter}s` }); return; }

      if (message) {
        const clean = sanitizeInput(message);
        if (detectInjection(clean).isInjection) { send({ type:'error', message:'Message blocked by security' }); return; }
      }

      const memory    = getUserConv(userId, sessionId);
      const userStore = getUserStore(userId);

      send({ type:'thinking', status:true });
      if (message) send({ type:'intent', intent:detectIntent(message) });

      let fullResponse = '';
      const steps = [];

      try {
        fullResponse = await smartResponder.respond(message||'', memory, {
          onStep:  step => { steps.push(step); send({ type:'step', emoji:step.emoji, text:step.text }); },
          onToken: token => send({ type:'token', token }),
          fileContent, fileType, fileName, imageData,
          userStore, personality,
          temperature: msg.temperature ?? 0.7,
          maxTokens:   msg.maxTokens   ?? 2048,
          topP:        msg.topP        ?? 0.9,
        });

        // If no streaming happened (fallback), send full at once
        if (fullResponse && !fullResponse._streamed) {
          for (let i = 0; i < fullResponse.length; i += 6) {
            send({ type:'token', token:fullResponse.slice(i, i+6) });
            await new Promise(r => setTimeout(r, 4));
          }
        }

        if (message) memory.add('user', message);
        memory.add('assistant', fullResponse);

        send({ type:'done', response:fullResponse, sessionId, timestamp:new Date().toISOString() });
        send({ type:'thinking', status:false });
      } catch(e) {
        console.error('[WS chat]', e.message);
        send({ type:'error', message:e.message });
        send({ type:'thinking', status:false });
      }
    }

    if (msg.type === 'ping')  send({ type:'pong', ts:Date.now() });
    if (msg.type === 'clear') { const key=`${userId}:${msg.sessionId||'default'}`; userConvs.delete(key); send({ type:'cleared' }); }

    // Model pull via WS with progress
    if (msg.type === 'pull_model') {
      const { model } = msg;
      send({ type:'pull_start', model });
      try {
        await pullModel(model, p => send({ type:'pull_progress', model, ...p }));
        send({ type:'pull_done', model });
      } catch(e) {
        send({ type:'pull_error', model, error:e.message });
      }
    }
  });

  ws.on('close', () => {});
  ws.on('error', e => console.error('[WS]', e.message));
});

http.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════╗
║  Kipros AI 2.0-Free  ·  by topr4kdev                 ║
║  http://localhost:${PORT}                              ║
║  Ollama | LM Studio | Per-user isolation             ║
╚══════════════════════════════════════════════════════╝
  `);
});
