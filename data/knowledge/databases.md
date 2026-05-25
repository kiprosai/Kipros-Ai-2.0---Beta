# Databases — SQL, NoSQL, Redis

## SQL Fundamentals
```sql
-- Create table
CREATE TABLE users (
  id         SERIAL PRIMARY KEY,
  email      VARCHAR(255) UNIQUE NOT NULL,
  name       VARCHAR(100) NOT NULL,
  role       VARCHAR(20) DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index
CREATE INDEX idx_users_email ON users(email);

-- CRUD
SELECT id, name FROM users WHERE role = 'admin' ORDER BY name LIMIT 10 OFFSET 20;
INSERT INTO users (email, name) VALUES ('a@b.com', 'Alice') RETURNING id;
UPDATE users SET role = 'admin' WHERE id = 1;
DELETE FROM users WHERE created_at < NOW() - INTERVAL '1 year';

-- Joins
SELECT u.name, COUNT(p.id) as post_count
FROM users u
LEFT JOIN posts p ON p.user_id = u.id
GROUP BY u.id
HAVING COUNT(p.id) > 5
ORDER BY post_count DESC;

-- Subquery
SELECT * FROM users WHERE id IN (
  SELECT DISTINCT user_id FROM purchases WHERE amount > 100
);

-- CTE (Common Table Expression)
WITH active_users AS (
  SELECT * FROM users WHERE last_login > NOW() - INTERVAL '30 days'
)
SELECT * FROM active_users WHERE role = 'admin';

-- Transactions
BEGIN;
  UPDATE accounts SET balance = balance - 100 WHERE id = 1;
  UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;
-- ROLLBACK; if error
```

## PostgreSQL Specific
```sql
-- JSON/JSONB
CREATE TABLE events (data JSONB);
SELECT data->>'name' FROM events WHERE data->>'type' = 'click';
CREATE INDEX idx_data ON events USING GIN(data);

-- Arrays
SELECT ARRAY[1,2,3] @> ARRAY[2,3];  -- contains
SELECT unnest(tags) FROM posts;      -- expand array

-- Full-text search
SELECT * FROM articles
WHERE to_tsvector('english', content) @@ to_tsquery('kipros & AI');

-- Window functions
SELECT name, salary,
  RANK() OVER (PARTITION BY dept ORDER BY salary DESC) as rank,
  AVG(salary) OVER (PARTITION BY dept) as dept_avg
FROM employees;

-- Upsert
INSERT INTO users (email, name) VALUES ('a@b.com', 'Alice')
ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
```

## Redis
```bash
# Strings
SET key "value" EX 3600    # with 1hr expiry
GET key
INCR counter
INCRBY counter 5

# Hashes (objects)
HSET user:1 name "Kipros" email "ai@kipros.dev"
HGET user:1 name
HGETALL user:1

# Lists
LPUSH queue "task1"        # push left
RPOP  queue                # pop right (FIFO)
LRANGE queue 0 -1          # get all

# Sets
SADD   online "user:1"
SISMEMBER online "user:1"
SMEMBERS online

# Sorted Sets
ZADD leaderboard 1500 "player:1"
ZRANGE leaderboard 0 9 REV WITHSCORES   # top 10

# Pub/Sub
PUBLISH channel "message"
SUBSCRIBE channel

# Expiry
EXPIRE key 3600
TTL key
```

## MongoDB
```js
// Connect
const client = new MongoClient(uri);
const db     = client.db('mydb');
const users  = db.collection('users');

// CRUD
await users.insertOne({ name: 'Kipros', email: 'ai@kipros.dev' });
await users.insertMany([{ name: 'A' }, { name: 'B' }]);

const user = await users.findOne({ email: 'ai@kipros.dev' });
const list = await users.find({ role: 'admin' }).sort({ name: 1 }).limit(10).toArray();

await users.updateOne({ _id }, { $set: { name: 'New' } });
await users.updateMany({}, { $inc: { loginCount: 1 } });

await users.deleteOne({ _id });
await users.deleteMany({ inactive: true });

// Aggregation pipeline
const result = await users.aggregate([
  { $match: { active: true } },
  { $group: { _id: '$role', count: { $sum: 1 } } },
  { $sort: { count: -1 } }
]).toArray();
```

## Database Design Principles
- Normalize to 3NF (reduce redundancy)
- Index columns used in WHERE, JOIN, ORDER BY
- Use UUID or ULID for distributed systems
- Soft delete (deleted_at) instead of hard delete
- Use transactions for multi-step operations
- Connection pooling (PgBouncer, Prisma)
- Read replicas for scaling reads
- Regular backups and point-in-time recovery
