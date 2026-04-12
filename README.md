# GitHub Release Notifier

Small service: people subscribe by email to **new GitHub releases** for a repo (`owner/name`). The backend validates the repo against GitHub, stores subscriptions in PostgreSQL via PGlite, polls for new tags on a schedule, and sends mail over SMTP (Mailpit in Docker is enough for local dev).

The API contract lives in [`contracts/openapi.yaml`](contracts/openapi.yaml). Interactive docs are served at **`/openapi`** (Scalar).

## What's in the repo

- **API** — Bun + Elysia.
- **Web** — Vue 3 SPA under `apps/web` (subscribe, list, unsubscribe).
- **Data** — Drizzle and SQL migrations under `apps/api/src/infra/db/`; migrations apply on API startup.
- **Integrations** — GitHub REST (optional Redis cache), Nodemailer for SMTP.

Layout (inside `apps/api/src/`): `domain/` holds pure rules (repo string parsing, "should we notify?"), `services/` are use-cases, `infra/` is DB/GitHub/email, and `http/` is the thin transport.

## How the scanner behaves

The scanner runs on a fixed interval (`SCAN_INTERVAL_MS`) and walks repos that still have active subscriptions, with concurrency capped by `SCAN_CONCURRENCY`. Each run hits `/releases/latest` **without** using the response cache.

The first successful pass only **records the current tag** (baseline) — no email, so you don't blast everyone with old releases. After that: new tag → insert into `deliveries` with a unique `(subscription_id, release_tag)`; if the row inserts, send mail. Failures on one repo don't block the others. `last_seen_tag` only advances once every subscriber for the tag has been delivered, so transient SMTP failures get retried on the next scan.

## Environment

Copy [`env.example`](env.example) to `.env` and adjust.

| Variable                              | Role                                         |
| ------------------------------------- | -------------------------------------------- |
| `NODE_ENV`                            | e.g. `development`                           |
| `PORT`                                | HTTP listen port (example uses `3000`)       |
| `DATABASE_URL`                        | PGlite `memory://` or filesystem path        |
| `REDIS_URL`                           | Optional GitHub response cache               |
| `GITHUB_TOKEN`                        | Optional PAT for higher rate limits          |
| `GITHUB_API_BASE_URL`                 | Usually `https://api.github.com`             |
| `SCAN_INTERVAL_MS`                    | Poll interval in ms (default `60000`)        |
| `SCAN_CONCURRENCY`                    | Parallel repo fetches per scan (default `4`) |
| `GITHUB_CACHE_TTL_SECONDS`            | Redis TTL for non-scanner GitHub GETs        |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Outbound mail                                |
| `LOG_LEVEL`                           | Pino level                                   |

## GitHub limits and retries

Anonymous quota is tight; a PAT helps. The client backs off on **429** and on primary-limit **403** with `x-ratelimit-remaining: 0` (respects `Retry-After` then `x-ratelimit-reset`) and retries **5xx** with jitter. Scanner traffic bypasses cache; ordinary GETs may use Redis with `GITHUB_CACHE_TTL_SECONDS`.

## HTTP surface

- `POST /v1/subscriptions` — create
- `GET /v1/subscriptions?email=...` — list active
- `DELETE /v1/subscriptions/:id` — cancel
- `GET /health`, `GET /ready`, `GET /openapi`

Errors look like `{ error, message }`; framework validation errors map to 4xx through Elysia's `onError` hook.

## Local dev

Requires **Bun** 1.3+ (see `package.json` → `packageManager`).

```bash
bun install
cp env.example .env
bun run dev       # API (default :3000)
bun run dev:web   # UI with API proxy (:5173)
```

Handy scripts: `bun run test`, `bun run lint`, `bun run typecheck`, `bun run format` / `format:check`, `bun run db:migrate`, `bun run check`.

Regenerate the web client from OpenAPI: `bun run generate:api`.

## Docker

```bash
docker compose up --build
```

Typical ports: API `http://localhost:3000`, web `http://localhost:5173`, Mailpit UI `http://localhost:8025`, Redis `6379`.

## Tests

```bash
bun run test
```

Tests cover `apps/api/src/**/*.test.ts` (domain, HTTP error mapping, GitHub client retries, subscription services, scanner). Infrastructure is mocked — no real DB or network needed for the suite.

## Caveats worth knowing

Baseline scan is silent by design. Cancelled subscriptions can come back thanks to the partial unique index on active rows. Failed sends are recorded and retried on the next scan because `last_seen_tag` holds until every subscriber for a tag has been delivered.

## Stack

Bun, Elysia, Vue 3, Vite Plus, PGlite, Drizzle, Vitest (via `@voidzero-dev/vite-plus-test`), Oxlint/Oxfmt, optional Redis, Nodemailer.
