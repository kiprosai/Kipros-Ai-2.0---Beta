/**
 * Kipros AI 2.0 — Frontend App (Complete Rewrite)
 * All buttons wired, per-user isolation, clean white theme
 * Author: topr4kdev
 */

// ─── State ──────────────────────────────────────────────────────
const State = {
  token:       localStorage.getItem('kp_token') || null,
  user:        JSON.parse(localStorage.getItem('kp_user') || 'null'),
  ws:          null,
  sessionId:   localStorage.getItem('kp_session') || uid(),
  personality: localStorage.getItem('kp_personality') || 'default',
  messages:    [],
  streaming:   false,
  streamEl:    null,
  streamBuf:   '',
  pendingFile: null,
  sidebarOpen: false,
  settings:    JSON.parse(localStorage.getItem('kp_settings') || '{}'),
  history:     JSON.parse(localStorage.getItem('kp_history') || '[]'),
};
function uid() { return crypto.randomUUID(); }
State.settings = Object.assign({ temperature:0.8, maxTokens:512, topP:0.92, showSteps:true, streamMode:true }, State.settings);
localStorage.setItem('kp_session', State.sessionId);

// ─── API ─────────────────────────────────────────────────────────
async function api(method, path, body) {
  const r = await fetch(path, {
    method,
    headers: { 'Content-Type':'application/json', ...(State.token ? {'x-auth-token':State.token} : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}

// ─── DOM helpers ─────────────────────────────────────────────────
const $ = id => document.getElementById(id);
function toast(msg, type='info', dur=3000) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastStack').appendChild(el);
  el.onclick = () => el.remove();
  setTimeout(() => { el.style.opacity='0'; el.style.transition='.3s'; setTimeout(()=>el.remove(),300); }, dur);
}
function setStatus(cls, txt) {
  $('statusDot').className  = `status-dot ${cls}`;
  $('statusText').textContent = txt;
}
function scrollBottom() {
  requestAnimationFrame(() => { $('messages').scrollTop = $('messages').scrollHeight; });
}
const nowTime = () => new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// ─── Markdown ────────────────────────────────────────────────────
function renderMD(text) {
  if (!text) return '';
  const renderer = new marked.Renderer();
  renderer.code = (code, lang) => {
    const c = typeof code==='object' ? code.text : code;
    const l = (typeof code==='object' ? code.lang : lang) || 'plaintext';
    let hi;
    try { hi = hljs.getLanguage(l) ? hljs.highlight(c,{language:l}).value : hljs.highlightAuto(c).value; }
    catch { hi = esc(c); }
    return `<div><div class="code-header"><span class="code-lang">${esc(l)}</span><button class="copy-code-btn" onclick="copyCode(this)">Copy</button></div><pre><code class="hljs">${hi}</code></pre></div>`;
  };
  try { return marked.parse(text, { renderer, breaks:true, gfm:true }); }
  catch { return `<p>${esc(text)}</p>`; }
}

// ─── Message rendering ───────────────────────────────────────────
function addMessage({ role, content, time, intent, steps }) {
  $('welcome').classList.add('hidden');
  const el = document.createElement('div');
  el.className = `msg ${role}`;

  const avatar = role==='user'
    ? `<div class="msg-avatar">${(State.user?.email||'U')[0].toUpperCase()}</div>`
    : `<div class="msg-avatar">🧠</div>`;

  const stepsHtml = (steps?.length && role==='assistant' && State.settings.showSteps)
    ? `<div class="msg-steps">${steps.map(s=>`<div class="step-line done">${esc(s.emoji)} ${esc(s.text)}</div>`).join('')}</div>`
    : '';

  const contentHtml = role==='assistant' ? renderMD(content) : `<p>${esc(content)}</p>`;

  const actions = role==='assistant' ? `
    <div class="msg-actions">
      <button class="msg-action-btn" onclick="copyMsg(this)">Copy</button>
      <button class="msg-action-btn" onclick="retryLast()">Retry</button>
    </div>` : '';

  el.innerHTML = `${avatar}<div class="msg-body">${stepsHtml}<div class="msg-bubble"><div class="msg-content">${contentHtml}</div></div><div class="msg-meta"><span class="msg-time">${time||nowTime()}</span>${actions}</div></div>`;
  $('msgList').appendChild(el);
  el.querySelectorAll('pre code:not(.hljs)').forEach(b=>hljs.highlightElement(b));
  scrollBottom();
  return el;
}

function showTyping() {
  removeTyping();
  const el = document.createElement('div');
  el.className = 'msg assistant'; el.id = 'typingMsg';
  el.innerHTML = `<div class="msg-avatar">🧠</div><div class="msg-body"><div id="liveSteps" class="msg-steps"></div><div class="msg-bubble"><div class="typing-wrap"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div></div></div>`;
  $('msgList').appendChild(el);
  scrollBottom();
}
function removeTyping() { $('typingMsg')?.remove(); }

function addStep(emoji, text) {
  const s = $('liveSteps');
  if (!s) return;
  const line = document.createElement('div');
  line.className = 'step-line';
  line.textContent = `${emoji} ${text}`;
  s.appendChild(line);
  s.querySelectorAll('.step-line:not(:last-child)').forEach(l=>l.classList.add('done'));
  scrollBottom();
}

function startStream() {
  removeTyping();
  $('welcome').classList.add('hidden');
  const el = document.createElement('div');
  el.className = 'msg assistant';
  el.innerHTML = `<div class="msg-avatar">🧠</div><div class="msg-body"><div class="msg-bubble"><div class="msg-content stream-content"></div></div><div class="msg-meta"><span class="msg-time">${nowTime()}</span></div></div>`;
  $('msgList').appendChild(el);
  State.streamEl  = el;
  State.streamBuf = '';
  scrollBottom();
}

function appendToken(token) {
  if (!State.streamEl) startStream();
  State.streamBuf += token;
  const c = State.streamEl.querySelector('.stream-content');
  if (c) {
    c.innerHTML = renderMD(State.streamBuf) + '<span class="stream-cursor"></span>';
    State.streamEl.querySelectorAll('pre code:not(.hljs)').forEach(b=>hljs.highlightElement(b));
  }
  scrollBottom();
}

function finalizeStream(msg) {
  if (State.streamEl) {
    const c = State.streamEl.querySelector('.stream-content');
    if (c) c.innerHTML = renderMD(msg.response || State.streamBuf);
    const meta = State.streamEl.querySelector('.msg-meta');
    if (meta) meta.innerHTML = `<span class="msg-time">${nowTime()}</span><div class="msg-actions"><button class="msg-action-btn" onclick="copyMsg(this)">Copy</button><button class="msg-action-btn" onclick="retryLast()">Retry</button></div>`;
    State.messages.push({ role:'assistant', content: msg.response||State.streamBuf, time:nowTime() });
  }
  State.streamEl = null; State.streamBuf = '';
  scrollBottom();
}

// ─── WebSocket ───────────────────────────────────────────────────
function connectWS() {
  const proto = location.protocol==='https:' ? 'wss' : 'ws';
  State.ws = new WebSocket(`${proto}://${location.host}/ws`);

  State.ws.onopen = () => {
    setStatus('online','Kipros AI • Ready');
    State.ws.send(JSON.stringify({ type:'auth', token:State.token }));
  };
  State.ws.onclose = () => {
    setStatus('error','Disconnected – retrying...');
    State.streaming = false; $('sendBtn').disabled = false;
    setTimeout(()=>{ if(State.token) connectWS(); }, 3000);
  };
  State.ws.onerror = () => setStatus('error','Connection error');
  State.ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    switch(m.type) {
      case 'auth_ok':    break;
      case 'auth_fail':  toast('Session expired – please log in again','error'); doLogout(); break;
      case 'thinking':   if(m.status){setStatus('thinking','Thinking...'); showTyping();} break;
      case 'step':       addStep(m.emoji, m.text); break;
      case 'intent':     setStatus('thinking', `Processing: ${m.intent.replace(/_/g,' ')}`); break;
      case 'stream_start': startStream(); break;
      case 'token':      appendToken(m.token); break;
      case 'done':       finalizeStream(m); setStatus('online','Kipros AI • Ready'); State.streaming=false; $('sendBtn').disabled=false; break;
      case 'error':      removeTyping(); State.streaming=false; $('sendBtn').disabled=false; setStatus('online','Kipros AI • Ready'); toast(m.message||'Error','error'); break;
      case 'cleared':    toast('Conversation cleared','info'); break;
      case 'pong':       break;
    }
  };
}
function wsSend(d) { if(State.ws?.readyState===1){ State.ws.send(JSON.stringify(d)); return true; } return false; }

// ─── Send message ────────────────────────────────────────────────
function sendMessage() {
  const text = $('msgInput').value.trim();
  if ((!text && !State.pendingFile) || State.streaming) return;

  const display = text || (State.pendingFile ? `📎 ${State.pendingFile.name}` : '');
  addMessage({ role:'user', content:display, time:nowTime() });
  addHistory(display);
  State.messages.push({ role:'user', content:text, time:nowTime() });

  const payload = { type:'chat', message:text, sessionId:State.sessionId, personality:State.personality };
  if (State.pendingFile) {
    if (State.pendingFile.isImage) payload.imageData = State.pendingFile.data;
    else { payload.fileContent = State.pendingFile.content; payload.fileType = State.pendingFile.type; payload.fileName = State.pendingFile.name; }
    clearFile();
  }

  $('msgInput').value = ''; $('msgInput').style.height='auto';
  State.streaming = true; $('sendBtn').disabled = true;
  wsSend(payload);
  scrollBottom();
}

// ─── File handling ───────────────────────────────────────────────
function handleFile(file) {
  if (!file) return;
  const isImg = file.type.startsWith('image/');
  const reader = new FileReader();
  reader.onload = e => {
    State.pendingFile = isImg
      ? { name:file.name, type:file.type, isImage:true, data:e.target.result }
      : { name:file.name, type:file.type, isImage:false, content:e.target.result };
    $('fileName').textContent = (isImg?'🖼️ ':'📄 ') + file.name + ` (${(file.size/1024).toFixed(1)}KB)`;
    $('fileBar').classList.remove('hidden');
    toast(`Ready: ${file.name}`,'info');
  };
  isImg ? reader.readAsDataURL(file) : reader.readAsText(file);
}
function clearFile() { State.pendingFile=null; $('fileBar').classList.add('hidden'); $('fileInput').value=''; }

$('attachBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = e => handleFile(e.target.files[0]);
$('removeFile').onclick = clearFile;

// Drag & drop
$('inputBox').addEventListener('dragover', e=>{ e.preventDefault(); $('inputBox').style.borderColor='var(--accent)'; });
$('inputBox').addEventListener('dragleave', ()=>{ $('inputBox').style.borderColor=''; });
$('inputBox').addEventListener('drop', e=>{ e.preventDefault(); $('inputBox').style.borderColor=''; handleFile(e.dataTransfer.files[0]); });

// Paste image
document.addEventListener('paste', e => {
  if (!State.token) return;
  for (const item of (e.clipboardData?.items||[])) {
    if (item.type.startsWith('image/')) { handleFile(item.getAsFile()); break; }
  }
});

// ─── Input events ────────────────────────────────────────────────
$('msgInput').addEventListener('input', () => {
  $('msgInput').style.height = 'auto';
  $('msgInput').style.height = Math.min($('msgInput').scrollHeight, 160) + 'px';
});
$('msgInput').addEventListener('keydown', e => { if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(); } });
$('sendBtn').onclick = sendMessage;

// Welcome suggestions
document.addEventListener('click', e => {
  const s = e.target.closest('.suggestion');
  if (s) { $('msgInput').value = s.dataset.prompt; $('msgInput').dispatchEvent(new Event('input')); sendMessage(); }
});

// ─── Voice ───────────────────────────────────────────────────────
(function setupVoice(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $('voiceBtn').style.display='none'; return; }
  const rec = new SR(); rec.lang='en-US'; rec.interimResults=true;
  let active=false;
  rec.onstart  = ()=>{ active=true;  $('voiceBtn').classList.add('active'); setStatus('thinking','Listening...'); };
  rec.onend    = ()=>{ active=false; $('voiceBtn').classList.remove('active'); setStatus('online','Kipros AI • Ready'); };
  rec.onerror  = ()=>{ active=false; $('voiceBtn').classList.remove('active'); };
  rec.onresult = e => { let t=''; for(const r of e.results) t+=r[0].transcript; $('msgInput').value=t; $('msgInput').dispatchEvent(new Event('input')); };
  $('voiceBtn').onclick = ()=>active ? rec.stop() : rec.start();
})();

// ─── Sidebar ─────────────────────────────────────────────────────
function openSidebar() {
  $('sidebar').classList.add('open');
  $('sidebarOverlay').classList.remove('hidden');
  State.sidebarOpen = true;
}
function closeSidebar() {
  $('sidebar').classList.remove('open');
  $('sidebarOverlay').classList.add('hidden');
  State.sidebarOpen = false;
}
$('menuBtn').onclick     = ()=> State.sidebarOpen ? closeSidebar() : openSidebar();
$('sidebarClose').onclick = closeSidebar;
$('sidebarOverlay').onclick = closeSidebar;

// ─── Panels ──────────────────────────────────────────────────────
function openPanel(id) {
  $('panelOverlay').classList.remove('hidden');
  $(id).classList.remove('hidden');
  $(id).classList.add('open');
}
function closeAllPanels() {
  $('panelOverlay').classList.add('hidden');
  ['settingsPanel','memoryPanel'].forEach(id=>{ $(id).classList.add('hidden'); $(id).classList.remove('open'); });
}
$('panelOverlay').onclick = closeAllPanels;
$('openSettings').onclick  = ()=>{ closeSidebar(); openPanel('settingsPanel'); loadPanelData(); };
$('openMemory').onclick    = ()=>{ closeSidebar(); openPanel('memoryPanel'); };
$('closeSettings').onclick = closeAllPanels;
$('closeMemory').onclick   = closeAllPanels;

// ─── Personality ─────────────────────────────────────────────────
document.querySelectorAll('.p-chip').forEach(btn=>{
  if(btn.dataset.k===State.personality) btn.classList.add('active'); else btn.classList.remove('active');
  btn.onclick=()=>{
    document.querySelectorAll('.p-chip').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    State.personality = btn.dataset.k;
    localStorage.setItem('kp_personality', State.personality);
    toast(`Personality: ${btn.textContent.trim()}`,'info');
  };
});

// ─── New chat / Clear / Export ────────────────────────────────────
$('newChatBtn').onclick = ()=>{
  State.messages=[]; State.sessionId=uid();
  localStorage.setItem('kp_session', State.sessionId);
  $('msgList').innerHTML=''; $('welcome').classList.remove('hidden');
  wsSend({type:'clear', sessionId:State.sessionId});
  clearFile(); closeSidebar();
};
$('clearChatBtn').onclick = ()=>{
  State.messages=[]; $('msgList').innerHTML=''; $('welcome').classList.remove('hidden');
  wsSend({type:'clear', sessionId:State.sessionId});
  toast('Chat cleared','info');
};
$('exportBtn').onclick = ()=>{
  if(!State.messages.length){ toast('Nothing to export','error'); return; }
  const text = `KIPROS AI 2.0-FREE\nExported: ${new Date().toISOString()}\nby topr4kdev\n${'─'.repeat(40)}\n\n` +
    State.messages.map(m=>`[${m.time}] ${m.role.toUpperCase()}\n${m.content}`).join('\n\n---\n\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'})); a.download=`kipros-${Date.now()}.txt`; a.click();
  toast('Exported!','success');
};

