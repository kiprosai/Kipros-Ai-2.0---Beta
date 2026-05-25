# Artificial Intelligence & Machine Learning

## Core Concepts

### What is AI?
Artificial Intelligence is the simulation of human intelligence in machines — reasoning, learning, problem-solving, perception, language understanding.

### Types of AI
- **Narrow AI (ANI)**: Specialized for one task (ChatGPT, image recognition, chess engines)
- **General AI (AGI)**: Human-level across all domains (not yet achieved)
- **Super AI (ASI)**: Surpasses human intelligence (theoretical)

### Machine Learning Types
- **Supervised**: Learn from labeled data (input → output pairs)
- **Unsupervised**: Find patterns in unlabeled data (clustering, compression)
- **Reinforcement**: Learn by reward/penalty signals (games, robotics)
- **Self-supervised**: Create labels from data itself (GPT, BERT)

## Neural Networks

### Architecture
```
Input Layer → Hidden Layers → Output Layer
     ↓              ↓              ↓
  Features      Patterns      Prediction
```

### Activation Functions
- **ReLU**: f(x) = max(0, x) — most common in hidden layers
- **Sigmoid**: f(x) = 1/(1+e^-x) — binary classification
- **Softmax**: normalizes to probability distribution — multiclass
- **GELU**: smooth ReLU variant — used in transformers (GPT, BERT)
- **Tanh**: range [-1, 1] — RNNs

### Loss Functions
- **MSE** (Mean Squared Error): regression problems
- **Cross-Entropy**: classification problems
- **Binary Cross-Entropy**: binary classification

### Optimizers
- **SGD**: basic gradient descent
- **Adam**: adaptive learning rates, most popular
- **AdamW**: Adam + weight decay (modern standard)

## Transformer Architecture

### How Transformers Work
1. **Tokenization**: Split text into tokens (subwords)
2. **Embedding**: Convert tokens to dense vectors
3. **Positional Encoding**: Add position information
4. **Self-Attention**: Each token attends to all others
5. **Feed-Forward**: Process attended representations
6. **Repeat N layers**
7. **Output head**: Project to vocabulary/classes

### Self-Attention Formula
```
Attention(Q, K, V) = softmax(QK^T / √d_k) × V

Q = Query (what am I looking for?)
K = Key   (what do I contain?)
V = Value (what do I pass forward?)
```

### Multi-Head Attention
Run multiple attention operations in parallel, each learning different relationships:
```
MultiHead = Concat(head_1, ..., head_h) × W_o
```

### Key Models
| Model | Year | Params | Key Innovation |
|-------|------|--------|----------------|
| GPT-2 | 2019 | 1.5B | Zero-shot generation |
| BERT  | 2018 | 340M | Bidirectional masking |
| GPT-3 | 2020 | 175B | Few-shot learning |
| GPT-4 | 2023 | ~1T | Multimodal |
| LLaMA | 2023 | 7-65B | Open weights |
| Claude| 2023+ | - | Constitutional AI |

## Prompting Techniques

### Zero-shot
```
Prompt: "Translate to French: Hello World"
```

### Few-shot
```
Prompt: 
"English: cat → French: chat
English: dog → French: chien
English: bird → French: ?"
```

### Chain-of-Thought
```
"Let's think step by step:
1. First I need to...
2. Then I calculate...
3. Therefore the answer is..."
```

### System Prompts
```
System: "You are an expert Python developer. Always include type hints. Be concise."
User: "Write a function to parse JSON"
```

## RAG (Retrieval Augmented Generation)
1. User asks question
2. Search vector database for relevant documents
3. Inject retrieved context into prompt
4. Model generates answer grounded in retrieved facts
5. Reduces hallucinations, allows up-to-date knowledge

## Embeddings
- Dense vector representations of text/images
- Similar meanings → similar vectors (high cosine similarity)
- Used for: search, clustering, classification, RAG
```python
# Cosine similarity
def cosine_sim(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
```

## Common AI Tasks
- **Text generation**: GPT, LLaMA, Claude
- **Image generation**: Stable Diffusion, DALL-E, Midjourney
- **Image classification**: ResNet, EfficientNet, ViT
- **Object detection**: YOLO, Detectron2
- **Speech recognition**: Whisper
- **Code generation**: Codex, CodeLLaMA, DeepSeek Coder
- **Translation**: MarianMT, NLLB

## Evaluation Metrics
- **Accuracy**: correct / total
- **Precision**: TP / (TP + FP)
- **Recall**: TP / (TP + FN)
- **F1 Score**: 2 * (precision * recall) / (precision + recall)
- **BLEU**: translation quality
- **Perplexity**: language model quality (lower = better)
- **ROUGE**: summarization quality
