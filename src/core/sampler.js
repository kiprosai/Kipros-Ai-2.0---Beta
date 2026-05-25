/**
 * Kipros AI 2.0-Free — Sampler & Token Generation
 * =================================================
 * Implements decoding strategies:
 *  - Greedy decoding
 *  - Temperature scaling
 *  - Top-K sampling
 *  - Top-P (nucleus) sampling
 *  - Repetition penalty
 *  - Streaming token generation (async generator)
 *  - Beam search (simplified)
 *
 * Author: topr4kdev
 */

import { softmax, zeros } from './matrix.js';
import { SPECIAL_TOKENS } from './tokenizer.js';

// ─── Sampling utilities ────────────────────────────────────────────────────

/**
 * Apply temperature scaling to raw logits.
 * Lower temp = more deterministic; higher = more random.
 */
function applyTemperature(logits, temperature = 1.0) {
  if (temperature === 1.0) return logits;
  const out = new Float32Array(logits.length);
  const inv = 1 / Math.max(temperature, 1e-7);
  for (let i = 0; i < logits.length; i++) out[i] = logits[i] * inv;
  return out;
}

/**
 * Apply repetition penalty — reduces logit of already-seen tokens.
 * penalty > 1.0 discourages repetition.
 */
function applyRepetitionPenalty(logits, generatedIds, penalty = 1.1) {
  if (penalty === 1.0 || !generatedIds.length) return logits;
  const out = new Float32Array(logits);
  const seen = new Set(generatedIds);
  for (const id of seen) {
    if (id < out.length) {
      out[id] = out[id] > 0 ? out[id] / penalty : out[id] * penalty;
    }
  }
  return out;
}

/**
 * Top-K filtering: zero out all logits outside top K.
 */
function topKFilter(logits, k = 40) {
  if (k <= 0 || k >= logits.length) return logits;

  // Get sorted indices descending
  const indexed = Array.from(logits).map((v, i) => ({ v, i }));
  indexed.sort((a, b) => b.v - a.v);

  const out = new Float32Array(logits.length).fill(-Infinity);
  for (let i = 0; i < k; i++) out[indexed[i].i] = logits[indexed[i].i];
  return out;
}

/**
 * Top-P (nucleus) filtering: keep top tokens whose cumulative prob ≥ p.
 */
function topPFilter(logits, p = 0.92) {
  if (p >= 1.0) return logits;

  // Compute softmax probabilities
  let max = -Infinity;
  for (const v of logits) if (v > max) max = v;
  const exps = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    exps[i] = Math.exp(logits[i] - max);
    sum += exps[i];
  }
  const probs = exps.map(e => e / sum);

  // Sort by probability descending
  const indexed = Array.from(probs).map((v, i) => ({ v, i }));
  indexed.sort((a, b) => b.v - a.v);

  // Accumulate until we exceed p
  let cumProb = 0;
  const keep = new Set();
  for (const { v, i } of indexed) {
    cumProb += v;
    keep.add(i);
    if (cumProb >= p) break;
  }

  const out = new Float32Array(logits.length).fill(-Infinity);
  for (const i of keep) out[i] = logits[i];
  return out;
}

/**
 * Sample from a probability distribution.
 */
function sample(probs) {
  let r = Math.random();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) return i;
  }
  return probs.length - 1;
}

/**
 * Convert filtered logits → probabilities and sample one token.
 */
function sampleToken(logits, temperature, topK, topP, penalty, generated) {
  let l = new Float32Array(logits);

  // Apply repetition penalty
  l = applyRepetitionPenalty(l, generated, penalty);

  // Temperature
  l = applyTemperature(l, temperature);

  // Top-K
  l = topKFilter(l, topK);

  // Top-P
  l = topPFilter(l, topP);

  // Softmax → probabilities
  let max = -Infinity;
  for (const v of l) if (v > max && v > -Infinity) max = v;
  let sum = 0;
  const probs = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) {
    if (l[i] > -Infinity) {
      probs[i] = Math.exp(l[i] - max);
      sum += probs[i];
    }
  }
  if (sum > 0) for (let i = 0; i < probs.length; i++) probs[i] /= sum;
  else probs[0] = 1; // fallback

  return sample(probs);
}

// ─── Generation Config ─────────────────────────────────────────────────────
export const DEFAULT_GEN_CONFIG = {
  maxNewTokens:    512,
  temperature:     0.8,
  topK:            50,
  topP:            0.92,
  repetitionPenalty: 1.1,
  eosTokenId:      null, // set from tokenizer
  padTokenId:      0,
  doSample:        true,
  streamDelay:     0,    // ms between tokens for streaming effect
};