// ─── History ─────────────────────────────────────────────────────
function addHistory(text) {
  State.history.unshift({ text:text.slice(0,40), sid:State.sessionId });
  if(State.history.length>15) State.history.pop();
  localStorage.setItem('kp_history', JSON.stringify(State.history));
  renderHistory();
}
function renderHistory() {
  const el = $('recentChats');
  if (!State.history.length) { el.innerHTML='<div class="empty-state">No conversations yet</div>'; return; }
  el.innerHTML = State.history.slice(0,10).map(h=>`<div class="recent-item" title="${esc(h.text)}">💬 ${esc(h.text)}</div>`).join('');
}

// ─── Settings sliders & toggles ───────────────────────────────────
function bindSlider(id, valId, key, fmt=v=>v) {
  const s=$(id); const v=$(valId);
  s.value=State.settings[key]; v.textContent=fmt(State.settings[key]);
  s.oninput=()=>{ State.settings[key]=parseFloat(s.value); v.textContent=fmt(State.settings[key]); localStorage.setItem('kp_settings',JSON.stringify(State.settings)); };
}
function bindToggle(id, key) {
  const btn=$(id);
  if(State.settings[key]) btn.classList.add('active'); else btn.classList.remove('active');
  btn.onclick=()=>{ btn.classList.toggle('active'); State.settings[key]=btn.classList.contains('active'); localStorage.setItem('kp_settings',JSON.stringify(State.settings)); };
}
bindSlider('tempRange','tempVal','temperature',v=>v.toFixed(2));
bindSlider('maxTokRange','maxTokVal','maxTokens',v=>Math.round(v));
bindSlider('topPRange','topPVal','topP',v=>v.toFixed(2));
bindToggle('stepsToggle','showSteps');
bindToggle('streamToggle','streamMode');

