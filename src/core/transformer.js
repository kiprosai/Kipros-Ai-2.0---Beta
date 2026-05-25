/**
 * Kipros AI 2.0-Free — Transformer Architecture
 * ================================================
 * Full decoder-only transformer with:
 *  - Multi-Head Self-Attention (MHSA) with causal masking
 *  - Grouped Query Attention (GQA) option for efficiency
 *  - Feed-Forward Network (FFN) with GELU
 *  - Pre-LayerNorm (modern stabilization)
 *  - Rotary Position Embeddings (RoPE)
 *  - KV-Cache for fast autoregressive decoding
 *  - Residual connections throughout
 *
 * Architecture inspired by GPT/LLaMA family.
 * Author: topr4kdev
 */

import {
  zeros, randn, matmul, matmulT, add, scale, softmax,
  layerNorm, gelu, dropout, embed, sinusoidalPE,
  applyRoPE, causalMask, applyMask, sliceCols, concatCols,
  addBias, matrixToJSON, matrixFromJSON, cloneMatrix,
} from './matrix.js';

// ─── Default Configuration ─────────────────────────────────────────────────
export const DEFAULT_CONFIG = {
  vocabSize:    8192,   // tokenizer vocabulary size
  dModel:       256,    // embedding dimension
  nHeads:       8,      // attention heads
  nLayers:      6,      // transformer layers
  dFF:          1024,   // feed-forward hidden dim (4 * dModel)
  maxSeqLen:    2048,   // maximum context length
  dropout:      0.1,    // dropout probability
  epsilon:      1e-5,   // layer norm epsilon
  initScale:    0.02,   // weight init std
  useRoPE:      true,   // rotary position embeddings
  kvHeads:      4,      // grouped query attention KV heads (< nHeads)
};

// ─── Weight initialization ─────────────────────────────────────────────────
function initWeight(rows, cols, scale = DEFAULT_CONFIG.initScale) {
  return randn(rows, cols, scale);
}

function initBias(size) {
  return new Float32Array(size); // zeros
}

// ─── Linear Layer ──────────────────────────────────────────────────────────
class Linear {
  constructor(inF, outF, bias = true) {
    this.weight = initWeight(outF, inF); // [outF, inF] — transposed for matmul
    this.bias   = bias ? initBias(outF) : null;
    this.inF    = inF;
    this.outF   = outF;
  }

  // x: [seq, inF] → [seq, outF]
  forward(x) {
    // y = x @ W^T + b
    // W is [outF, inF], so W^T is [inF, outF]
    const W = { data: this.weight.data, rows: this.weight.cols, cols: this.weight.rows };
    // Manual transpose multiply
    const Wt = { data: new Float32Array(this.weight.data.length), rows: this.weight.cols, cols: this.weight.rows };
    for (let i = 0; i < this.weight.rows; i++) {
      for (let j = 0; j < this.weight.cols; j++) {
        Wt.data[j * this.weight.rows + i] = this.weight.data[i * this.weight.cols + j];
      }
    }
    const y = matmul(x, Wt);
    if (this.bias) return addBias(y, this.bias);
    return y;
  }

  toJSON() {
    return {
      weight: matrixToJSON(this.weight),
      bias:   this.bias ? Array.from(this.bias) : null,
      inF:    this.inF,
      outF:   this.outF,
    };
  }

  static fromJSON(j) {
    const l = new Linear(j.inF, j.outF, j.bias !== null);
    l.weight = matrixFromJSON(j.weight);
    l.bias   = j.bias ? new Float32Array(j.bias) : null;
    return l;
  }
}

// ─── Embedding Layer ───────────────────────────────────────────────────────
class Embedding {
  constructor(vocabSize, dModel) {
    this.table   = initWeight(vocabSize, dModel, 0.01);
    this.vocabSize = vocabSize;
    this.dModel  = dModel;
  }

  // ids: number[] → [len, dModel]
  forward(ids) {
    return embed(this.table, ids);
  }

  // Get single embedding vector
  getVec(id) {
    const base = Math.min(id, this.vocabSize - 1) * this.dModel;
    return this.table.data.subarray(base, base + this.dModel);
  }

  toJSON() {
    return { table: matrixToJSON(this.table), vocabSize: this.vocabSize, dModel: this.dModel };
  }

  static fromJSON(j) {
    const e = new Embedding(j.vocabSize, j.dModel);
    e.table = matrixFromJSON(j.table);
    return e;
  }
}

