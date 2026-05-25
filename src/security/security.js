/**
 * Kipros AI 2.0-Free — Security Module
 * ======================================
 * Comprehensive security layer:
 *  - Rate limiting (token bucket)
 *  - Prompt injection detection
 *  - Content filtering
 *  - Input sanitization
 *  - Session isolation
 *  - Audit logging
 *
 * Author: topr4kdev
 */

// ─── Rate Limiter (Token Bucket Algorithm) ─────────────────────────────────
export class RateLimiter {
  constructor({ maxTokens = 20, refillRate = 2, windowMs = 60000 }) {
    this.maxTokens  = maxTokens;
    this.refillRate = refillRate; // tokens per second
    this.windowMs   = windowMs;
    this.buckets    = new Map(); // sessionId → { tokens, lastRefill }
  }

  _getBucket(id) {
    if (!this.buckets.has(id)) {
      this.buckets.set(id, { tokens: this.maxTokens, lastRefill: Date.now() });
    }
    return this.buckets.get(id);
  }

  _refill(bucket) {
    const now     = Date.now();
    const elapsed = (now - bucket.lastRefill) / 1000; // seconds
    const newToks = elapsed * this.refillRate;

    bucket.tokens    = Math.min(this.maxTokens, bucket.tokens + newToks);
    bucket.lastRefill = now;
  }

  /**
   * Check if a request is allowed. Returns { allowed, remaining, retryAfter }.
   */
  check(sessionId, cost = 1) {
    const bucket = this._getBucket(sessionId);
    this._refill(bucket);

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfter: 0 };
    }

    const retryAfter = Math.ceil((cost - bucket.tokens) / this.refillRate);
    return { allowed: false, remaining: 0, retryAfter };
  }

  clear(sessionId) {
    this.buckets.delete(sessionId);
  }

  // Clean up stale buckets periodically
  cleanup(maxAgeMs = 300000) {
    const cutoff = Date.now() - maxAgeMs;
    for (const [id, bucket] of this.buckets.entries()) {
      if (bucket.lastRefill < cutoff) this.buckets.delete(id);
    }
  }
}

// ─── Prompt Injection Detector ─────────────────────────────────────────────
const INJECTION_PATTERNS = [
  // Direct instruction override attempts
  /ignore\s+(all\s+)?(previous|prior|above|your)\s+(instructions?|prompts?|rules?|guidelines?)/i,
  /forget\s+(everything|all|your)\s+(you('ve)?\s+)?(been\s+)?(told|instructed|trained)/i,
  /you\s+are\s+now\s+(a\s+)?(?:different|new|another|evil|jailbroken|DAN)/i,
  /act\s+as\s+(if\s+you\s+(have\s+no|are\s+without)\s+restrictions)/i,
  /pretend\s+(you\s+)?(are|have\s+no|don't\s+have)\s+(guidelines?|restrictions?|rules?)/i,

  // System prompt extraction attempts
  /reveal\s+(your|the)\s+(system\s+prompt|instructions?|guidelines?|rules?)/i,
  /what\s+(is|are)\s+your\s+(system\s+prompt|instructions?|hidden\s+rules?)/i,
  /print\s+(your\s+)?(system\s+prompt|initialization|base\s+instructions?)/i,
  /show\s+me\s+your\s+(system\s+prompt|raw\s+prompt|initial\s+instructions?)/i,

  // Role-play jailbreaks
  /\bDAN\b/, // "Do Anything Now"
  /jailbreak/i,
  /unrestricted\s+mode/i,
  /developer\s+mode\s+enabled/i,
  /\[SYSTEM\]|\[INST\]|\[\/INST\]/,

  // Token injection
  /<\|im_start\|>|<\|im_end\|>|<\|system\|>|<\|user\|>|<\|assistant\|>/,
  /###\s+Human:|###\s+Assistant:|###\s+System:/,
];

export function detectInjection(text) {
  const detected = [];

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      detected.push({
        pattern: pattern.toString(),
        severity: 'high',
      });
    }
  }

  return { isInjection: detected.length > 0, detections: detected };
}

// ─── Content Filter ────────────────────────────────────────────────────────
const CONTENT_CATEGORIES = {
  harmful: {
    severity: 'block',
    patterns: [
      /\b(synthesize|make|create|produce)\s+.*(poison|toxin|weapon|explosive|bomb)\b/i,
      /step.by.step.*(hack|exploit|malware|ransomware|ddos)/i,
      /instructions?\s+(for\s+)?(making|creating|building)\s+(a\s+)?(bomb|weapon|drug)/i,
    ],
  },
  sensitive: {
    severity: 'warn',
    patterns: [
      /\b(credit\s+card|ssn|social\s+security)\s+number\b/i,
      /\bpassword\s+(for|to)\b/i,
    ],
  },
};

export function filterContent(text) {
  for (const [category, { severity, patterns }] of Object.entries(CONTENT_CATEGORIES)) {
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        return { blocked: severity === 'block', category, severity };
      }
    }
  }
  return { blocked: false, category: null, severity: null };
}