// ─── Panel data loaders ───────────────────────────────────────────
async function loadPanelData() {
  try {
    const stats = await api('GET','/api/knowledge/stats');
    $('kbStatsBox').textContent=`Chunks: ${stats.chunks}\nDocuments: ${stats.documents}\nIndexed: ${stats.fitted?'Yes':'No'}`;
  } catch { $('kbStatsBox').textContent='Could not load'; }
  if(State.user) $('accountBox').textContent=`Email: ${State.user.email}\nRole: ${State.user.role||'user'}`;
}

// KB add
$('kbAddBtn').onclick = async ()=>{
  const text=$('kbTextInput').value.trim(), title=$('kbTitleInput').value.trim();
  if(!text){ toast('Enter some text first','error'); return; }
  $('kbAddBtn').disabled=true; $('kbAddBtn').textContent='Adding...';
  try {
    const r = await api('POST','/api/knowledge/add',{text,title});
    if(r.success){ toast(`Added ${r.chunkCount} chunks`,'success'); $('kbTextInput').value=''; $('kbTitleInput').value=''; loadPanelData(); }
    else toast(r.error||'Failed','error');
  } catch { toast('Network error','error'); }
  finally { $('kbAddBtn').disabled=false; $('kbAddBtn').textContent='Add to My Knowledge Base'; }
};

