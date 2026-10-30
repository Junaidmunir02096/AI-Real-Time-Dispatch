# Phase 15 — Deployment and Final FYP Demo

This document is the reproducible deployment and supervisor demonstration runbook for DispatchIQ. It describes the supported deployment shape, the controls implemented in this repository, and the checks that must be completed before presenting the system as an HTTPS demo.

## Evidence boundary

The repository contains a Docker-compatible frontend and backend, PostgreSQL migrations, authenticated REST APIs, and an authenticated Socket.IO server. No cloud provider account, production database, DNS record, TLS certificate, or production secret is present in the repository. Therefore this phase prepares and verifies the deployment locally; it does not claim that a public production deployment has been completed.

The frontend is still a partial integration: production builds are forced to use the REST data source, but several operational pages and mutation paths remain mock-backed or have not yet been connected to the backend contract. Do not present those pages as durable live operations until the workflow checklist below passes against the deployed API.

## Supported deployment shape

Use one HTTPS edge or reverse proxy with:

```text
Browser
  ├── https://dispatch.example        -> static frontend container (Nginx)
  └── https://api.dispatch.example   -> backend container (Node/Express)
                                             ├── private managed PostgreSQL
                                             └── Socket.IO at the same API origin
```

The database must be on a private network or managed private endpoint. Do not publish PostgreSQL's port to the internet. A Docker-capable host such as a managed container service is suitable; choose the provider only after confirming its TLS, private database networking, health checks, secret storage, logs, and backup/restore features.

## Production environment

### Backend secret and runtime variables

Set these in the hosting provider's secret/configuration store, never in Git:

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=3000
TRUST_PROXY=true
CORS_ORIGINS=https://dispatch.example
LOG_LEVEL=info
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
SHUTDOWN_TIMEOUT_MS=10000
DATABASE_URL=postgresql://<runtime-user>:<password>@<private-host>:5432/<database>?sslmode=require
DATABASE_POOL_MAX=10
DATABASE_CONNECTION_TIMEOUT_MS=5000
SESSION_COOKIE_NAME=dispatchiq_session
SESSION_COOKIE_SAME_SITE=lax
SESSION_TTL_HOURS=24
LOGIN_RATE_LIMIT_WINDOW_MS=900000
LOGIN_RATE_LIMIT_MAX=5
```

Use `SESSION_COOKIE_SAME_SITE=none` only when the frontend and API are genuinely cross-site and the provider supports HTTPS on both origins. In that case keep `TRUST_PROXY=true`. The application marks production session cookies `Secure` and `HttpOnly`; state-changing requests also require the CSRF token returned at login.

Do not set `SEED_ADMIN_PASSWORD` or `SEED_DRIVER_PASSWORD` in the running API environment. Seed only an isolated demo database, rotate the credentials immediately, and never use development seed identities for real users.

### Frontend build variables

These are build-time public configuration values, not secrets:

```env
VITE_DATA_SOURCE=rest
VITE_API_BASE_URL=https://api.dispatch.example/api/v1
VITE_SOCKET_URL=https://api.dispatch.example
```

Production frontend configuration rejects non-HTTPS API or Socket.IO URLs and cannot select the mock data source. Local development may continue to use `VITE_DATA_SOURCE=mock`.

## Build and migration procedure

1. Provision PostgreSQL with automated backups, point-in-time recovery where available, encryption at rest, and a private network endpoint.
2. Create a least-privilege application role. Keep migration ownership separate when the provider supports it.
3. Configure the backend environment in the provider secret manager.
4. Take and verify a database backup before a migration.
5. From a CI/release environment with the backend dependencies installed, run:

   ```powershell
   Set-Location backend
   npm ci
   npm run db:validate
   npm run db:migrate:deploy
   ```

   `db:migrate:deploy` applies committed forward migrations only. Never use `db:migrate:dev`, `prisma db push`, or a database reset against the deployment database.
6. Build and deploy the backend image from [`backend/Dockerfile`](backend/Dockerfile).
7. Build the frontend image from [`Dockerfile`](Dockerfile), supplying the three `VITE_*` build arguments.
8. Configure the HTTPS edge to route `/api` and WebSocket upgrade traffic to the backend. Do not terminate Socket.IO at a separate origin unless its CORS and cookie policy are configured together.
9. Run the verification commands below. Treat any failed check as a release blocker.

### Local production-image rehearsal

With Docker available and a PostgreSQL instance reachable from the backend, build the images:

```powershell
docker build -t dispatchiq-api .\backend
docker build `
  --build-arg VITE_DATA_SOURCE=rest `
  --build-arg VITE_API_BASE_URL=https://api.example.test/api/v1 `
  --build-arg VITE_SOCKET_URL=https://api.example.test `
  -t dispatchiq-web .
