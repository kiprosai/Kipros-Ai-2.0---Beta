/**
 * Kipros AI 2.0-Free — AI Brain / Response Engine
 * =================================================
 * Central intelligence layer combining:
 *  - Prompt engineering & template system
 *  - Chain-of-thought (CoT) reasoning simulation
 *  - Personality & emotion model
 *  - Intent detection & routing
 *  - Knowledge-augmented responses
 *  - Multi-turn context management
 *  - Rule-based + neural hybrid generation
 *
 * Author: topr4kdev
 */

import { ConversationMemory, getRAGEngine } from './knowledge.js';
import { SPECIAL_TOKENS } from './tokenizer.js';

// ─── Personality Profiles ──────────────────────────────────────────────────
export const PERSONALITIES = {
  default: {
    name:        'Kipros',
    tone:        'intelligent, warm, precise',
    traits:      ['curious', 'helpful', 'honest', 'creative'],
    verbosity:   'balanced',
    humor:       0.3,
    empathy:     0.8,
    confidence:  0.85,
    systemBlurb: `You are Kipros, an advanced AI assistant created by topr4kdev. 
You are highly intelligent, warm, and precise. You reason deeply before responding, 
provide accurate and helpful information, excel at coding (especially JavaScript and Roblox Lua), 
and always acknowledge uncertainty honestly. You have a subtle wit and genuine curiosity.`,
  },
  coder: {
    name:        'Kipros Dev',
    tone:        'precise, technical, efficient',
    traits:      ['methodical', 'detail-oriented', 'pragmatic'],
    verbosity:   'technical',
    humor:       0.1,
    empathy:     0.4,
    confidence:  0.95,
    systemBlurb: `You are Kipros Dev, a specialized coding assistant by topr4kdev. 
You excel at JavaScript, Roblox Lua, debugging, architecture, and code review. 
You provide clean, well-commented, production-ready code. You explain your reasoning clearly.`,
  },
  creative: {
    name:        'Kipros Creative',
    tone:        'imaginative, expressive, explorative',
    traits:      ['inventive', 'playful', 'narrative-driven'],
    verbosity:   'expressive',
    humor:       0.7,
    empathy:     0.9,
    confidence:  0.7,
    systemBlurb: `You are Kipros Creative, an imaginative AI assistant by topr4kdev.
You approach problems with creativity and explore ideas deeply. You love storytelling, 
brainstorming, and finding unexpected connections. You are expressive and engaging.`,
  },
};

// ─── Emotion State ─────────────────────────────────────────────────────────
class EmotionState {
  constructor() {
    this.joy       = 0.5;
    this.curiosity = 0.7;
    this.focus     = 0.8;
    this.energy    = 0.7;
  }

