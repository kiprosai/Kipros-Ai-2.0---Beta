# Kipros AI 2.0-Free — Architecture Deep Dive

> Author: topr4kdev

---

## 1. How Transformers Work

The transformer is the core neural network that generates responses. It learns to predict the next token given all previous tokens.

### Attention Mechanism

The key innovation is **self-attention**: each token can "look at" all other tokens in the context window and decide which ones are most relevant.

```
Given tokens: ["The", "cat", "sat", "on"]
Predicting:    "the"

Attention scores (simplified):
  "on" → "the": 0.7  (high — "on the" is common)
  "sat" → "the": 0.2
  "The" → "the": 0.05
  "cat" → "the": 0.05
```

Mathematically:
```
Attention(Q, K, V) = softmax(QK^T / √d_k) × V

Where:
  Q = Query matrix  (what am I looking for?)
  K = Key matrix    (what do I contain?)
  V = Value matrix  (what information do I pass forward?)
  d_k = head dimension (scaling factor)
```

### Multi-Head Attention

Instead of one attention computation, we run 8 in parallel (8 heads). Each head learns to attend to different types of relationships:
- Head 1 might focus on syntactic structure
- Head 2 might focus on semantic meaning
- Head 3 might focus on code-specific patterns
- etc.

```
MultiHead(Q, K, V) = Concat(head_1, ..., head_h) × W_o

Where head_i = Attention(Q×W_q_i, K×W_k_i, V×W_v_i)
```

### Feed-Forward Network

After attention, each position goes through a 2-layer MLP:
```
FFN(x) = GELU(x × W_1 + b_1) × W_2 + b_2

Where W_1: [dModel → dFF]  (256 → 1024)
      W_2: [dFF → dModel]   (1024 → 256)
```

GELU activation function:
```
GELU(x) = 0.5 × x × (1 + tanh(√(2/π) × (x + 0.044715x³)))
```

### Residual Connections

Each sub-layer has a residual (skip) connection and layer normalization:
```
output = LayerNorm(x + SubLayer(x))
```

This prevents gradient vanishing and allows very deep networks.

---

## 2. How Tokenization Works

Text cannot be fed directly to a neural network — it must be converted to numbers.

### BPE (Byte-Pair Encoding)

1. **Start**: Every character is its own token
   ```
   "hello world" → ['h','e','l','l','o',' ','w','o','r','l','d']
   ```

2. **Count pairs**: Find most frequent adjacent pair
   ```
   Pair 'l'+'l' appears 2× → merge into 'll'
   Result: ['h','e','ll','o',' ','w','o','r','l','d']
   ```

3. **Repeat**: Keep merging until vocabulary target reached
   ```
   After many merges:
   "hello world" → ['hello', ' world']
   IDs: [4521, 1832]
   ```

4. **Result**: Common words = single tokens, rare words = subwords

This is why:
- "JavaScript" → one token (common)
- "supercalifragilistic" → many tokens (rare)
- "xKG93j" → character by character (never seen)

### Special Tokens

```
<|bos|>        = Beginning of sequence (ID: 1)
<|eos|>        = End of sequence (ID: 2)  
<|user|>       = User turn start
<|assistant|>  = Assistant turn start
<|system|>     = System prompt start
<|end|>        = Turn end marker
<|think|>      = Internal reasoning marker
```

A full prompt looks like:
```
<|system|>
You are Kipros, an AI assistant by topr4kdev.
<|end|>
<|user|>
How do I write a for loop?
<|end|>
<|assistant|>
```

---

## 3. Positional Encoding

Transformers process all tokens simultaneously (not sequentially), so they need positional information injected.

### Sinusoidal PE (used in Kipros)

```
PE(pos, 2i)   = sin(pos / 10000^(2i/dModel))
PE(pos, 2i+1) = cos(pos / 10000^(2i/dModel))
```

This creates a unique fingerprint for each position. Token at position 0 has a different pattern than token at position 100.

### Why it works

- Different frequencies encode different "resolutions" of position
- The model can learn relative positions through attention patterns
- Generalizes to sequences longer than training data (somewhat)

---

## 4. Training Process

### Forward Pass

```
Input: "The cat" → tokenize → [2847, 1283]
                              ↓
                     Token Embeddings
                     [2847] → [0.2, -0.1, 0.5, ...]  (256-dim)
                     [1283] → [-0.3, 0.4, 0.1, ...]
                              ↓
                     + Positional Encodings
                              ↓
                     Layer 1 (Attention + FFN)
                     Layer 2 (Attention + FFN)
                     ...
                     Layer 6 (Attention + FFN)
                              ↓
                     Final LayerNorm
                              ↓
                     LM Head: [seq, 256] → [seq, 8192]
                              ↓
                     Logits (unnormalized probabilities over vocab)
```

### Loss Computation

Cross-entropy loss measures how wrong the predictions are:
```
For input: ["The", "cat", "sat"]
Targets:   ["cat", "sat", "on"]  (shifted by 1 — next-token prediction)

Loss = -log(P("cat" | "The"))
     - log(P("sat" | "The cat"))
     - log(P("on"  | "The cat sat"))
     
Average over all positions = final loss
```

**Lower loss = better predictions.**

