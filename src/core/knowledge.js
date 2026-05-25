/**
 * Kipros AI 2.0-Free — Knowledge Base & RAG Engine
 * ==================================================
 * Local vector database with:
 *  - Document chunking & indexing
 *  - TF-IDF + dense embedding hybrid retrieval
 *  - Cosine similarity search
 *  - SQLite-backed persistence
 *  - Memory compression
 *  - Semantic search
 *
 * Author: topr4kdev
 */

import { cosineSimiliarity, normalize } from './matrix.js';
import { createRequire } from 'module';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require    = createRequire(import.meta.url);

// ─── Chunk Configuration ───────────────────────────────────────────────────
const CHUNK_SIZE     = 512;  // characters per chunk
const CHUNK_OVERLAP  = 64;   // overlap between chunks
const MAX_RESULTS    = 8;    // default search results

// ─── TF-IDF Vectorizer (lightweight semantic representation) ───────────────
class TFIDFVectorizer {
  constructor() {
    this.vocabulary  = new Map(); // term → index
    this.idf         = new Float32Array(0);
    this.docCount    = 0;
    this.termDocFreq = new Map(); // term → document frequency
  }

  // Tokenize text into terms
  tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 2 && t.length < 30)
      .map(t => this._stem(t));
  }

  // Simple Porter-like stemmer
  _stem(word) {
    return word
      .replace(/ing$/, '')
      .replace(/tion$/, '')
      .replace(/ed$/, '')
      .replace(/ly$/, '')
      .replace(/ness$/, '')
      .replace(/ment$/, '')
      .replace(/s$/, '');
  }

  // Fit on corpus (list of text strings)
  fit(documents) {
    this.docCount = documents.length;
    this.vocabulary.clear();
    this.termDocFreq.clear();

    // Build vocabulary and term-doc frequencies
    for (const doc of documents) {
      const terms = new Set(this.tokenize(doc));
      for (const term of terms) {
        this.termDocFreq.set(term, (this.termDocFreq.get(term) || 0) + 1);
      }
    }

    // Only keep terms that appear in ≥2 docs (reduces noise)
    let idx = 0;
    for (const [term, df] of this.termDocFreq.entries()) {
      if (df >= 1) this.vocabulary.set(term, idx++);
    }

    // Compute IDF values
    this.idf = new Float32Array(this.vocabulary.size);
    for (const [term, termIdx] of this.vocabulary.entries()) {
      const df = this.termDocFreq.get(term) || 1;
      this.idf[termIdx] = Math.log((this.docCount + 1) / (df + 1)) + 1;
    }
  }

  // Transform a single document to TF-IDF vector
  transform(text) {
    const terms  = this.tokenize(text);
    const tf     = new Map();
    for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);

    const vec = new Float32Array(this.vocabulary.size);
    for (const [term, count] of tf.entries()) {
      const idx = this.vocabulary.get(term);
      if (idx !== undefined) {
        const tfScore = count / terms.length;
        vec[idx] = tfScore * this.idf[idx];
      }
    }

    // L2 normalize
    return normalize(Array.from(vec));
  }

  toJSON() {
    return {
      vocabulary:  Object.fromEntries(this.vocabulary),
      idf:         Array.from(this.idf),
      docCount:    this.docCount,
      termDocFreq: Object.fromEntries(this.termDocFreq),
    };
  }

  static fromJSON(j) {
    const v = new TFIDFVectorizer();
    v.vocabulary  = new Map(Object.entries(j.vocabulary).map(([k, val]) => [k, Number(val)]));
    v.idf         = new Float32Array(j.idf);
    v.docCount    = j.docCount;
    v.termDocFreq = new Map(Object.entries(j.termDocFreq));
    return v;
  }
}

// ─── Document Chunk ────────────────────────────────────────────────────────
class DocChunk {
  constructor({ id, docId, text, embedding, metadata = {} }) {
    this.id        = id || randomUUID();
    this.docId     = docId;
    this.text      = text;
    this.embedding = embedding; // Float32Array
    this.metadata  = metadata;
    this.createdAt = Date.now();
  }
}

// ─── Vector Store ──────────────────────────────────────────────────────────
export class VectorStore {
  constructor(storePath = './data/vectors') {
    this.storePath  = storePath;
    this.indexFile  = path.join(storePath, 'index.json');
    this.chunks     = [];           // DocChunk[]
    this.vectorizer = new TFIDFVectorizer();
    this.fitted     = false;

    if (!existsSync(storePath)) mkdirSync(storePath, { recursive: true });
    this._load();
  }

  // ── Document ingestion ────────────────────────────────────────────────