// ─── Main Sampler ──────────────────────────────────────────────────────────
export class Sampler {
  constructor(model, tokenizer, config = {}) {
    this.model     = model;
    this.tokenizer = tokenizer;
    this.config    = { ...DEFAULT_GEN_CONFIG, ...config };

    // Resolve special token IDs
    this.eosId = tokenizer.vocab.get(SPECIAL_TOKENS.EOS) ?? 2;
    this.bosId = tokenizer.vocab.get(SPECIAL_TOKENS.BOS) ?? 1;
    this.endId = tokenizer.vocab.get(SPECIAL_TOKENS.END) ?? null;
    this.padId = tokenizer.vocab.get(SPECIAL_TOKENS.PAD) ?? 0;
  }

  /**
   * Greedy decode — always pick argmax token.
   */
  greedyNext(logits) {
    let maxIdx = 0;
    for (let i = 1; i < logits.length; i++) {
      if (logits[i] > logits[maxIdx]) maxIdx = i;
    }
    return maxIdx;
  }

  /**
   * Check if we should stop generation.
   */
  shouldStop(tokenId, generated, maxNew) {
    if (generated.length >= maxNew) return true;
    if (tokenId === this.eosId) return true;
    if (this.endId !== null && tokenId === this.endId) return true;
    return false;
  }

  /**
   * Streaming async generator — yields one token at a time.
   * Usage:
   *   for await (const token of sampler.stream(prompt)) { ... }
   */
  async *stream(promptIds, overrides = {}) {
    const cfg = { ...this.config, ...overrides };
    const ctx  = [...promptIds];
    const gen  = [];

    // Reset KV cache
    this.model.resetCache();

    // Run full prompt through model once (prefill)
    // Then decode one token at a time using cached KV

    let inputIds = ctx;

    for (let step = 0; step < cfg.maxNewTokens; step++) {
      // Get logits for next token
      const logits = this.model.nextTokenLogits(inputIds);

      // Sample or greedy
      let nextId;
      if (cfg.doSample && cfg.temperature > 0) {
        nextId = sampleToken(
          logits,
          cfg.temperature,
          cfg.topK,
          cfg.topP,
          cfg.repetitionPenalty,
          gen
        );
      } else {
        nextId = this.greedyNext(logits);
      }

      // Stop conditions
      if (this.shouldStop(nextId, gen, cfg.maxNewTokens)) break;

      gen.push(nextId);

      // Yield decoded token string
      const tokenStr = this.tokenizer.decode([nextId], true);
      yield { token: tokenStr, id: nextId, step };

      // Next step: only feed the new token (with KV cache this is seq=1)
      inputIds = [nextId];

      // Optional streaming delay for smoother UI
      if (cfg.streamDelay > 0) {
        await new Promise(r => setTimeout(r, cfg.streamDelay));
      }
    }
  }

  /**
   * Full generation — returns complete string.
   */
  async generate(promptIds, overrides = {}) {
    const parts = [];
    for await (const { token } of this.stream(promptIds, overrides)) {
      parts.push(token);
    }
    return parts.join('');
  }

  /**
   * Beam search (simplified, 2-5 beams).
   * Better quality at cost of speed.
   */
  async beamSearch(promptIds, numBeams = 3, maxNew = 256) {
    const beams = [{ ids: [...promptIds], score: 0.0, done: false }];
    const completed = [];

    for (let step = 0; step < maxNew; step++) {
      if (beams.every(b => b.done)) break;

      const candidates = [];

      for (const beam of beams) {
        if (beam.done) {
          candidates.push(beam);
          continue;
        }

        const logits = this.model.nextTokenLogits(beam.ids);

        // Apply log-softmax for beam scoring
        let max = -Infinity;
        for (const v of logits) if (v > max) max = v;
        let sum = 0;
        const logProbs = new Float32Array(logits.length);
        for (let i = 0; i < logits.length; i++) {
          logProbs[i] = Math.exp(logits[i] - max);
          sum += logProbs[i];
        }
        for (let i = 0; i < logProbs.length; i++) {
          logProbs[i] = Math.log(logProbs[i] / sum + 1e-10);
        }

        // Get top-K candidates from this beam
        const topK = topKFilter(logProbs, numBeams * 2);
        const indexed = Array.from(topK).map((v, i) => ({ v, i })).filter(x => isFinite(x.v));
        indexed.sort((a, b) => b.v - a.v);

        for (let i = 0; i < Math.min(numBeams, indexed.length); i++) {
          const { v, i: tokId } = indexed[i];
          const isDone = tokId === this.eosId || beam.ids.length - promptIds.length >= maxNew;
          candidates.push({
            ids:   [...beam.ids, tokId],
            score: beam.score + v,
            done:  isDone,
          });
        }
      }

      // Keep top numBeams beams
      candidates.sort((a, b) => b.score - a.score);
      beams.length = 0;
      for (const c of candidates.slice(0, numBeams)) {
        if (c.done) completed.push(c);
        else beams.push(c);
      }
    }

    // Return best completed sequence
    const all = [...completed, ...beams];
    all.sort((a, b) => b.score - a.score);
    const best = all[0];
    return this.tokenizer.decode(best.ids.slice(promptIds.length), true);
  }
}