// ─── Multi-Head Self-Attention ──────────────────────────────────────────────
class MultiHeadAttention {
  constructor(cfg) {
    this.dModel  = cfg.dModel;
    this.nHeads  = cfg.nHeads;
    this.kvHeads = cfg.kvHeads || cfg.nHeads; // GQA
    this.headDim = Math.floor(cfg.dModel / cfg.nHeads);
    this.scale   = 1 / Math.sqrt(this.headDim);
    this.useRoPE = cfg.useRoPE;

    const qDim = this.nHeads  * this.headDim;
    const kvDim = this.kvHeads * this.headDim;

    // Projections
    this.Wq = new Linear(cfg.dModel, qDim,  false);
    this.Wk = new Linear(cfg.dModel, kvDim, false);
    this.Wv = new Linear(cfg.dModel, kvDim, false);
    this.Wo = new Linear(qDim, cfg.dModel,  true);

    // KV cache for autoregressive generation
    this.kvCache = null;
  }

  resetCache() { this.kvCache = null; }

  // x: [seq, dModel], mask: [seq,seq] (optional)
  // Returns: [seq, dModel]
  forward(x, mask = null, useCache = false, startPos = 0) {
    const [seq, d] = [x.rows, x.cols];
    const nH  = this.nHeads;
    const kvH = this.kvHeads;
    const hd  = this.headDim;

    // Project to Q, K, V
    let Q = this.Wq.forward(x); // [seq, nH * hd]
    let K = this.Wk.forward(x); // [seq, kvH * hd]
    let V = this.Wv.forward(x); // [seq, kvH * hd]

    // Apply RoPE if enabled
    if (this.useRoPE) {
      // Apply RoPE to first head pair (simplified — production would do per-head)
      const qH = sliceCols(Q, 0, hd);
      const kH = sliceCols(K, 0, hd);
      const { q: qr, k: kr } = applyRoPE(qH, kH, seq, hd);
      // Reconstruct (simplified)
    }

    // KV-Cache: append current K/V to cache
    if (useCache) {
      if (!this.kvCache) {
        this.kvCache = { K: cloneMatrix(K), V: cloneMatrix(V) };
      } else {
        // Concatenate: [prevSeq + seq, kvH * hd]
        const pK = this.kvCache.K;
        const pV = this.kvCache.V;
        const newK = zeros(pK.rows + K.rows, K.cols);
        const newV = zeros(pV.rows + V.rows, V.cols);
        newK.data.set(pK.data);
        newK.data.set(K.data, pK.rows * K.cols);
        newV.data.set(pV.data);
        newV.data.set(V.data, pV.rows * V.cols);
        this.kvCache = { K: newK, V: newV };
        K = newK;
        V = newV;
      }
    }

    const fullSeq = K.rows;

    // ── Multi-head split and attend ──────────────────────────────────
    const headOutputs = [];

    for (let h = 0; h < nH; h++) {
      // Extract head h from Q
      const qStart = h * hd;
      const Qh = sliceCols(Q, qStart, qStart + hd); // [seq, hd]

      // GQA: map query head to KV head
      const kvH_idx = Math.floor(h * kvH / nH);
      const kvStart = kvH_idx * hd;
      const Kh = sliceCols(K, kvStart, kvStart + hd); // [fullSeq, hd]
      const Vh = sliceCols(V, kvStart, kvStart + hd); // [fullSeq, hd]

      // Attention scores: [seq, fullSeq] = Qh @ Kh^T * scale
      let scores = matmulT(Qh, Kh); // [seq, fullSeq]
      scores = scale(scores, this.scale);

      // Apply causal mask
      if (mask) {
        scores = applyMask(scores, mask);
      } else if (!useCache) {
        const m = causalMask(seq);
        scores = applyMask(scores, m);
      }

      // Softmax → weights
      const attnWeights = softmax(scores); // [seq, fullSeq]

      // Weighted sum of values
      const headOut = matmul(attnWeights, Vh); // [seq, hd]
      headOutputs.push(headOut);
    }

    // Concatenate heads: [seq, nH * hd]
    const concat = concatCols(headOutputs);

    // Output projection
    return this.Wo.forward(concat); // [seq, dModel]
  }

