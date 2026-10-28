# DispatchIQ backend

Express 5 and TypeScript foundation for the DispatchIQ REST API. Phase 01 provides HTTP infrastructure only: it does not include authentication, Prisma, PostgreSQL, Socket.IO, or business modules yet.

## Requirements

- Node.js 22 or newer
- npm 10 or newer

## Setup

```bash
cd backend
npm install
```

Copy `.env.example` to `.env`. The example contains development defaults and no secrets.

```bash
npm run dev
```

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

Invalid environment configuration stops startup with a safe validation summary.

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
  repositories/  Persistence boundary (intentionally empty until the database phase)
  routes/        Versioned route composition
  services/      Use-case and application logic
  types/         Shared backend and Express types
  utils/         Response and logging utilities
  validators/    Reusable Zod schemas
```

Controllers must not contain persistence logic. Future repositories will be introduced with Prisma rather than adding fake repository abstractions during this phase.