```

The images are release artifacts only; this command does not create a public deployment.

## PostgreSQL persistence and backups

The local compose file persists development data in the named `dispatchiq_postgres_data` volume. Production must use managed PostgreSQL or an equivalent private service, not the development compose defaults.

Minimum operational policy:

- Automated daily full backups and point-in-time recovery when supported.
- Retention long enough to cover the FYP demonstration and recovery window.
- An encrypted backup destination with access limited to the deployment operators.
- A monthly restore rehearsal, plus one restore rehearsal immediately before the supervisor demo.
- No production data in screenshots, fixtures, Git, or research exports.
- Location history is operationally sensitive; restrict access and define deletion/retention before collecting real driver data.

Example operator-controlled backup and restore commands:

```powershell
pg_dump --format=custom --no-owner --file=dispatchiq-$(Get-Date -Format yyyyMMdd-HHmm).dump $env:DATABASE_URL
pg_restore --clean --if-exists --no-owner --dbname=$env:RESTORE_DATABASE_URL .\dispatchiq-<timestamp>.dump
```

Restore into a separate verification database first. Do not use `--clean` against the live database.

## Health, readiness, and shutdown

| Endpoint | Purpose | Database required |
| --- | --- | --- |
| `GET /api/v1/health/live` | Process liveness for container restart checks | No |
| `GET /api/v1/health/ready` | Traffic readiness and database connectivity | Yes |
| `GET /api/v1/health` | Backward-compatible detailed health response | Yes |

Use `/health/live` for the container liveness probe and `/health/ready` for the load balancer readiness probe. The server handles `SIGTERM`/`SIGINT`, stops accepting traffic, disconnects Socket.IO clients, closes the HTTP server, and disconnects Prisma within the configured shutdown deadline.

Suggested provider probes:

```text
Liveness:  GET /api/v1/health/live, expected 200
Readiness: GET /api/v1/health/ready, expected 200
```

## HTTPS and authentication verification

Before the demo, verify in a browser's network/application tools:

- The frontend and API both load only over HTTPS.
- The session cookie has `Secure`, `HttpOnly`, an explicit `SameSite` value, and `Path=/`.
- The raw session token is not in localStorage, sessionStorage, URLs, logs, or screenshots.
- Login returns a CSRF token in the response body and logout/state-changing requests send `X-CSRF-Token`.
- Missing, expired, revoked, and wrong-role sessions receive `401` or `403`.
- An unlisted browser origin receives the standard CORS denial.
- Login throttling and the general API rate limit return `429` without leaking credentials.
- PostgreSQL is not reachable from the public internet.

## Socket.IO production verification

The server authenticates the Socket.IO handshake using the same HttpOnly session cookie, derives organization/driver rooms from the authenticated user, limits payload size, and validates the handshake origin. The browser client uses credentials and bounded reconnect attempts.

Verify:

1. A signed-in dispatcher connects to `https://api.dispatch.example`.
2. The browser reports a connected state and receives a committed duty/location/status event.
3. Opening the socket without a valid session is rejected.
4. A network interruption shows disconnected/reconnecting state.
5. After reconnection, the client refreshes the authoritative fleet snapshot; it does not assume missed events were received.
6. A driver cannot update another driver's location through HTTP or Socket.IO payloads.

## API reference for the demo

All paths are below `/api/v1`. Protected routes require the session cookie; mutating routes additionally require `X-CSRF-Token`.

| Method | Path | Roles | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public, rate-limited | Create a session |
| `GET` | `/auth/me` | Authenticated | Restore the current session |
| `POST` | `/auth/logout` | Authenticated + CSRF | Revoke the session |
| `GET` | `/health/live` | Public | Liveness |
| `GET` | `/health/ready` | Public | Readiness |
| `GET` | `/dashboard/overview` | Admin, dispatcher | Operational overview |
| `GET/POST/PATCH` | `/drivers...` | Admin/dispatcher as defined by route | Driver administration |
| `GET/POST/PATCH` | `/orders...` | Admin/dispatcher | Order lifecycle |
| `GET` | `/tracking/fleet` | Admin, dispatcher | Authorized fleet snapshot |
| `GET/POST` | `/driver/...` | Driver | Own duty, location, orders, and status |

The authoritative route definitions are in [`backend/src/routes`](backend/src/routes). The existing REST adapter remains incomplete for a full operational frontend migration; this is a known Phase 15 limitation.

## Final functionality checklist

### Release gate

- [ ] `npm run lint` passes at the repository root.
- [ ] `npm run build` passes at the repository root with HTTPS REST build variables.
- [ ] `backend/npm run lint` passes.
- [ ] `backend/npm run typecheck` passes.
- [ ] `backend/npm test` passes against representative PostgreSQL.
- [ ] `npm run db:validate` and `npm run db:migrate:deploy` succeed on a clean rehearsal database.
- [ ] Backup and restore rehearsal is recorded.
- [ ] Frontend and API are served over HTTPS.
- [ ] Liveness and readiness probes are green.
- [ ] Public database access is blocked.
- [ ] No secrets or real location data appear in the repository or screenshots.

### Critical workflow gate

