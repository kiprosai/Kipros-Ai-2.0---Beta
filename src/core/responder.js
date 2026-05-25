/**
 * Kipros AI 2.0 — Full Responder with Ollama + Web Search + Step Display
 * Author: topr4kdev
 */
import { detectIntent } from './brain.js';
import { CodingIntelligence } from '../coding/intelligence.js';
import { streamLLM, webSearch, fetchURL, detectBackend, checkOllama } from './llm.js';

// ─── System prompt ────────────────────────────────────────────────
function buildSystemPrompt(personality = 'default') {
  const personas = {
    default: `You are Kipros AI, a highly intelligent and helpful AI assistant created by topr4kdev.
You are knowledgeable about ALL topics: programming, science, math, history, writing, and more.
You give accurate, detailed answers. When writing code, use proper syntax highlighting.
When you need clarification, ask the user a specific question.
You are conversational, clear, and genuinely helpful. Never say you cannot do something without trying.`,

    coder: `You are Kipros Dev, an expert software engineer AI by topr4kdev.
You excel at: JavaScript, TypeScript, Python, Roblox Lua, Rust, Go, C++, SQL, and more.
Write production-quality, well-commented code. Always explain your code choices.
When debugging, identify the root cause and fix it. Ask clarifying questions about requirements when needed.`,

    creative: `You are Kipros Creative, an imaginative AI assistant by topr4kdev.
You are expressive, creative, and love exploring ideas. Help with writing, brainstorming, storytelling.
Be engaging and inspire creativity. Ask questions to better understand the user's vision.`,
  };
  return personas[personality] || personas.default;
}

// ─── Step Logger ──────────────────────────────────────────────────
class StepLogger {
  constructor(onStep) { this.onStep = onStep || (() => {}); }
  add(emoji, text) { this.onStep({ emoji, text, time: Date.now() }); }
}

// ─── Web search integration ───────────────────────────────────────
const SEARCH_TRIGGERS = /\b(latest|recent|current|today|now|2024|2025|who is|what is the price|weather|news|search for|look up|find information about|when did|score of|stock price|population of)\b/i;

function needsSearch(message) {
  return SEARCH_TRIGGERS.test(message);
}

// ─── Question detection — should AI ask a clarifying question? ───
const VAGUE_PATTERNS = [
  { pattern: /^(fix|help|debug|check|improve|optimize)\s*$/i, question: "What would you like me to fix or help with? Please paste your code or describe the issue." },
  { pattern: /^(write|make|create|build|generate)\s*$/i, question: "What would you like me to write or create? Please give me more details — what language, what functionality, any specific requirements?" },
  { pattern: /^(explain)\s*$/i, question: "What would you like me to explain? Please specify the topic or paste the code you want explained." },
  { pattern: /^(code|script)\s*$/i, question: "What kind of code or script do you need? Please tell me:\n- What should it do?\n- What language? (JavaScript, Python, Roblox Lua, etc.)\n- Any specific requirements?" },
  { pattern: /^(roblox|game)\s*$/i, question: "What Roblox feature would you like help with? For example:\n- A DataStore system\n- RemoteEvents for client-server communication\n- A shop or leaderboard\n- NPC AI\n- GUI system" },
];

function checkVague(message) {
  const trimmed = message.trim();
  for (const { pattern, question } of VAGUE_PATTERNS) {
    if (pattern.test(trimmed)) return question;
  }
  if (trimmed.length < 8 && !/^(hi|hey|hello|thanks|ty|bye|ok|yes|no|yep|nope)$/i.test(trimmed)) {
    return "Could you give me more details? The more specific you are, the better I can help!";
  }
  return null;
}

// ─── Build conversation messages for LLM ─────────────────────────
function buildMessages(systemPrompt, history, userMessage, context = '') {
  const msgs = [{ role: 'system', content: systemPrompt }];

  // Add conversation history
  if (history && history.length > 0) {
    const recent = history.slice(-10); // last 10 turns
    for (const turn of recent) {
      msgs.push({ role: turn.role === 'user' ? 'user' : 'assistant', content: turn.content });
    }
  }

  // Build user message with context
  let finalUser = userMessage;
  if (context) {
    finalUser = `${context}\n\n---\n\nUser question: ${userMessage}`;
  }

  msgs.push({ role: 'user', content: finalUser });
  return msgs;
}