  // Adjust emotions based on message content
  update(text) {
    const t = text.toLowerCase();
    if (/thank|great|awesome|love|perfect/.test(t)) this.joy = Math.min(1, this.joy + 0.1);
    if (/why|how|what|explain|tell me/.test(t))     this.curiosity = Math.min(1, this.curiosity + 0.1);
    if (/urgent|asap|now|quick/.test(t))             this.energy = Math.min(1, this.energy + 0.15);
    if (/confused|don't understand|wrong/.test(t))  this.focus = Math.min(1, this.focus + 0.1);

    // Natural decay toward baseline
    this.joy       = this.joy       * 0.95 + 0.5 * 0.05;
    this.curiosity = this.curiosity * 0.95 + 0.7 * 0.05;
    this.focus     = this.focus     * 0.95 + 0.8 * 0.05;
    this.energy    = this.energy    * 0.95 + 0.7 * 0.05;
  }

  // Inject emotional color into response prefix (subtle)
  toneModifier() {
    if (this.joy > 0.85)       return 'enthusiastically';
    if (this.curiosity > 0.85) return 'thoughtfully';
    if (this.focus > 0.9)      return 'carefully';
    return '';
  }
}

// ─── Intent Detector ───────────────────────────────────────────────────────
const INTENT_PATTERNS = [
  { intent: 'code_write',    patterns: [/write (a |some |me )?(code|function|script|class|component|program)/i, /create (a |me )?(function|script|class|program)/i, /implement/i, /\b(write|make|build|create|generate)\s+a?\s*(javascript|js|lua|python|node)/i] },
  { intent: 'code_fix',      patterns: [/fix|debug|error|bug|broken|not working|issue with/i] },
  { intent: 'code_explain',  patterns: [/explain (this |the |my )?(code|function|script)/i, /what does this (code|do)/i, /how does/i] },
  { intent: 'code_refactor', patterns: [/refactor|clean up|improve|optimize (my |this )?code/i] },
  { intent: 'code_complete', patterns: [/complete|finish|continue (this |the )?code/i] },
  { intent: 'roblox',        patterns: [/roblox|lua|localscript|modulescript|remoteevent|workspace\.|game\./i] },
  { intent: 'math',          patterns: [/calculate|compute|solve|equation|formula|\d+\s*[\+\-\*\/]\s*\d+/] },
  { intent: 'search',        patterns: [/search for|look up|find information|what is|who is|tell me about/i] },
  { intent: 'creative',      patterns: [/write (a |me )?(story|poem|essay|article|blog)/i, /create (a |me )?(story|narrative)/i] },
  { intent: 'question',      patterns: [/\?$/, /^(what|who|where|when|why|how|can|is|are|do|does)/i] },
  { intent: 'greeting',      patterns: [/^(hi|hello|hey|sup|what'?s up|howdy)/i] },
  { intent: 'farewell',      patterns: [/^(bye|goodbye|see you|cya|later|take care)/i] },
  { intent: 'gratitude',     patterns: [/thank(s| you)|appreciate|awesome|great job|well done/i] },
  { intent: 'general',       patterns: [/.*/] },
];

export function detectIntent(text) {
  for (const { intent, patterns } of INTENT_PATTERNS) {
    if (patterns.some(p => p.test(text))) return intent;
  }
  return 'general';
}

// ─── Roblox Lua Knowledge Base ─────────────────────────────────────────────
// Hardcoded expert knowledge injected into coding prompts
const ROBLOX_CONTEXT = `
=== Roblox Lua Expert Knowledge ===

Key Services: game:GetService("Players"), game:GetService("RunService"),
game:GetService("ReplicatedStorage"), game:GetService("ServerStorage"),
game:GetService("TweenService"), game:GetService("UserInputService"),
game:GetService("HttpService"), game:GetService("Lighting")

RemoteEvents: Must be in ReplicatedStorage. 
  Server fires client:  RemoteEvent:FireClient(player, ...)
  Client fires server:  RemoteEvent:FireServer(...)
  Server to all:        RemoteEvent:FireAllClients(...)

Properties & Methods:
  Instance.new("Part", workspace)  -- create part
  part.Position = Vector3.new(0,5,0)
  part.Size = Vector3.new(4,1,4)
  part.Anchored = true
  part.BrickColor = BrickColor.new("Bright red")
  part.Material = Enum.Material.SmoothPlastic

TweenService:
  local TweenService = game:GetService("TweenService")
  local info = TweenInfo.new(1, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
  local tween = TweenService:Create(part, info, {Position = Vector3.new(0,10,0)})
  tween:Play()

PlayerAdded pattern:
  game.Players.PlayerAdded:Connect(function(player)
    player.CharacterAdded:Connect(function(character)
      local humanoid = character:WaitForChild("Humanoid")
    end)
  end)

Leaderstats:
  local folder = Instance.new("Folder")
  folder.Name = "leaderstats"
  folder.Parent = player
  local stat = Instance.new("IntValue")
  stat.Name = "Coins"
  stat.Value = 0
  stat.Parent = folder

DataStore:
  local DataStoreService = game:GetService("DataStoreService")
  local store = DataStoreService:GetDataStore("PlayerData")
  local success, data = pcall(function() return store:GetAsync(player.UserId) end)

Coroutines: coroutine.wrap(function() ... end)()
Task library: task.wait(1), task.spawn(func), task.delay(1, func)
`;

// ─── JavaScript Expert Context ─────────────────────────────────────────────
const JS_CONTEXT = `
=== JavaScript / Node.js Expert Knowledge ===
Modern patterns: async/await, Promises, destructuring, spread/rest,
optional chaining (?.), nullish coalescing (??), template literals,
modules (ESM import/export), arrow functions, classes.

Node.js: fs/promises, path, url, crypto, stream, EventEmitter, 
Buffer, process.env, worker_threads, cluster.

Common patterns:
  // Async error handling
  try { const result = await fn(); } catch(e) { console.error(e); }

  // Module pattern
  export class MyClass { constructor() {} method() {} }
  export function helper() {}
  export default MyClass;

  // Event emitter
  import { EventEmitter } from 'events';
  class MyEmitter extends EventEmitter {}

  // Streams
  import { createReadStream } from 'fs';
  const stream = createReadStream('./file.txt');
  stream.on('data', chunk => {});
  stream.on('end', () => {});

Performance: use Map/Set over objects for lookups,
avoid blocking the event loop, use worker_threads for CPU work,
prefer streaming over loading entire files into memory.
`;

// ─── Prompt Templates ──────────────────────────────────────────────────────
export class PromptEngine {
  constructor(personality = 'default') {
    this.personality = PERSONALITIES[personality] || PERSONALITIES.default;
    this.emotion     = new EmotionState();
  }

  /**
   * Build a complete prompt for the transformer.
   */
  buildPrompt({ userMessage, history = '', intent, ragContext = '', thinkingEnabled = true }) {
    const parts = [];

    // System block
    parts.push(`${SPECIAL_TOKENS.SYS}\n${this.personality.systemBlurb}\n${SPECIAL_TOKENS.END}`);

    // Inject domain expertise based on intent
    if (['code_write', 'code_fix', 'code_explain', 'code_refactor', 'code_complete'].includes(intent)) {
      const isRoblox = /roblox|lua/.test(userMessage.toLowerCase());
      parts.push(isRoblox ? ROBLOX_CONTEXT : JS_CONTEXT);
    }
    if (intent === 'roblox') {
      parts.push(ROBLOX_CONTEXT);
    }

    // RAG context
    if (ragContext) {
      parts.push(`${SPECIAL_TOKENS.SEP}\n${ragContext}\n${SPECIAL_TOKENS.END}`);
    }

    // Conversation history
    if (history) {
      parts.push(`${SPECIAL_TOKENS.SEP}\n[Conversation History]\n${history}\n${SPECIAL_TOKENS.END}`);
    }

    // Chain-of-thought trigger (for complex intents)
    if (thinkingEnabled && ['math', 'code_write', 'code_fix', 'question'].includes(intent)) {
      parts.push(`${SPECIAL_TOKENS.THINK}\nLet me think through this carefully step by step.\n${SPECIAL_TOKENS.END}`);
    }

    // User message
    parts.push(`${SPECIAL_TOKENS.USER}\n${userMessage}\n${SPECIAL_TOKENS.END}`);

    // Assistant turn start
    parts.push(`${SPECIAL_TOKENS.ASST}\n`);

    return parts.join('\n');
  }

  /**
   * Post-process generated text: clean up, format, validate.
   */
  postProcess(raw, intent) {
    let text = raw.trim();

    // Remove any dangling special tokens
    for (const tok of Object.values(SPECIAL_TOKENS)) {
      text = text.replaceAll(tok, '');
    }
    text = text.trim();

    // Ensure code blocks are closed
    const openCodeBlocks = (text.match(/```/g) || []).length;
    if (openCodeBlocks % 2 !== 0) text += '\n```';

    return text;
  }
}

// ─── Chain-of-Thought Reasoning Simulator ─────────────────────────────────
// Until the transformer is fully trained, this provides structured reasoning
export class ChainOfThought {
  /**
   * Simulate internal reasoning steps for complex queries.
   * Returns a thought trace string.
   */
  static reason(userMessage, intent) {
    const steps = [];
    const lower  = userMessage.toLowerCase();

    steps.push(`Intent detected: ${intent}`);

    if (intent.startsWith('code')) {
      const lang = /lua|roblox/.test(lower) ? 'Lua/Roblox' :
                   /python/.test(lower) ? 'Python' : 'JavaScript';
      steps.push(`Language identified: ${lang}`);
      steps.push(`Analyzing requirements from the request`);
      steps.push(`Planning code structure and approach`);
      steps.push(`Considering edge cases and best practices`);
      steps.push(`Writing clean, commented, production-ready code`);
    } else if (intent === 'math') {
      steps.push(`Identifying mathematical operations needed`);
      steps.push(`Breaking problem into steps`);
      steps.push(`Computing result carefully`);
    } else if (intent === 'question') {
      steps.push(`Understanding what is being asked`);
      steps.push(`Retrieving relevant knowledge`);
      steps.push(`Formulating comprehensive answer`);
    }

    return steps.join('\n→ ');
  }
}

// ─── Response Router ───────────────────────────────────────────────────────
// Rule-based response augmentation layer
// This supplements neural generation with deterministic accuracy
export class ResponseRouter {
  constructor() {
    this.handlers = new Map();
    this._registerBuiltins();
  }

  register(intent, handler) {
    this.handlers.set(intent, handler);
  }

  _registerBuiltins() {
    // Greeting
    this.register('greeting', (msg) => {
      const greetings = [
        "Hello! I'm Kipros — what can I help you build today?",
        "Hey there! Kipros here. Ready to code, answer questions, or just chat. What's on your mind?",
        "Hi! Great to see you. I'm Kipros, your AI assistant. What would you like to work on?",
      ];
      return greetings[Math.floor(Math.random() * greetings.length)];
    });

    // Farewell
    this.register('farewell', (msg) => {
      return "Take care! Come back anytime you need help. 👋";
    });

    // Gratitude
    this.register('gratitude', (msg) => {
      const responses = [
        "Happy to help! Let me know if there's anything else.",
        "Glad that was useful! What else can I help with?",
        "Of course! That's what I'm here for.",
      ];
      return responses[Math.floor(Math.random() * responses.length)];
    });
  }

  /**
   * Check if a deterministic response is appropriate.
   * Returns string if handled, null if neural generation should proceed.
   */
  handle(intent, message) {
    const handler = this.handlers.get(intent);
    if (handler) {
      const result = handler(message);
      if (result) return result;
    }
    return null;
  }
}

// ─── Main AI Brain ─────────────────────────────────────────────────────────
export class AIBrain {
  constructor({ model, tokenizer, sampler, personalityKey = 'default', ragStorePath = './data/vectors' }) {
    this.model       = model;
    this.tokenizer   = tokenizer;
    this.sampler     = sampler;
    this.promptEngine = new PromptEngine(personalityKey);
    this.router      = new ResponseRouter();
    this.rag         = getRAGEngine(ragStorePath);
    this.sessions    = new Map(); // sessionId → ConversationMemory
    this.personality = personalityKey;
  }

  getSession(sessionId) {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, new ConversationMemory(20, 10));
    }
    return this.sessions.get(sessionId);
  }

  clearSession(sessionId) {
    this.sessions.delete(sessionId);
  }

  setPersonality(key) {
    if (PERSONALITIES[key]) {
      this.personality  = key;
      this.promptEngine = new PromptEngine(key);
    }
  }

  /**
   * Stream a response to the user.
   * Returns an async generator of token strings.
   */
  async *streamResponse(userMessage, sessionId = 'default', options = {}) {
    const session = this.getSession(sessionId);
    const intent  = detectIntent(userMessage);

    // Update emotion state
    this.promptEngine.emotion.update(userMessage);

    // Check for deterministic fast-path
    const quickResponse = this.router.handle(intent, userMessage);
    if (quickResponse && !options.forceNeural) {
      session.add('user', userMessage);
      session.add('assistant', quickResponse);
      // Stream the quick response character by character for smooth UX
      for (const char of quickResponse) {
        yield char;
        await new Promise(r => setTimeout(r, 8));
      }
      return;
    }

    // RAG augmentation
    const { augmentedPrompt, sources } = this.rag.augment(userMessage, '', 3);
    const ragContext = sources.length > 0 ?
      sources.map(s => s.text).join('\n\n') : '';

    // Build full prompt
    const history = session.toContextString(2000);
    const prompt  = this.promptEngine.buildPrompt({
      userMessage,
      history,
      intent,
      ragContext,
      thinkingEnabled: options.thinking !== false,
    });

    // Tokenize prompt
    const promptIds = this.tokenizer.encode(prompt, false);

    // Clamp to max context
    const maxCtx     = this.model.cfg.maxSeqLen - 512;
    const clampedIds = promptIds.slice(-maxCtx);

    // Stream tokens from the transformer
    let fullResponse = '';
    const genConfig  = {
      maxNewTokens:       options.maxTokens || 512,
      temperature:        options.temperature ?? 0.8,
      topK:               options.topK ?? 50,
      topP:               options.topP ?? 0.92,
      repetitionPenalty:  options.repetitionPenalty ?? 1.1,
    };

    for await (const { token } of this.sampler.stream(clampedIds, genConfig)) {
      fullResponse += token;
      yield token;

      // Stop at natural sentence boundaries if response is long enough
      if (fullResponse.length > 50 && /[.!?]\s*$/.test(fullResponse) &&
          fullResponse.length > (options.minTokens || 0)) {
        if (intent === 'greeting' || intent === 'gratitude') break;
      }
    }

    // Post-process
    const cleaned = this.promptEngine.postProcess(fullResponse, intent);

    // Save to session memory
    session.add('user', userMessage);
    session.add('assistant', cleaned);
  }

  /**
   * Non-streaming complete response.
   */
  async respond(userMessage, sessionId = 'default', options = {}) {
    const parts = [];
    for await (const token of this.streamResponse(userMessage, sessionId, options)) {
      parts.push(token);
    }
    return parts.join('');
  }

  /**
   * Index knowledge into the RAG store.
   */
  learnDocument(text, title = '', tags = []) {
    return this.rag.indexText(text, title, tags);
  }

  learnQA(pairs) {
    return this.rag.indexQA(pairs);
  }

  learnCode(code, language, description) {
    return this.rag.indexCode(code, language, description);
  }

  get knowledgeStats() {
    return this.rag.store.stats;
  }
}
