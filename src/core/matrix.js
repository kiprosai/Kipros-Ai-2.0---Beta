/**
 * Kipros AI 2.0-Free — Matrix & Tensor Math Library
 * ==================================================
 * Pure JavaScript linear algebra for transformer operations.
 * Uses Float32Array for performance + typed arrays throughout.
 * Supports: matmul, softmax, layernorm, GELU, attention ops.
 *
 * Author: topr4kdev
 */

// ─── Utility ───────────────────────────────────────────────────────────────
export function zeros(rows, cols) {
  return { data: new Float32Array(rows * cols), rows, cols };
}

export function ones(rows, cols) {
  const m = zeros(rows, cols);
  m.data.fill(1.0);
  return m;
}

export function randn(rows, cols, scale = 0.02) {
  const m = zeros(rows, cols);
  for (let i = 0; i < m.data.length; i++) {
    // Box-Muller transform for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    m.data[i] = scale * Math.sqrt(-2 * Math.log(u1 + 1e-10)) * Math.cos(2 * Math.PI * u2);
  }
  return m;
}

export function eye(n) {
  const m = zeros(n, n);
  for (let i = 0; i < n; i++) m.data[i * n + i] = 1.0;
  return m;
}

export function cloneMatrix(m) {
  return { data: new Float32Array(m.data), rows: m.rows, cols: m.cols };
}

export function get(m, r, c) { return m.data[r * m.cols + c]; }
export function set(m, r, c, v) { m.data[r * m.cols + c] = v; }

// ─── Matrix Multiply ───────────────────────────────────────────────────────
// C = A @ B  where A:[M,K], B:[K,N] → C:[M,N]
export function matmul(A, B) {
  const M = A.rows, K = A.cols, N = B.cols;
  if (K !== B.rows) throw new Error(`matmul dim mismatch: [${M},${K}] @ [${B.rows},${N}]`);

  const C = zeros(M, N);
  const Ad = A.data, Bd = B.data, Cd = C.data;

  // Tiled matmul for cache efficiency
  const TILE = 32;
  for (let i = 0; i < M; i += TILE) {
    for (let j = 0; j < N; j += TILE) {
      for (let k = 0; k < K; k += TILE) {
        const iEnd = Math.min(i + TILE, M);
        const jEnd = Math.min(j + TILE, N);
        const kEnd = Math.min(k + TILE, K);
        for (let ii = i; ii < iEnd; ii++) {
          for (let kk = k; kk < kEnd; kk++) {
            const a = Ad[ii * K + kk];
            if (a === 0) continue;
            for (let jj = j; jj < jEnd; jj++) {
              Cd[ii * N + jj] += a * Bd[kk * N + jj];
            }
          }
        }
      }
    }
  }
  return C;
}

// A @ B^T  — useful for attention scores
export function matmulT(A, B) {
  const M = A.rows, K = A.cols, N = B.rows;
  if (K !== B.cols) throw new Error(`matmulT dim mismatch`);

  const C = zeros(M, N);
  const Ad = A.data, Bd = B.data, Cd = C.data;

  for (let i = 0; i < M; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0;
      const iBase = i * K, jBase = j * K;
      for (let k = 0; k < K; k++) sum += Ad[iBase + k] * Bd[jBase + k];
      Cd[i * N + j] = sum;
    }
  }
  return C;
}

// ─── Element-wise ops ──────────────────────────────────────────────────────
export function add(A, B) {
  if (A.rows !== B.rows || A.cols !== B.cols) throw new Error('add dim mismatch');
  const C = zeros(A.rows, A.cols);
  for (let i = 0; i < A.data.length; i++) C.data[i] = A.data[i] + B.data[i];
  return C;
}

export function sub(A, B) {
  const C = zeros(A.rows, A.cols);
  for (let i = 0; i < A.data.length; i++) C.data[i] = A.data[i] - B.data[i];
  return C;
}

export function mul(A, B) {
  const C = zeros(A.rows, A.cols);
  for (let i = 0; i < A.data.length; i++) C.data[i] = A.data[i] * B.data[i];
  return C;
}

export function scale(m, s) {
  const C = cloneMatrix(m);
  for (let i = 0; i < C.data.length; i++) C.data[i] *= s;
  return C;
}

