FROM oven/bun:1.4.2
WORKDIR /app

COPY package.json bun.lock ./
COPY backend/package.json ./backend/
COPY bot/package.json ./bot/
COPY frontend/package.json ./frontend/
RUN bun install --frozen-lockfile --production --filter @btl/backend

COPY backend/src ./backend/src
WORKDIR /app/backend
ENV NODE_ENV=production
USER bun
CMD ["bun", "src/server.ts"]
