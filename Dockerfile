# WealthRio production container for Google Cloud Run.
# Python is installed in the same runtime as Express because the Quant routes
# execute the repository's Python CLI through child_process.
FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV PYTHON_BIN=python3
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build \
    && npm prune --omit=dev --no-audit --no-fund

# Cloud Run injects PORT (normally 8080); server.ts already reads process.env.PORT.
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "server.ts"]
