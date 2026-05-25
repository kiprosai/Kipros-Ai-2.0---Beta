/**
 * Kipros AI 2.0-Free — Utility Helpers
 * ======================================
 * Shared utilities used across all modules:
 *  - Structured logger with levels and color
 *  - Config loader from .env
 *  - File utilities (safe read/write, exists)
 *  - Performance monitor (timing, memory)
 *  - String helpers
 *  - Retry logic for async ops
 *
 * Author: topr4kdev
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { performance } from 'perf_hooks';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── ANSI Colors ────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  dim:    '\x1b[2m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  blue:   '\x1b[34m',
  magenta:'\x1b[35m',
  cyan:   '\x1b[36m',
  white:  '\x1b[37m',
  gray:   '\x1b[90m',
};

// ─── Logger ─────────────────────────────────────────────────────
export const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 };

export class Logger {
  constructor(name, level = 'info') {
    this.name      = name;
    this.level     = LOG_LEVELS[level] ?? LOG_LEVELS.info;
    this.history   = [];
    this.maxHistory = 500;
  }

  _write(level, color, ...args) {
    if (LOG_LEVELS[level] < this.level) return;

    const ts  = new Date().toISOString().split('T')[1].slice(0, 12);
    const tag = `${C.dim}${ts}${C.reset} ${color}${level.toUpperCase().padEnd(5)}${C.reset} ${C.cyan}[${this.name}]${C.reset}`;
    const msg = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');

    console.log(`${tag} ${msg}`);

    this.history.push({ level, message: msg, timestamp: Date.now() });
    if (this.history.length > this.maxHistory) this.history.shift();
  }

  debug(...args)  { this._write('debug', C.gray,    ...args); }
  info(...args)   { this._write('info',  C.blue,    ...args); }
  warn(...args)   { this._write('warn',  C.yellow,  ...args); }
  error(...args)  { this._write('error', C.red,     ...args); }
  success(...args){ this._write('info',  C.green,   ...args); }

  child(name) {
    return new Logger(`${this.name}:${name}`, Object.keys(LOG_LEVELS)[this.level]);
  }

  getLogs(level = null, limit = 100) {
    let logs = [...this.history];
    if (level) logs = logs.filter(l => l.level === level);
    return logs.slice(-limit);
  }
}

// Shared root logger
export const log = new Logger('Kipros', process.env.LOG_LEVEL || 'info');

// ─── Config Loader ───────────────────────────────────────────────
export class Config {
  constructor(envPath = '.env') {
    this._data = {};
    this._load(envPath);
  }

  _load(envPath) {
    // Load from process.env first
    this._data = { ...process.env };

    // Load and parse .env file
    if (existsSync(envPath)) {
      const lines = readFileSync(envPath, 'utf-8').split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf('=');
        if (idx < 0) continue;
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        if (!this._data[key]) this._data[key] = val; // env takes precedence
      }
    }
  }

  get(key, defaultVal = null) {
    return this._data[key] ?? defaultVal;
  }

  getInt(key, defaultVal = 0) {
    const v = parseInt(this._data[key]);
    return isNaN(v) ? defaultVal : v;
  }

  getFloat(key, defaultVal = 0.0) {
    const v = parseFloat(this._data[key]);
    return isNaN(v) ? defaultVal : v;
  }

  getBool(key, defaultVal = false) {
    const v = this._data[key];
    if (v === undefined) return defaultVal;
    return ['true', '1', 'yes', 'on'].includes(v.toLowerCase());
  }

  getRequired(key) {
    const v = this._data[key];
    if (v === undefined) throw new Error(`Missing required config: ${key}`);
    return v;
  }

  // Get transformer model config from env
  getModelConfig() {
    return {
      nLayers:   this.getInt('MODEL_LAYERS',  6),
      nHeads:    this.getInt('MODEL_HEADS',   8),
      dModel:    this.getInt('MODEL_DIM',     256),
      dFF:       this.getInt('MODEL_FF_DIM',  1024),
      vocabSize: this.getInt('MODEL_VOCAB',   8192),
      maxSeqLen: this.getInt('MODEL_MAX_SEQ', 2048),
      dropout:   this.getFloat('MODEL_DROPOUT', 0.1),
    };
  }

  // Get generation config from env
  getGenConfig() {
    return {
      temperature:       this.getFloat('DEFAULT_TEMPERATURE', 0.8),
      topK:              this.getInt('DEFAULT_TOP_K',         50),
      topP:              this.getFloat('DEFAULT_TOP_P',       0.92),
      maxNewTokens:      this.getInt('DEFAULT_MAX_TOKENS',   512),
      repetitionPenalty: this.getFloat('DEFAULT_REP_PENALTY', 1.1),
    };
  }
}

export const config = new Config();

// ─── File Utilities ──────────────────────────────────────────────
export const Files = {
  /**
   * Safely read a JSON file. Returns null on failure.
   */
  readJSON(filePath, fallback = null) {
    try {
      if (!existsSync(filePath)) return fallback;
      return JSON.parse(readFileSync(filePath, 'utf-8'));
    } catch { return fallback; }
  },

  /**
   * Safely write a JSON file. Creates parent dirs automatically.
   */
  writeJSON(filePath, data, pretty = true) {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data), 'utf-8');
  },

  /**
   * Safely read text. Returns fallback on failure.
   */
  readText(filePath, fallback = '') {
    try {
      if (!existsSync(filePath)) return fallback;
      return readFileSync(filePath, 'utf-8');
    } catch { return fallback; }
  },

  /**
   * Safely write text. Creates parent dirs.
   */
  writeText(filePath, content) {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, 'utf-8');
  },

  /**
   * Ensure a directory exists.
   */
  ensureDir(dirPath) {
    mkdirSync(dirPath, { recursive: true });
  },

  /**
   * Resolve path relative to project root.
   */
  root(...parts) {
    return path.join(__dirname, '..', '..', ...parts);
  },
};