export function addBias(m, bias) {
  // bias shape: [1, cols] or [cols]
  const C = cloneMatrix(m);
  const b = bias.data || bias;
  for (let r = 0; r < C.rows; r++) {
    for (let c = 0; c < C.cols; c++) {
      C.data[r * C.cols + c] += b[c];
    }
  }
  return C;
}

// ─── Activation Functions ──────────────────────────────────────────────────
// GELU: x * Φ(x)  — approximation used in modern transformers
export function gelu(m) {
  const C = cloneMatrix(m);
  for (let i = 0; i < C.data.length; i++) {
    const x = C.data[i];
    C.data[i] = 0.5 * x * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
  }
  return C;
}

export function relu(m) {
  const C = cloneMatrix(m);
  for (let i = 0; i < C.data.length; i++) C.data[i] = Math.max(0, C.data[i]);
  return C;
}

export function sigmoid(m) {
  const C = cloneMatrix(m);
  for (let i = 0; i < C.data.length; i++) C.data[i] = 1 / (1 + Math.exp(-C.data[i]));
  return C;
}

// ─── Normalization ─────────────────────────────────────────────────────────
// Layer Norm: (x - mean) / sqrt(var + eps) * gamma + beta
export function layerNorm(m, gamma, beta, eps = 1e-5) {
  const C = zeros(m.rows, m.cols);
  const g = gamma?.data || gamma;
  const b = beta?.data || beta;

  for (let r = 0; r < m.rows; r++) {
    const base = r * m.cols;

    // Compute mean
    let mean = 0;
    for (let c = 0; c < m.cols; c++) mean += m.data[base + c];
    mean /= m.cols;

    // Compute variance
    let variance = 0;
    for (let c = 0; c < m.cols; c++) {
      const diff = m.data[base + c] - mean;
      variance += diff * diff;
    }
    variance /= m.cols;

    const invStd = 1 / Math.sqrt(variance + eps);

    // Normalize + scale + shift
    for (let c = 0; c < m.cols; c++) {
      let v = (m.data[base + c] - mean) * invStd;
      if (g) v *= g[c];
      if (b) v += b[c];
      C.data[base + c] = v;
    }
  }
  return C;
}

// ─── Softmax ───────────────────────────────────────────────────────────────
// Row-wise softmax with numerical stability
export function softmax(m) {
  const C = cloneMatrix(m);
  for (let r = 0; r < C.rows; r++) {
    const base = r * C.cols;

    // Find max for stability
    let max = -Infinity;
    for (let c = 0; c < C.cols; c++) {
      if (C.data[base + c] > max) max = C.data[base + c];
    }

    // Exp and sum
    let sum = 0;
    for (let c = 0; c < C.cols; c++) {
      C.data[base + c] = Math.exp(C.data[base + c] - max);
      sum += C.data[base + c];
    }

    // Normalize
    for (let c = 0; c < C.cols; c++) C.data[base + c] /= sum;
  }
  return C;
}

// ─── Positional Encoding ───────────────────────────────────────────────────
// Sinusoidal positional encoding (Vaswani et al., 2017)
export function sinusoidalPE(seqLen, dModel) {
  const pe = zeros(seqLen, dModel);
  for (let pos = 0; pos < seqLen; pos++) {
    for (let i = 0; i < dModel; i += 2) {
      const angle = pos / Math.pow(10000, i / dModel);
      pe.data[pos * dModel + i] = Math.sin(angle);
      if (i + 1 < dModel) pe.data[pos * dModel + i + 1] = Math.cos(angle);
    }
  }
  return pe;
}

// ─── Rotary Position Embedding (RoPE) ─────────────────────────────────────
// Modern alternative to sinusoidal PE — used in LLaMA, Mistral
export function applyRoPE(q, k, seqLen, headDim) {
  const qOut = cloneMatrix(q);
  const kOut = cloneMatrix(k);

  for (let pos = 0; pos < seqLen; pos++) {
    for (let i = 0; i < headDim; i += 2) {
      const theta = pos / Math.pow(10000, i / headDim);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Rotate q
      const qi = get(q, pos, i);
      const qi1 = get(q, pos, i + 1);
      set(qOut, pos, i,     qi * cos - qi1 * sin);
      set(qOut, pos, i + 1, qi * sin + qi1 * cos);

      // Rotate k
      const ki = get(k, pos, i);
      const ki1 = get(k, pos, i + 1);
      set(kOut, pos, i,     ki * cos - ki1 * sin);
      set(kOut, pos, i + 1, ki * sin + ki1 * cos);
    }
  }
  return { q: qOut, k: kOut };
}

