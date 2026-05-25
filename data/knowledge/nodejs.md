# Node.js Complete Reference

## Core Modules
```js
import fs      from 'fs/promises';
import path    from 'path';
import http    from 'http';
import https   from 'https';
import crypto  from 'crypto';
import os      from 'os';
import { EventEmitter } from 'events';
import { Worker }       from 'worker_threads';
import { createReadStream, createWriteStream } from 'fs';
import { fileURLToPath } from 'url';

// ESM __dirname equivalent
const __dirname = path.dirname(fileURLToPath(import.meta.url));
```

## File System
```js
// Read
const text = await fs.readFile('./file.txt', 'utf-8');
const json = JSON.parse(await fs.readFile('./data.json', 'utf-8'));

// Write
await fs.writeFile('./out.txt', content, 'utf-8');
await fs.appendFile('./log.txt', entry + '\n');
await fs.writeFile('./data.json', JSON.stringify(data, null, 2));

// Directory
await fs.mkdir('./new-dir', { recursive: true });
const files = await fs.readdir('./src');
const stat  = await fs.stat('./file.txt');

// Copy / Move / Delete
await fs.copyFile('./src.txt', './dst.txt');
await fs.rename('./old.txt', './new.txt');
await fs.unlink('./delete-me.txt');
await fs.rm('./dir', { recursive: true });

// Check exists
try { await fs.access('./file.txt'); } catch { /* not found */ }
```

## Express.js Server
```js
import express from 'express';

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Middleware
app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
});

// Routes
app.get('/api/users',      getUsers);
app.get('/api/users/:id',  getUser);
app.post('/api/users',     createUser);
app.put('/api/users/:id',  updateUser);
app.delete('/api/users/:id', deleteUser);

// Error handler
app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message });
});

app.listen(3000, () => console.log('Server on :3000'));
```

## WebSocket Server
```js
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (ws, req) => {
    ws.on('message', (data) => {
        const msg = JSON.parse(data);
        // Handle message
        ws.send(JSON.stringify({ type: 'pong' }));
        // Broadcast
        wss.clients.forEach(client => {
            if (client.readyState === 1) client.send(data);
        });
    });
    ws.on('close',  () => {});
    ws.on('error',  (err) => console.error(err));
});
```

## Crypto
```js
import { randomUUID, createHash, randomBytes, createCipheriv, createDecipheriv } from 'crypto';

const id    = randomUUID();
const hash  = createHash('sha256').update(password + salt).digest('hex');
const token = randomBytes(32).toString('hex');

// Encrypt / Decrypt
const key = randomBytes(32);
const iv  = randomBytes(16);
const cipher = createCipheriv('aes-256-cbc', key, iv);
let encrypted = cipher.update(text, 'utf8', 'hex') + cipher.final('hex');
```

## EventEmitter
```js
import { EventEmitter } from 'events';

class MyService extends EventEmitter {
    constructor() {
        super();
        this.setMaxListeners(50);
    }
    start() { this.emit('started', { time: Date.now() }); }
}

const svc = new MyService();
svc.on('started', (data) => console.log('Started at:', data.time));
svc.once('error', (err) => console.error(err));
svc.start();
```

## Streams
```js
// Read large file without loading into memory
const stream = createReadStream('./huge.csv', { encoding: 'utf-8' });
stream.on('data',  chunk => process(chunk));
stream.on('end',   ()    => console.log('Done'));
stream.on('error', err   => console.error(err));

// Pipe
createReadStream('./in.txt').pipe(createWriteStream('./out.txt'));

// Transform stream
import { Transform } from 'stream';
const upper = new Transform({
    transform(chunk, enc, cb) {
        cb(null, chunk.toString().toUpperCase());
    }
});
```

## Environment & Config
```js
// .env file (with dotenv or Node 20.6+ --env-file)
const PORT    = process.env.PORT    || 3000;
const DB_URL  = process.env.DB_URL;
const SECRET  = process.env.SECRET;
const IS_PROD = process.env.NODE_ENV === 'production';

// Process
process.argv        // command line args
process.cwd()       // current working directory
process.exit(0)     // exit with code
process.memoryUsage() // memory stats
process.cpuUsage()  // CPU stats
```

## Child Processes
```js
import { exec, execSync, spawn } from 'child_process';

// Sync
const output = execSync('ls -la', { encoding: 'utf-8' });

// Async
exec('npm test', (err, stdout, stderr) => {
    if (err) console.error(stderr);
    else console.log(stdout);
});

// Stream output
const proc = spawn('node', ['script.js']);
proc.stdout.on('data', d => console.log(d.toString()));
proc.on('close', code => console.log(`Exited: ${code}`));
```

## HTTP Requests (fetch — built-in Node 18+)
```js
// GET
const res  = await fetch('https://api.example.com/data');
const data = await res.json();

// POST
const res = await fetch('/api/users', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ name: 'Kipros' }),
    signal:  AbortSignal.timeout(10000),
});
```

## Worker Threads (CPU-intensive tasks)
```js
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';

if (isMainThread) {
    const worker = new Worker('./worker.js', { workerData: { input: data } });
    worker.on('message', result => console.log(result));
    worker.on('error',   err    => console.error(err));
} else {
    const result = heavyComputation(workerData.input);
    parentPort.postMessage(result);
}
```
