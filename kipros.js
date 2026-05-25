#!/usr/bin/env node
/**
 * ╔═══════════════════════════════════════════════════╗
 * ║  Kipros Code — CLI by topr4kdev                   ║
 * ║  Usage: kipros [command] [args]                   ║
 * ║  Like Claude Code, but local & free               ║
 * ╚═══════════════════════════════════════════════════╝
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs';
import { execSync, spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import readline from 'readline';
import os from 'os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERSION   = '2.0.0';
const CWD       = process.cwd();

// ─── ANSI colors ──────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',  bold:    '\x1b[1m',   dim:    '\x1b[2m',
  red:    '\x1b[31m', green:   '\x1b[32m',  yellow: '\x1b[33m',
  blue:   '\x1b[34m', magenta: '\x1b[35m',  cyan:   '\x1b[36m',
  white:  '\x1b[37m', gray:    '\x1b[90m',
  bgBlue: '\x1b[44m', bgGreen: '\x1b[42m',
};
const c = (color, txt) => `${C[color]}${txt}${C.reset}`;
const bold   = txt => c('bold', txt);
const green  = txt => c('green', txt);
const cyan   = txt => c('cyan', txt);
const yellow = txt => c('yellow', txt);
const red    = txt => c('red', txt);
const gray   = txt => c('gray', txt);
const blue   = txt => c('blue', txt);
const dim    = txt => c('dim', txt);

// ─── Supported file extensions ────────────────────────────────────
const EXTENSIONS = {
  js:   'javascript', ts:  'typescript', jsx: 'javascript',  tsx: 'typescript',
  py:   'python',     lua: 'lua',        go:  'go',          rs:  'rust',
  cpp:  'cpp',        c:   'c',          cs:  'csharp',      java:'java',
  html: 'html',       css: 'css',        json:'json',        md:  'markdown',
  sql:  'sql',        sh:  'bash',       yml: 'yaml',        yaml:'yaml',
  toml: 'toml',       env: 'env',        txt: 'text',        rb:  'ruby',
  php:  'php',        kt:  'kotlin',     swift:'swift',      dart:'dart',
};

// ─── LLM helpers ─────────────────────────────────────────────────
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

async function checkOllama() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, models: data.models?.map(m => m.name) || [] };
    }
  } catch {}
  return { ok: false, models: [] };
}

async function getModel() {
  const { ok, models } = await checkOllama();
  if (!ok || !models.length) return null;
  const preferred = ['llama3.2','llama3.1','llama3','mistral','phi3','phi','codellama','qwen2.5-coder','deepseek-coder'];
  return preferred.find(p => models.some(m => m.startsWith(p))) || models[0];
}

async function* streamOllama(prompt, model, systemPrompt = '') {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: prompt });

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ model, messages, stream: true, options: { temperature: 0.3, num_predict: 4096 } }),
    signal:  AbortSignal.timeout(180000),
  });

  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);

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

async function askLLM(prompt, model, systemPrompt = '') {
  let result = '';
  for await (const token of streamOllama(prompt, model, systemPrompt)) {
    process.stdout.write(token);
    result += token;
  }
  return result;
}

// ─── File utilities ───────────────────────────────────────────────
function getExt(filePath) {
  return path.extname(filePath).replace('.', '').toLowerCase();
}

function getLang(filePath) {
  return EXTENSIONS[getExt(filePath)] || 'text';
}

function readFile(filePath) {
  const abs = path.resolve(CWD, filePath);
  if (!existsSync(abs)) throw new Error(`File not found: ${filePath}`);
  return { content: readFileSync(abs, 'utf-8'), abs, lang: getLang(abs) };
}

function writeFile(filePath, content) {
  const abs = path.resolve(CWD, filePath);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf-8');
  return abs;
}

function getProjectContext() {
  const files = [];
  function scan(dir, depth = 0) {
    if (depth > 3) return;
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        if (['node_modules','.git','dist','build','.next','__pycache__'].includes(e.name)) continue;
        if (e.isDirectory()) scan(path.join(dir, e.name), depth + 1);
        else if (EXTENSIONS[getExt(e.name)]) files.push(path.relative(CWD, path.join(dir, e.name)));
      }
    } catch {}
  }
  scan(CWD);
  return files.slice(0, 50);
}

// ─── Extract code from LLM response ──────────────────────────────
function extractCode(response, expectedExt) {
  // Try to find code block matching the extension
  const patterns = [
    new RegExp(`\`\`\`${expectedExt}\\n([\\s\\S]*?)\`\`\``, 'i'),
    /```[\w]*\n([\s\S]*?)```/,
    /```([\s\S]*?)```/,
  ];

  for (const pattern of patterns) {
    const match = response.match(pattern);
    if (match) return match[1].trim();
  }

  // If no code block, check if it looks like raw code
  const lines = response.trim().split('\n');
  if (lines.length > 2 && !response.startsWith('#') && !response.startsWith('*')) {
    return response.trim();
  }

  return null;
}

// ─── Pretty print ─────────────────────────────────────────────────
function printHeader() {
  console.log(`
${c('cyan', '  ██╗  ██╗██╗██████╗ ██████╗  ██████╗ ███████╗')}
${c('cyan', '  ██║ ██╔╝██║██╔══██╗██╔══██╗██╔═══██╗██╔════╝')}
${c('cyan', '  █████╔╝ ██║██████╔╝██████╔╝██║   ██║███████╗')}
${c('cyan', '  ██╔═██╗ ██║██╔═══╝ ██╔══██╗██║   ██║╚════██║')}
${c('cyan', '  ██║  ██╗██║██║     ██║  ██║╚██████╔╝███████║')}
${c('cyan', '  ╚═╝  ╚═╝╚═╝╚═╝     ╚═╝  ╚═╝ ╚═════╝ ╚══════╝')}
  ${bold(cyan('CODE'))}  ${dim('v' + VERSION)}  ${gray('by topr4kdev')}
`);
}

function printStep(emoji, text, color = 'cyan') {
  console.log(`  ${emoji}  ${c(color, text)}`);
}

function printSuccess(text) { console.log(`  ${green('✅')}  ${green(text)}`); }
function printError(text)   { console.log(`  ${red('❌')}  ${red(text)}`); }
function printInfo(text)    { console.log(`  ${blue('ℹ')}   ${text}`); }
function printWarn(text)    { console.log(`  ${yellow('⚠')}   ${yellow(text)}`); }
function printCode(text)    { console.log(`\n${gray('─'.repeat(60))}\n${text}\n${gray('─'.repeat(60))}\n`); }

// ─── Confirm prompt ───────────────────────────────────────────────
async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(`  ${yellow('?')}  ${question} ${dim('[y/N]')} `, ans => {
      rl.close();
      resolve(ans.trim().toLowerCase() === 'y' || ans.trim().toLowerCase() === 'yes');
    });
  });
}

async function prompt(question, defaultVal = '') {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    const hint = defaultVal ? ` ${dim(`(${defaultVal})`)}` : '';
    rl.question(`  ${cyan('?')}  ${question}${hint}: `, ans => {
      rl.close();
      resolve(ans.trim() || defaultVal);
    });
  });
}

// ─── System prompt for Kipros Code ───────────────────────────────
const CODE_SYSTEM = `You are Kipros Code, an expert AI coding assistant by topr4kdev.
You write clean, production-ready code in any language.
When writing code:
- Always wrap code in proper code blocks with language identifier
- Write complete, working implementations (no placeholders)
- Add helpful comments
- Follow best practices for the language
- Handle edge cases and errors
- Be concise but thorough`;

// ════════════════════════════════════════════════════════════════
// COMMANDS
// ════════════════════════════════════════════════════════════════

// ─── kipros create <file> [description] ──────────────────────────
async function cmdCreate(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros create <file> [description]'); process.exit(1); }

  const ext  = getExt(filePath);
  const lang = EXTENSIONS[ext] || ext;
  const desc = args.slice(1).join(' ') || await prompt(`What should ${bold(filePath)} do?`);

  printStep('📝', `Creating ${bold(filePath)}...`);

  const model = await getModel();
  if (!model) { printError('No Ollama model found. Run: ollama pull llama3.2'); process.exit(1); }

  printStep('🧠', `Using model: ${bold(model)}`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const projectFiles = getProjectContext();
  const projectCtx   = projectFiles.length > 0 ? `\nProject files: ${projectFiles.slice(0,20).join(', ')}` : '';

  const llmPrompt = `Create a ${lang} file named "${filePath}".
Task: ${desc}
${projectCtx}

Write the complete, working code. Use \`\`\`${ext}\n...\`\`\` code block.`;

  const response = await askLLM(llmPrompt, model, CODE_SYSTEM);
  const code = extractCode(response, ext);

  console.log(`${gray('─'.repeat(60))}\n`);

  if (!code) {
    printWarn('Could not extract code from response. Saving full response.');
    writeFile(filePath, response);
  } else {
    writeFile(filePath, code);
  }

  printSuccess(`Created: ${path.resolve(CWD, filePath)}`);
}

// ─── kipros edit <file> [instruction] ────────────────────────────
async function cmdEdit(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros edit <file> [instruction]'); process.exit(1); }

  const { content, lang } = readFile(filePath);
  const instruction = args.slice(1).join(' ') || await prompt(`What should I change in ${bold(filePath)}?`);

  printStep('✏️', `Editing ${bold(filePath)}...`);
  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  printStep('🧠', `Using model: ${bold(model)}`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const ext = getExt(filePath);
  const llmPrompt = `Edit this ${lang} file.
Instruction: ${instruction}

Current code:
\`\`\`${ext}
${content}
\`\`\`

Return the COMPLETE updated file in a \`\`\`${ext}\n...\`\`\` code block.`;

  const response = await askLLM(llmPrompt, model, CODE_SYSTEM);
  const code = extractCode(response, ext);

  console.log(`${gray('─'.repeat(60))}\n`);

  if (!code) { printError('Could not extract edited code. No changes made.'); process.exit(1); }

  // Show diff summary
  const oldLines = content.split('\n').length;
  const newLines = code.split('\n').length;
  printInfo(`Lines: ${oldLines} → ${newLines} (${newLines > oldLines ? '+' : ''}${newLines - oldLines})`);

  const ok = await confirm('Apply these changes?');
  if (!ok) { printWarn('Cancelled — no changes made.'); return; }

  // Backup
  writeFile(filePath + '.bak', content);
  writeFile(filePath, code);
  printSuccess(`Updated: ${filePath}  ${dim('(backup: ' + filePath + '.bak)')}`);
}

// ─── kipros fix <file> ────────────────────────────────────────────
async function cmdFix(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros fix <file>'); process.exit(1); }

  const { content, lang } = readFile(filePath);
  printStep('🔍', `Analyzing ${bold(filePath)} for issues...`);

  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  printStep('🧠', `Fixing with ${bold(model)}...`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const ext = getExt(filePath);
  const llmPrompt = `Find and fix ALL bugs, errors, and issues in this ${lang} code.
Explain each fix briefly, then return the COMPLETE fixed code.

\`\`\`${ext}
${content}
\`\`\`

Format: explanation then \`\`\`${ext}\n[fixed code]\`\`\``;

  const response = await askLLM(llmPrompt, model, CODE_SYSTEM);
  const code = extractCode(response, ext);

  console.log(`${gray('─'.repeat(60))}\n`);

  if (!code || code === content) { printSuccess('No fixes needed — code looks good!'); return; }

  const ok = await confirm('Apply fixes?');
  if (!ok) { printWarn('Cancelled.'); return; }

  writeFile(filePath + '.bak', content);
  writeFile(filePath, code);
  printSuccess(`Fixed: ${filePath}`);
}

// ─── kipros explain <file> ────────────────────────────────────────
async function cmdExplain(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros explain <file>'); process.exit(1); }

  const { content, lang } = readFile(filePath);
  printStep('📖', `Explaining ${bold(filePath)}...`);

  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  console.log(`\n${gray('─'.repeat(60))}`);

  const ext = getExt(filePath);
  await askLLM(
    `Explain this ${lang} code clearly. Cover: what it does, how it works, key parts, any patterns used.\n\n\`\`\`${ext}\n${content}\n\`\`\``,
    model, CODE_SYSTEM
  );

  console.log(`\n${gray('─'.repeat(60))}\n`);
}

// ─── kipros ask [question] ────────────────────────────────────────
async function cmdAsk(args) {
  const question = args.join(' ') || await prompt('What would you like to ask?');
  if (!question) { printError('Please provide a question.'); process.exit(1); }

  const model = await getModel();
  if (!model) { printError('No Ollama model found. Run: ollama pull llama3.2'); process.exit(1); }

  printStep('🧠', `Thinking with ${bold(model)}...`);
  console.log(`\n${gray('─'.repeat(60))}`);

  // Add project context
  const files = getProjectContext();
  const ctx   = files.length > 0 ? `\nYou are in a project with these files: ${files.join(', ')}` : '';

  await askLLM(question, model, CODE_SYSTEM + ctx);
  console.log(`\n${gray('─'.repeat(60))}\n`);
}

// ─── kipros review <file> ─────────────────────────────────────────
async function cmdReview(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros review <file>'); process.exit(1); }

  const { content, lang } = readFile(filePath);
  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  printStep('🔎', `Reviewing ${bold(filePath)} with ${bold(model)}...`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const ext = getExt(filePath);
  await askLLM(
    `Do a thorough code review of this ${lang} file. Check for: bugs, security issues, performance problems, code style, best practices, and improvements. Be specific with line references.\n\n\`\`\`${ext}\n${content}\n\`\`\``,
    model, CODE_SYSTEM
  );

  console.log(`\n${gray('─'.repeat(60))}\n`);
}

// ─── kipros refactor <file> ───────────────────────────────────────
async function cmdRefactor(args) {
  const filePath = args[0];
  if (!filePath) { printError('Usage: kipros refactor <file>'); process.exit(1); }

  const { content, lang } = readFile(filePath);
  const instruction = args.slice(1).join(' ') || 'Improve code quality, readability, and performance.';
  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  printStep('♻️', `Refactoring ${bold(filePath)}...`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const ext = getExt(filePath);
  const response = await askLLM(
    `Refactor this ${lang} code. Goal: ${instruction}\nExplain changes, then return complete refactored code.\n\n\`\`\`${ext}\n${content}\n\`\`\``,
    model, CODE_SYSTEM
  );

  console.log(`\n${gray('─'.repeat(60))}\n`);

  const code = extractCode(response, ext);
  if (!code || code === content) { printSuccess('Already optimal — no refactoring needed.'); return; }

  const ok = await confirm('Apply refactored version?');
  if (!ok) { printWarn('Cancelled.'); return; }

  writeFile(filePath + '.bak', content);
  writeFile(filePath, code);
  printSuccess(`Refactored: ${filePath}`);
}

// ─── kipros generate <type> <name> ───────────────────────────────
async function cmdGenerate(args) {
  const type = args[0];
  const name = args[1];
  if (!type) { printError('Usage: kipros generate <type> <name>\nTypes: component, api, class, test, config, readme'); process.exit(1); }

  const model = await getModel();
  if (!model) { printError('No Ollama model found.'); process.exit(1); }

  const templates = {
    component: { file: `${name || 'Component'}.jsx`, lang: 'jsx', prompt: `Create a complete React component named "${name || 'MyComponent'}" with props, state if needed, proper TypeScript types, and good styling.` },
    api:       { file: `${name || 'route'}.js`,      lang: 'js',  prompt: `Create a complete Express.js API route file for "${name || 'resource'}" with GET, POST, PUT, DELETE handlers, validation, and error handling.` },
    class:     { file: `${name || 'MyClass'}.js`,    lang: 'js',  prompt: `Create a complete JavaScript/TypeScript class named "${name || 'MyClass'}" with constructor, methods, getters/setters, and JSDoc comments.` },
    test:      { file: `${name || 'test'}.test.js`,  lang: 'js',  prompt: `Create comprehensive Jest tests for "${name || 'module'}". Include unit tests, edge cases, mocks where needed.` },
    config:    { file: `${name || 'config'}.json`,   lang: 'json',prompt: `Create a well-structured config file named "${name}". Include all common options with sensible defaults and comments.` },
    readme:    { file: 'README.md',                   lang: 'md',  prompt: `Create a comprehensive README.md for a project called "${name || 'Project'}". Include: title, description, features, installation, usage, API docs, contributing, license.` },
    roblox:    { file: `${name || 'Script'}.lua`,    lang: 'lua', prompt: `Create a complete Roblox Lua script named "${name}". Use modern Roblox APIs (task library, services via GetService).` },
  };

  const tmpl = templates[type.toLowerCase()];
  if (!tmpl) { printError(`Unknown type: ${type}\nAvailable: ${Object.keys(templates).join(', ')}`); process.exit(1); }

  printStep('⚡', `Generating ${bold(type)}: ${bold(tmpl.file)}...`);
  console.log(`\n${gray('─'.repeat(60))}`);

  const response = await askLLM(
    `${tmpl.prompt}\nReturn complete, production-ready code in a \`\`\`${tmpl.lang}\n...\`\`\` code block.`,
    model, CODE_SYSTEM
  );

  console.log(`${gray('─'.repeat(60))}\n`);

  const ext  = getExt(tmpl.file);
  const code = extractCode(response, ext);

  writeFile(tmpl.file, code || response);
  printSuccess(`Generated: ${tmpl.file}`);
}

// ─── kipros chat (interactive REPL) ──────────────────────────────
async function cmdChat() {
  const model = await getModel();
  if (!model) {
    printError('No Ollama model found.');
    printInfo('Install Ollama: https://ollama.com');
    printInfo('Then run: ollama pull llama3.2');
    process.exit(1);
  }

  printStep('💬', `Interactive chat with ${bold(model)}`);
  printInfo('Type your message and press Enter. Type /exit to quit, /clear to reset.');
  console.log();

  const files = getProjectContext();
  const systemPrompt = CODE_SYSTEM + (files.length ? `\nProject files: ${files.join(', ')}` : '');
  const history = [];

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const ask = () => {
    rl.question(`${cyan('You')} > `, async input => {
      const text = input.trim();
      if (!text) { ask(); return; }
      if (text === '/exit' || text === '/quit') { rl.close(); console.log(green('\nGoodbye! 👋')); return; }
      if (text === '/clear') { history.length = 0; console.log(green('History cleared.')); ask(); return; }
      if (text.startsWith('/file ')) {
        const fp = text.slice(6).trim();
        try { const f = readFile(fp); history.push({ role:'user', content:`File ${fp}:\n\`\`\`\n${f.content}\n\`\`\`` }); printSuccess(`File ${fp} added to context.`); } catch(e) { printError(e.message); }
        ask(); return;
      }

      history.push({ role: 'user', content: text });

      // Build messages with history
      const messages = [{ role:'system', content: systemPrompt }, ...history.slice(-20)];

      process.stdout.write(`\n${cyan('Kipros')} > `);

      let reply = '';
      try {
        for await (const token of streamOllama(text, model, systemPrompt)) {
          process.stdout.write(token);
          reply += token;
        }
        history.push({ role: 'assistant', content: reply });
      } catch(e) {
        printError(e.message);
      }

      console.log('\n');
      ask();
    });
  };

  ask();
}

// ─── kipros serve ─────────────────────────────────────────────────
async function cmdServe() {
  const port = process.env.PORT || 3000;
  printStep('🚀', `Starting Kipros AI server on port ${bold(port)}...`);

  // Detect platform
  const isTermux = process.env.PREFIX?.includes('com.termux') || existsSync('/data/data/com.termux');
  const isAndroid = isTermux;

  const server = spawn('node', [path.join(__dirname, 'src/server.js')], {
    stdio:  'inherit',
    env:    { ...process.env, PORT: port },
    cwd:    __dirname,
  });

  // Wait for server to be ready
  await new Promise(resolve => setTimeout(resolve, 2500));

  const url = `http://localhost:${port}`;
  printSuccess(`Server running at ${cyan(url)}`);

  // Auto-open browser
  printStep('🌐', 'Opening browser...');
  try {
    if (isTermux) {
      // Termux: use termux-open-url
      execSync(`termux-open-url ${url}`, { stdio: 'ignore' });
      printSuccess('Opened in browser via Termux');
    } else if (process.platform === 'darwin') {
      execSync(`open ${url}`, { stdio: 'ignore' });
      printSuccess('Opened in browser');
    } else if (process.platform === 'win32') {
      execSync(`start ${url}`, { stdio: 'ignore', shell: true });
      printSuccess('Opened in browser');
    } else {
      // Linux
      try { execSync(`xdg-open ${url}`, { stdio: 'ignore' }); }
      catch { try { execSync(`sensible-browser ${url}`, { stdio: 'ignore' }); } catch {} }
      printSuccess('Opened in browser');
    }
  } catch {
    printWarn(`Could not auto-open browser. Visit: ${cyan(url)}`);
  }

  printInfo(`Press ${bold('Ctrl+C')} to stop the server`);

  server.on('exit', code => {
    if (code !== 0) printError(`Server exited with code ${code}`);
  });

  // Keep process alive
  process.on('SIGINT', () => {
    server.kill('SIGINT');
    console.log(green('\n👋 Kipros AI stopped'));
    process.exit(0);
  });
}

// ─── kipros status ────────────────────────────────────────────────
async function cmdStatus() {
  console.log(bold('\nSystem Status\n'));

  // Ollama
  const ollama = await checkOllama();
  if (ollama.ok) {
    printSuccess(`Ollama: Running`);
    if (ollama.models.length > 0) {
      printInfo(`Models: ${ollama.models.join(', ')}`);
    } else {
      printWarn('No models installed. Run: ollama pull llama3.2');
    }
  } else {
    printError('Ollama: Not running');
    printInfo('Install: https://ollama.com');
    printInfo('Start:   ollama serve');
  }

  // Kipros server
  try {
    const port = process.env.PORT || 3000;
    const res  = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) printSuccess(`Kipros Server: Running on port ${port}`);
    else printError(`Kipros Server: Error (${res.status})`);
  } catch {
    printWarn('Kipros Server: Not running (use: kipros serve)');
  }

  // Node.js
  printSuccess(`Node.js: ${process.version}`);

  // Platform
  const isTermux = process.env.PREFIX?.includes('com.termux') || existsSync('/data/data/com.termux');
  printInfo(`Platform: ${isTermux ? 'Termux (Android)' : os.platform()} ${os.arch()}`);
  printInfo(`Working directory: ${CWD}`);

  const files = getProjectContext();
  if (files.length) printInfo(`Project files found: ${files.length}`);

  console.log();
}

// ─── kipros install ───────────────────────────────────────────────
async function cmdInstall(args) {
  const modelName = args[0] || 'llama3.2';
  console.log();
  printStep('📦', `Pulling model: ${bold(modelName)}`);
  printInfo('This may take a while depending on your internet speed...\n');

  try {
    const res = await fetch(`${OLLAMA_URL}/api/pull`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ name: modelName, stream: true }),
    });

    if (!res.ok) { printError(`Ollama not running. Start with: ollama serve`); process.exit(1); }

    const reader = res.body.getReader();
    const dec    = new TextDecoder();
    let lastStatus = '', lastProgress = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = dec.decode(value).split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          if (data.status && data.status !== lastStatus) {
            lastStatus = data.status;
            if (data.total && data.completed) {
              const pct  = Math.round(data.completed / data.total * 100);
              const bar  = '█'.repeat(Math.floor(pct / 5)) + '░'.repeat(20 - Math.floor(pct / 5));
              const prog = `  [${cyan(bar)}] ${pct}% — ${data.status}`;
              if (prog !== lastProgress) { process.stdout.write('\r' + prog + '  '); lastProgress = prog; }
            } else {
              process.stdout.write('\r  ' + cyan(data.status).padEnd(60));
            }
          }
        } catch {}
      }
    }

    console.log();
    printSuccess(`Model ${bold(modelName)} installed!`);
    printInfo('You can now use: kipros chat');
  } catch (e) {
    printError(`Pull failed: ${e.message}`);
    printInfo('Make sure Ollama is running: ollama serve');
  }
}

// ─── kipros init ──────────────────────────────────────────────────
async function cmdInit() {
  console.log();
  printStep('🎯', 'Initializing Kipros AI in this directory...');

  const name = await prompt('Project name', path.basename(CWD));
  const type = await prompt('Project type (web/api/game/cli/other)', 'web');

  const model = await getModel();
  if (!model) { printWarn('Ollama not running. Install at https://ollama.com'); }

  // Create .kipros config
  const config = {
    name, type,
    version:    '1.0.0',
    model:      model || 'llama3.2',
    created:    new Date().toISOString(),
    by:         'topr4kdev/kipros-ai',
    settings: { temperature: 0.3, maxTokens: 4096 },
  };

  writeFile('.kipros.json', JSON.stringify(config, null, 2));
  printSuccess('Created .kipros.json');

  // Add to .gitignore
  const gitignore = existsSync(path.join(CWD, '.gitignore'))
    ? readFileSync(path.join(CWD, '.gitignore'), 'utf-8')
    : '';
  if (!gitignore.includes('.kipros')) {
    writeFile('.gitignore', gitignore + '\n.kipros.json\n*.bak\n');
    printSuccess('Updated .gitignore');
  }

  console.log();
  printSuccess(`Kipros Code ready in ${bold(name)}!`);
  printInfo(`Try: ${cyan('kipros ask "explain this project"')}`);
  printInfo(`Or:  ${cyan('kipros create main.js "a web server"')}`);
  console.log();
}

// ─── HELP ─────────────────────────────────────────────────────────
function cmdHelp() {
  console.log(`
${bold('Commands:')}

  ${cyan('kipros serve')}                    Start web UI + auto-open browser
  ${cyan('kipros chat')}                     Interactive AI chat in terminal

  ${cyan('kipros create')} ${dim('<file>')} ${dim('[desc]')}      Create a new file with AI
  ${cyan('kipros edit')}   ${dim('<file>')} ${dim('[inst]')}      Edit existing file with AI
  ${cyan('kipros fix')}    ${dim('<file>')}               Fix bugs in a file
  ${cyan('kipros review')} ${dim('<file>')}               Code review a file
  ${cyan('kipros refactor')} ${dim('<file>')}             Refactor/improve a file
  ${cyan('kipros explain')} ${dim('<file>')}              Explain what a file does

  ${cyan('kipros generate')} ${dim('<type>')} ${dim('<name>')}    Generate boilerplate
       Types: component, api, class, test, config, readme, roblox

  ${cyan('kipros ask')} ${dim('[question]')}               Ask AI anything
  ${cyan('kipros install')} ${dim('[model]')}              Pull an Ollama model
  ${cyan('kipros status')}                   Check system status
  ${cyan('kipros init')}                     Init Kipros in current dir

${bold('Examples:')}

  ${dim('# Start the web UI')}
  kipros serve

  ${dim('# Create a new file')}
  kipros create server.js "express API with user auth"
  kipros create bot.lua "Roblox NPC that follows players"
  kipros create app.py "Flask REST API for todo list"

  ${dim('# Edit existing code')}
  kipros edit index.js "add rate limiting"
  kipros fix broken_script.lua

  ${dim('# Ask questions')}
  kipros ask "how do closures work in JavaScript?"
  kipros ask "write a quicksort in Python"

  ${dim('# Interactive chat (in-terminal REPL)')}
  kipros chat
  ${dim('  > How do I optimize this code?')}
  ${dim('  > /file main.js   ← add file to context')}

${bold('Supported file types:')}
  ${Object.keys(EXTENSIONS).join(', ')}

${bold('Models (recommended):')}
  llama3.2    — Best all-around (2GB)
  phi3        — Fast, great for code (2GB)
  mistral     — High quality (4GB)
  codellama   — Best for code (4GB)

  Install: ${cyan('ollama pull llama3.2')}
`);
}

// ─── Main entry point ─────────────────────────────────────────────
async function main() {
  const [,, cmd, ...args] = process.argv;

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHeader();
    cmdHelp();
    return;
  }

  if (cmd !== 'serve' && cmd !== 'status' && cmd !== 'chat' && cmd !== 'help') {
    printHeader();
  }

  switch (cmd) {
    case 'serve':    await cmdServe();              break;
    case 'chat':     await cmdChat();               break;
    case 'create':   await cmdCreate(args);         break;
    case 'edit':     await cmdEdit(args);           break;
    case 'fix':      await cmdFix(args);            break;
    case 'explain':  await cmdExplain(args);        break;
    case 'review':   await cmdReview(args);         break;
    case 'refactor': await cmdRefactor(args);       break;
    case 'generate': await cmdGenerate(args);       break;
    case 'gen':      await cmdGenerate(args);       break;
    case 'ask':      await cmdAsk(args);            break;
    case 'install':  await cmdInstall(args);        break;
    case 'status':   await cmdStatus();             break;
    case 'init':     await cmdInit();               break;
    default:
      // If it looks like a question, treat it as ask
      if (args.length > 0 || cmd.includes(' ') || cmd.endsWith('?')) {
        await cmdAsk([cmd, ...args]);
      } else {
        printError(`Unknown command: ${cmd}`);
        printInfo('Run: kipros help');
        process.exit(1);
      }
  }
}

main().catch(e => {
  console.error(red('\nFatal error: ') + e.message);
  process.exit(1);
});