// ─── Causal Mask ───────────────────────────────────────────────────────────
// Lower-triangular mask for autoregressive decoding
export function causalMask(size) {
  const mask = zeros(size, size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= r; c++) {
      mask.data[r * size + c] = 1.0;
    }
  }
  return mask;
}

// Apply mask: set masked positions to -1e9 (effectively -inf before softmax)
export function applyMask(scores, mask) {
  const C = cloneMatrix(scores);
  for (let i = 0; i < C.data.length; i++) {
    if (mask.data[i] === 0) C.data[i] = -1e9;
  }
  return C;
}

// ─── Dropout (inference: no-op; training: zeros with prob p) ──────────────
export function dropout(m, p = 0.1, training = false) {
  if (!training || p === 0) return m;
  const C = cloneMatrix(m);
  const scale = 1 / (1 - p);
  for (let i = 0; i < C.data.length; i++) {
    if (Math.random() < p) C.data[i] = 0;
    else C.data[i] *= scale;
  }
  return C;
}

// ─── Embedding lookup ──────────────────────────────────────────────────────
// embedTable: [vocabSize, dModel], ids: number[]
export function embed(embedTable, ids) {
  const dModel = embedTable.cols;
  const result = zeros(ids.length, dModel);
  for (let i = 0; i < ids.length; i++) {
    const id = Math.min(ids[i], embedTable.rows - 1);
    result.data.set(
      embedTable.data.subarray(id * dModel, (id + 1) * dModel),
      i * dModel
    );
  }
  return result;
}

// ─── Linear projection: y = xW^T + b ──────────────────────────────────────
export function linear(x, weight, bias = null) {
  const y = matmul(x, { data: weight.data, rows: weight.rows, cols: weight.cols });
  // weight is [outFeatures, inFeatures], need transpose logic
  // Using pre-transposed weights for efficiency
  if (bias) return addBias(y, bias);
  return y;
}

// ─── Concat along columns (for multi-head concat) ─────────────────────────
export function concatCols(matrices) {
  const rows = matrices[0].rows;
  const totalCols = matrices.reduce((s, m) => s + m.cols, 0);
  const result = zeros(rows, totalCols);

  let offset = 0;
  for (const m of matrices) {
    for (let r = 0; r < rows; r++) {
      result.data.set(
        m.data.subarray(r * m.cols, (r + 1) * m.cols),
        r * totalCols + offset
      );
    }
    offset += m.cols;
  }
  return result;
}

// ─── Slice rows/cols ───────────────────────────────────────────────────────
export function sliceCols(m, start, end) {
  const cols = end - start;
  const result = zeros(m.rows, cols);
  for (let r = 0; r < m.rows; r++) {
    result.data.set(
      m.data.subarray(r * m.cols + start, r * m.cols + end),
      r * cols
    );
  }
  return result;
}

export function sliceRows(m, start, end) {
  const rows = end - start;
  const result = zeros(rows, m.cols);
  result.data.set(m.data.subarray(start * m.cols, end * m.cols));
  return result;
}

// ─── Statistics ────────────────────────────────────────────────────────────
export function mean(arr) {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

export function cosineSimiliarity(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-10);
}

export function l2Norm(arr) {
  return Math.sqrt(arr.reduce((s, v) => s + v * v, 0));
}

export function normalize(arr) {
  const norm = l2Norm(arr) + 1e-10;
  return arr.map(v => v / norm);
}

// ─── Serialization helpers ─────────────────────────────────────────────────
export function matrixToJSON(m) {
  return { rows: m.rows, cols: m.cols, data: Array.from(m.data) };
}

export function matrixFromJSON(j) {
  return { rows: j.rows, cols: j.cols, data: new Float32Array(j.data) };
}