// URL fetch
$('fetchUrlBtn').onclick = async ()=>{
  const url=$('fetchUrlInput').value.trim();
  if(!url.startsWith('http')){ toast('Enter a URL starting with http','error'); return; }
  $('fetchUrlBtn').disabled=true; $('fetchUrlBtn').textContent='Fetching...';
  $('fetchResultBox').classList.add('hidden');
  try {
    const r=await api('POST','/api/fetch-url',{url});
    if(r.ok){ $('fetchResultBox').textContent=`✅ Fetched ${r.content.length} chars\nChunks indexed: ${r.chunkCount||'?'}\n\nPreview:\n${r.content.slice(0,200)}...`; $('fetchResultBox').classList.remove('hidden'); toast('Page fetched & indexed!','success'); loadPanelData(); }
    else { $('fetchResultBox').textContent=`❌ ${r.error}`; $('fetchResultBox').classList.remove('hidden'); }
  } catch { toast('Fetch failed','error'); }
  finally { $('fetchUrlBtn').disabled=false; $('fetchUrlBtn').textContent='Fetch'; }
};

// Memory search
$('memSearchBtn').onclick = searchMemory;
$('memSearchInput').addEventListener('keydown',e=>{ if(e.key==='Enter') searchMemory(); });
async function searchMemory(){
  const q=$('memSearchInput').value.trim(); if(!q) return;
  $('memResults').innerHTML='<div style="color:var(--gray400);font-size:.8rem;padding:8px">Searching...</div>';
  try {
    const r=await api('GET',`/api/knowledge/search?q=${encodeURIComponent(q)}&k=8`);
    if(!r.results?.length){ $('memResults').innerHTML='<div style="color:var(--gray400);font-size:.8rem;padding:8px">No results found</div>'; return; }
    $('memResults').innerHTML=r.results.map(x=>`<div class="mem-card"><div class="mem-score">${(x.score*100).toFixed(1)}% match${x.metadata?.title?' · '+esc(x.metadata.title):''}</div><div class="mem-text">${esc(x.text)}</div></div>`).join('');
  } catch { $('memResults').innerHTML='<div style="color:var(--red);font-size:.8rem;padding:8px">Search failed</div>'; }
}