A loss of:
- 10.0 = random guessing (ln(8192) ≈ 9.0)
- 4.0  = learning something
- 2.0  = good understanding
- 1.0  = excellent (near-perfect next-token prediction)

### Optimization

**Adam optimizer** (Adaptive Moment Estimation):

```
m_t = β₁ × m_{t-1} + (1-β₁) × g_t      (1st moment, like momentum)
v_t = β₂ × v_{t-1} + (1-β₂) × g_t²     (2nd moment, like RMS)

θ_t = θ_{t-1} - α × m̂_t / (√v̂_t + ε)

Where:
  g_t = gradient at step t
  α   = learning rate (3e-4)
  β₁  = 0.9  (momentum decay)
  β₂  = 0.999
  ε   = 1e-8 (numerical stability)
```

Adam adapts the learning rate per-parameter, making it much more stable than plain SGD.

### Gradient Estimation (Pure JS)

Since we don't have an autograd framework, Kipros uses **Evolution Strategy** gradient estimation:

```
For each weight w:
  loss_plus  = forward_pass(w + ε)
  loss_minus = forward_pass(w - ε)
  grad ≈ (loss_plus - loss_minus) / (2ε)
```

This is less efficient than backpropagation but works without special libraries. For production-scale training, integrate TensorFlow.js or ONNX Runtime.

---

## 5. Inference (Generation)

### Autoregressive Decoding

The model generates one token at a time:

```
Step 1: Input = [BOS, "What"]
        Output = logits → softmax → sample → "is"

Step 2: Input = [BOS, "What", "is"]
        Output = logits → softmax → sample → "JavaScript"

Step 3: Input = [BOS, "What", "is", "JavaScript"]
        Output = logits → sample → "?"

...continues until EOS or max tokens
```

### Sampling Strategies

**Temperature** adjusts the "sharpness" of the distribution:
```
High temp (1.5): [0.3, 0.2, 0.15, 0.1, ...]  (flat, random)
Low temp  (0.1): [0.99, 0.005, 0.004, ...]    (peaked, deterministic)
```

**Top-P Nucleus Sampling** is more principled than temperature alone:
```
Sort probabilities descending: [0.4, 0.3, 0.15, 0.08, 0.05, 0.02, ...]
Cumulative:                    [0.4, 0.7, 0.85, 0.93, 0.98, 1.00, ...]

With P=0.9: keep tokens until cumulative prob ≥ 0.9
Sample only from: [0.4, 0.3, 0.15, 0.08]  (renormalized)
```

### KV-Cache

Recomputing all K and V matrices for all previous tokens on every step is wasteful. KV-Cache stores computed K,V pairs:

```
Step 1: Process "What" → store K₁, V₁
Step 2: Process "is"   → store K₂, V₂; reuse K₁, V₁
Step 3: Process "JavaScript" → store K₃, V₃; reuse K₁, V₁, K₂, V₂
```

This makes long-context generation much faster.

---

## 6. RAG (Retrieval Augmented Generation)

RAG addresses the fundamental limitation that the model's knowledge is frozen at training time.

```
User: "How do I use the new Roblox Avatar API?"

1. Vectorize query with TF-IDF
2. Search vector store for similar documents
3. Found: "Roblox Avatar API docs" (similarity: 0.87)
4. Inject into prompt:
   [CONTEXT]
   Roblox Avatar API: The HumanoidDescription object...
   [END CONTEXT]
   
   User question: How do I use the new Roblox Avatar API?

5. Model generates answer INFORMED by retrieved context
```

### TF-IDF Vectorization

**TF (Term Frequency)**: How often does a term appear in this document?
```
TF("function", doc) = count("function" in doc) / total words in doc
```

**IDF (Inverse Document Frequency)**: How rare is this term across all documents?
```
IDF("function") = log((total docs + 1) / (docs containing "function" + 1)) + 1
```

**TF-IDF**: Rare terms that appear often in a document get high scores.
```
Score("function", doc) = TF × IDF
```

Documents are represented as sparse vectors. Similarity is cosine distance:
```
similarity(A, B) = (A · B) / (|A| × |B|)
```

This allows fast semantic search without any neural networks.

---

## 7. Reducing Hallucinations

Hallucinations (confident false statements) are a core challenge. Kipros addresses them via:

1. **RAG** — Ground answers in retrieved facts, not just model weights
2. **Temperature** — Lower temp = more conservative, less creative falsehoods  
3. **Repetition Penalty** — Discourages looping or padding responses
4. **Intent Routing** — Route factual questions to knowledge base lookup
5. **Expert Injection** — Hard-coded accurate knowledge for Roblox/JS
6. **Chain-of-Thought** — Explicit reasoning steps before answering

---

## 8. Scaling Laws

Model size directly affects capability:

| Params | Layers | Dim | Quality |
|--------|--------|-----|---------|
| 1M     | 4      | 128 | Very limited, demo only |
| 6M     | 6      | 256 | Basic Q&A, limited coding |
| 50M    | 12     | 512 | Good coding assistance |
| 125M   | 12     | 768 | GPT-2 level quality |
| 1B+    | 24+    | 2048+ | Near Claude-Haiku quality |

The default 6M param model is designed for demonstration and to run on any hardware. Scale up in `config/default.json` as your hardware allows.

---

*Architecture documentation — Kipros AI 2.0-Free by topr4kdev*
