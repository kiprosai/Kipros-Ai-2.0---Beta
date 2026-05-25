<div align="center">

# 🧠 Kipros AI 2.0-Free

**Self-hosted AI assistant + terminal coding tool — by topr4kdev**

*No APIs · No subscriptions · Runs locally · Free forever*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org)
[![Ollama](https://img.shields.io/badge/Powered%20by-Ollama-orange.svg)](https://ollama.com)

</div>

---

## What is Kipros AI?

Kipros AI is a **fully self-hosted AI system** with two parts:

| | |
|---|---|
| 🌐 **Web UI** | Chat interface in your browser — like ChatGPT but local |
| ⌨️ **Kipros Code** | Terminal CLI — like Claude Code, create/edit/fix files with AI |

Works on **Termux (Android)**, Linux, macOS, Windows.

---

## Quick Start

### 1. Install Requirements

```bash
# Node.js 18+ (skip if already installed)
# Termux:
pkg install nodejs

# Linux/Mac:
# Download from https://nodejs.org
```

### 2. Install Ollama (the AI brain)

```bash
# Linux / Mac
curl -fsSL https://ollama.com/install.sh | sh

# Termux (Android)
pkg install ollama

# Windows: https://ollama.com/download
```

### 3. Pull an AI model

```bash
ollama pull llama3.2      # Best all-around (2GB) ← recommended
ollama pull phi3          # Fast, great for code (2GB)
ollama pull mistral       # High quality (4GB)
ollama pull codellama     # Best for coding (4GB)
```

### 4. Install & Run Kipros AI

```bash
git clone https://github.com/topr4kdev/kipros-ai
cd kipros-ai
npm install

# Start web UI (opens browser automatically)
node kipros.js serve

# OR just the server
npm start
```

Open **http://localhost:3000** → Sign up → Start chatting!

---

## Kipros Code — Terminal CLI

Kipros Code lets you create, edit, and fix files with AI directly in your terminal.

### Install globally (optional)

```bash
npm install -g .
# Now use: kipros <command>
# OR without global install: node kipros.js <command>
```

### Commands

```bash
# Start web UI + auto-open browser
kipros serve

# Interactive AI chat in terminal
kipros chat

# Create a new file with AI
kipros create server.js "express API with JWT auth"
kipros create bot.lua "Roblox NPC that follows players"  
kipros create app.py "Flask REST API for todo list"
kipros create styles.css "dark theme for a chat app"
kipros create index.html "landing page for AI startup"

# Edit existing file
kipros edit index.js "add input validation"
kipros edit bot.lua "add a shop system"

# Fix bugs in a file
kipros fix broken_script.lua
kipros fix api.js

# Explain what a file does
kipros explain complex_code.py

# Code review
kipros review main.go

# Refactor/improve code
kipros refactor old_code.js "use modern async/await"

# Generate boilerplate
kipros generate component UserCard
kipros generate api users
kipros generate roblox PlayerDataStore
kipros generate test auth.js
kipros generate readme MyProject

# Ask anything
kipros ask "how do closures work in JavaScript?"
kipros ask "write a quicksort in Python"

# Check system status
kipros status

# Pull a new Ollama model
kipros install codellama

# Initialize Kipros in your project
kipros init
```

### Example: Build a Roblox game feature

```bash
cd my-roblox-game/

# Create DataStore system
kipros create DataStore.lua "save player coins, XP and level with DataStoreService"

# Create a shop system  
kipros create Shop.lua "shop GUI with buy buttons that use RemoteEvents"

# Fix any issues
kipros fix Shop.lua

# Review the code
kipros review DataStore.lua
```

### Example: Build a web API

```bash
mkdir my-api && cd my-api
kipros init

kipros create server.js "Express.js REST API with user authentication"
kipros create db.js "SQLite database with user and post tables"
kipros create auth.js "JWT authentication middleware"
kipros generate test server.js
```

---

## Web UI Features

- 💬 **Real AI chat** powered by Ollama (llama3, mistral, phi3, etc.)
- 🌐 **Fetch any URL** — paste a link, AI reads and analyzes it
- 📄 **Upload files** — code, images, documents
- 🔍 **Web search** — DuckDuckGo integration for current info
- 📚 **Knowledge base** — add your own docs, AI uses them as context
- 👤 **Multi-user** — each user has isolated data
- 🗄️ **Supabase** — optional cloud database support
- 🎭 **Personalities** — Default, Coder, Creative modes

---

## Supported File Types

`js` `ts` `jsx` `tsx` `py` `lua` `go` `rs` `cpp` `c` `cs` `java` `html` `css` `json` `md` `sql` `sh` `yml` `toml` `rb` `php` `kt` `swift` `dart` `txt`

---

## Supabase Database (Optional)

For cloud persistence across devices:

```bash
# 1. Create free project at supabase.com
# 2. Add to .env:
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=your-service-key
USE_SUPABASE=true

# 3. Run SQL schema from src/db/supabase.js in Supabase SQL editor
```

---

## Architecture

```
kipros-ai/
├── kipros.js          ← CLI tool (Kipros Code)
├── src/
│   ├── server.js      ← Express + WebSocket server
│   ├── core/
│   │   ├── llm.js     ← Ollama + LM Studio + web search
│   │   ├── responder.js ← AI orchestration (LLM + RAG + search)
│   │   ├── knowledge.js ← Vector store for RAG
│   │   └── brain.js   ← Intent detection
│   ├── db/
│   │   └── supabase.js ← Cloud DB integration
│   └── security/
│       └── security.js ← Rate limiting, injection detection
├── public/            ← Web UI (HTML/CSS/JS)
├── data/
│   ├── knowledge/     ← 21 built-in .md knowledge documents
│   └── vectors/       ← Per-user vector stores
└── scripts/
    └── setup.js       ← One-command setup
```

---

## How the AI works

1. **You ask a question**
2. **Kipros searches** your knowledge base for relevant context
3. **Kipros searches** the web (DuckDuckGo) if needed for current info
4. **Context is passed** to the local Ollama LLM as background information
5. **Ollama generates** a real, coherent answer using that context
6. **Response streams** back to you token by token

The knowledge base is **never** the answer — it's only context that helps Ollama give better answers.

---

## Requirements

| | Minimum | Recommended |
|---|---|---|
| **RAM** | 4GB | 8GB+ |
| **Storage** | 3GB | 10GB+ |
| **Node.js** | 18 | 20 |
| **Ollama model** | phi3 (2GB) | llama3.2 (2GB) |

---

## License

MIT — Free to use, modify, and distribute.

---

<div align="center">

**Made with ❤️ by topr4kdev**

*If you find this useful, give it a ⭐ on GitHub!*

</div>