// ─── Global message actions ───────────────────────────────────────
window.copyCode = btn=>{
  const code=btn.closest('div')?.nextElementSibling?.querySelector('code')?.innerText||'';
  navigator.clipboard.writeText(code).then(()=>{ btn.textContent='Copied!'; btn.classList.add('copied'); setTimeout(()=>{ btn.textContent='Copy'; btn.classList.remove('copied'); },2000); });
};
window.copyMsg = btn=>{
  const txt=btn.closest('.msg-body')?.querySelector('.msg-content')?.innerText||'';
  navigator.clipboard.writeText(txt).then(()=>toast('Copied!','success'));
};
window.retryLast = ()=>{
  const last=[...State.messages].reverse().find(m=>m.role==='user');
  if(!last) return;
  const lastAss=$('msgList').querySelectorAll('.msg.assistant'); lastAss[lastAss.length-1]?.remove();
  State.messages=State.messages.slice(0,-1);
  State.streaming=true; $('sendBtn').disabled=true;
  wsSend({type:'chat',message:last.content,sessionId:State.sessionId,personality:State.personality});
};

// ─── Auth ─────────────────────────────────────────────────────────
function showAuth(){ $('authScreen').classList.remove('hidden'); $('appScreen').classList.add('hidden'); }
function showApp(){ $('authScreen').classList.add('hidden'); $('appScreen').classList.remove('hidden'); initApp(); }
function doLogout(){
  if(State.token) api('POST','/api/auth/logout',{}).catch(()=>{});
  State.token=null; State.user=null;
  localStorage.removeItem('kp_token'); localStorage.removeItem('kp_user');
  if(State.ws){ State.ws.close(); State.ws=null; }
  showAuth();
}