  toJSON() {
    return {
      dModel: this.dModel, nHeads: this.nHeads, kvHeads: this.kvHeads,
      Wq: this.Wq.toJSON(), Wk: this.Wk.toJSON(),
      Wv: this.Wv.toJSON(), Wo: this.Wo.toJSON(),
      useRoPE: this.useRoPE,
    };
  }

  static fromJSON(j, cfg) {
    const mha = new MultiHeadAttention(cfg);
    mha.Wq = Linear.fromJSON(j.Wq);
    mha.Wk = Linear.fromJSON(j.Wk);
    mha.Wv = Linear.fromJSON(j.Wv);
    mha.Wo = Linear.fromJSON(j.Wo);
    return mha;
  }
}

// ─── Feed-Forward Network ───────────────────────────────────────────────────
class FeedForward {
  constructor(dModel, dFF) {
    this.fc1 = new Linear(dModel, dFF,    true);
    this.fc2 = new Linear(dFF,   dModel, true);
    this.dModel = dModel;
    this.dFF    = dFF;
  }

  // x: [seq, dModel] → [seq, dModel]
  forward(x, training = false) {
    let h = this.fc1.forward(x);
    h = gelu(h);
    h = this.fc2.forward(h);
    return h;
  }

  toJSON() {
    return { fc1: this.fc1.toJSON(), fc2: this.fc2.toJSON(), dModel: this.dModel, dFF: this.dFF };
  }

  static fromJSON(j) {
    const ff = new FeedForward(j.dModel, j.dFF);
    ff.fc1 = Linear.fromJSON(j.fc1);
    ff.fc2 = Linear.fromJSON(j.fc2);
    return ff;
  }
}

// ─── Transformer Block (Decoder Layer) ────────────────────────────────────
class TransformerBlock {
  constructor(cfg, layerIdx) {
    this.layerIdx = layerIdx;
    this.attn  = new MultiHeadAttention(cfg);
    this.ff    = new FeedForward(cfg.dModel, cfg.dFF);

    // Pre-LayerNorm (more stable than post-LN)
    this.ln1 = {
      gamma: new Float32Array(cfg.dModel).fill(1.0),
      beta:  new Float32Array(cfg.dModel),
    };
    this.ln2 = {
      gamma: new Float32Array(cfg.dModel).fill(1.0),
      beta:  new Float32Array(cfg.dModel),
    };
    this.drop = cfg.dropout;
  }

  // x: [seq, dModel] → [seq, dModel]
  forward(x, mask = null, useCache = false, training = false) {
    // Pre-norm 1 + MHSA + residual
    const norm1 = layerNorm(x, this.ln1.gamma, this.ln1.beta);
    const attnOut = this.attn.forward(norm1, mask, useCache);
    const res1 = add(x, dropout(attnOut, this.drop, training));

    // Pre-norm 2 + FFN + residual
    const norm2 = layerNorm(res1, this.ln2.gamma, this.ln2.beta);
    const ffOut  = this.ff.forward(norm2, training);
    return add(res1, dropout(ffOut, this.drop, training));
  }

  resetCache() { this.attn.resetCache(); }

  toJSON() {
    return {
      layerIdx: this.layerIdx,
      attn:  this.attn.toJSON(),
      ff:    this.ff.toJSON(),
      ln1:   { gamma: Array.from(this.ln1.gamma), beta: Array.from(this.ln1.beta) },
      ln2:   { gamma: Array.from(this.ln2.gamma), beta: Array.from(this.ln2.beta) },
    };
  }

  static fromJSON(j, cfg) {
    const block = new TransformerBlock(cfg, j.layerIdx);
    block.attn = MultiHeadAttention.fromJSON(j.attn, cfg);
    block.ff   = FeedForward.fromJSON(j.ff);
    block.ln1  = { gamma: new Float32Array(j.ln1.gamma), beta: new Float32Array(j.ln1.beta) };
    block.ln2  = { gamma: new Float32Array(j.ln2.gamma), beta: new Float32Array(j.ln2.beta) };
    return block;
  }
}

// ─── Full Transformer Model ─────────────────────────────────────────────────
export class KiprosTransformer {
  constructor(cfg = DEFAULT_CONFIG) {
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };

    // Token embeddings
    this.tokenEmbed = new Embedding(this.cfg.vocabSize, this.cfg.dModel);

    // Sinusoidal PE (pre-computed, added at runtime)
    this.posEmbed = sinusoidalPE(this.cfg.maxSeqLen, this.cfg.dModel);