// ─── Fallback smart responses (when no LLM available) ────────────
const FALLBACK_KB = {
  "hello|hi|hey|sup": () => "Hey! I'm Kipros AI. I work best with Ollama installed. Run `ollama run llama3.2` and I'll be much smarter! What can I help you with?",
  "who are you|what are you|what is kipros": () => "I'm **Kipros AI 2.0-Free** by **topr4kdev** — a self-hosted AI assistant. For full AI capabilities, install [Ollama](https://ollama.com) and run any model like `llama3.2`, `mistral`, or `phi3`.",
  "what is javascript|explain javascript": () => "JavaScript is a high-level, dynamic programming language used for web development. It runs in browsers and on servers (Node.js). Key features: async/await, closures, classes, modules, arrow functions.\n\n```js\nconst greet = name => `Hello, ${name}!`;\nconsole.log(greet('World'));\n```",
  "how do i|how to|what is|explain|define": () => null, // Let the general fallback handle
};

function getFallback(message) {
  const lower = message.toLowerCase();
  for (const [keys, fn] of Object.entries(FALLBACK_KB)) {
    if (keys.split('|').some(k => lower.includes(k))) {
      const result = fn();
      if (result) return result;
    }
  }
  return null;
}

// ─── Main Responder ───────────────────────────────────────────────
export class SmartResponder {
  constructor() {
    this._backendInfo = null;
    this._checkingBackend = false;
    // Check backend on startup
    this._initBackend();
  }

  async _initBackend() {
    if (this._checkingBackend) return;
    this._checkingBackend = true;
    this._backendInfo = await detectBackend();
    this._checkingBackend = false;
  }

  async getBackendInfo() {
    if (!this._backendInfo) await this._initBackend();
    return this._backendInfo;
  }

  /**
   * Main respond method — streams response via onToken callback
   * Returns full response string
   */
  async respond(userMessage, conversationMemory, options = {}) {
    const {
      onStep, onToken, fileContent, fileType, fileName,
      imageData, userStore, personality = 'default',
    } = options;

    const log = new StepLogger(onStep);
    const msg = (userMessage || '').trim();

    // ── 1. URL detection ──────────────────────────────────────────
    const urlMatch = msg.match(/https?:\/\/[^\s]+/);
    if (urlMatch) {
      const url = urlMatch[0];
      log.add('🌐', `Fetching: ${url}`);
      const result = await fetchURL(url);
      if (result.ok) {
        log.add('✅', `Fetched ${result.content.length} chars`);
        if (userStore) {
          try { userStore.addDocument(result.content, { title: url, source: 'web-fetch' }); } catch {}
          log.add('💾', 'Saved to your knowledge base');
        }
      const backend = await this.getBackendInfo();
      if (backend.backend !== 'fallback') {
        log.add('🧠', `Analyzing with ${backend.model}...`);
        const question = msg.replace(url, '').trim() || 'Summarize this page and explain the key points in detail.';
        const enrichedSystem = buildSystemPrompt(personality) +
          `\n\n--- Page content from ${url} ---\n${result.content.slice(0, 4000)}\n--- End page ---\n\nUse this page content to answer the user. Generate a proper answer, don't just copy the content.`;
        return await this._streamFromLLM(
          buildMessages(enrichedSystem, conversationMemory?.toMessages?.() || [], question, ''),
          options
        );
      }
      return `## 🌐 ${url}\n\n${result.content.slice(0, 1500)}${result.content.length > 1500 ? '\n\n*[truncated — install Ollama for AI analysis]*' : ''}`;
      }
      log.add('❌', `Failed: ${result.error}`);
      return `I couldn't fetch that URL.\n**Error:** ${result.error}\n\nMake sure the URL is accessible and not behind a login.`;
    }

    // ── 2. File upload ────────────────────────────────────────────
    if (fileContent || imageData) {
      return await this._handleFile({ fileContent, fileType, fileName, imageData, userMessage: msg, userStore, log, options, personality, conversationMemory });
    }

    // ── 3. Check if message is too vague — ask clarifying question ─
    const clarifyQ = checkVague(msg);
    if (clarifyQ) {
      log.add('❓', 'Asking clarifying question...');
      return clarifyQ;
    }

    // ── 4. Check backend availability ─────────────────────────────
    log.add('🔍', 'Analyzing your message...');
    const backend = await this.getBackendInfo();

    // ── 5. Web search if needed ───────────────────────────────────
    let searchContext = '';
    if (needsSearch(msg) && backend.backend !== 'fallback') {
      log.add('🔎', `Searching the web for: ${msg.slice(0, 50)}...`);
      const searchResult = await webSearch(msg);
      if (searchResult.found && searchResult.results.length > 0) {
        log.add('✅', `Found ${searchResult.results.length} results`);
        searchContext = `Web search results for "${msg}":\n\n` +
          searchResult.results.map(r => `**${r.title}**\n${r.text}${r.url ? `\nSource: ${r.url}` : ''}`).join('\n\n---\n\n');
      } else {
        log.add('⚠️', 'No web results found, using knowledge base');
      }
    }

    // ── 6. RAG search from user's knowledge base ──────────────────
    let ragContext = '';
    if (userStore && userStore.stats.chunks > 0) {
      log.add('📚', `Searching ${userStore.stats.chunks} indexed documents...`);
      const results = userStore.search(msg, 5);
      const good = results.filter(r => r.score > 0.12);
      if (good.length > 0) {
        log.add('✅', `Found ${good.length} relevant documents`);
        ragContext = `Relevant context from knowledge base:\n\n` +
          good.map(r => `[${r.metadata?.title || 'Document'}]\n${r.text}`).join('\n\n---\n\n');
      }
    }

    // ── 7. Combine contexts ───────────────────────────────────────
    const fullContext = [searchContext, ragContext].filter(Boolean).join('\n\n===\n\n');

    // ── 8. LLM generates the answer (KB/search = context only) ───
    if (backend.backend !== 'fallback') {
      log.add('🧠', `Generating answer with ${backend.model}...`);

      // Build system prompt — KB context injected as background knowledge
      let enrichedSystem = buildSystemPrompt(personality);
      if (fullContext) {
        enrichedSystem += `\n\n--- Background context (use as reference, do NOT copy verbatim) ---\n${fullContext.slice(0, 3000)}\n--- End context ---\n\nGenerate your own complete answer. Use the context above only to inform your response, not as the response itself.`;
      }

      const messages = buildMessages(
        enrichedSystem,
        conversationMemory?.toMessages?.() || [],
        msg,
        '' // context already in system prompt
      );
      return await this._streamFromLLM(messages, options);
    }

    // ── 9. No LLM installed ───────────────────────────────────────
    log.add('⚠️', 'No local LLM found');
    return this._noLLMFallback(msg);
  }