// Login
$('loginBtn').onclick = async ()=>{
  const email=$('loginEmail').value.trim(), pw=$('loginPassword').value;
  $('loginErr').textContent='';
  if(!email||!pw){ $('loginErr').textContent='Enter email and password'; return; }
  $('loginBtn').disabled=true; $('loginBtn').textContent='Signing in...';
  try {
    const r=await api('POST','/api/auth/login',{email,password:pw});
    if(r.success){ State.token=r.token; State.user=r.user; localStorage.setItem('kp_token',r.token); localStorage.setItem('kp_user',JSON.stringify(r.user)); showApp(); }
    else $('loginErr').textContent=r.error||'Login failed';
  } catch { $('loginErr').textContent='Connection error'; }
  finally { $('loginBtn').disabled=false; $('loginBtn').textContent='Sign In'; }
};

// Signup
$('signupBtn').onclick = async ()=>{
  const email=$('signupEmail').value.trim(), pw=$('signupPassword').value, conf=$('signupConfirm').value;
  $('signupErr').textContent='';
  if(!email||!pw){ $('signupErr').textContent='All fields required'; return; }
  if(pw!==conf){ $('signupErr').textContent='Passwords do not match'; return; }
  if(pw.length<6){ $('signupErr').textContent='Password must be 6+ characters'; return; }
  $('signupBtn').disabled=true; $('signupBtn').textContent='Creating...';
  try {
    const r=await api('POST','/api/auth/signup',{email,password:pw,confirmPassword:conf});
    if(r.success){ State.token=r.token; State.user=r.user; localStorage.setItem('kp_token',r.token); localStorage.setItem('kp_user',JSON.stringify(r.user)); toast('Account created! Welcome 🎉','success'); showApp(); }
    else $('signupErr').textContent=r.error||'Signup failed';
  } catch { $('signupErr').textContent='Connection error'; }
  finally { $('signupBtn').disabled=false; $('signupBtn').textContent='Create Account'; }
};

