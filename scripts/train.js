#!/usr/bin/env node
/**
 * Kipros AI 2.0-Free — Training Runner
 * ======================================
 * Run from project root: node scripts/train.js
 * Trains or fine-tunes the transformer on local datasets.
 *
 * Author: topr4kdev
 */

import { existsSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.join(__dirname, '..');

process.chdir(ROOT);

console.log(`
╔═══════════════════════════════════════════╗
║   Kipros AI 2.0-Free — Training Runner    ║
║   Author: topr4kdev                       ║
╚═══════════════════════════════════════════╝
`);

async function main() {
  // Dynamically import (avoids circular deps at top-level)
  const { getTokenizer }       = await import('../src/core/tokenizer.js');
  const { KiprosTransformer, DEFAULT_CONFIG } = await import('../src/core/transformer.js');
  const { Trainer, Dataset }   = await import('../src/training/trainer.js');
  const { mkdirSync, writeFileSync, readFileSync } = await import('fs');

  // ── Tokenizer ──────────────────────────────────────────────────
  console.log('[Train] Loading tokenizer...');
  const vocabPath = './models/vocab.json';
  const tokenizer = await getTokenizer(existsSync(vocabPath) ? vocabPath : null);

  // ── Model ──────────────────────────────────────────────────────
  let model;
  const checkpointPath = './models/checkpoint_latest.json';

  if (existsSync(checkpointPath)) {
    console.log('[Train] Loading existing model...');
    const data = JSON.parse(readFileSync(checkpointPath, 'utf-8'));
    model = KiprosTransformer.fromJSON(data.model || data);
  } else {
    console.log('[Train] Creating new model...');
    mkdirSync('./models', { recursive: true });
    model = new KiprosTransformer({
      ...DEFAULT_CONFIG,
      vocabSize: tokenizer.vocabSize,
    });
  }

  // ── Dataset ────────────────────────────────────────────────────
  const dataset = new Dataset(tokenizer, model.cfg.maxSeqLen);

  // Load from data/datasets directory
  const datasetsDir = './data/datasets';
  mkdirSync(datasetsDir, { recursive: true });

  if (existsSync(datasetsDir)) {
    const files = readdirSync(datasetsDir).filter(f => f.endsWith('.jsonl') || f.endsWith('.txt'));

    if (files.length === 0) {
      console.log('[Train] No datasets found in ./data/datasets/');
      console.log('[Train] Creating sample dataset for demonstration...');
      createSampleDataset(datasetsDir);
    }

    for (const file of readdirSync(datasetsDir)) {
      const fp = path.join(datasetsDir, file);
      if (file.endsWith('.jsonl')) {
        console.log(`[Train] Loading JSONL: ${file}`);
        dataset.loadJSONL(fp);
      } else if (file.endsWith('.txt')) {
        console.log(`[Train] Loading text: ${file}`);
        dataset.loadText(fp);
      }
    }
  }

  if (dataset.size === 0) {
    console.log('[Train] No training data available. Add .jsonl or .txt files to ./data/datasets/');
    process.exit(0);
  }

  console.log(`[Train] Total samples: ${dataset.size}`);

  // ── Trainer ────────────────────────────────────────────────────
  const trainer = new Trainer(model, tokenizer, {
    lr:               3e-4,
    weightDecay:      0.01,
    warmupSteps:      Math.min(100, Math.floor(dataset.size * 0.1)),
    totalSteps:       dataset.size * 3, // 3 epochs
    batchSize:        4,
    gradAccumSteps:   4,
    labelSmoothing:   0.1,
    checkpointDir:    './models',
    checkpointEvery:  Math.max(50, Math.floor(dataset.size / 4)),
    logEvery:         10,
  });

  // ── Load existing optimizer state ─────────────────────────────
  if (existsSync(checkpointPath)) {
    try {
      const cpData = JSON.parse(readFileSync(checkpointPath, 'utf-8'));
      if (cpData.step) {
        trainer.globalStep  = cpData.step;
        trainer.lossHistory = cpData.lossHistory || [];
        console.log(`[Train] Resuming from step ${trainer.globalStep}`);
      }
    } catch {}
  }

  // ── Train ──────────────────────────────────────────────────────
  const epochs = process.argv[2] ? parseInt(process.argv[2]) : 3;
  console.log(`[Train] Starting training for ${epochs} epoch(s)...`);

  const lossHistory = await trainer.train(dataset, epochs, ({ step, loss, ppl, lr, epoch }) => {
    // Progress callback — could write to a progress file for UI
  });

  // ── Save final tokenizer ───────────────────────────────────────
  if (!existsSync(vocabPath)) {
    tokenizer.save(vocabPath);
  }

  console.log('\n[Train] ✅ Training complete!');
  console.log(`[Train] Final loss: ${lossHistory[lossHistory.length - 1]?.toFixed(4) || 'N/A'}`);
  console.log('[Train] Model saved to ./models/checkpoint_latest.json');
}

function createSampleDataset(dir) {
  const { writeFileSync } = require('fs');
  const samples = [
    { prompt: 'What is JavaScript?', completion: 'JavaScript is a high-level, interpreted programming language primarily used for web development. It supports event-driven, functional, and object-oriented programming paradigms.' },
    { prompt: 'How do I create a Roblox part?', completion: 'To create a part in Roblox: local part = Instance.new("Part"); part.Size = Vector3.new(4,1,4); part.Position = Vector3.new(0,5,0); part.Anchored = true; part.Parent = workspace' },
    { prompt: 'What is async/await?', completion: 'async/await is syntactic sugar over Promises in JavaScript. Mark a function as async, then use await before any Promise to pause execution until it resolves, making async code read like synchronous code.' },
    { prompt: 'How do I use DataStore in Roblox?', completion: 'Use DataStoreService: local ds = game:GetService("DataStoreService"):GetDataStore("Name"). Load: local ok, val = pcall(function() return ds:GetAsync(key) end). Save: ds:SetAsync(key, value). Always wrap in pcall and save on PlayerRemoving.' },
    { prompt: 'Explain closures in JavaScript', completion: 'A closure is a function that retains access to its lexical scope even when called outside that scope. Example: function makeCounter() { let n = 0; return () => ++n; } Each call to makeCounter creates a new closure with its own n variable.' },
  ];

  const jsonl = samples.map(s => JSON.stringify(s)).join('\n');
  writeFileSync(`${dir}/sample.jsonl`, jsonl, 'utf-8');
  console.log('[Train] Created sample dataset');
}

main().catch(err => {
  console.error('[Train] Fatal error:', err);
  process.exit(1);
});
