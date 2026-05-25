/**
 * Kipros AI 2.0-Free — Plugin & Tool System
 * ==========================================
 * Extensible plugin architecture with:
 *  - Tool calling (function-call style)
 *  - Built-in tools: file I/O, math, web fetch, terminal
 *  - Plugin registry & lifecycle
 *  - Sandboxed execution
 *  - Permission system
 *
 * Author: topr4kdev
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { mkdirSync } from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { randomUUID } from 'crypto';

// ─── Permission Levels ─────────────────────────────────────────────────────
export const PERMISSIONS = {
  NONE:     0,
  READ:     1,
  WRITE:    2,
  EXEC:     4,
  NETWORK:  8,
  FULL:     15,
};

// ─── Tool Definition ───────────────────────────────────────────────────────
export class Tool {
  constructor({ name, description, parameters, handler, permission = PERMISSIONS.NONE, category = 'general' }) {
    this.name        = name;
    this.description = description;
    this.parameters  = parameters; // JSON Schema-like object
    this.handler     = handler;
    this.permission  = permission;
    this.category    = category;
    this.calls       = 0;
    this.errors      = 0;
  }

  async call(args, context = {}) {
    this.calls++;
    try {
      const result = await this.handler(args, context);
      return { success: true, result };
    } catch (err) {
      this.errors++;
      return { success: false, error: err.message };
    }
  }

  toSchema() {
    return {
      name:        this.name,
      description: this.description,
      parameters:  this.parameters,
      category:    this.category,
    };
  }
}

// ─── Tool Registry ─────────────────────────────────────────────────────────
export class ToolRegistry {
  constructor() {
    this.tools       = new Map();
    this.permissions = new Set(); // granted permission flags
    this._registerBuiltins();
  }

  grant(permission) {
    this.permissions.add(permission);
  }

  hasPermission(perm) {
    return this.permissions.has(perm) || this.permissions.has(PERMISSIONS.FULL);
  }

  register(tool) {
    this.tools.set(tool.name, tool);
    console.log(`[Tools] Registered: ${tool.name}`);
    return this;
  }

  get(name) {
    return this.tools.get(name);
  }

  async call(name, args, context = {}) {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, error: `Tool not found: ${name}` };
    }

    // Permission check
    if (tool.permission !== PERMISSIONS.NONE && !this.hasPermission(tool.permission)) {
      return { success: false, error: `Permission denied for tool: ${name} (requires ${tool.permission})` };
    }

    return tool.call(args, context);
  }

  listTools(category = null) {
    const tools = [...this.tools.values()];
    if (category) return tools.filter(t => t.category === category);
    return tools;
  }

  toSchemas() {
    return [...this.tools.values()].map(t => t.toSchema());
  }

  // ── Built-in Tools ─────────────────────────────────────────────────────
  _registerBuiltins() {
    // ── Math Calculator ─────────────────────────────────────────────────
    this.register(new Tool({
      name:        'calculate',
      description: 'Evaluate a mathematical expression safely',
      category:    'math',
      permission:  PERMISSIONS.NONE,
      parameters: {
        expression: { type: 'string', description: 'Math expression to evaluate (e.g., "2 + 2 * 3")' },
      },
      handler: ({ expression }) => {
        // Safe math evaluation — whitelist characters only
        const safe = expression.replace(/[^0-9+\-*/.()%,\s\^]/g, '');
        if (!safe.trim()) throw new Error('Empty or invalid expression');

        // Replace ^ with ** for exponentiation
        const jsExpr = safe.replace(/\^/g, '**');

        // Use Function constructor in controlled scope
        const mathFns = {
          sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
          round: Math.round, sin: Math.sin, cos: Math.cos, tan: Math.tan,
          log: Math.log, log2: Math.log2, log10: Math.log10, exp: Math.exp,
          max: Math.max, min: Math.min, pow: Math.pow, PI: Math.PI, E: Math.E,
        };

        const fn     = new Function(...Object.keys(mathFns), `"use strict"; return (${jsExpr})`);
        const result = fn(...Object.values(mathFns));

        if (!isFinite(result)) throw new Error(`Result is ${result}`);
        return { expression: safe, result, formatted: result.toLocaleString() };
      },
    }));

    // ── File Reader ─────────────────────────────────────────────────────
    this.register(new Tool({
      name:        'read_file',
      description: 'Read the contents of a local file',
      category:    'filesystem',
      permission:  PERMISSIONS.READ,
      parameters: {
        path:     { type: 'string', description: 'File path to read' },
        encoding: { type: 'string', description: 'Encoding (default: utf-8)', default: 'utf-8' },
        maxBytes: { type: 'number', description: 'Maximum bytes to read', default: 50000 },
      },
      handler: ({ path: filePath, encoding = 'utf-8', maxBytes = 50000 }) => {
        // Security: restrict to safe paths
        const resolved = path.resolve(filePath);
        const cwd      = process.cwd();
        if (!resolved.startsWith(cwd)) {
          throw new Error('Access denied: path outside working directory');
        }

        if (!existsSync(resolved)) throw new Error(`File not found: ${filePath}`);

        const stat = statSync(resolved);
        if (stat.size > maxBytes) {
          throw new Error(`File too large (${stat.size} bytes > ${maxBytes} limit)`);
        }

        const content = readFileSync(resolved, encoding);
        return { path: filePath, content, size: stat.size, lines: content.split('\n').length };
      },
    }));

    // ── File Writer ─────────────────────────────────────────────────────
    this.register(new Tool({
      name:        'write_file',
      description: 'Write content to a local file',
      category:    'filesystem',
      permission:  PERMISSIONS.WRITE,
      parameters: {
        path:    { type: 'string', description: 'File path to write' },
        content: { type: 'string', description: 'Content to write' },
        append:  { type: 'boolean', description: 'Append instead of overwrite', default: false },
      },
      handler: ({ path: filePath, content, append = false }) => {
        const resolved = path.resolve(filePath);
        const cwd      = process.cwd();
        if (!resolved.startsWith(cwd)) {
          throw new Error('Access denied: path outside working directory');
        }

        // Create directories if needed
        mkdirSync(path.dirname(resolved), { recursive: true });

        if (append) {
          const existing = existsSync(resolved) ? readFileSync(resolved, 'utf-8') : '';
          writeFileSync(resolved, existing + content, 'utf-8');
        } else {
          writeFileSync(resolved, content, 'utf-8');
        }

        return { path: filePath, bytesWritten: Buffer.byteLength(content), mode: append ? 'append' : 'write' };
      },
    }));

    // ── Directory Lister ────────────────────────────────────────────────
    this.register(new Tool({
      name:        'list_directory',
      description: 'List files in a directory',
      category:    'filesystem',
      permission:  PERMISSIONS.READ,
      parameters: {
        path:      { type: 'string', description: 'Directory path' },
        recursive: { type: 'boolean', description: 'List recursively', default: false },
        pattern:   { type: 'string', description: 'Filter by extension (e.g., ".js")', default: null },
      },
      handler: ({ path: dirPath, recursive = false, pattern = null }) => {
        const resolved = path.resolve(dirPath || '.');
        if (!existsSync(resolved)) throw new Error(`Directory not found: ${dirPath}`);

        const list = (dir, depth = 0) => {
          if (depth > 3) return []; // max depth
          const entries = readdirSync(dir, { withFileTypes: true });
          const result  = [];

          for (const entry of entries) {
            if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
            const full = path.join(dir, entry.name);
            const rel  = path.relative(resolved, full);

            if (entry.isDirectory()) {
              result.push({ name: rel, type: 'directory' });
              if (recursive) result.push(...list(full, depth + 1));
            } else {
              if (!pattern || entry.name.endsWith(pattern)) {
                const stat = statSync(full);
                result.push({ name: rel, type: 'file', size: stat.size });
              }
            }
          }
          return result;
        };

        return { path: dirPath, entries: list(resolved) };
      },
    }));

    // ── Terminal Command ────────────────────────────────────────────────
    this.register(new Tool({
      name:        'run_command',
      description: 'Execute a shell command (sandboxed)',
      category:    'terminal',
      permission:  PERMISSIONS.EXEC,
      parameters: {
        command: { type: 'string', description: 'Shell command to run' },
        timeout: { type: 'number', description: 'Timeout in ms', default: 5000 },
      },
      handler: ({ command, timeout = 5000 }) => {
        // Blocklist dangerous commands
        const blocked = ['rm -rf', 'mkfs', 'dd if=', 'chmod 777', 'sudo', 'curl | sh', 'wget | sh'];
        if (blocked.some(b => command.includes(b))) {
          throw new Error(`Command blocked for security: ${command}`);
        }

        const output = execSync(command, {
          timeout,
          maxBuffer: 1024 * 1024, // 1MB output limit
          cwd:       process.cwd(),
          encoding:  'utf-8',
        });

        return { command, output: output.trim(), exitCode: 0 };
      },
    }));

    // ── Web Fetch ───────────────────────────────────────────────────────
    this.register(new Tool({
      name:        'fetch_url',
      description: 'Fetch content from a URL',
      category:    'network',
      permission:  PERMISSIONS.NETWORK,
      parameters: {
        url:     { type: 'string', description: 'URL to fetch' },
        method:  { type: 'string', description: 'HTTP method', default: 'GET' },
        headers: { type: 'object', description: 'Request headers', default: {} },
        maxSize: { type: 'number', description: 'Max response size in bytes', default: 50000 },
      },
      handler: async ({ url, method = 'GET', headers = {}, maxSize = 50000 }) => {
        if (!/^https?:\/\//.test(url)) throw new Error('Only HTTP/HTTPS URLs allowed');

        const response = await fetch(url, {
          method,
          headers: { 'User-Agent': 'KiprosAI/2.0', ...headers },
          signal:  AbortSignal.timeout(10000),
        });

        const text    = await response.text();
        const clipped = text.slice(0, maxSize);

        return {
          url,
          status:  response.status,
          headers: Object.fromEntries(response.headers.entries()),
          body:    clipped,
          clipped: text.length > maxSize,
        };
      },
    }));

    // ── JSON Processor ──────────────────────────────────────────────────
    this.register(new Tool({
      name:        'process_json',
      description: 'Parse, query, or transform JSON data',
      category:    'data',
      permission:  PERMISSIONS.NONE,
      parameters: {
        json:      { type: 'string', description: 'JSON string to process' },
        operation: { type: 'string', description: 'Operation: parse|keys|values|length|pretty' },
        path:      { type: 'string', description: 'Dot-notation path to extract (e.g., "user.name")', default: null },
      },
      handler: ({ json, operation = 'parse', path: jsonPath = null }) => {
        const data = typeof json === 'string' ? JSON.parse(json) : json;

        if (jsonPath) {
          const parts = jsonPath.split('.');
          let val     = data;
          for (const p of parts) val = val?.[p];
          return { path: jsonPath, value: val };
        }

        switch (operation) {
          case 'keys':   return { keys: Object.keys(data) };
          case 'values': return { values: Object.values(data) };
          case 'length': return { length: Array.isArray(data) ? data.length : Object.keys(data).length };
          case 'pretty': return { formatted: JSON.stringify(data, null, 2) };
          default:       return { data };
        }
      },
    }));

    // ── UUID Generator ──────────────────────────────────────────────────
    this.register(new Tool({
      name:        'generate_id',
      description: 'Generate UUIDs or random IDs',
      category:    'utility',
      permission:  PERMISSIONS.NONE,
      parameters: {
        count:  { type: 'number', description: 'Number of IDs to generate', default: 1 },
        format: { type: 'string', description: 'Format: uuid|short|numeric', default: 'uuid' },
      },
      handler: ({ count = 1, format = 'uuid' }) => {
        const ids = [];
        for (let i = 0; i < Math.min(count, 100); i++) {
          if (format === 'uuid')    ids.push(randomUUID());
          else if (format === 'short') ids.push(randomUUID().slice(0, 8));
          else if (format === 'numeric') ids.push(String(Math.floor(Math.random() * 1e15)));
        }
        return { ids, count: ids.length };
      },
    }));

    // ── Timestamp Tool ──────────────────────────────────────────────────
    this.register(new Tool({
      name:        'get_time',
      description: 'Get current timestamp in various formats',
      category:    'utility',
      permission:  PERMISSIONS.NONE,
      parameters: {
        format: { type: 'string', description: 'Format: iso|unix|local|relative', default: 'iso' },
        tz:     { type: 'string', description: 'Timezone (e.g., "America/New_York")', default: null },
      },
      handler: ({ format = 'iso', tz = null }) => {
        const now = new Date();
        const opts = tz ? { timeZone: tz } : {};

        switch (format) {
          case 'unix':     return { timestamp: Math.floor(now.getTime() / 1000) };
          case 'local':    return { timestamp: now.toLocaleString('en-US', opts) };
          case 'relative': return { timestamp: 'now' };
          default:         return { timestamp: now.toISOString(), unix: Math.floor(now.getTime() / 1000) };
        }
      },
    }));
  }
}