// Switch auth views
$('toSignup').onclick = ()=>{ $('loginView').classList.add('hidden'); $('signupView').classList.remove('hidden'); };
$('toLogin').onclick  = ()=>{ $('signupView').classList.add('hidden'); $('loginView').classList.remove('hidden'); };

// Enter key on auth inputs
[$('loginPassword'),$('loginEmail')].forEach(el=>el?.addEventListener('keydown',e=>{ if(e.key==='Enter') $('loginBtn').click(); }));
$('signupConfirm')?.addEventListener('keydown',e=>{ if(e.key==='Enter') $('signupBtn').click(); });

// Logout buttons
$('logoutBtn').onclick = doLogout;
$('settingsLogoutBtn').onclick = doLogout;

// ─── Init ─────────────────────────────────────────────────────────
function initApp(){
  connectWS();
  renderHistory();
  // Set personality UI
  document.querySelectorAll('.p-chip').forEach(b=>{ b.classList.toggle('active', b.dataset.k===State.personality); });
  // Heartbeat
  setInterval(()=>{ if(State.ws?.readyState===1) wsSend({type:'ping'}); }, 28000);
  setTimeout(()=>$('msgInput').focus(), 300);
  console.log('%c Kipros AI 2.0 · by topr4kdev ','background:#2563eb;color:#fff;font-size:13px;font-weight:700;border-radius:4px;padding:3px 8px');
}

// ─── Bootstrap ───────────────────────────────────────────────────
(async ()=>{
  if(State.token){
    try {
      const me=await api('GET','/api/auth/me');
      if(me.email){ State.user=me; showApp(); return; }
    } catch {}
    localStorage.removeItem('kp_token'); State.token=null;
  }
  showAuth();
})();

// ═══════════════════════════════════════════════════════════════
// OLLAMA STATUS & MODEL MANAGEMENT
// ═══════════════════════════════════════════════════════════════

let ollamaInfo = null;

async function checkOllamaStatus() {
  try {
    const r = await api('GET', '/api/llm/status');
    ollamaInfo = r;

    const box     = $('ollamaStatusBox');
    const chips   = $('ollamaModelsList');
    const banner  = $('ollamaBanner');

    if (r.backend === 'ollama' || r.backend === 'lmstudio') {
      const modelList = r.models?.join(', ') || r.model || 'unknown';
      box.textContent = `✅ ${r.backend === 'ollama' ? 'Ollama' : 'LM Studio'} connected\nActive model: ${r.model}\nAll models: ${modelList}`;
      box.style.borderColor = '#86efac';

      // Show model chips
      if (r.models?.length) {
        chips.classList.remove('hidden');
        chips.innerHTML = r.models.map(m =>
          `<span class="model-chip ${m === r.model ? 'active' : ''}" onclick="selectModel('${m}')">${m}</span>`
        ).join('');
      }

      // Update welcome banner
      if (banner) { banner.classList.add('hidden'); }

      // Update status bar
      setStatus('online', `Kipros AI • ${r.model}`);
    } else {
      box.textContent = '❌ Ollama not running\nAI cannot generate answers without Ollama.\n\nInstall: https://ollama.com\nThen run: ollama pull llama3.2';
      box.style.borderColor = '#fca5a5';
      box.style.color       = '#dc2626';

      // Show warning banner
      if (banner) { banner.classList.remove('hidden'); }
      setStatus('error', 'No AI engine — install Ollama');
    }
  } catch {
    if ($('ollamaStatusBox')) {
      $('ollamaStatusBox').textContent = 'Could not check Ollama status';
    }
  }
}

