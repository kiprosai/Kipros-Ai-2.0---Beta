/**
 * Kipros AI 2.0-Free — Coding Intelligence Module
 * =================================================
 * Specialized coding assistant with:
 *  - Roblox Lua expert knowledge & patterns
 *  - JavaScript / Node.js expertise
 *  - Code analysis, debugging, refactoring
 *  - Template-based code generation
 *  - Bug detection heuristics
 *  - Code explanation engine
 *  - Project scaffolding
 *
 * Author: topr4kdev
 */

// ─── Language Detection ────────────────────────────────────────────────────
export function detectLanguage(code) {
  if (!code) return 'unknown';

  const signals = {
    lua:        [/local\s+\w+\s*=/, /game:GetService/, /workspace\./, /function\s+\w+\s*\(/, /end\s*$/, /--/, /pairs\s*\(/, /ipairs\s*\(/, /print\s*\(/m],
    javascript: [/const\s+\w+/, /let\s+\w+/, /var\s+\w+/, /=>\s*{/, /import\s+.+from/, /export\s+(default|const|function|class)/, /async\s+function/, /\.then\s*\(/, /\(\s*\)\s*=>/],
    python:     [/def\s+\w+\s*\(/, /import\s+\w+/, /print\s*\(/, /if\s+__name__/, /:\s*$/, /^\s+/m],
    typescript: [/:\s*(string|number|boolean|any|void|null)/, /interface\s+\w+/, /type\s+\w+\s*=/, /<\w+>/],
    css:        [/\{[\s\S]*?:[\s\S]*?\}/, /^\s*\.\w+\s*\{/, /^\s*#\w+\s*\{/, /color\s*:/, /margin\s*:/],
    html:       [/<html/, /<div/, /<script/, /<style/, /<!DOCTYPE/i],
  };

  const scores = {};
  for (const [lang, patterns] of Object.entries(signals)) {
    scores[lang] = patterns.filter(p => p.test(code)).length;
  }

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : 'unknown';
}

// ─── Code Parser (simple AST-like structure) ───────────────────────────────
export function parseCodeStructure(code, language) {
  const structure = {
    functions: [],
    classes:   [],
    imports:   [],
    variables: [],
    lines:     code.split('\n').length,
    language,
  };

  const lines = code.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (language === 'javascript' || language === 'typescript') {
      // Functions
      const fnMatch = line.match(/(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s+)?(?:function|\())/);
      if (fnMatch) structure.functions.push({ name: fnMatch[1] || fnMatch[2], line: i + 1 });

      // Classes
      const classMatch = line.match(/class\s+(\w+)/);
      if (classMatch) structure.classes.push({ name: classMatch[1], line: i + 1 });

      // Imports
      const importMatch = line.match(/import\s+.+from\s+['"](.+)['"]/);
      if (importMatch) structure.imports.push(importMatch[1]);

    } else if (language === 'lua') {
      // Lua functions
      const fnMatch = line.match(/(?:local\s+)?function\s+(\w+(?:\.\w+)*)\s*\(/);
      if (fnMatch) structure.functions.push({ name: fnMatch[1], line: i + 1 });

      // Lua variables
      const varMatch = line.match(/^local\s+(\w+)\s*=/);
      if (varMatch) structure.variables.push({ name: varMatch[1], line: i + 1 });
    }
  }

  return structure;
}

// ─── Bug Detector ──────────────────────────────────────────────────────────
export function detectBugs(code, language) {
  const issues = [];

  if (language === 'javascript' || language === 'typescript') {
    // Common JS bugs
    const checks = [
      { pattern: /==(?!=)/g,          severity: 'warning', message: 'Use === instead of == for strict equality comparison' },
      { pattern: /var\s+/g,           severity: 'suggestion', message: 'Consider using const or let instead of var' },
      { pattern: /console\.log/g,     severity: 'info',    message: 'console.log found — remember to remove in production' },
      { pattern: /catch\s*\(\s*\)/g,  severity: 'warning', message: 'Empty catch block — consider logging or handling the error' },
      { pattern: /setTimeout\(.+,\s*0\)/g, severity: 'info', message: 'setTimeout with 0ms — consider using queueMicrotask()' },
      { pattern: /new Array\(\d+\)/g, severity: 'info',    message: 'new Array(n) can be confusing — consider Array.from({length: n})' },
      { pattern: /\+\s*['"].+['"]/g,  severity: 'suggestion', message: 'String concatenation — consider using template literals instead' },
    ];

    for (const { pattern, severity, message } of checks) {
      const matches = [...code.matchAll(pattern)];
      for (const match of matches) {
        const lineNum = code.slice(0, match.index).split('\n').length;
        issues.push({ line: lineNum, severity, message });
      }
    }

    // Check for missing await
    const asyncFns = [...code.matchAll(/async\s+function\s+\w+/g)];
    if (asyncFns.length > 0) {
      const thenCalls = [...code.matchAll(/\.\s*then\s*\(/g)];
      if (thenCalls.length > 0) {
        issues.push({ line: 1, severity: 'suggestion', message: 'Mix of async/await and .then() — consider using consistent style' });
      }
    }

  } else if (language === 'lua') {
    const checks = [
      { pattern: /\bif\b(?!.*\bthen\b)/g, severity: 'error',   message: "Missing 'then' in if statement" },
      { pattern: /print\s*\(/g,           severity: 'info',    message: 'print() found — consider using warn() or a logging module' },
      { pattern: /wait\s*\(/g,            severity: 'warning', message: 'wait() is deprecated — use task.wait() instead' },
      { pattern: /spawn\s*\(/g,           severity: 'warning', message: 'spawn() is deprecated — use task.spawn() instead' },
      { pattern: /delay\s*\(/g,           severity: 'warning', message: 'delay() is deprecated — use task.delay() instead' },
      { pattern: /game\.Players\b(?!.*GetService)/g, severity: 'suggestion', message: 'Use game:GetService("Players") for reliability' },
      { pattern: /\.Parent\s*=\s*workspace\b/g, severity: 'info', message: 'Parenting to workspace directly — ensure this is intentional' },
    ];

    for (const { pattern, severity, message } of checks) {
      const matches = [...code.matchAll(pattern)];
      for (const match of matches) {
        const lineNum = code.slice(0, match.index).split('\n').length;
        issues.push({ line: lineNum, severity, message });
      }
    }
  }

  return issues;
}

// ─── Code Explainer ────────────────────────────────────────────────────────
export function explainCode(code, language) {
  const structure = parseCodeStructure(code, language);
  const bugs      = detectBugs(code, language);
  const lines     = code.split('\n');

  const sections = [];

  sections.push(`## Code Analysis (${language.toUpperCase()})`);
  sections.push(`**Size:** ${structure.lines} lines`);

  if (structure.imports.length > 0) {
    sections.push(`\n**Dependencies:** ${structure.imports.join(', ')}`);
  }

  if (structure.functions.length > 0) {
    sections.push(`\n**Functions (${structure.functions.length}):**`);
    for (const fn of structure.functions) {
      sections.push(`- \`${fn.name}\` (line ${fn.line})`);
    }
  }

  if (structure.classes.length > 0) {
    sections.push(`\n**Classes:** ${structure.classes.map(c => c.name).join(', ')}`);
  }

  if (bugs.length > 0) {
    sections.push(`\n**Issues Found (${bugs.length}):**`);
    for (const bug of bugs.slice(0, 5)) {
      const icon = bug.severity === 'error' ? '🔴' : bug.severity === 'warning' ? '🟡' : '🔵';
      sections.push(`- ${icon} Line ${bug.line}: ${bug.message}`);
    }
  } else {
    sections.push(`\n✅ **No obvious issues detected**`);
  }

  return sections.join('\n');
}

// ─── Roblox Code Generator ─────────────────────────────────────────────────
export const RobloxTemplates = {
  /**
   * Generate a DataStore handler script.
   */
  dataStore(storeName, fields) {
    return `-- DataStore Handler: ${storeName}
-- Generated by Kipros AI 2.0-Free | topr4kdev
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")

local store = DataStoreService:GetDataStore("${storeName}")

-- Default player data
local DEFAULT_DATA = {
${fields.map(f => `    ${f.name} = ${JSON.stringify(f.default)},`).join('\n')}
}

local function loadData(player)
    local success, data = pcall(function()
        return store:GetAsync(tostring(player.UserId))
    end)

    if success then
        return data or DEFAULT_DATA
    else
        warn("[${storeName}] Failed to load data for " .. player.Name)
        return DEFAULT_DATA
    end
end

local function saveData(player)
    local data = {}
    local leaderstats = player:FindFirstChild("leaderstats")

    if leaderstats then
${fields.map(f => `        data.${f.name} = leaderstats:FindFirstChild("${f.name}") and leaderstats.${f.name}.Value or DEFAULT_DATA.${f.name}`).join('\n')}
    end

    local success, err = pcall(function()
        store:SetAsync(tostring(player.UserId), data)
    end)

    if not success then
        warn("[${storeName}] Save failed for " .. player.Name .. ": " .. tostring(err))
    end
end

local function setupLeaderstats(player, data)
    local folder = Instance.new("Folder")
    folder.Name = "leaderstats"
    folder.Parent = player

${fields.map(f => `
    local ${f.name} = Instance.new("${f.type || 'IntValue'}")
    ${f.name}.Name = "${f.name}"
    ${f.name}.Value = data.${f.name}
    ${f.name}.Parent = folder`).join('\n')}
end

Players.PlayerAdded:Connect(function(player)
    local data = loadData(player)
    setupLeaderstats(player, data)
end)

Players.PlayerRemoving:Connect(function(player)
    saveData(player)
end)

-- Auto-save every 5 minutes
task.spawn(function()
    while true do
        task.wait(300)
        for _, player in Players:GetPlayers() do
            saveData(player)
        end
    end
end)

game:BindToClose(function()
    for _, player in Players:GetPlayers() do
        saveData(player)
    end
end)`;
  },

  /**
   * Generate a RemoteEvent handler pair.
   */
  remoteEvent(eventName, serverLogic, clientLogic) {
    return `-- === SERVER SCRIPT ===
-- RemoteEvent: ${eventName}
-- Generated by Kipros AI 2.0-Free

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

-- Create the RemoteEvent
local ${eventName} = Instance.new("RemoteEvent")
${eventName}.Name = "${eventName}"
${eventName}.Parent = ReplicatedStorage

-- Server-side handler
${eventName}.OnServerEvent:Connect(function(player, ...)
    local args = {...}
    print("[${eventName}] Fired by: " .. player.Name)
    ${serverLogic || '-- Add your server logic here'}
end)

-- ==========================================
-- === CLIENT LOCALSCRIPT ===
-- ==========================================

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ${eventName} = ReplicatedStorage:WaitForChild("${eventName}")

-- Client-side handler (if server fires to client)
${eventName}.OnClientEvent:Connect(function(...)
    local args = {...}
    ${clientLogic || '-- Add your client logic here'}
end)

-- Fire to server example:
-- ${eventName}:FireServer(data)`;
  },

  /**
   * Generate a Tween animation.
   */
  tween(targetPart, properties, duration = 1, easingStyle = 'Quad', easingDirection = 'Out') {
    const propsStr = Object.entries(properties)
      .map(([k, v]) => `    ${k} = ${v}`)
      .join(',\n');

    return `-- Tween Animation
-- Generated by Kipros AI 2.0-Free
local TweenService = game:GetService("TweenService")

local target = ${targetPart} -- Replace with your part reference
local tweenInfo = TweenInfo.new(
    ${duration},                    -- Duration (seconds)
    Enum.EasingStyle.${easingStyle},    -- Easing style
    Enum.EasingDirection.${easingDirection}, -- Easing direction
    0,                              -- Repeat count (0 = no repeat)
    false,                          -- Reverses
    0                               -- Delay before start
)

local goals = {
${propsStr}
}

local tween = TweenService:Create(target, tweenInfo, goals)
tween:Play()

tween.Completed:Connect(function(playbackState)
    if playbackState == Enum.PlaybackState.Completed then
        print("Tween completed!")
    end
end)`;
  },

  /**
   * Generate a tool script.
   */
  tool(toolName, onActivateLogic = '') {
    return `-- Tool Script: ${toolName}
-- Generated by Kipros AI 2.0-Free
local tool = script.Parent
local player = game.Players.LocalPlayer
local character = player.Character or player.CharacterAdded:Wait()
local humanoid = character:WaitForChild("Humanoid")

local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")

local isEquipped = false
local isActivated = false
local cooldown = false
local COOLDOWN_TIME = 0.5

tool.Equipped:Connect(function()
    isEquipped = true
    print("${toolName} equipped")
end)

tool.Unequipped:Connect(function()
    isEquipped = false
    isActivated = false
    print("${toolName} unequipped")
end)

tool.Activated:Connect(function()
    if cooldown then return end
    cooldown = true
    isActivated = true

    ${onActivateLogic || '-- Add activation logic here'}

    task.wait(COOLDOWN_TIME)
    cooldown = false
    isActivated = false
end)`;
  },

  /**
   * Generate a GUI module.
   */
  gui(guiName, elements = []) {
    return `-- GUI Script: ${guiName}
-- Generated by Kipros AI 2.0-Free
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

-- Create ScreenGui
local screenGui = Instance.new("ScreenGui")
screenGui.Name = "${guiName}"
screenGui.ResetOnSpawn = false
screenGui.Parent = playerGui

-- Main Frame
local mainFrame = Instance.new("Frame")
mainFrame.Name = "MainFrame"
mainFrame.Size = UDim2.new(0, 300, 0, 400)
mainFrame.Position = UDim2.new(0.5, -150, 0.5, -200)
mainFrame.BackgroundColor3 = Color3.fromRGB(30, 30, 40)
mainFrame.BorderSizePixel = 0
mainFrame.Parent = screenGui

-- Corner radius
local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 12)
corner.Parent = mainFrame

-- Title Label
local title = Instance.new("TextLabel")
title.Name = "Title"
title.Text = "${guiName}"
title.Size = UDim2.new(1, 0, 0, 50)
title.Position = UDim2.new(0, 0, 0, 0)
title.BackgroundTransparency = 1
title.TextColor3 = Color3.fromRGB(255, 255, 255)
title.TextSize = 20
title.Font = Enum.Font.GothamBold
title.Parent = mainFrame

-- Open/Close animation
local function toggleGui(visible)
    local goal = visible
        and {Size = UDim2.new(0, 300, 0, 400), BackgroundTransparency = 0}
        or  {Size = UDim2.new(0, 300, 0, 0),   BackgroundTransparency = 1}

    local info  = TweenInfo.new(0.3, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)
    local tween = TweenService:Create(mainFrame, info, goal)
    tween:Play()
end

-- Toggle with a key
local UserInputService = game:GetService("UserInputService")
UserInputService.InputBegan:Connect(function(input, gameProcessed)
    if gameProcessed then return end
    if input.KeyCode == Enum.KeyCode.G then
        toggleGui(not (mainFrame.Size.Y.Offset > 10))
    end
end)

print("${guiName} GUI loaded!")`;
  },
};

// ─── JavaScript Generator ──────────────────────────────────────────────────
export const JSTemplates = {
  /**
   * Express.js API route.
   */
  expressRoute(routeName, methods = ['GET', 'POST']) {
    const imports = `import express from 'express';
import { randomUUID } from 'crypto';

const router = express.Router();`;

    const routes = methods.map(method => {
      const m = method.toLowerCase();
      return `
router.${m}('/${routeName.toLowerCase()}', async (req, res) => {
    try {
        ${m === 'get' ? `// TODO: Fetch ${routeName} data
        const data = [];
        res.json({ success: true, data });` :
        `// TODO: Process ${routeName} creation
        const body = req.body;
        const item = { id: randomUUID(), ...body, createdAt: new Date().toISOString() };
        res.status(201).json({ success: true, data: item });`}
    } catch (error) {
        console.error('[${routeName}] Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});`;
    }).join('\n');

    return `${imports}\n${routes}\n\nexport default router;`;
  },

  /**
   * Event emitter class.
   */
  eventEmitter(className) {
    return `import { EventEmitter } from 'events';

/**
 * ${className}
 * Extended EventEmitter with typed events and error handling.
 */
export class ${className} extends EventEmitter {
    constructor() {
        super();
        this.setMaxListeners(50);

        // Global error handler
        this.on('error', (err) => {
            console.error('[${className}] Unhandled error:', err);
        });
    }

    /**
     * Emit an event with error catching.
     */
    safeEmit(event, ...args) {
        try {
            this.emit(event, ...args);
        } catch (err) {
            console.error(\`[${className}] Error in handler for '\${event}':\`, err);
        }
    }

    /**
     * Wait for a specific event (Promise-based).
     */
    waitFor(event, timeout = 10000) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.off(event, handler);
                reject(new Error(\`Timeout waiting for '\${event}'\`));
            }, timeout);

            const handler = (...args) => {
                clearTimeout(timer);
                resolve(args.length === 1 ? args[0] : args);
            };

            this.once(event, handler);
        });
    }
}`;
  },

  /**
   * WebSocket server.
   */
  wsServer() {
    return `import { WebSocketServer } from 'ws';
import { randomUUID } from 'crypto';

/**
 * WebSocket Server Manager
 * Handles connections, broadcasting, and rooms.
 */
export class WSManager {
    constructor(server) {
        this.wss     = new WebSocketServer({ server });
        this.clients = new Map(); // id → { ws, meta }
        this.rooms   = new Map(); // roomId → Set<clientId>

        this.wss.on('connection', (ws, req) => this._onConnect(ws, req));
        console.log('[WSManager] WebSocket server ready');
    }

    _onConnect(ws, req) {
        const id = randomUUID();
        this.clients.set(id, { ws, meta: { id, connectedAt: Date.now() } });

        ws.on('message', (data) => this._onMessage(id, data));
        ws.on('close',   ()     => this._onClose(id));
        ws.on('error',   (err)  => console.error(\`[WS] Client \${id} error:\`, err));

        this.send(id, { type: 'connected', id });
        console.log(\`[WS] Client connected: \${id}\`);
    }

    _onMessage(id, data) {
        try {
            const msg = JSON.parse(data);
            this.emit?.('message', { clientId: id, msg });
        } catch { /* non-JSON message */ }
    }

    _onClose(id) {
        this.clients.delete(id);
        // Remove from all rooms
        for (const members of this.rooms.values()) members.delete(id);
        console.log(\`[WS] Client disconnected: \${id}\`);
    }

    send(clientId, data) {
        const client = this.clients.get(clientId);
        if (client?.ws.readyState === 1) {
            client.ws.send(JSON.stringify(data));
        }
    }

    broadcast(data, excludeId = null) {
        const msg = JSON.stringify(data);
        for (const [id, { ws }] of this.clients) {
            if (id !== excludeId && ws.readyState === 1) ws.send(msg);
        }
    }

    joinRoom(clientId, roomId) {
        if (!this.rooms.has(roomId)) this.rooms.set(roomId, new Set());
        this.rooms.get(roomId).add(clientId);
    }

    broadcastRoom(roomId, data, excludeId = null) {
        const members = this.rooms.get(roomId);
        if (!members) return;
        for (const id of members) {
            if (id !== excludeId) this.send(id, data);
        }
    }

    get clientCount() { return this.clients.size; }
}`;
  },
};

// ─── Code Refactoring Suggestions ─────────────────────────────────────────
export function suggestRefactoring(code, language) {
  const suggestions = [];
  const lines = code.split('\n');

  if (language === 'javascript') {
    // Long function detection
    let fnStart = -1;
    let braceDepth = 0;
    for (let i = 0; i < lines.length; i++) {
      if (/function\s+\w+|=>\s*{/.test(lines[i])) {
        if (fnStart === -1) fnStart = i;
      }
      braceDepth += (lines[i].match(/\{/g) || []).length;
      braceDepth -= (lines[i].match(/\}/g) || []).length;
      if (fnStart !== -1 && braceDepth <= 0) {
        const len = i - fnStart;
        if (len > 30) {
          suggestions.push({
            type:    'split-function',
            line:    fnStart + 1,
            message: `Function is ${len} lines — consider splitting into smaller functions`,
          });
        }
        fnStart = -1;
      }
    }

    // Repeated code patterns (simplified)
    const lineFreq = new Map();
    for (const line of lines) {
      const t = line.trim();
      if (t.length > 20) lineFreq.set(t, (lineFreq.get(t) || 0) + 1);
    }
    for (const [line, count] of lineFreq) {
      if (count >= 3) {
        suggestions.push({
          type:    'extract-duplicate',
          message: `Code repeated ${count}× — consider extracting to a function: "${line.slice(0, 60)}..."`,
        });
        break; // only report first
      }
    }
  }

  if (suggestions.length === 0) {
    suggestions.push({ type: 'clean', message: 'No obvious refactoring opportunities detected. Code looks clean!' });
  }

  return suggestions;
}

// ─── Main Coding Intelligence Export ──────────────────────────────────────
export const CodingIntelligence = {
  detectLanguage,
  parseCodeStructure,
  detectBugs,
  explainCode,
  suggestRefactoring,
  roblox: RobloxTemplates,
  js:     JSTemplates,
};
