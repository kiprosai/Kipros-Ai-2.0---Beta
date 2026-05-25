/**
 * Kipros AI 2.0 — LLM Backend
 * ============================
 * Supports multiple local LLM backends:
 * 1. Ollama (recommended) — runs Llama3, Mistral, Phi3, CodeLlama, etc.
 * 2. LM Studio — OpenAI-compatible local server
 * 3. Smart fallback — rule-based when no LLM available
 *
 * Author: topr4kdev
 */

// ─── Config ───────────────────────────────────────────────────────
const OLLAMA_URL   = process.env.OLLAMA_URL   || 'http://localhost:11434';
const LMSTUDIO_URL = process.env.LMSTUDIO_URL || 'http://localhost:1234';
const DEFAULT_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';

// ─── Check if Ollama is running ───────────────────────────────────
export async function checkOllama() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      const models = data.models?.map(m => m.name) || [];
      return { available: true, models };
    }
    return { available: false, models: [] };
  } catch {
    return { available: false, models: [] };
  }
}

// ─── Check if LM Studio is running ───────────────────────────────
export async function checkLMStudio() {
  try {
    const res = await fetch(`${LMSTUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      const data = await res.json();
      return { available: true, models: data.data?.map(m => m.id) || [] };
    }
    return { available: false, models: [] };
  } catch {
    return { available: false, models: [] };
  }
}

// ─── List available Ollama models ─────────────────────────────────
export async function listModels() {
  const ollama  = await checkOllama();
  const lmstudio = await checkLMStudio();
  return {
    ollama:   ollama.models,
    lmstudio: lmstudio.models,
    hasOllama: ollama.available,
    hasLMStudio: lmstudio.available,
  };
}

// ─── Pull a model into Ollama ─────────────────────────────────────
export async function pullModel(modelName, onProgress) {
  const res = await fetch(`${OLLAMA_URL}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: modelName, stream: true }),
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let lastStatus = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = decoder.decode(value).split('\n').filter(Boolean);
    for (const line of lines) {
      try {
        const data = JSON.parse(line);
        if (data.status && data.status !== lastStatus) {
          lastStatus = data.status;
          onProgress?.(data);
        }
      } catch {}
    }
  }
}

