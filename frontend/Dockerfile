FROM oven/bun:1.4.2 AS build
WORKDIR /app

COPY package.json bun.lock ./
COPY backend/package.json ./backend/
COPY bot/package.json ./bot/
COPY frontend/package.json ./frontend/
RUN bun install --frozen-lockfile

COPY tsconfig.base.json ./
COPY frontend ./frontend
RUN bun run --filter @btl/frontend build

FROM caddy:2-alpine
COPY frontend/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/frontend/dist /srv
