#!/usr/bin/env node
/**
 * Kipros AI 2.0 — Setup Script
 * Author: topr4kdev
 */
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { execSync } from 'child_process';

const G = '\x1b[32m', Y = '\x1b[33m', C = '\x1b[36m', R = '\x1b[0m', B = '\x1b[1m';
const ok   = m => console.log(`${G}✅${R} ${m}`);
const warn = m => console.log(`${Y}⚠${R}  ${m}`);
const info = m => console.log(`${C}ℹ${R}  ${m}`);

console.log(`\n${B}${C}  Kipros AI 2.0-Free — Setup${R}\n`);

// Create directories
const dirs = ['data/users','data/vectors','data/uploads','data/knowledge','data/datasets','models'];
dirs.forEach(d => { mkdirSync(d,{recursive:true}); });
ok('Directories created');

// Create .env if missing
if (!existsSync('.env')) {
  writeFileSync('.env', `PORT=3000\nOLLAMA_URL=http://localhost:11434\nOLLAMA_MODEL=llama3.2\nUSE_SUPABASE=false\n`);
  ok('.env created');
}

// Create .gitignore
if (!existsSync('.gitignore')) {
  writeFileSync('.gitignore', `node_modules/\n.env\ndata/users/\ndata/vectors/\nmodels/\n*.bak\n`);
  ok('.gitignore created');
}

// Install dependencies
info('Installing npm packages...');
try {
  execSync('npm install', { stdio:'inherit' });
  ok('npm packages installed');
} catch { warn('npm install failed — run manually'); }

// Make kipros executable
try {
  execSync('chmod +x kipros.js', { stdio:'ignore' });
  ok('kipros.js made executable');
} catch {}

// Check Node version
const [maj] = process.versions.node.split('.').map(Number);
if (maj < 18) warn(`Node ${process.versions.node} — need 18+. Get it: https://nodejs.org`);
else ok(`Node.js ${process.versions.node}`);

// Check Ollama
try {
  const r = await fetch('http://localhost:11434/api/tags', { signal: AbortSignal.timeout(2000) });
  if (r.ok) ok('Ollama is running');
  else warn('Ollama returned error');
} catch {
  warn('Ollama not running — install at https://ollama.com');
  warn('Termux: pkg install ollama && ollama pull llama3.2');
}

console.log(`\n${B}  Setup complete!${R}\n`);
console.log(`  ${G}npm start${R}          — Start web UI`);
console.log(`  ${G}node kipros.js serve${R}  — Start + open browser`);
console.log(`  ${G}node kipros.js chat${R}   — Terminal chat`);
console.log(`  ${G}node kipros.js help${R}   — All CLI commands\n`);