// ─── Ollama streaming chat ────────────────────────────────────────
export async function* ollamaStream(messages, model = DEFAULT_MODEL, options = {}) {
  const systemMsg = messages.find(m => m.role === 'system');
  const chatMsgs  = messages.filter(m => m.role !== 'system');

  const body = {
    model,
    messages: chatMsgs,
    stream: true,
    options: {
      temperature:   options.temperature   ?? 0.7,
      top_p:         options.topP          ?? 0.9,
      num_predict:   options.maxTokens     ?? 2048,
      repeat_penalty: options.repPenalty   ?? 1.1,
    },
  };

  if (systemMsg) body.system = systemMsg.content;

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
    signal:  AbortSignal.timeout(120000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ollama error: ${res.status} — ${err}`);
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = decoder.decode(value).split('\n').filter(Boolean);
    for (const line of lines) {
      try {
        const data = JSON.parse(line);
        if (data.message?.content) yield data.message.content;
        if (data.done) return;
      } catch {}
    }
  }
}

// ─── LM Studio streaming (OpenAI-compatible) ─────────────────────
export async function* lmStudioStream(messages, model = null, options = {}) {
  const body = {
    model:       model || 'local-model',
    messages,
    stream:      true,
    temperature: options.temperature ?? 0.7,
    max_tokens:  options.maxTokens   ?? 2048,
  };

  const res = await fetch(`${LMSTUDIO_URL}/v1/chat/completions`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer lm-studio' },
    body:    JSON.stringify(body),
    signal:  AbortSignal.timeout(120000),
  });

  if (!res.ok) throw new Error(`LM Studio error: ${res.status}`);

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = decoder.decode(value).split('\n').filter(Boolean);
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6);
        if (data === '[DONE]') return;
        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) yield content;
        } catch {}
      }
    }
  }
}

// ─── Auto-detect backend and stream ──────────────────────────────
let _backend  = null;
let _model    = null;
let _checking = false;

export async function detectBackend() {
  if (_checking) return { backend: _backend, model: _model };
  _checking = true;

  const ollama = await checkOllama();
  if (ollama.available && ollama.models.length > 0) {
    _backend = 'ollama';
    // Prefer: llama3, mistral, phi3, codellama, any
    const preferred = ['llama3.2','llama3.1','llama3','mistral','phi3','phi','codellama','gemma2','gemma','qwen2'];
    _model = preferred.find(p => ollama.models.some(m => m.startsWith(p))) || ollama.models[0];
    console.log(`[LLM] Using Ollama — model: ${_model}`);
    return { backend: 'ollama', model: _model, models: ollama.models };
  }

  const lm = await checkLMStudio();
  if (lm.available) {
    _backend = 'lmstudio';
    _model   = lm.models[0] || 'local-model';
    console.log(`[LLM] Using LM Studio — model: ${_model}`);
    return { backend: 'lmstudio', model: _model, models: lm.models };
  }

  _backend = 'fallback';
  console.log('[LLM] No local LLM detected — using smart fallback');
  return { backend: 'fallback', model: null, models: [] };
}

// ─── Universal stream function ────────────────────────────────────
export async function* streamLLM(messages, options = {}) {
  const { backend, model } = await detectBackend();

  if (backend === 'ollama') {
    yield* ollamaStream(messages, options.model || model, options);
  } else if (backend === 'lmstudio') {
    yield* lmStudioStream(messages, options.model || model, options);
  } else {
    // No LLM available — yield nothing (caller uses fallback)
    throw new Error('NO_LLM');
  }
}

// ─── Web search via DuckDuckGo Instant Answer API (free, no key) ──
export async function webSearch(query) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res  = await fetch(url, {
      headers: { 'User-Agent': 'KiprosAI/2.0' },
      signal:  AbortSignal.timeout(8000),
    });
    const data = await res.json();

    const results = [];

    // Abstract (main answer)
    if (data.AbstractText) {
      results.push({
        type:   'abstract',
        title:  data.Heading || query,
        text:   data.AbstractText,
        url:    data.AbstractURL || '',
        source: data.AbstractSource || '',
      });
    }

    // Related topics
    if (data.RelatedTopics?.length) {
      for (const topic of data.RelatedTopics.slice(0, 5)) {
        if (topic.Text && topic.FirstURL) {
          results.push({
            type:  'topic',
            title: topic.Text.split(' - ')[0] || topic.Text.slice(0, 60),
            text:  topic.Text,
            url:   topic.FirstURL,
          });
        }
        // Handle nested topics
        if (topic.Topics) {
          for (const sub of topic.Topics.slice(0, 3)) {
            if (sub.Text) results.push({ type: 'topic', title: sub.Text.slice(0, 60), text: sub.Text, url: sub.FirstURL || '' });
          }
        }
      }
    }

    // Infobox facts
    if (data.Infobox?.content?.length) {
      const facts = data.Infobox.content
        .filter(f => f.label && f.value)
        .slice(0, 6)
        .map(f => `${f.label}: ${f.value}`)
        .join('\n');
      if (facts) results.push({ type: 'facts', title: 'Key Facts', text: facts, url: '' });
    }

    // Answer (for calculations, conversions, etc.)
    if (data.Answer) {
      results.push({ type: 'answer', title: 'Answer', text: data.Answer, url: '' });
    }

    return { query, results, found: results.length > 0 };
  } catch (err) {
    return { query, results: [], found: false, error: err.message };
  }
}

// ─── Fetch and extract clean text from a URL ─────────────────────
export async function fetchURL(url) {
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 12000);
    const res  = await fetch(url, {
      signal:  ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KiprosAI/2.0)', 'Accept': 'text/html,*/*' },
    });
    const raw   = await res.text();
    const clean = raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[\s\S]*?<\/header>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s{3,}/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 8000);
    return { ok: true, content: clean, url, status: res.status };
  } catch (err) {
    return { ok: false, error: err.message, url };
  }
}

export { DEFAULT_MODEL, OLLAMA_URL };