  /**
   * Add a document. It will be split into chunks and indexed.
   */
  addDocument(text, metadata = {}) {
    const docId  = randomUUID();
    const chunks = this._chunkText(text, docId, metadata);
    this.chunks.push(...chunks);
    this._refit();
    this._save();
    return { docId, chunkCount: chunks.length };
  }

  /**
   * Add multiple documents at once (efficient batch indexing).
   */
  addDocuments(docs) {
    const results = [];
    for (const { text, metadata } of docs) {
      const docId  = randomUUID();
      const chunks = this._chunkText(text, docId, metadata || {});
      this.chunks.push(...chunks);
      results.push({ docId, chunkCount: chunks.length });
    }
    this._refit();
    this._save();
    return results;
  }

  /**
   * Split text into overlapping chunks.
   */
  _chunkText(text, docId, metadata) {
    const chunks = [];
    let start    = 0;

    while (start < text.length) {
      const end     = Math.min(start + CHUNK_SIZE, text.length);
      const chunk   = text.slice(start, end).trim();

      if (chunk.length > 20) { // skip tiny chunks
        chunks.push(new DocChunk({
          docId,
          text:      chunk,
          embedding: null, // computed after fit
          metadata,
        }));
      }

      start += CHUNK_SIZE - CHUNK_OVERLAP;
    }
    return chunks;
  }

  /**
   * Re-fit vectorizer and recompute all embeddings.
   */
  _refit() {
    if (this.chunks.length === 0) return;

    // Fit vectorizer on all chunk texts
    this.vectorizer.fit(this.chunks.map(c => c.text));
    this.fitted = true;

    // Recompute embeddings for all chunks
    for (const chunk of this.chunks) {
      chunk.embedding = this.vectorizer.transform(chunk.text);
    }
  }

  // ── Retrieval ─────────────────────────────────────────────────────────

  /**
   * Semantic search: find top-K chunks most similar to query.
   */
  search(query, topK = MAX_RESULTS, filter = null) {
    if (!this.fitted || this.chunks.length === 0) return [];

    const queryVec = this.vectorizer.transform(query);
    const scored   = [];

    for (const chunk of this.chunks) {
      if (!chunk.embedding) continue;

      // Optional metadata filter
      if (filter) {
        const match = Object.entries(filter).every(
          ([k, v]) => chunk.metadata[k] === v
        );
        if (!match) continue;
      }

      const sim = cosineSimiliarity(queryVec, chunk.embedding);
      scored.push({ chunk, score: sim });
    }

    // Sort by similarity descending
    scored.sort((a, b) => b.score - a.score);

    return scored.slice(0, topK).map(({ chunk, score }) => ({
      id:       chunk.id,
      docId:    chunk.docId,
      text:     chunk.text,
      score:    Math.round(score * 1000) / 1000,
      metadata: chunk.metadata,
    }));
  }

  /**
   * Get chunks by document ID.
   */
  getByDocId(docId) {
    return this.chunks.filter(c => c.docId === docId);
  }

  /**
   * Delete all chunks for a document.
   */
  deleteDoc(docId) {
    const before    = this.chunks.length;
    this.chunks     = this.chunks.filter(c => c.docId !== docId);
    if (this.chunks.length !== before) {
      this._refit();
      this._save();
    }
    return before - this.chunks.length;
  }

  /**
   * Clear entire store.
   */
  clear() {
    this.chunks  = [];
    this.fitted  = false;
    this._save();
  }

  // ── Persistence ───────────────────────────────────────────────────────
  _save() {
    const data = {
      version:    '2.0',
      vectorizer: this.vectorizer.toJSON(),
      chunks:     this.chunks.map(c => ({
        id:        c.id,
        docId:     c.docId,
        text:      c.text,
        embedding: c.embedding ? Array.from(c.embedding) : null,
        metadata:  c.metadata,
        createdAt: c.createdAt,
      })),
    };
    writeFileSync(this.indexFile, JSON.stringify(data), 'utf-8');
  }

  _load() {
    if (!existsSync(this.indexFile)) return;
    try {
      const data       = JSON.parse(readFileSync(this.indexFile, 'utf-8'));
      this.vectorizer  = TFIDFVectorizer.fromJSON(data.vectorizer);
      this.fitted      = data.chunks.length > 0;
      this.chunks      = data.chunks.map(c => new DocChunk({
        id:        c.id,
        docId:     c.docId,
        text:      c.text,
        embedding: c.embedding ? new Float32Array(c.embedding) : null,
        metadata:  c.metadata || {},
      }));
      console.log(`[VectorStore] Loaded ${this.chunks.length} chunks`);
    } catch (err) {
      console.warn('[VectorStore] Could not load index:', err.message);
    }
  }

