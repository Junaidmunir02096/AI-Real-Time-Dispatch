# DispatchIQ backend

Express 5, TypeScript, PostgreSQL, and Prisma ORM 7 backend for DispatchIQ. Secure dashboard authentication is implemented; Socket.IO and operational frontend REST integration are not implemented yet.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- Docker Desktop with Docker Compose, or a compatible local PostgreSQL instance

## Setup

```bash
cd backend
npm install
```

Copy `.env.example` to `.env`. The example contains development defaults and no secrets.

Set a unique development admin password of at least 12 characters in the ignored `.env` file. Do not commit it:

```env
SEED_ADMIN_PASSWORD=replace-with-a-private-development-password
```

```bash
npm run db:start
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

The Compose database maps PostgreSQL to host port `5433` to avoid interfering with common local services on `5432`. To use an existing PostgreSQL installation, set `DATABASE_URL` in the ignored `.env` file and skip `npm run db:start`.

The API listens on `http://localhost:3000` by default. Verify it with:

```bash
curl http://localhost:3000/api/v1/health
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API in watch mode. |
| `npm run typecheck` | Type-check application and test code without emitting files. |
| `npm run lint` | Run Oxlint on backend source and tests. |
| `npm test` | Run API tests with the stable Node.js test runner through `tsx`. |
| `npm run build` | Compile production JavaScript into `dist/`. |
| `npm start` | Start the compiled production server. |
| `npm run db:start` | Start the local Docker PostgreSQL service. |
| `npm run db:stop` | Stop the local container without deleting its volume. |
| `npm run db:generate` | Generate the pinned Prisma 7 client. |
| `npm run db:validate` | Validate the Prisma schema. |
| `npm run db:migrate` | Create/apply a development migration after reviewing SQL. |
| `npm run db:migrate:deploy` | Apply committed migrations without creating new ones. |
| `npm run db:seed` | Explicitly seed fictional development data. |
| `npm run db:studio` | Open Prisma Studio for the configured database. |

## Environment

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `HOST` | `0.0.0.0` | HTTP bind address. |
| `PORT` | `3000` | HTTP port. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated browser origins. |
| `LOG_LEVEL` | `info` | Minimum structured log level. |
| `RATE_LIMIT_WINDOW_MS` | `900000` | API rate-limit window. |
| `RATE_LIMIT_MAX` | `100` | Requests allowed per client/window. |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | Maximum graceful-shutdown wait. |
| `DATABASE_URL` | Local Docker URL | PostgreSQL connection URL; backend-only secret in real deployments. |
| `DATABASE_POOL_MAX` | `10` | Maximum PostgreSQL pool size. |
| `DATABASE_CONNECTION_TIMEOUT_MS` | `5000` | Database connection timeout. |
| `SESSION_COOKIE_NAME` | `dispatchiq_session` | HttpOnly session cookie name. |
| `SESSION_TTL_HOURS` | `24` | Fixed server-side session lifetime. |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | `900000` | Login throttling window. |
| `LOGIN_RATE_LIMIT_MAX` | `5` | Login attempts allowed per client/window. |
| `SEED_ADMIN_EMAIL` | Development test address | Development-only admin login email. |
| `SEED_ADMIN_NAME` | `DispatchIQ Admin` | Development-only admin display name. |
| `SEED_ADMIN_PASSWORD` | Empty | Required locally to create/update the development admin; never commit a value. |

Invalid environment configuration stops startup with a safe validation summary.

## Database and migrations

Prisma CLI, client, and PostgreSQL adapter are pinned to `7.10.1`. Prisma 8 release-candidate commands are not used. Prisma v7 uses:

- `prisma.config.ts` for the datasource, migration path, and seed command.
- The `prisma-client` generator with explicit output under `src/generated/prisma`.
- `@prisma/adapter-pg` at runtime.
- Explicit `npm run db:seed`; Prisma v7 does not seed automatically during migration.

The initial migration uses PostgreSQL foreign keys, indexes, check constraints, and a partial unique index that prevents conflicting active assignments for one order. Never use `prisma migrate reset` on shared data.

The development seed is idempotent, refuses to run with `NODE_ENV=production`, contains only clearly fictional records, and intentionally creates no driver-location/GPS records.

## Authentication

```text
POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/me
```

- Passwords are hashed with Argon2id; plaintext credentials are never stored.
- The browser receives a random opaque session token in an HttpOnly, SameSite=Lax cookie. `Secure` is enabled in production.
- PostgreSQL stores only the SHA-256 session-token hash, expiration/revocation state, and a per-session CSRF token.
- Login always rotates any presented session to prevent fixation.
- `/auth/me` restores authenticated frontend state after refresh.
- Logout and future cookie-authenticated mutations require the session CSRF token in `X-CSRF-Token`.
- Dashboard access allows `ADMIN` and `DISPATCHER`; `DRIVER` remains backend-ready for the future mobile application.
- Role changes are not exposed through any public endpoint.

### Driver account onboarding

An administrator creates a driver profile with the driver's email address. The API creates the linked `DRIVER` user without a temporary password and returns a single-use invitation token that expires after 24 hours. The admin sends the generated invitation URL to the driver through a trusted channel. The driver opens it, chooses a password of at least 12 characters, and can then sign in at `/driver`. Plaintext passwords are never generated, emailed, or stored by the system. Reusing an invitation or using an expired invitation is rejected.

## Driver, order, and dashboard APIs

All endpoints below require an authenticated ADMIN or DISPATCHER unless noted. Cookie-authenticated mutations also require `X-CSRF-Token`.

| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/drivers` | ADMIN, DISPATCHER | Paginated search/filter/sort driver list. |
| `POST` | `/api/v1/drivers` | ADMIN | Create a driver. |
| `GET` | `/api/v1/drivers/:driverId` | ADMIN, DISPATCHER | Driver details and active assignments. |
| `PATCH` | `/api/v1/drivers/:driverId` | ADMIN | Update editable profile/capacity fields. |
| `POST` | `/api/v1/drivers/:driverId/activate` | ADMIN | Activate driver and mark available. |
| `POST` | `/api/v1/drivers/:driverId/deactivate` | ADMIN | Deactivate only when no active assignments exist. |
| `GET` | `/api/v1/drivers/:driverId/orders` | ADMIN, DISPATCHER | Paginated assigned-order history. |
| `GET` | `/api/v1/orders` | ADMIN, DISPATCHER | Paginated search/filter/sort order list. |
| `POST` | `/api/v1/orders` | ADMIN, DISPATCHER | Create an unassigned order and status event. |
| `GET` | `/api/v1/orders/:orderId` | ADMIN, DISPATCHER | Order details and status history. |
| `PATCH` | `/api/v1/orders/:orderId` | ADMIN, DISPATCHER | Update allowed fields while unassigned. |
| `POST` | `/api/v1/orders/:orderId/cancel` | ADMIN, DISPATCHER | Cancel a legal order state without deletion. |
| `POST` | `/api/v1/orders/:orderId/status` | ADMIN, DISPATCHER | Transition assigned → in transit → delivered. |
| `GET` | `/api/v1/dashboard/overview` | ADMIN, DISPATCHER | Real aggregate driver/order/on-time metrics. |

List responses use the standard envelope with `{ page, pageSize, total }` metadata. Mutations use optimistic `version` checks and return HTTP 409 for stale records or illegal state changes. Critical mutations append audit logs and order state changes append delivery events in the same database transaction.

## API format

Successful responses use:

```json
{
  "data": {},
  "requestId": "request-correlation-id"
}
```

Errors use:

```json
{
  "error": {
    "code": "STABLE_ERROR_CODE",
    "message": "Safe client-facing message"
  },
  "requestId": "request-correlation-id"
}
```

## Architecture

```text
src/
  config/        Validated runtime configuration
  controllers/   HTTP request/response translation
  errors/        Typed operational errors
  middleware/    Security, logging, request IDs, 404 and error handling
  repositories/  Prisma-backed persistence queries
  routes/        Versioned route composition
  services/      Use-case and application logic
  types/         Shared backend and Express types
  utils/         Response and logging utilities
  validators/    Reusable Zod schemas
```

Controllers must not contain persistence logic. Prisma records remain inside repository/service boundaries and must be mapped to explicit API DTOs before business endpoints are exposed.