// ─── Performance Monitor ──────────────────────────────────────────
export class Perf {
  constructor() {
    this.timers  = new Map();
    this.metrics = new Map();
  }

  /**
   * Start a named timer.
   */
  start(name) {
    this.timers.set(name, performance.now());
    return this;
  }

  /**
   * End a timer. Returns elapsed ms.
   */
  end(name) {
    const start = this.timers.get(name);
    if (start === undefined) return 0;
    const elapsed = performance.now() - start;
    this.timers.delete(name);

    // Record in metrics
    if (!this.metrics.has(name)) {
      this.metrics.set(name, { count: 0, total: 0, min: Infinity, max: 0 });
    }
    const m   = this.metrics.get(name);
    m.count  += 1;
    m.total  += elapsed;
    m.min     = Math.min(m.min, elapsed);
    m.max     = Math.max(m.max, elapsed);

    return elapsed;
  }

  /**
   * Time a function call.
   */
  async time(name, fn) {
    this.start(name);
    const result = await fn();
    const ms     = this.end(name);
    return { result, ms };
  }

  /**
   * Get memory usage.
   */
  memory() {
    const m = process.memoryUsage();
    return {
      rss:       `${(m.rss       / 1024 / 1024).toFixed(1)}MB`,
      heapUsed:  `${(m.heapUsed  / 1024 / 1024).toFixed(1)}MB`,
      heapTotal: `${(m.heapTotal / 1024 / 1024).toFixed(1)}MB`,
      external:  `${(m.external  / 1024 / 1024).toFixed(1)}MB`,
    };
  }

  /**
   * Get all metrics summary.
   */
  summary() {
    const result = {};
    for (const [name, m] of this.metrics.entries()) {
      result[name] = {
        count: m.count,
        avgMs: +(m.total / m.count).toFixed(2),
        minMs: +m.min.toFixed(2),
        maxMs: +m.max.toFixed(2),
        totalMs: +m.total.toFixed(2),
      };
    }
    return result;
  }

