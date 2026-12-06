# Production Dockerfile for Google Cloud Run (Node 22 + Express serving built dist + API)
FROM node:22-slim

WORKDIR /workspace

# Install all dependencies (including devDependencies needed for Vite/Tailwind build)
COPY package*.json ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Copy application source and build the production dist bundle
COPY . .
RUN npm run build && npm prune --omit=dev

# Cloud Run injects PORT at runtime (e.g. 8080 or 3000); Express binds to 0.0.0.0:$PORT
ENV NODE_ENV=production
ENV PORT=8080
ENV UV_THREADPOOL_SIZE=16
ENV NODE_OPTIONS="--max-old-space-size=1024"
EXPOSE 8080

# Extended start-period gives Cloud Run / Docker generous warm-up margin for heavy sync modules
HEALTHCHECK --interval=15s --timeout=10s --start-period=180s --retries=12 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
