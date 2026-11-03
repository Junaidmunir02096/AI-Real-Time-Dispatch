# DispatchIQ architecture

This document separates **implemented architecture** from **planned architecture**. See [Project context](PROJECT_CONTEXT.md) for product scope and limitations.

## Current repository architecture

```text
src/
  app/          Route composition
  components/   UI primitives plus layout and domain components
  config/       Navigation and environment parsing
  data/         Deterministic mock datasets
  hooks/        Async resource state
  pages/        Route-level orchestration and local interaction state
  services/     Contracts, mock implementation, API definitions, REST adapter factory
  styles/       Tailwind theme tokens and base styles
  types/        Shared frontend domain models
backend/
  prisma/       Prisma schema, reviewed migrations, and fictional seed
  src/          Express application, database client, repositories, and health API
  tests/        API, configuration, schema, and repository integration tests
```

### Runtime data flow — implemented

```mermaid
flowchart LR
  U[Dispatcher browser] --> R[React Router pages]
  R --> C[Reusable components]
  R --> H[useServiceResource]
  H --> S[appServices]
  S --> M[mockServices]
  M --> D[Deterministic src/data]
  R --> L[Page-local mutation state]
  E[Environment placeholders] -. not composed into transport .-> S
  A[REST adapter factory] -. requires missing ApiClient .-> S
```

`src/services/index.ts` remains the composition root for the broad mock-service surface. The Dispatch Center and notification panel use concrete authenticated browser adapters for their migrated vertical slices. The backend Socket.IO server publishes authenticated notification and operational status events; REST snapshots remain authoritative after reconnect.

### UI architecture — implemented

- `AppLayout` owns responsive navigation and notification-modal state.
- Pages own route orchestration, filters, selected records, dialogs, and current local demo mutations.
- `DispatchPage` uses a dedicated authenticated REST vertical slice for PostgreSQL-backed pending orders, guarded recommendations, manual approval, and persisted order creation; it does not silently fall back to mock dispatch data.
- `src/components/ui` contains design primitives; domain directories compose those primitives.
- `src/styles/index.css` defines Tailwind v4 theme tokens for color, spacing, radius, and shadow.
- Analytics is route-level lazy loaded; other pages are eagerly imported.
- Incident Center and Delay Risk use typed REST adapters for organization-scoped persisted records. Mutating scan, decision, and acknowledgement commands send the authenticated CSRF token; REST remains authoritative after each command.
- Automation Center uses typed REST adapters for organization-scoped policies and run history. Mutating policy, pause/resume, and emergency-stop commands send the authenticated CSRF token; the emergency stop requires browser confirmation before the request is sent.
- Settings uses typed REST adapters for organization-scoped company, dispatch, and notification preferences. Company fields use Organization columns; the two preference groups use validated JSONB fields and all mutations are CSRF-protected and audited.
- `FleetMap` is an accessible interactive simulation, not a mapping SDK.

### Current boundaries

| Boundary | Current status | Rule |
| --- | --- | --- |
| UI → services | Typed interfaces exist | Keep pages independent of HTTP/mock implementation details. |
| Services → transport | REST factory accepts `ApiClient` | Introduce a concrete client only with auth/error/retry design. |
| Realtime | Authenticated Socket.IO server and notification subscription are implemented | Events are committed-state projections; clients reload authoritative REST snapshots after reconnect. |
| Persistence | Driver directory, Dispatch Center, Orders, Fleet, Analytics, Incident Center, Delay Risk, Automation Center, Settings, Driver Portal, notifications, and Dashboard metrics are connected | Local/mock UI updates must remain labeled non-persistent until each business endpoint is integrated. |
| Authentication | Opaque cookie sessions, CSRF, and role middleware implemented | Frontend route visibility is UX; backend authorization remains authoritative. |
| AI/ML | No trained model | Dispatch recommendations use an explainable guarded heuristic and are not probabilities. |

A PostgreSQL persistence foundation exists under `backend/`; the driver directory, Dispatch Center, Orders, Fleet, Analytics, Driver Portal, notification, and Dashboard metric workflows now call it through authenticated adapters.

### Backend and persistence — implemented foundation

```mermaid
flowchart LR
  H[GET /api/v1/health] --> S[Health service]
  S --> R[Health repository]
  R --> P[Prisma Client 7.10.1]
  P --> A[Prisma PostgreSQL adapter]
  A --> DB[(PostgreSQL 17)]
```

- `backend/prisma.config.ts` follows Prisma ORM 7 configuration and explicit seeding conventions.
- `backend/prisma/schema.prisma` uses the `prisma-client` generator with explicit generated output.
- The migration includes foreign keys, query indexes, range/check constraints, and a PostgreSQL partial unique index for one active assignment per order.
- Database timestamps use `TIMESTAMPTZ(3)` and application-facing times must be serialized as UTC ISO strings.
- Seeded records are fictional; driver location tables intentionally contain no seed GPS data.
- Health and repository tests execute against real PostgreSQL rather than mocks.

### Authentication — implemented