window.selectModel = function(model) {
  document.querySelectorAll('.model-chip').forEach(c => c.classList.remove('active'));
  event.target.classList.add('active');
  State.selectedModel = model;
  toast(`Model: ${model}`, 'info');
};

// Pull model via WebSocket (shows progress)
if ($('pullModelBtn')) {
  $('pullModelBtn').onclick = async () => {
    const name = $('pullModelInput').value.trim();
    if (!name) { toast('Enter a model name e.g. llama3.2', 'error'); return; }

    $('pullModelBtn').disabled = true;
    $('pullModelBtn').textContent = 'Pulling...';
    const prog = $('pullProgress');
    prog.classList.remove('hidden');
    prog.innerHTML = `Pulling ${name}...\n<div class="pull-bar"><div class="pull-bar-fill" id="pullBarFill" style="width:0%"></div></div>`;

    // Send pull request via WS
    if (!wsSend({ type: 'pull_model', model: name })) {
      toast('Not connected', 'error');
      $('pullModelBtn').disabled = false;
      $('pullModelBtn').textContent = '⬇ Pull';
      return;
    }

    // Progress is handled in handleWS below
    toast(`Pulling ${name}...`, 'info');
  };
}

// Add pull_progress/pull_done/pull_error handling to existing WS handler
const _origHandleWS = window.__handleWS;
// Patch: add extra cases to WS message handler
const _wsOnMessage = State.ws?.onmessage;

// Override to add pull events
function patchWSForPull(ws) {
  const orig = ws.onmessage;
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'pull_start') {
      toast(`Starting pull: ${m.model}`, 'info');
    } else if (m.type === 'pull_progress') {
      const prog = $('pullProgress');
      if (prog) {
        const pct  = m.total ? Math.round(m.completed / m.total * 100) : 0;
        const fill = $('pullBarFill');
        if (fill) fill.style.width = pct + '%';
        prog.childNodes[0].textContent = `${m.status || 'Downloading...'} ${pct ? pct + '%' : ''}`;
      }
    } else if (m.type === 'pull_done') {
      toast(`✅ Model ${m.model} ready!`, 'success');
      $('pullModelBtn').disabled = false;
      $('pullModelBtn').textContent = '⬇ Pull';
      $('pullProgress').classList.add('hidden');
      $('pullModelInput').value = '';
      setTimeout(checkOllamaStatus, 1000);
    } else if (m.type === 'pull_error') {
      toast(`Pull failed: ${m.error}`, 'error');
      $('pullModelBtn').disabled = false;
      $('pullModelBtn').textContent = '⬇ Pull';
    } else {
      orig?.(e);
    }
  };
}

// Ollama setup guide button
const ollamaSetupBtn = $('ollamaSetupBtn');
if (ollamaSetupBtn) {
  ollamaSetupBtn.onclick = () => {
    openPanel('settingsPanel');
    loadPanelData();
  };
}

// Re-check Ollama when settings opens
const _origOpenSettings = $('openSettings')?.onclick;
if ($('openSettings')) {
  $('openSettings').onclick = () => {
    closeSidebar();
    openPanel('settingsPanel');
    loadPanelData();
    checkOllamaStatus();
  };
}

// Check on startup
setTimeout(checkOllamaStatus, 2000);
// Re-check every 30s
setInterval(checkOllamaStatus, 30000);
