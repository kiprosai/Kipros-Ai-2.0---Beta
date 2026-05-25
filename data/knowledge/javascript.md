# JavaScript & TypeScript Complete Reference

## Variables
```js
const name   = "Kipros";   // cannot reassign
let   count  = 0;          // can reassign
// var — avoid in modern JS (function-scoped, hoisted)
```

## Data Types
```js
typeof 42         // "number"
typeof "hello"    // "string"
typeof true       // "boolean"
typeof undefined  // "undefined"
typeof null       // "object" (JS quirk)
typeof {}         // "object"
typeof []         // "object"
typeof function(){} // "function"
```

## Functions
```js
// Declaration (hoisted)
function add(a, b) { return a + b; }

// Expression
const add = function(a, b) { return a + b; };

// Arrow (no own `this`)
const add = (a, b) => a + b;
const square = n => n * n;

// Default params
function greet(name = "World") { return `Hello, ${name}!`; }

// Rest params
function sum(...nums) { return nums.reduce((a,b) => a+b, 0); }
```

## Arrays
```js
const arr = [1, 2, 3, 4, 5];

arr.map(n => n * 2)              // [2,4,6,8,10] — transform
arr.filter(n => n % 2 === 0)    // [2,4] — keep matches
arr.reduce((acc,n) => acc+n, 0) // 15 — accumulate
arr.find(n => n > 3)            // 4 — first match
arr.findIndex(n => n > 3)       // 3 — first match index
arr.some(n => n > 4)            // true
arr.every(n => n > 0)           // true
arr.includes(3)                  // true
arr.flat(Infinity)               // flatten nested
arr.flatMap(n => [n, n*2])      // map + flat

// Immutable operations
const sorted  = [...arr].sort((a,b) => a-b);
const unique  = [...new Set(arr)];
const doubled = arr.map(n => n*2);
```

## Objects
```js
const user = { name: "Kipros", age: 1, isAI: true };

// Access
user.name          // "Kipros"
user["name"]       // "Kipros"

// Spread
const updated = { ...user, age: 2 };

// Destructuring
const { name, age = 0 } = user;
const { name: aiName }  = user;

// Methods
Object.keys(user)    // ["name","age","isAI"]
Object.values(user)  // ["Kipros",1,true]
Object.entries(user) // [["name","Kipros"],...]
Object.assign({}, user, { age: 2 })
```

## Async / Promises
```js
// Promise
const p = new Promise((resolve, reject) => {
    setTimeout(() => resolve("Done!"), 1000);
});

// async/await
async function fetchUser(id) {
    try {
        const res  = await fetch(`/api/users/${id}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (err) {
        console.error(err);
        return null;
    }
}

// Parallel
const [user, posts] = await Promise.all([fetchUser(1), fetchPosts(1)]);

// Race (first wins)
const result = await Promise.race([fast(), slow()]);
```

## Classes
```js
class Animal {
    #sound; // private
    constructor(name, sound) {
        this.name  = name;
        this.#sound = sound;
    }
    speak() { return `${this.name}: ${this.#sound}`; }
    static create(n, s) { return new Animal(n, s); }
}

class Dog extends Animal {
    constructor(name) { super(name, "woof"); }
    fetch(item) { return `${this.name} fetches ${item}`; }
}
```

## Destructuring & Spread
```js
// Array destructuring
const [a, b, ...rest] = [1, 2, 3, 4, 5];

// Object destructuring
const { x, y, ...others } = { x:1, y:2, z:3 };

// Swap
[a, b] = [b, a];

// Spread in calls
Math.max(...[1, 5, 3]); // 5

// Merge arrays/objects
const merged = [...arr1, ...arr2];
const config = { ...defaults, ...overrides };
```

## Closures
```js
function makeCounter() {
    let count = 0;
    return {
        inc: () => ++count,
        dec: () => --count,
        get: () => count,
    };
}
const counter = makeCounter();
counter.inc(); // 1
counter.inc(); // 2
```

## Modern Features
```js
// Optional chaining
user?.profile?.address?.city    // safe nested access
arr?.[0]                        // safe array access

// Nullish coalescing
const port = config?.port ?? 3000; // default if null/undefined

// Logical assignment
x ||= "default";   // assign if falsy
x &&= transform(x); // assign if truthy
x ??= "fallback";  // assign if nullish

// Template literals
const msg = `Hello ${name}, you have ${count} messages`;

// Tagged templates
const result = html`<div>${userInput}</div>`;
```

## Error Handling
```js
try {
    const data = JSON.parse(input);
    riskyOp(data);
} catch (err) {
    if (err instanceof SyntaxError) handleJSON(err);
    else throw err; // re-throw unknown
} finally {
    cleanup();
}

// Custom errors
class AppError extends Error {
    constructor(message, code) {
        super(message);
        this.name = "AppError";
        this.code = code;
    }
}
```

## Modules (ESM)
```js
// Export
export const PI = 3.14159;
export function add(a,b) { return a+b; }
export default class Calculator {}

// Import
import Calculator, { PI, add } from "./math.js";
import * as Math from "./math.js";

// Dynamic
const { add } = await import("./math.js");
```

## Useful Patterns
```js
// Memoize
function memoize(fn) {
    const cache = new Map();
    return (...args) => {
        const key = JSON.stringify(args);
        if (cache.has(key)) return cache.get(key);
        const result = fn(...args);
        cache.set(key, result);
        return result;
    };
}

// Debounce
function debounce(fn, delay) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

// Deep clone
const clone = structuredClone(obj); // modern
const clone2 = JSON.parse(JSON.stringify(obj)); // older

// Group by
const byAge = users.reduce((acc, u) => {
    (acc[u.age] ??= []).push(u);
    return acc;
}, {});
```