```mermaid
sequenceDiagram
  participant B as React browser
  participant A as Express auth API
  participant D as PostgreSQL
  B->>A: POST /auth/login (credentials)
  A->>D: Verify Argon2id user and create hashed-token session
  A-->>B: HttpOnly session cookie + CSRF token + safe user DTO
  B->>A: GET /auth/me with cookie after refresh
  A->>D: Resolve active, unexpired session
  A-->>B: User DTO + CSRF token
  B->>A: POST /auth/logout + X-CSRF-Token
  A->>D: Revoke session and append audit log
```

- Session credentials are random opaque tokens; only SHA-256 hashes are stored in PostgreSQL.
- Login rotates any existing presented session, and expired/revoked/inactive-user sessions return `401`.
- Cookie-authenticated mutations require a timing-safe CSRF-token comparison.
- Backend role middleware returns `403` for authenticated users outside an endpoint's allowed roles.
- React stores authentication and CSRF state only in memory; the HttpOnly cookie restores state through `/auth/me` after refresh.

### Driver, order, and dashboard APIs — implemented

- Routes authenticate first, then enforce ADMIN/DISPATCHER/DRIVER role policy before controllers run.
- Controllers parse Zod input and translate HTTP; services enforce business rules and transaction boundaries; Prisma repositories own database queries.
- Driver capacity cannot be reduced below active assignments, and drivers with active assignments cannot be deactivated.
- Orders are never permanently deleted through the API. Editable fields are restricted to unassigned orders; cancellation and status changes create delivery events and audit logs transactionally.
- Legal API status progression is `assigned → in_transit → delivered`; assignment creation remains a separate future dispatch module.
- Optimistic `version` fields reject stale driver/order mutations with HTTP 409.
- Dashboard metrics are calculated from PostgreSQL. On-time rate is `null` when no delivered records have both promised and actual timestamps.
- Incident scans persist deduplicated organization-scoped incidents and recommendations; recovery decisions are transactional and reject duplicate decisions or reassignment after pickup.
- Delay-risk scans persist rule-based deadline assessments with cooldown-controlled notifications; acknowledgements are organization-scoped and auditable. They are not trained-model probabilities.
- Automation policies are unique per organization/workflow. Automation runs are unique per organization/workflow/event key, so retrying the same event returns the original run instead of executing it twice. Policy commands and emergency stop are audit logged and protected by role middleware plus CSRF validation.
- Workspace settings are organization-scoped, validated at the HTTP boundary, and persisted atomically per settings group. Their update commands are role- and CSRF-protected and audit logged.

## Target system architecture — planned

The following is a direction for an approved backend/AI phase, not current code or a commitment to every technology.

```mermaid
flowchart TB
  WEB[React operations web app]
  MOBILE[Planned React Native driver app]
  API[Planned Express TypeScript API]
  RT[Planned authenticated Socket.IO gateway]
  DB[(Implemented PostgreSQL foundation; PostGIS deferred)]
  JOBS[Planned background jobs]
  ML[Optional FastAPI inference service]
  MAP[External route/map provider]

  WEB -->|HTTPS /api/v1| API
  MOBILE -->|HTTPS /api/v1| API
  WEB <-->|authorized events| RT
  MOBILE <-->|authorized location/events| RT
  API --> DB
  RT --> API
  API --> JOBS
  API -->|versioned request, timeout| ML
  API -->|route/travel time| MAP
  ML -. fallback required .-> API
```

### Proposed backend module boundaries

- `auth`: identity, credentials/session lifecycle, roles and permissions.
- `drivers`: driver profile, availability, capacity, vehicle, status policy.
- `orders`: order lifecycle, priority, pickup/drop-off, cancellation.
- `dispatch`: eligibility, scoring, assignment transaction, reassignment, decision audit.
- `tracking`: authorized location ingestion, freshness, retention, fleet projections.
- `analytics`: read models and operational aggregates.
- `settings`: tenant/workspace operational policy.
- `realtime`: authenticated rooms/events and snapshot resynchronization.
- `ml-integration`: versioned inference client, schema validation, timeout and fallback.

Controllers should translate HTTP concerns; services enforce use cases and transactions; repositories isolate persistence; validators parse untrusted input. Domain rules must not be duplicated across controllers and socket handlers.

## Authoritative state and consistency

- PostgreSQL is the implemented durable persistence foundation and becomes authoritative as each business endpoint is added.
- Assignment creation must use a transaction and database constraints/locking to prevent conflicting active assignments.
- Socket events announce committed changes; they do not become the source of truth.
- Reconnecting clients fetch a current snapshot or replay from a supported cursor/version.
- ML output is advisory. The backend validates eligibility and business invariants before persisting any assignment.
- External route/ML failures must use defined fallback behavior and must not corrupt order state.

## API and event contracts

The existing frontend expects an envelope like `{ data, meta? }` and `/api/v1` configuration. Before backend implementation:

1. Review existing TypeScript contracts with actual UI needs.
2. Define structured error codes, validation details, pagination, filtering, idempotency, and authorization behavior.
3. Generate or share contracts where practical without coupling the frontend to database models.
4. Version realtime event names/payloads or document compatible evolution.
5. Ensure events identify entity/version/time and support duplicate or out-of-order handling.

## Deployment boundaries — undecided

No deployment platform, queue, cache, cloud provider, mapping provider, auth strategy, or ML hosting model is selected in repository evidence. Decide these through a separate approved architecture phase based on FYP scope, budget, privacy, and operational needs.