// ─── Tool Call Parser ──────────────────────────────────────────────────────
// Parse tool calls embedded in AI responses like: <tool:calculate>{"expression": "2+2"}</tool>
export function parseToolCalls(text) {
  const calls = [];
  const regex = /<tool:(\w+)>([\s\S]*?)<\/tool>/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    try {
      calls.push({
        name: match[1],
        args: JSON.parse(match[2]),
        raw:  match[0],
      });
    } catch { /* invalid JSON */ }
  }

  return calls;
}

// ─── Plugin Base Class ─────────────────────────────────────────────────────
export class Plugin {
  constructor({ name, version, description, author }) {
    this.name        = name;
    this.version     = version || '1.0.0';
    this.description = description || '';
    this.author      = author || 'unknown';
    this.enabled     = true;
    this.tools       = [];
  }

  // Override in subclasses
  async onLoad(registry)   {}
  async onUnload()         {}
  async onMessage(message) { return null; } // return string to intercept

  registerTool(tool, registry) {
    this.tools.push(tool);
    registry.register(tool);
  }
}

// ─── Plugin Manager ────────────────────────────────────────────────────────
export class PluginManager {
  constructor(registry) {
    this.registry = registry;
    this.plugins  = new Map();
  }

  async load(plugin) {
    await plugin.onLoad(this.registry);
    this.plugins.set(plugin.name, plugin);
    console.log(`[Plugins] Loaded: ${plugin.name} v${plugin.version}`);
  }

  async unload(name) {
    const plugin = this.plugins.get(name);
    if (!plugin) return;
    await plugin.onUnload();
    this.plugins.delete(name);
    console.log(`[Plugins] Unloaded: ${name}`);
  }

  async processMessage(message) {
    for (const plugin of this.plugins.values()) {
      if (!plugin.enabled) continue;
      const result = await plugin.onMessage(message);
      if (result !== null) return result; // plugin intercepted
    }
    return null;
  }

  list() {
    return [...this.plugins.values()].map(p => ({
      name: p.name, version: p.version, description: p.description, enabled: p.enabled,
    }));
  }
}

// ─── Singleton exports ─────────────────────────────────────────────────────
let _registry = null;
let _pluginMgr = null;

export function getToolRegistry() {
  if (!_registry) {
    _registry = new ToolRegistry();
    _registry.grant(PERMISSIONS.NONE);
    _registry.grant(PERMISSIONS.READ);
  }
  return _registry;
}

export function getPluginManager() {
  if (!_pluginMgr) _pluginMgr = new PluginManager(getToolRegistry());
  return _pluginMgr;
}