- [ ] Admin/dispatcher login succeeds and an invalid login is denied.
- [ ] Driver login is denied access to dispatcher routes.
- [ ] Dispatcher access to driver-only routes is denied.
- [ ] Logout revokes the session and clears access.
- [ ] Driver starts and ends duty with CSRF protection.
- [ ] Driver location accepts valid current data and rejects invalid, future, or out-of-order data.
- [ ] Dispatcher sees only the authorized organization's fleet.
- [ ] Order transitions reject invalid regressions and stale versions.
- [ ] Socket.IO connects only for an authenticated origin/session.
- [ ] Reconnect refreshes authoritative state.

### Browser and mobile gate

- [ ] Desktop Chrome/Edge at 1440px completes login, dashboard, fleet, and logout.
- [ ] Mobile Chrome/Safari at 390px completes login and driver workflow without horizontal overflow.
- [ ] Keyboard-only navigation has visible focus and usable dialogs.
- [ ] Loading, error, empty, unauthorized, and reconnecting states are understandable.
- [ ] Critical map/table values have a non-color text equivalent.

## Supervisor demo walkthrough

Use a seeded, isolated demo database with fictional users and data. Display a small “Demo environment — fictional data” label outside the application window.

1. **Context (1 minute):** State the problem, users, and the boundary between the React operations console, Express API, PostgreSQL authority, and Socket.IO projection.
2. **Security (2 minutes):** Open the HTTPS site, show the login page, sign in as the dispatcher, and briefly show the secure session cookie without revealing its value.
3. **Operations overview (2 minutes):** Show dashboard metrics and explain which values are database-backed versus still simulated.
4. **Driver lifecycle (3 minutes):** Sign out and sign in as the fictional driver. Start duty, show the current assignment, submit a valid location, and end duty after the assignment is resolved.
5. **Authorization (2 minutes):** Attempt a dispatcher route as the driver and show the access-denied result. Explain that UI guards are UX while backend role checks are authoritative.
6. **Realtime (2 minutes):** Keep a dispatcher fleet view open, change the driver's duty/location from the driver session, and show the Socket.IO update/reconnect behavior. Refresh the snapshot after reconnect to demonstrate durable authority.
7. **Reliability (2 minutes):** Open the readiness endpoint, explain the database dependency, and show the liveness/readiness distinction. Do not simulate a production outage by deleting or resetting data.
8. **Limitations and research (2 minutes):** Clearly label the CSS map, remaining mock-backed screens, absent ML model, and planned React Native client. Explain that no heuristic score is presented as a probability.
9. **Close (1 minute):** Show the architecture diagram and checklist, then summarize what is proven, what is demo-only, and what remains for production.

### Screenshot and diagram capture list

Capture these from the isolated demo environment only:

1. Login and authorization-denied screens.
2. Dispatcher dashboard at desktop width.
3. Driver dashboard at mobile width.
4. Fleet/realtime connected and reconnecting states.
5. API health/readiness response with fictional identifiers only.
6. The architecture diagram below.

Do not claim screenshots were captured until they are actually taken; this repository intentionally does not contain fabricated screenshots.

## Architecture diagram

```mermaid
flowchart LR
  Browser[Desktop or mobile browser]
  Frontend[React + Vite + Nginx]
  API[Express API + Helmet + CORS + rate limits]
  Auth[Opaque session cookie + CSRF]
  Realtime[Authenticated Socket.IO]
  DB[(Private PostgreSQL)]
  Backups[Encrypted managed backups]

  Browser -->|HTTPS| Frontend
  Browser -->|HTTPS /api/v1| API
  Browser -->|WSS upgrade| Realtime
  API --> Auth
  API --> DB
  Realtime --> Auth
  Realtime --> DB
  DB --> Backups
```

## Future React Native development plan

1. Extract shared, versioned domain/event contracts without sharing browser-specific authentication code.
2. Add a mobile authentication flow using short-lived access credentials and securely stored refresh/session material appropriate to the chosen identity architecture; do not copy browser cookies into device storage.
3. Implement driver duty, assignment acknowledgement, status transition, and location capture as explicit commands with offline queues and idempotency keys.
4. Validate coordinates, timestamps, accuracy, permissions, background execution, battery policy, and upload retry behavior on-device and again at the API boundary.
5. Reconcile after reconnect from an authoritative driver snapshot or cursor; never use event order as durable state.
6. Add device registration/revocation, push notification policy, privacy disclosure, location retention, and mobile crash/latency telemetry.
7. Test on representative Android/iOS devices over Wi-Fi loss, backgrounding, clock skew, duplicate sends, expired sessions, and denied permissions before connecting real drivers.

## Remaining risks

- A public cloud deployment, DNS/TLS configuration, managed backup policy, and restore rehearsal are not evidenced in this repository.
- The frontend REST composition and several operational mutations are incomplete; production must not be advertised as fully live until the critical workflow gate passes.
- Socket.IO events are authenticated, but a full event envelope/version cursor and multi-instance adapter are not implemented; scale beyond one backend instance requires an explicit synchronization design.
- No frontend component/E2E/accessibility runner or mobile device test evidence is configured.
- Location retention, deletion, and research-export policy still require product approval.
- PostgreSQL backup availability is an operational/provider responsibility and must be monitored rather than assumed.
