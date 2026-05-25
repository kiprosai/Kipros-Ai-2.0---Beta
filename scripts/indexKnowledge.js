#!/usr/bin/env node
/**
 * Kipros AI 2.0-Free — Knowledge Indexer
 * ========================================
 * Run: node scripts/indexKnowledge.js [path]
 * Indexes text files, JSON, and code into the vector store for RAG.
 *
 * Author: topr4kdev
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.join(__dirname, '..');
process.chdir(ROOT);

const SUPPORTED = ['.txt', '.md', '.js', '.lua', '.json', '.jsonl', '.html', '.css', '.ts'];

async function main() {
  const { getVectorStore } = await import('../src/core/knowledge.js');

  const store   = getVectorStore('./data/vectors');
  const srcPath = process.argv[2] || './docs';

  console.log(`\n[Indexer] Source: ${srcPath}`);
  console.log(`[Indexer] Vector store: ./data/vectors\n`);

  if (!existsSync(srcPath)) {
    console.log(`[Indexer] Path not found: ${srcPath}`);
    console.log('[Indexer] Usage: node scripts/indexKnowledge.js [path]');
    console.log('[Indexer] Will index ./docs by default');
    return;
  }

  const stat = statSync(srcPath);
  let indexed = 0;

  if (stat.isFile()) {
    indexed += await indexFile(store, srcPath);
  } else {
    indexed += await indexDirectory(store, srcPath);
  }

  console.log(`\n[Indexer] ✅ Indexed ${indexed} documents`);
  console.log(`[Indexer] Store stats:`, store.stats);
}

async function indexDirectory(store, dir, depth = 0) {
  if (depth > 3) return 0;

  let count = 0;
  const entries = readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;

    const fp = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      count += await indexDirectory(store, fp, depth + 1);
    } else if (SUPPORTED.includes(path.extname(entry.name).toLowerCase())) {
      count += await indexFile(store, fp);
    }
  }

  return count;
}

async function indexFile(store, filePath) {
  try {
    const ext      = path.extname(filePath).toLowerCase();
    const name     = path.basename(filePath);
    const content  = readFileSync(filePath, 'utf-8');

    if (content.trim().length < 20) return 0;

    const metadata = {
      title:    name,
      path:     filePath,
      type:     extToType(ext),
      language: extToLang(ext),
      size:     content.length,
    };

    if (ext === '.jsonl') {
      // Index each line as a separate document
      const lines = content.split('\n').filter(Boolean);
      let count   = 0;

      for (const line of lines) {
        try {
          const obj  = JSON.parse(line);
          const text = obj.text || obj.content || `${obj.prompt || ''}\n${obj.completion || ''}`;
          if (text.trim().length > 10) {
            store.addDocument(text, { ...metadata, title: obj.title || name });
            count++;
          }
        } catch { /* skip */ }
      }

      console.log(`[Indexer] ${name} → ${count} JSONL entries`);
      return count;
    }

    // Wrap code files in markdown code blocks for better context
    let indexText = content;
    if (['js', 'ts', 'lua', 'css', 'html'].includes(metadata.language)) {
      indexText = `File: ${name}\n\`\`\`${metadata.language}\n${content}\n\`\`\``;
    }

    const result = store.addDocument(indexText, metadata);
    console.log(`[Indexer] ${name} → ${result.chunkCount} chunks`);
    return 1;

  } catch (err) {
    console.warn(`[Indexer] Failed: ${filePath} — ${err.message}`);
    return 0;
  }
}

function extToType(ext) {
  const map = {
    '.txt': 'text', '.md': 'markdown', '.js': 'code', '.ts': 'code',
    '.lua': 'code', '.json': 'data', '.jsonl': 'dataset',
    '.html': 'markup', '.css': 'style',
  };
  return map[ext] || 'unknown';
}

function extToLang(ext) {
  const map = {
    '.js': 'javascript', '.ts': 'typescript', '.lua': 'lua',
    '.py': 'python', '.html': 'html', '.css': 'css', '.json': 'json',
  };
  return map[ext] || '';
}

main().catch(err => {
  console.error('[Indexer] Fatal error:', err);
  process.exit(1);
});