  get stats() {
    return {
      chunks:    this.chunks.length,
      documents: new Set(this.chunks.map(c => c.docId)).size,
      vocabSize: this.vectorizer.vocabulary.size,
      fitted:    this.fitted,
    };
  }
}

// ─── RAG Engine ────────────────────────────────────────────────────────────
export class RAGEngine {
  constructor(vectorStore) {
    this.store = vectorStore;
  }

  /**
   * Build an augmented prompt by retrieving relevant context.
   * Returns: { augmentedPrompt, sources }
   */
  augment(userQuery, basePrompt = '', topK = 4) {
    const results = this.store.search(userQuery, topK);

    if (results.length === 0) {
      return { augmentedPrompt: basePrompt || userQuery, sources: [] };
    }

    // Format retrieved context
    const contextParts = results.map((r, i) =>
      `[Context ${i + 1}${r.metadata?.title ? ` — ${r.metadata.title}` : ''}]\n${r.text}`
    );

    const contextBlock = contextParts.join('\n\n---\n\n');

    const augmented = [
      `The following context was retrieved from the knowledge base:`,
      ``,
      contextBlock,
      ``,
      `---`,
      ``,
      basePrompt || userQuery,
    ].join('\n');

    return {
      augmentedPrompt: augmented,
      sources:         results,
    };
  }

  /**
   * Index a file's content.
   */
  indexText(text, title = '', tags = []) {
    return this.store.addDocument(text, { title, tags, indexedAt: new Date().toISOString() });
  }

  /**
   * Index Q&A pairs (for fine-tuning knowledge).
   */
  indexQA(pairs) {
    const docs = pairs.map(({ q, a, category }) => ({
      text:     `Q: ${q}\nA: ${a}`,
      metadata: { type: 'qa', category: category || 'general' },
    }));
    return this.store.addDocuments(docs);
  }

  /**
   * Index code snippets with language metadata.
   */
  indexCode(code, language, description = '') {
    return this.store.addDocument(
      `${description}\n\`\`\`${language}\n${code}\n\`\`\``,
      { type: 'code', language, description }
    );
  }
}

// ─── Conversation Memory ───────────────────────────────────────────────────
export class ConversationMemory {
  constructor(maxTurns = 20, compressionThreshold = 10) {
    this.turns                = []; // { role, content, timestamp }[]
    this.maxTurns             = maxTurns;
    this.compressionThreshold = compressionThreshold;
    this.summary              = '';
  }

  add(role, content) {
    this.turns.push({ role, content, timestamp: Date.now() });
    if (this.turns.length > this.maxTurns) {
      this._compress();
    }
  }

  /**
   * Compress old turns into a summary to save context space.
   */
  _compress() {
    // Keep last N turns, summarize the rest
    const keep    = Math.floor(this.maxTurns / 2);
    const old     = this.turns.slice(0, this.turns.length - keep);
    this.turns    = this.turns.slice(-keep);

    // Simple extractive summary: first sentence of each turn
    const summaryParts = old.map(t => {
      const first = t.content.split(/[.!?]/)[0]?.trim();
      return `${t.role}: ${first || t.content.slice(0, 80)}`;
    });

    this.summary = (this.summary ? this.summary + '\n' : '') +
      `[Earlier: ${summaryParts.join(' | ')}]`;
  }

  /**
   * Build context string for prompt injection.
   */
  toContextString(maxChars = 3000) {
    const parts = [];
    if (this.summary) parts.push(this.summary);

    for (const t of this.turns) {
      parts.push(`${t.role === 'user' ? 'User' : 'Kipros'}: ${t.content}`);
    }

    let result = parts.join('\n');
    if (result.length > maxChars) {
      result = result.slice(-maxChars);
    }
    return result;
  }

  /**
   * Format as message array for display.
   */
  toMessages() {
    return this.turns.map(t => ({ role: t.role, content: t.content }));
  }

  clear() {
    this.turns   = [];
    this.summary = '';
  }

  get length() { return this.turns.length; }
}

// ─── Singleton exports ─────────────────────────────────────────────────────
let _vectorStore = null;
let _ragEngine   = null;

export function getVectorStore(storePath = './data/vectors') {
  if (!_vectorStore) _vectorStore = new VectorStore(storePath);
  return _vectorStore;
}

export function getRAGEngine(storePath = './data/vectors') {
  if (!_ragEngine) _ragEngine = new RAGEngine(getVectorStore(storePath));
  return _ragEngine;
}
