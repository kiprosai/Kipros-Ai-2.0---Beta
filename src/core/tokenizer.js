/**
 * Kipros AI 2.0-Free — Tokenizer System
 * =======================================
 * A Byte-Pair Encoding (BPE) inspired tokenizer with:
 * - Unicode-aware character splitting
 * - Subword tokenization
 * - Special token handling
 * - Vocabulary management
 * - Efficient encode/decode cycles
 *
 * Author: topr4kdev
 */

import { readFileSync, existsSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Special Tokens ────────────────────────────────────────────────────────
export const SPECIAL_TOKENS = {
  PAD:   '<|pad|>',
  UNK:   '<|unk|>',
  BOS:   '<|bos|>',
  EOS:   '<|eos|>',
  SEP:   '<|sep|>',
  SYS:   '<|system|>',
  USER:  '<|user|>',
  ASST:  '<|assistant|>',
  CODE:  '<|code|>',
  THINK: '<|think|>',
  END:   '<|end|>',
};

// ─── Default Vocabulary Seed ───────────────────────────────────────────────
// A minimal character-level vocabulary bootstrapped from common chars.
// During training, BPE merges expand this into a full subword vocabulary.
function buildBaseVocab() {
  const vocab = new Map();
  let id = 0;

  // Special tokens first
  for (const tok of Object.values(SPECIAL_TOKENS)) {
    vocab.set(tok, id++);
  }

  // ASCII printable
  for (let c = 32; c < 127; c++) {
    vocab.set(String.fromCharCode(c), id++);
  }

  // Common Unicode ranges (basic latin extended, punctuation)
  const extras = '\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e6\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f0\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f9\u00fa\u00fb\u00fc\u00fd\u00fe\u00df\u00c0\u00c1\u00c2\u00c3\u00c4\u00c5\u00c6\u00c7\u00c8\u00c9\u00ca\u00cb\u00cc\u00cd\u00ce\u00cf\u00d0\u00d1\u00d2\u00d3\u00d4\u00d5\u00d6\u00d9\u00da\u00db\u00dc\u00dd\u00de\u2013\u2014\u2026\u201c\u201d\u2018\u2019';
  for (const c of extras) {
    if (!vocab.has(c)) vocab.set(c, id++);
  }

  // Common programming tokens as atomic units
  const codeTokens = [
    'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for',
    'while', 'class', 'import', 'export', 'default', 'async', 'await',
    'try', 'catch', 'throw', 'new', 'this', 'true', 'false', 'null',
    'undefined', 'typeof', 'instanceof', 'void', 'delete', 'in', 'of',
    'local', 'end', 'then', 'do', 'repeat', 'until', 'and', 'or', 'not',
    'print', 'pairs', 'ipairs', 'table', 'string', 'math', 'game',
    'workspace', 'script', 'Instance', 'Vector3', 'Color3', 'CFrame',
    '==', '!=', '<=', '>=', '++', '--', '->', '=>', '...', '::', '/**',
    ' the', ' a', ' an', ' is', ' are', ' was', ' were', ' be', ' been',
    ' have', ' has', ' had', ' do', ' does', ' did', ' will', ' would',
    ' could', ' should', ' may', ' might', ' can', ' shall',
    ' I', ' you', ' he', ' she', ' it', ' we', ' they',
    ' to', ' of', ' in', ' on', ' at', ' by', ' for', ' with', ' from',
    ' that', ' this', ' which', ' what', ' who', ' how', ' when', ' where',
    '\n', '\t', '  ', '    ', '        ',
  ];

  for (const tok of codeTokens) {
    if (!vocab.has(tok)) vocab.set(tok, id++);
  }

  return vocab;
}

// ─── Tokenizer Class ───────────────────────────────────────────────────────
export class Tokenizer {
  constructor(vocabPath = null) {
    this.vocab = new Map();       // token → id
    this.reverseVocab = new Map(); // id → token
    this.merges = [];             // BPE merge rules: [[a, b], ...]
    this.vocabPath = vocabPath;
    this.maxTokenLen = 64;
    this.initialized = false;
  }

  // Initialize with base vocabulary or load from file
  async init() {
    if (this.vocabPath && existsSync(this.vocabPath)) {
      await this.load(this.vocabPath);
    } else {
      this.vocab = buildBaseVocab();
      this._buildReverse();
    }
    this.initialized = true;
    console.log(`[Tokenizer] Vocab size: ${this.vocab.size}`);
  }

  _buildReverse() {
    this.reverseVocab = new Map();
    for (const [tok, id] of this.vocab.entries()) {
      this.reverseVocab.set(id, tok);
    }
  }

  // ── BPE Merge Application ─────────────────────────────────────────────
  _applyMerges(chars) {
    let tokens = [...chars];

    for (const [a, b] of this.merges) {
      const merged = a + b;
      let i = 0;
      const next = [];
      while (i < tokens.length) {
        if (i < tokens.length - 1 && tokens[i] === a && tokens[i + 1] === b) {
          next.push(merged);
          i += 2;
        } else {
          next.push(tokens[i]);
          i++;
        }
      }
      tokens = next;
    }
    return tokens;
  }

  // ── Pre-tokenize: split on whitespace/punctuation boundaries ──────────
  _preTok(text) {
    // Keep spaces attached to following word (GPT-style)
    const pattern = /(\s+|[^\s\w]+|\w+)/g;
    return text.match(pattern) || [];
  }

  // ── Encode text → token IDs ───────────────────────────────────────────
  encode(text, addSpecial = false) {
    if (!text) return [];
    const ids = [];

    if (addSpecial) ids.push(this.vocab.get(SPECIAL_TOKENS.BOS) ?? 1);

    const words = this._preTok(text);
    for (const word of words) {
      // Check if whole word is in vocab (fast path)
      if (this.vocab.has(word)) {
        ids.push(this.vocab.get(word));
        continue;
      }

      // Split into chars and apply BPE merges
      const chars = [...word]; // proper unicode splitting
      const subwords = this._applyMerges(chars);

      for (const sw of subwords) {
        if (this.vocab.has(sw)) {
          ids.push(this.vocab.get(sw));
        } else {
          // Unknown: encode character by character
          for (const c of sw) {
            ids.push(this.vocab.get(c) ?? this.vocab.get(SPECIAL_TOKENS.UNK) ?? 0);
          }
        }
      }
    }

    if (addSpecial) ids.push(this.vocab.get(SPECIAL_TOKENS.EOS) ?? 2);
    return ids;
  }

  // ── Decode token IDs → text ───────────────────────────────────────────
  decode(ids, skipSpecial = true) {
    const specialSet = new Set(Object.values(SPECIAL_TOKENS));
    const parts = [];

    for (const id of ids) {
      const tok = this.reverseVocab.get(id);
      if (tok === undefined) continue;
      if (skipSpecial && specialSet.has(tok)) continue;
      parts.push(tok);
    }

    return parts.join('');
  }

  // ── Vocabulary management ─────────────────────────────────────────────
  addToken(token) {
    if (!this.vocab.has(token)) {
      const id = this.vocab.size;
      this.vocab.set(token, id);
      this.reverseVocab.set(id, token);
      return id;
    }
    return this.vocab.get(token);
  }

  addMerge(a, b) {
    this.merges.push([a, b]);
    this.addToken(a + b);
  }

  get vocabSize() {
    return this.vocab.size;
  }

  // ── BPE Training from corpus ──────────────────────────────────────────
  trainBPE(corpus, targetVocabSize = 8000, minFreq = 2) {
    console.log('[Tokenizer] Starting BPE training...');
    const startSize = this.vocab.size;
    const targetMerges = targetVocabSize - startSize;

    // Build initial pair frequencies
    const getWordFreqs = (text) => {
      const freqs = new Map();
      const words = this._preTok(text);
      for (const w of words) {
        const key = [...w].join(' ');
        freqs.set(key, (freqs.get(key) || 0) + 1);
      }
      return freqs;
    };

    let wordFreqs = getWordFreqs(corpus);

    // Count pair frequencies across all word occurrences
    const getPairFreqs = (wordFreqs) => {
      const pairFreqs = new Map();
      for (const [word, freq] of wordFreqs) {
        const symbols = word.split(' ');
        for (let i = 0; i < symbols.length - 1; i++) {
          const pair = `${symbols[i]}|||${symbols[i+1]}`;
          pairFreqs.set(pair, (pairFreqs.get(pair) || 0) + freq);
        }
      }
      return pairFreqs;
    };

    // Merge best pair in all words
    const mergeVocab = (pair, wordFreqs) => {
      const [a, b] = pair.split('|||');
      const merged = a + b;
      const newFreqs = new Map();
      const pattern = new RegExp(`(?<![^ ])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![^ ])`, 'g');

      for (const [word, freq] of wordFreqs) {
        const newWord = word.replace(new RegExp(`(^| )${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`, 'g'), `$1${merged}$2`);
        newFreqs.set(newWord, freq);
      }
      return newFreqs;
    };

    let mergeCount = 0;
    while (mergeCount < targetMerges) {
      const pairFreqs = getPairFreqs(wordFreqs);
      if (pairFreqs.size === 0) break;

      // Find best pair
      let bestPair = null;
      let bestFreq = minFreq - 1;
      for (const [pair, freq] of pairFreqs) {
        if (freq > bestFreq) {
          bestFreq = freq;
          bestPair = pair;
        }
      }

      if (!bestPair || bestFreq < minFreq) break;

      const [a, b] = bestPair.split('|||');
      this.addMerge(a, b);
      wordFreqs = mergeVocab(bestPair, wordFreqs);
      mergeCount++;

      if (mergeCount % 100 === 0) {
        process.stdout.write(`\r[Tokenizer] BPE merges: ${mergeCount}/${targetMerges} | Vocab: ${this.vocab.size}`);
      }
    }

    console.log(`\n[Tokenizer] BPE complete. Added ${mergeCount} merges. Vocab: ${this.vocab.size}`);
  }

  // ── Serialization ─────────────────────────────────────────────────────
  save(filePath) {
    const data = {
      version: '2.0',
      vocab: Object.fromEntries(this.vocab),
      merges: this.merges,
      special: SPECIAL_TOKENS,
    };
    writeFileSync(filePath, JSON.stringify(data), 'utf-8');
    console.log(`[Tokenizer] Saved to ${filePath}`);
  }

  async load(filePath) {
    const data = JSON.parse(readFileSync(filePath, 'utf-8'));
    this.vocab = new Map(Object.entries(data.vocab).map(([k, v]) => [k, Number(v)]));
    this.merges = data.merges || [];
    this._buildReverse();
    console.log(`[Tokenizer] Loaded from ${filePath} | Vocab: ${this.vocab.size}`);
  }
}

// ─── Singleton export ──────────────────────────────────────────────────────
let _tokenizer = null;
export async function getTokenizer(vocabPath = null) {
  if (!_tokenizer) {
    _tokenizer = new Tokenizer(vocabPath);
    await _tokenizer.init();
  }
  return _tokenizer;
}
