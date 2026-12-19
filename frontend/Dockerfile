# syntax=docker/dockerfile:1
# ── Stage 1: Install Dependencies & Build Next.js Standalone ────────────────
FROM node:22-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY . .
# Build-time only: bakes the /api/v1 and /mcp rewrites to the Go backend into the build (compose).
ARG BACKEND_REWRITE_ORIGIN=
ENV NEXT_TELEMETRY_DISABLED=1 \
    BACKEND_REWRITE_ORIGIN=$BACKEND_REWRITE_ORIGIN
RUN npm run build

# ── Stage 2: Minimal Non-Root Production Runner ─────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000
CMD ["node", "server.js"]
