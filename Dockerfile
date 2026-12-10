# Production Multi-Runtime Container for WealthTerminal (Node.js 22 + Python 3)
# Compatible with Google Cloud Run (PORT env var, 0.0.0.0 binding)

FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json bun.lock* package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PYTHON_BIN=python3
ENV PYTHONUNBUFFERED=1

# Install Python 3 runtime required by python/quant_cli.py and python/backtester.py
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json bun.lock* package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/python ./python
COPY --from=builder /app/src ./src
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=builder /app/metadata.json ./metadata.json

# Verify Node can load server modules and Python Quant modules import cleanly at build time
RUN python3 -c "import sys; sys.path.insert(0, 'python'); import quant_cli, engine_v2, analytics_v2, indicators, data_pipeline, dsl_evaluator, quant_intelligence, backtester; print('Python Quant OK')"

USER node

EXPOSE 8080

CMD ["npm", "start"]
