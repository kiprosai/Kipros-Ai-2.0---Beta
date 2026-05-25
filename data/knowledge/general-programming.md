# General Programming Concepts

## Data Structures

### Array / List
- Ordered, indexed collection
- O(1) access, O(n) search, O(n) insert/delete middle
```js
const arr = [1,2,3]; arr[0]; arr.push(4); arr.pop(); arr.length;
```

### Hash Map / Dictionary
- Key-value pairs, O(1) average lookup
```js
const map = new Map(); map.set('key', val); map.get('key'); map.has('key');
const obj = {}; obj.key = val; delete obj.key;
```

### Stack (LIFO)
```js
const stack = []; stack.push(item); stack.pop(); stack.at(-1); // peek
```

### Queue (FIFO)
```js
const queue = []; queue.push(item); queue.shift(); // O(n) shift
// For performance use: head pointer pattern
```

### Set (Unique values)
```js
const set = new Set([1,2,2,3]); // {1,2,3}
set.add(4); set.has(3); set.delete(1);
const unique = [...new Set(arr)];
```

### Linked List
```js
class Node { constructor(val) { this.val = val; this.next = null; } }
class LinkedList {
    constructor() { this.head = null; }
    prepend(val) { const n = new Node(val); n.next = this.head; this.head = n; }
}
```

### Binary Tree
```js
class TreeNode { constructor(val) { this.val = val; this.left = this.right = null; } }
// Traversal: inorder (left,root,right), preorder (root,left,right), postorder (left,right,root)
```

## Algorithms

### Big O Notation
| Notation | Name | Example |
|----------|------|---------|
| O(1) | Constant | Array index, hash lookup |
| O(log n) | Logarithmic | Binary search |
| O(n) | Linear | Single loop |
| O(n log n) | Linearithmic | Merge sort |
| O(n²) | Quadratic | Nested loops |
| O(2ⁿ) | Exponential | Naive Fibonacci |

### Sorting
```js
// Built-in (Timsort, O(n log n))
arr.sort((a, b) => a - b);   // ascending
arr.sort((a, b) => b - a);   // descending
arr.sort((a, b) => a.name.localeCompare(b.name)); // by string

// Binary search (sorted array only) O(log n)
function binarySearch(arr, target) {
    let l = 0, r = arr.length - 1;
    while (l <= r) {
        const mid = (l + r) >> 1;
        if (arr[mid] === target) return mid;
        arr[mid] < target ? l = mid + 1 : r = mid - 1;
    }
    return -1;
}
```

### Recursion
```js
// Always need: base case + recursive call
function factorial(n) {
    if (n <= 1) return 1;           // base case
    return n * factorial(n - 1);   // recursive call
}

// Fibonacci with memoization
const fib = (() => {
    const memo = {};
    return function f(n) {
        if (n <= 1) return n;
        return memo[n] ??= f(n-1) + f(n-2);
    };
})();
```

## Design Patterns

### Singleton
```js
class Config {
    static #instance;
    static getInstance() { return Config.#instance ??= new Config(); }
    get(key) { return this._data[key]; }
}
```

### Observer (Pub/Sub)
```js
class EventBus {
    #listeners = {};
    on(event, fn)     { (this.#listeners[event] ??= []).push(fn); }
    off(event, fn)    { this.#listeners[event] = this.#listeners[event]?.filter(f => f !== fn); }
    emit(event, data) { this.#listeners[event]?.forEach(fn => fn(data)); }
}
```

### Factory
```js
class ShapeFactory {
    static create(type, ...args) {
        const shapes = { circle: Circle, rect: Rectangle, triangle: Triangle };
        const Shape  = shapes[type];
        if (!Shape) throw new Error(`Unknown shape: ${type}`);
        return new Shape(...args);
    }
}
```

### Strategy
```js
class Sorter {
    constructor(strategy) { this.strategy = strategy; }
    sort(data) { return this.strategy(data); }
}
const quickSorter = new Sorter(arr => quickSort(arr));
const mergeSorter = new Sorter(arr => mergeSort(arr));
```

## Git Version Control
```bash
git init                     # new repo
git clone <url>              # copy repo
git status                   # see changes
git add .                    # stage all
git add file.js              # stage file
git commit -m "message"      # save snapshot
git push origin main         # upload
git pull                     # download latest
git checkout -b feature/x    # new branch
git merge feature/x          # merge
git rebase main              # rebase
git log --oneline --graph    # visual history
git stash                    # save temp
git stash pop                # restore temp
git reset --hard HEAD~1      # undo last commit
git revert <hash>            # safe undo (keeps history)
git tag v1.0.0               # tag release
```

## REST API Design
```
GET    /api/users         list
GET    /api/users/:id     get one
POST   /api/users         create
PUT    /api/users/:id     replace
PATCH  /api/users/:id     partial update
DELETE /api/users/:id     delete

Status codes:
200 OK          201 Created      204 No Content
400 Bad Request 401 Unauthorized 403 Forbidden
404 Not Found   409 Conflict     422 Unprocessable
429 Too Many    500 Server Error 503 Unavailable
```

## Security Basics
- Never store plain passwords — use bcrypt/argon2
- Use HTTPS everywhere
- Validate and sanitize all inputs
- Use parameterized queries (prevent SQL injection)
- Set proper CORS headers
- Use Content-Security-Policy headers
- Rotate secrets/tokens regularly
- Rate limit API endpoints
- Log security events (not sensitive data)

## Databases

### SQL (Relational)
```sql
-- DDL
CREATE TABLE users (
    id    SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name  VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- DML
SELECT * FROM users WHERE age > 18 ORDER BY name LIMIT 10;
INSERT INTO users (email, name) VALUES ('a@b.com', 'Kipros');
UPDATE users SET name = 'New' WHERE id = 1;
DELETE FROM users WHERE id = 1;

-- Joins
SELECT u.name, p.title FROM users u
JOIN posts p ON p.user_id = u.id;
```

### NoSQL Concepts
- Document (MongoDB): JSON documents, flexible schema
- Key-Value (Redis): Ultra-fast cache, sessions
- Graph (Neo4j): Relationships, social networks
- Column (Cassandra): Time-series, high write throughput

## Testing
```js
// Jest
describe('Calculator', () => {
    test('adds numbers', () => {
        expect(add(2, 3)).toBe(5);
    });
    test('handles edge cases', () => {
        expect(add(0, 0)).toBe(0);
        expect(() => add(null, 1)).toThrow();
    });
});

// Mocking
jest.mock('./database');
const mockFetch = jest.fn().mockResolvedValue({ json: () => ({ id: 1 }) });
```