  async _streamFromLLM(messages, options = {}) {
    const { onToken } = options;
    let full = '';
    try {
      for await (const token of streamLLM(messages, {
        temperature: options.temperature ?? 0.7,
        maxTokens:   options.maxTokens   ?? 2048,
        topP:        options.topP        ?? 0.9,
        model:       options.model,
      })) {
        full += token;
        onToken?.(token);
      }
      return full || 'I had trouble generating a response. Please try again.';
    } catch (err) {
      if (err.message === 'NO_LLM') return this._noLLMFallback('');
      if (err.message.includes('model')) {
        return `⚠️ Model not found. Run: \`ollama pull ${options.model || 'llama3.2'}\`\n\nThen restart Kipros AI.`;
      }
      console.error('[LLM stream error]', err.message);
      return `Sorry, I encountered an error: ${err.message}. Please check that Ollama is running.`;
    }
  }

  async _handleFile({ fileContent, fileType, fileName, imageData, userMessage, userStore, log, options, personality, conversationMemory }) {
    if (imageData) {
      log.add('🖼️', 'Image received');
      const backend = await this.getBackendInfo();
      if (backend.backend !== 'fallback') {
        // Vision models — Ollama supports llava
        log.add('🧠', 'Analyzing image...');
        const q = userMessage || 'Describe this image in detail. If it contains code, transcribe it. If it contains an error, explain how to fix it.';
        try {
          const messages = [
            { role: 'system', content: buildSystemPrompt(personality) },
            { role: 'user', content: q, images: [imageData.split(',')[1]] },
          ];
          return await this._streamFromLLM(messages, { ...options, model: 'llava' });
        } catch {
          // llava not available
        }
      }
      return `I received your image!\n\nFor image analysis, install the llava model:\n\`\`\`bash\nollama pull llava\n\`\`\`\n\nOr describe what's in the image and I'll help with that.`;
    }

    log.add('📄', `Reading: ${fileName || 'file'}`);
    const content = fileContent.slice(0, 6000);
    const lang    = CodingIntelligence.detectLanguage(content);

    if (lang !== 'unknown') {
      log.add('🔍', `Language: ${lang.toUpperCase()}`);
      const bugs   = CodingIntelligence.detectBugs(content, lang);
      const struct = CodingIntelligence.parseCodeStructure(content, lang);
      log.add('✅', `${struct.lines} lines · ${struct.functions.length} functions · ${bugs.length} issues`);

      // Index to knowledge base
      if (userStore) {
        try { userStore.addDocument(`File: ${fileName}\n\`\`\`${lang}\n${content}\n\`\`\``, { title: fileName, type: 'code', language: lang }); } catch {}
        log.add('💾', 'Saved to knowledge base');
      }

      const backend = await this.getBackendInfo();
      if (backend.backend !== 'fallback') {
        log.add('🧠', 'AI is analyzing code...');
        const question = userMessage && userMessage.length > 5
          ? userMessage
          : `Analyze this ${lang} code. Explain what it does, identify any bugs or issues, suggest improvements, and provide the fixed/improved version if needed.`;
        const context = `File: ${fileName || 'uploaded file'}\nLanguage: ${lang}\n\nCode:\n\`\`\`${lang}\n${content}\n\`\`\`\n\nStatic analysis:\n- Lines: ${struct.lines}\n- Functions: ${struct.functions.length}\n- Issues found: ${bugs.length}\n${bugs.map(b=>`  - Line ${b.line}: ${b.message}`).join('\n')}`;
        const messages = buildMessages(buildSystemPrompt(personality), conversationMemory?.toMessages?.() || [], question, context);
        return await this._streamFromLLM(messages, options);
      }

      // Fallback code analysis
      let response = `## 📄 \`${fileName || 'file'}\` (${lang.toUpperCase()})\n\n**${struct.lines} lines** · **${struct.functions.length} functions**\n\n`;
      if (bugs.length > 0) {
        response += `### ⚠️ Issues (${bugs.length})\n`;
        bugs.slice(0, 8).forEach(b => { const i = b.severity==='error'?'🔴':b.severity==='warning'?'🟡':'🔵'; response += `${i} **Line ${b.line}:** ${b.message}\n`; });
      } else {
        response += `### ✅ No obvious issues detected\n`;
      }
      response += `\n*Install Ollama for deep AI code analysis: \`ollama run llama3.2\`*`;
      return response;
    }

    // Plain text document
    log.add('📖', 'Indexing document...');
    if (userStore) {
      try { userStore.addDocument(content, { title: fileName || 'document', source: 'upload' }); } catch {}
      log.add('💾', 'Indexed to knowledge base');
    }

    const backend = await this.getBackendInfo();
    if (backend.backend !== 'fallback' && userMessage && userMessage.length > 5) {
      const messages = buildMessages(buildSystemPrompt(personality), [], userMessage, `Document content:\n\n${content.slice(0, 4000)}`);
      return await this._streamFromLLM(messages, options);
    }

    return `## 📄 Document Indexed: \`${fileName || 'file'}\`\n\nPreview:\n\`\`\`\n${content.slice(0, 400)}${content.length > 400 ? '\n...' : ''}\n\`\`\`\n\nIndexed to your knowledge base. Ask me questions about it!`;
  }

  _noLLMFallback(msg) {
    return `## ⚠️ Ollama Kurulu Değil

Kipros AI gerçek cevap üretmek için **Ollama** gerektirir. Knowledge base sadece yardımcı kaynak olarak kullanılır, doğrudan cevap vermez.

### Kurulum (2 dakika):
\`\`\`bash
# 1. Ollama kur
curl -fsSL https://ollama.com/install.sh | sh
# Windows/Mac: https://ollama.com adresinden indir

# 2. Bir model çek (birini seç):
ollama pull llama3.2      # En iyi genel kullanım (2GB)
ollama pull phi3          # Hızlı, kod için iyi (2GB)
ollama pull mistral       # Yüksek kalite (4GB)
ollama pull codellama     # Kod yazma uzmanı (4GB)

# 3. Kipros AI'yi yeniden başlat
npm start
\`\`\`

### Termux için:
\`\`\`bash
pkg install ollama
ollama pull llama3.2
\`\`\`

---
${msg ? `❓ Sorunuz: **"${msg}"** — Ollama kurulduktan sonra bu soruya gerçek AI cevabı alacaksınız.` : ''}`;
  }
}

export const smartResponder = new SmartResponder();