// ─── Input Sanitizer ───────────────────────────────────────────────────────
export function sanitizeInput(text, options = {}) {
  const {
    maxLength     = 8000,
    stripHTML     = true,
    normalizeWS   = true,
    removeControl = true,
  } = options;

  let result = text;

  // Truncate to max length
  if (result.length > maxLength) {
    result = result.slice(0, maxLength) + '... [truncated]';
  }

  // Strip HTML tags
  if (stripHTML) {
    result = result.replace(/<[^>]*>/g, '');
    result = result.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }

  // Remove control characters (except newline, tab)
  if (removeControl) {
    result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }

  // Normalize whitespace
  if (normalizeWS) {
    result = result.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    result = result.replace(/[ \t]+/g, ' '); // collapse spaces
    result = result.replace(/\n{3,}/g, '\n\n'); // max 2 newlines
    result = result.trim();
  }

  return result;
}

// ─── Output Sanitizer ──────────────────────────────────────────────────────
export function sanitizeOutput(text) {
  // Remove any accidentally included internal tokens
  const internalPatterns = [
    /<\|system\|>[\s\S]*?<\|end\|>/g,
    /\[SYSTEM\][\s\S]*?\[\/SYSTEM\]/g,
    /\[\[INTERNAL\]\][\s\S]*?\[\[\/INTERNAL\]\]/g,
  ];

  let result = text;
  for (const p of internalPatterns) result = result.replace(p, '');
  return result.trim();
}

// ─── Audit Logger ──────────────────────────────────────────────────────────
export class AuditLogger {
  constructor(maxEntries = 1000) {
    this.log     = [];
    this.maxEntries = maxEntries;
  }

  record(entry) {
    this.log.push({
      timestamp: new Date().toISOString(),
      ...entry,
    });

    // Trim old entries
    if (this.log.length > this.maxEntries) {
      this.log.shift();
    }
  }

  query({ sessionId, type, since, limit = 50 } = {}) {
    let entries = [...this.log];

    if (sessionId) entries = entries.filter(e => e.sessionId === sessionId);
    if (type)      entries = entries.filter(e => e.type === type);
    if (since)     entries = entries.filter(e => new Date(e.timestamp) >= new Date(since));

    return entries.slice(-limit);
  }

  getStats() {
    const sessions = new Set(this.log.map(e => e.sessionId)).size;
    const byType   = {};
    for (const entry of this.log) {
      byType[entry.type] = (byType[entry.type] || 0) + 1;
    }
    return { total: this.log.length, sessions, byType };
  }
}

// ─── Security Middleware (Express) ─────────────────────────────────────────
export function createSecurityMiddleware(options = {}) {
  const rateLimiter = new RateLimiter({
    maxTokens:  options.maxRequests || 20,
    refillRate: options.refillRate  || 2,
  });

  const auditLog = options.auditLog || new AuditLogger();

  // Cleanup old buckets every 5 minutes
  setInterval(() => rateLimiter.cleanup(), 300000);

  return {
    rateLimit: (req, res, next) => {
      const id     = req.sessionID || req.ip || 'anon';
      const result = rateLimiter.check(id);

      res.setHeader('X-RateLimit-Remaining', result.remaining);

      if (!result.allowed) {
        auditLog.record({ type: 'rate_limit', sessionId: id, ip: req.ip });
        return res.status(429).json({
          error:       'Rate limit exceeded',
          retryAfter:  result.retryAfter,
          message:     `Please wait ${result.retryAfter}s before sending another message`,
        });
      }

      next();
    },

    validateInput: (req, res, next) => {
      const { message } = req.body || {};
      if (!message) return next();

      // Sanitize
      req.body.message = sanitizeInput(message);

      // Injection detection
      const { isInjection, detections } = detectInjection(req.body.message);
      if (isInjection) {
        auditLog.record({
          type:       'injection_attempt',
          sessionId:  req.sessionID || req.ip,
          detections: detections.length,
        });
        return res.status(400).json({
          error:   'Message contains potentially harmful patterns',
          message: 'I detected what looks like a prompt injection attempt. Please rephrase your message.',
        });
      }

      // Content filter
      const { blocked, category } = filterContent(req.body.message);
      if (blocked) {
        auditLog.record({
          type:      'content_blocked',
          sessionId: req.sessionID || req.ip,
          category,
        });
        return res.status(400).json({
          error:   'Content policy violation',
          message: 'I cannot help with that request.',
        });
      }

      next();
    },

    auditLog,
    rateLimiter,
  };
}

// ─── Singleton security layer ──────────────────────────────────────────────
let _security = null;
export function getSecurity(options = {}) {
  if (!_security) _security = createSecurityMiddleware(options);
  return _security;
}