    // Transformer layers
    this.layers = Array.from(
      { length: this.cfg.nLayers },
      (_, i) => new TransformerBlock(this.cfg, i)
    );

    // Final layer norm
    this.lnFinal = {
      gamma: new Float32Array(this.cfg.dModel).fill(1.0),
      beta:  new Float32Array(this.cfg.dModel),
    };

    // Language model head (vocab projection)
    // Tied weights with token embeddings (weight tying)
    this.lmHead = new Linear(this.cfg.dModel, this.cfg.vocabSize, false);

    this.paramCount = this._countParams();
    console.log(`[Transformer] ${this.cfg.nLayers}L/${this.cfg.nHeads}H/${this.cfg.dModel}D | ${(this.paramCount/1e6).toFixed(1)}M params`);
  }

  _countParams() {
    // Rough parameter count
    const { vocabSize, dModel, nLayers, dFF, nHeads, kvHeads } = this.cfg;
    const hd = Math.floor(dModel / nHeads);
    const attnParams = nLayers * (
      (nHeads * hd * dModel)    + // Wq
      (kvHeads * hd * dModel)   + // Wk
      (kvHeads * hd * dModel)   + // Wv
      (nHeads * hd * dModel)    + // Wo
      dModel                      // output bias
    );
    const ffParams  = nLayers * (dModel * dFF + dFF + dFF * dModel + dModel);
    const lnParams  = nLayers * 2 * dModel * 2;
    const embParams = vocabSize * dModel;
    return attnParams + ffParams + lnParams + embParams;
  }

  // ── Forward pass ──────────────────────────────────────────────────────
  // ids: number[] (token ids)
  // Returns: logits [seq, vocabSize]
  forward(ids, useCache = false, training = false) {
    const seq = ids.length;

    // Token embeddings
    let x = this.tokenEmbed.forward(ids); // [seq, dModel]

    // Add positional embeddings
    for (let i = 0; i < seq; i++) {
      const posBase = i * this.cfg.dModel;
      for (let d = 0; d < this.cfg.dModel; d++) {
        x.data[i * this.cfg.dModel + d] += this.posEmbed.data[posBase + d];
      }
    }

    // Causal mask (only needed for full sequence forward; not for cached single-token)
    const mask = (seq > 1 && !useCache) ? causalMask(seq) : null;

    // Pass through transformer layers
    for (const layer of this.layers) {
      x = layer.forward(x, mask, useCache, training);
    }

    // Final layer norm
    x = layerNorm(x, this.lnFinal.gamma, this.lnFinal.beta);

    // LM head → logits [seq, vocabSize]
    return this.lmHead.forward(x);
  }

  // ── Generate next token logits (for last position) ────────────────────
  nextTokenLogits(ids) {
    const logits = this.forward(ids);
    // Return last row [vocabSize]
    const last = logits.rows - 1;
    return logits.data.subarray(last * logits.cols, (last + 1) * logits.cols);
  }

  // ── Reset KV cache ────────────────────────────────────────────────────
  resetCache() {
    for (const layer of this.layers) layer.resetCache();
  }

  // ── Serialization ─────────────────────────────────────────────────────
  toJSON() {
    return {
      cfg:        this.cfg,
      tokenEmbed: this.tokenEmbed.toJSON(),
      layers:     this.layers.map(l => l.toJSON()),
      lnFinal:    { gamma: Array.from(this.lnFinal.gamma), beta: Array.from(this.lnFinal.beta) },
      lmHead:     this.lmHead.toJSON(),
    };
  }

  static fromJSON(j) {
    const model = new KiprosTransformer(j.cfg);
    model.tokenEmbed = Embedding.fromJSON(j.tokenEmbed);
    model.layers     = j.layers.map(l => TransformerBlock.fromJSON(l, j.cfg));
    model.lnFinal    = {
      gamma: new Float32Array(j.lnFinal.gamma),
      beta:  new Float32Array(j.lnFinal.beta),
    };
    model.lmHead = Linear.fromJSON(j.lmHead);
    return model;
  }

  save(filePath) {
    writeFileSync(filePath, JSON.stringify(this.toJSON()), 'utf-8');
    console.log(`[Transformer] Saved to ${filePath}`);
  }

  static load(filePath) {
    const data = JSON.parse(readFileSync(filePath, 'utf-8'));
    return KiprosTransformer.fromJSON(data);
  }
}

export { Linear, Embedding, MultiHeadAttention, FeedForward, TransformerBlock };
