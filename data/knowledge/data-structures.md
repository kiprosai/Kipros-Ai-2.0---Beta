# Data Structures Deep Dive

## Arrays
- **Access**: O(1) by index
- **Search**: O(n) linear
- **Insert end**: O(1) amortized
- **Insert middle**: O(n) (shift elements)
- **Delete**: O(n)

```js
const arr = [1, 2, 3, 4, 5];
arr[2];                    // O(1) access
arr.indexOf(3);            // O(n) search
arr.push(6);               // O(1) append
arr.splice(2, 0, 99);      // O(n) insert middle
arr.sort((a,b) => a-b);    // O(n log n)
```

## Linked Lists
- **Access**: O(n)
- **Search**: O(n)
- **Insert head/tail**: O(1)
- **Delete with ref**: O(1)

```js
class ListNode {
  constructor(val, next = null) { this.val = val; this.next = next; }
}
class LinkedList {
  constructor() { this.head = null; this.size = 0; }
  prepend(val) { this.head = new ListNode(val, this.head); this.size++; }
  toArray() {
    const arr = []; let cur = this.head;
    while (cur) { arr.push(cur.val); cur = cur.next; }
    return arr;
  }
}
```

## Hash Map / Hash Table
- **Access/Insert/Delete**: O(1) average, O(n) worst
- Used for: caches, frequency counting, deduplication

```js
// Count frequencies
function countFreq(arr) {
  return arr.reduce((map, item) => {
    map.set(item, (map.get(item) || 0) + 1);
    return map;
  }, new Map());
}

// Two-sum problem with hash map
function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (seen.has(complement)) return [seen.get(complement), i];
    seen.set(nums[i], i);
  }
}
```

## Binary Search Tree (BST)
- **Search/Insert/Delete**: O(log n) balanced, O(n) worst
```js
class BST {
  constructor() { this.root = null; }
  insert(val) { this.root = this._insert(this.root, val); }
  _insert(node, val) {
    if (!node) return { val, left: null, right: null };
    if (val < node.val) node.left  = this._insert(node.left,  val);
    else                node.right = this._insert(node.right, val);
    return node;
  }
  inorder(node = this.root, result = []) {
    if (!node) return result;
    this.inorder(node.left,  result);
    result.push(node.val);
    this.inorder(node.right, result);
    return result;
  }
}
```

## Heap (Priority Queue)
- **Insert**: O(log n)
- **Get min/max**: O(1)
- **Delete min/max**: O(log n)
- Used for: Dijkstra, task scheduling, median finding

```js
class MinHeap {
  constructor() { this.heap = []; }
  push(val) {
    this.heap.push(val);
    this._bubbleUp(this.heap.length - 1);
  }
  pop() {
    const min = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length) { this.heap[0] = last; this._sinkDown(0); }
    return min;
  }
  peek() { return this.heap[0]; }
  get size() { return this.heap.length; }
  _bubbleUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heap[parent] <= this.heap[i]) break;
      [this.heap[parent], this.heap[i]] = [this.heap[i], this.heap[parent]];
      i = parent;
    }
  }
  _sinkDown(i) {
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const l = 2*i+1, r = 2*i+2;
      if (l < n && this.heap[l] < this.heap[smallest]) smallest = l;
      if (r < n && this.heap[r] < this.heap[smallest]) smallest = r;
      if (smallest === i) break;
      [this.heap[smallest], this.heap[i]] = [this.heap[i], this.heap[smallest]];
      i = smallest;
    }
  }
}
```

## Graph
```js
class Graph {
  constructor() { this.adj = new Map(); }
  addVertex(v)   { if (!this.adj.has(v)) this.adj.set(v, []); }
  addEdge(u, v)  { this.adj.get(u)?.push(v); this.adj.get(v)?.push(u); }
  bfs(start) {
    const visited = new Set([start]), queue = [start], order = [];
    while (queue.length) {
      const node = queue.shift(); order.push(node);
      for (const n of this.adj.get(node)||[])
        if (!visited.has(n)) { visited.add(n); queue.push(n); }
    }
    return order;
  }
  dfs(start, visited = new Set()) {
    visited.add(start);
    for (const n of this.adj.get(start)||[])
      if (!visited.has(n)) this.dfs(n, visited);
    return visited;
  }
}
```