  reset() { this.metrics.clear(); }
}

export const perf = new Perf();

// ─── String Utilities ─────────────────────────────────────────────
export const Str = {
  /**
   * Truncate string with ellipsis.
   */
  truncate(str, max = 100, suffix = '...') {
    if (!str || str.length <= max) return str;
    return str.slice(0, max - suffix.length) + suffix;
  },

  /**
   * Capitalize first letter.
   */
  capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  },

  /**
   * Convert camelCase to Title Case.
   */
  camelToTitle(str) {
    return str.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
  },

  /**
   * Convert snake_case to Title Case.
   */
  snakeToTitle(str) {
    return str.split('_').map(w => Str.capitalize(w)).join(' ');
  },

  /**
   * Count words in a string.
   */
  wordCount(str) {
    return (str.match(/\S+/g) || []).length;
  },

  /**
   * Extract code blocks from markdown text.
   */
  extractCodeBlocks(text) {
    const blocks = [];
    const regex  = /```(\w*)\n([\s\S]*?)```/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      blocks.push({ language: match[1] || 'plaintext', code: match[2].trim() });
    }
    return blocks;
  },

  /**
   * Strip markdown formatting from text.
   */
  stripMarkdown(text) {
    return text
      .replace(/```[\s\S]*?```/g, '[code]')
      .replace(/`[^`]+`/g, '')
      .replace(/#{1,6}\s/g, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/>\s/g, '')
      .trim();
  },

  /**
   * Generate a slug from a string.
   */
  slug(str) {
    return str.toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  },

  /**
   * Simple hash for a string (djb2).
   */
  hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h) ^ str.charCodeAt(i);
    }
    return (h >>> 0).toString(36);
  },
};

// ─── Async Utilities ─────────────────────────────────────────────
export const Async = {
  /**
   * Sleep for ms milliseconds.
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  /**
   * Retry an async function up to maxAttempts times.
   */
  async retry(fn, maxAttempts = 3, delayMs = 500, backoff = 2) {
    let lastError;
    let delay = delayMs;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          await Async.sleep(delay);
          delay *= backoff;
        }
      }
    }

    throw lastError;
  },

  /**
   * Run promises with concurrency limit.
   */
  async pool(tasks, concurrency = 4) {
    const results  = [];
    const queue    = [...tasks];
    const active   = [];

    const run = async (task, idx) => {
      results[idx] = await task();
    };

    while (queue.length > 0 || active.length > 0) {
      while (active.length < concurrency && queue.length > 0) {
        const idx    = tasks.length - queue.length;
        const task   = queue.shift();
        const p      = run(task, idx).then(() => {
          active.splice(active.indexOf(p), 1);
        });
        active.push(p);
      }

      if (active.length > 0) await Promise.race(active);
    }

    return results;
  },

  /**
   * Promise with timeout.
   */
  withTimeout(promise, ms, message = 'Timeout') {
    return Promise.race([
      promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(message)), ms)
      ),
    ]);
  },
};

// ─── Number Utilities ─────────────────────────────────────────────
export const Num = {
  clamp:   (v, min, max) => Math.max(min, Math.min(max, v)),
  lerp:    (a, b, t)     => a + (b - a) * t,
  round:   (v, dp = 2)   => Math.round(v * 10 ** dp) / 10 ** dp,
  bytes:   (b) => {
    if (b < 1024)       return `${b}B`;
    if (b < 1024**2)    return `${(b/1024).toFixed(1)}KB`;
    if (b < 1024**3)    return `${(b/1024**2).toFixed(1)}MB`;
    return `${(b/1024**3).toFixed(2)}GB`;
  },
  format: (n) => n.toLocaleString(),
};
