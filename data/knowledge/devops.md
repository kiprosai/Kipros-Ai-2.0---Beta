# DevOps, Docker & Cloud

## Docker
```dockerfile
# Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "src/server.js"]
```

```bash
# Build & run
docker build -t kipros-ai .
docker run -p 3000:3000 -e PORT=3000 kipros-ai
docker run -d --name kipros -p 3000:3000 --restart unless-stopped kipros-ai

# Logs & inspect
docker logs kipros -f
docker exec -it kipros sh
docker stats

# Compose
docker compose up -d
docker compose down
docker compose logs -f
```

```yaml
# docker-compose.yml
version: '3.9'
services:
  app:
    build: .
    ports: ["3000:3000"]
    environment:
      - NODE_ENV=production
    volumes: ["./data:/app/data"]
    restart: unless-stopped
  db:
    image: postgres:15
    environment:
      POSTGRES_DB: kipros
      POSTGRES_USER: user
      POSTGRES_PASSWORD: secret
    volumes: ["pgdata:/var/lib/postgresql/data"]
volumes:
  pgdata:
```

## Linux Commands
```bash
# Navigation
ls -la          # list with details
cd /path        # change dir
pwd             # current dir
find . -name "*.js" -type f
grep -r "search" ./src --include="*.js"

# Files
cp -r src dst   # copy
mv old new      # move/rename
rm -rf dir      # delete
chmod +x script.sh
chown user:group file

# Process
ps aux          # all processes
kill -9 PID
top / htop
nohup node server.js &  # background

# Network
netstat -tlnp   # listening ports
ss -tlnp
curl -X POST http://localhost:3000/api -H "Content-Type: application/json" -d '{"key":"val"}'
wget https://example.com/file.zip

# System
df -h           # disk usage
du -sh ./data   # folder size
free -h         # memory
uname -a        # system info
systemctl start/stop/restart myservice
journalctl -u myservice -f
```

## CI/CD (GitHub Actions)
```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npm test

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to server
        run: |
          ssh user@server "cd /app && git pull && npm ci && pm2 restart all"
```

## PM2 (Process Manager)
```bash
pm2 start src/server.js --name kipros
pm2 start ecosystem.config.js
pm2 list
pm2 logs kipros
pm2 restart kipros
pm2 stop kipros
pm2 delete kipros
pm2 save          # save process list
pm2 startup       # run on boot
```

## Nginx (Reverse Proxy)
```nginx
server {
    listen 80;
    server_name kipros.example.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Environment & Secrets
```bash
# .env (never commit!)
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://user:pass@localhost/db
JWT_SECRET=super-secret-key
SUPABASE_URL=https://xxx.supabase.co

# Use with dotenv or Node --env-file=.env
```
