# Algorithms & Problem Solving

## Sorting Algorithms
```js
// Merge Sort O(n log n)
function mergeSort(arr) {
    if (arr.length <= 1) return arr;
    const mid = Math.floor(arr.length / 2);
    const left  = mergeSort(arr.slice(0, mid));
    const right = mergeSort(arr.slice(mid));
    return merge(left, right);
}
function merge(l, r) {
    const result = [];
    let i = 0, j = 0;
    while (i < l.length && j < r.length)
        result.push(l[i] <= r[j] ? l[i++] : r[j++]);
    return [...result, ...l.slice(i), ...r.slice(j)];
}

// Quick Sort O(n log n) avg
function quickSort(arr) {
    if (arr.length <= 1) return arr;
    const pivot = arr[Math.floor(arr.length / 2)];
    const left  = arr.filter(x => x < pivot);
    const mid   = arr.filter(x => x === pivot);
    const right = arr.filter(x => x > pivot);
    return [...quickSort(left), ...mid, ...quickSort(right)];
}
```

## Search
```js
// Binary Search O(log n) — sorted array only
function binarySearch(arr, target) {
    let lo = 0, hi = arr.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid] === target) return mid;
        arr[mid] < target ? lo = mid + 1 : hi = mid - 1;
    }
    return -1;
}

// DFS — Depth First Search
function dfs(graph, start, visited = new Set()) {
    visited.add(start);
    for (const neighbor of graph[start]) {
        if (!visited.has(neighbor)) dfs(graph, neighbor, visited);
    }
    return visited;
}

// BFS — Breadth First Search (shortest path)
function bfs(graph, start) {
    const visited = new Set([start]);
    const queue   = [start];
    while (queue.length) {
        const node = queue.shift();
        for (const neighbor of graph[node]) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push(neighbor);
            }
        }
    }
}
```

## Dynamic Programming
```js
// Fibonacci (memoization)
function fib(n, memo = {}) {
    if (n <= 1) return n;
    return memo[n] ??= fib(n-1, memo) + fib(n-2, memo);
}

// Longest Common Subsequence
function lcs(a, b) {
    const dp = Array.from({length: a.length+1}, () => new Array(b.length+1).fill(0));
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1]+1 : Math.max(dp[i-1][j], dp[i][j-1]);
    return dp[a.length][b.length];
}

// 0/1 Knapsack
function knapsack(weights, values, capacity) {
    const n  = weights.length;
    const dp = Array.from({length: n+1}, () => new Array(capacity+1).fill(0));
    for (let i = 1; i <= n; i++)
        for (let w = 1; w <= capacity; w++)
            dp[i][w] = weights[i-1] <= w
                ? Math.max(dp[i-1][w], dp[i-1][w-weights[i-1]] + values[i-1])
                : dp[i-1][w];
    return dp[n][capacity];
}
```

## String Algorithms
```js
// Two pointers — palindrome check
function isPalindrome(s) {
    s = s.toLowerCase().replace(/[^a-z0-9]/g, '');
    let l = 0, r = s.length - 1;
    while (l < r) { if (s[l++] !== s[r--]) return false; }
    return true;
}

// Sliding window — max sum subarray of size k
function maxSumWindow(arr, k) {
    let sum = arr.slice(0, k).reduce((a,b) => a+b, 0);
    let max = sum;
    for (let i = k; i < arr.length; i++) {
        sum += arr[i] - arr[i-k];
        max = Math.max(max, sum);
    }
    return max;
}

// Anagram check
const isAnagram = (a, b) =>
    a.length === b.length &&
    [...a].sort().join('') === [...b].sort().join('');
```

## Math Algorithms
```js
// GCD (Euclidean)
const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
const lcm = (a, b) => (a * b) / gcd(a, b);

// Is Prime O(√n)
function isPrime(n) {
    if (n < 2) return false;
    for (let i = 2; i <= Math.sqrt(n); i++)
        if (n % i === 0) return false;
    return true;
}

// Sieve of Eratosthenes — all primes up to n
function sieve(n) {
    const is_prime = new Array(n+1).fill(true);
    is_prime[0] = is_prime[1] = false;
    for (let i = 2; i*i <= n; i++)
        if (is_prime[i])
            for (let j = i*i; j <= n; j += i)
                is_prime[j] = false;
    return is_prime.map((p,i) => p ? i : -1).filter(x => x > 0);
}

// Fast power O(log n)
function power(base, exp, mod) {
    let result = 1n;
    base = BigInt(base); exp = BigInt(exp); mod = BigInt(mod);
    while (exp > 0n) {
        if (exp % 2n === 1n) result = result * base % mod;
        base = base * base % mod;
        exp >>= 1n;
    }
    return result;
}
```
