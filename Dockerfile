# syntax=docker/dockerfile:1

FROM oven/bun:1.3 AS base
WORKDIR /app

COPY package.json bun.lock ./
COPY apps ./apps
COPY contracts ./contracts
COPY tsconfig.base.json ./

RUN bun install --frozen-lockfile

ENV NODE_ENV=production

EXPOSE 3000

CMD ["bun", "apps/api/src/main.ts"]
