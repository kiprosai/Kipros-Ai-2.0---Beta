# Cybersecurity & Web Security

## Core Concepts
- **Authentication**: verifying identity (who are you?)
- **Authorization**: verifying permissions (what can you do?)
- **Encryption**: converting data to unreadable form
- **Hashing**: one-way transformation (passwords)
- **HTTPS/TLS**: encrypted transport layer

## Password Security
```js
// NEVER store plain text passwords!
// Use bcrypt (cost factor 12+)
import bcrypt from 'bcrypt';

const hash    = await bcrypt.hash(password, 12);
const isValid = await bcrypt.compare(password, hash);

// Or use Argon2 (even better)
import argon2 from 'argon2';
const hash    = await argon2.hash(password);
const isValid = await argon2.verify(hash, password);
```

## JWT Authentication
```js
import jwt from 'jsonwebtoken';

// Sign
const token = jwt.sign(
  { userId: user.id, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: '24h' }
);

// Verify
try {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
} catch (err) {
  // TokenExpiredError, JsonWebTokenError
}

// Store in httpOnly cookie (not localStorage — XSS safe)
res.cookie('token', token, {
  httpOnly: true,
  secure:   true,
  sameSite: 'strict',
  maxAge:   24 * 60 * 60 * 1000
});
```

## Common Vulnerabilities (OWASP Top 10)
1. **SQL Injection** — use parameterized queries
2. **XSS (Cross-Site Scripting)** — sanitize & escape output
3. **CSRF** — use CSRF tokens, SameSite cookies
4. **Broken Authentication** — strong passwords, MFA, rate limiting
5. **Sensitive Data Exposure** — encrypt at rest and in transit
6. **Security Misconfiguration** — disable directory listing, remove debug info
7. **Insecure Deserialization** — validate and sanitize all inputs
8. **Using Vulnerable Components** — keep deps updated
9. **Insufficient Logging** — log auth events, errors
10. **SSRF** — validate and restrict outbound requests

## Input Validation & Sanitization
```js
// Never trust user input!
function sanitize(input) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

// Parameterized SQL (never string concatenation!)
db.query('SELECT * FROM users WHERE id = $1', [userId]);

// Validate types
if (typeof userId !== 'number' || !Number.isInteger(userId))
  throw new Error('Invalid user ID');
```

## Rate Limiting
```js
// Express rate limiter
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 100,                  // max requests per window
  message: 'Too many requests',
  standardHeaders: true,
});

app.use('/api/', limiter);

// Stricter for auth
const authLimiter = rateLimit({ windowMs: 60*60*1000, max: 10 });
app.post('/api/auth/login', authLimiter, loginHandler);
```

## Security Headers
```js
// helmet.js
import helmet from 'helmet';
app.use(helmet());

// Or manually:
res.setHeader('X-Content-Type-Options', 'nosniff');
res.setHeader('X-Frame-Options', 'DENY');
res.setHeader('X-XSS-Protection', '1; mode=block');
res.setHeader('Strict-Transport-Security', 'max-age=31536000');
res.setHeader('Content-Security-Policy', "default-src 'self'");
```
