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

`src/services/index.ts` is the composition root and intentionally selects mock services. The REST adapter maps typed requests to endpoints but cannot perform I/O without a concrete `ApiClient`. `RealtimeGateway` and event payload types are contracts only.

### UI architecture — implemented

- `AppLayout` owns responsive navigation and notification-modal state.
- Pages own route orchestration, filters, selected records, dialogs, and current local demo mutations.
- `src/components/ui` contains design primitives; domain directories compose those primitives.
- `src/styles/index.css` defines Tailwind v4 theme tokens for color, spacing, radius, and shadow.
- Analytics is route-level lazy loaded; other pages are eagerly imported.
- `FleetMap` is an accessible interactive simulation, not a mapping SDK.

### Current boundaries

| Boundary | Current status | Rule |
| --- | --- | --- |
| UI → services | Typed interfaces exist | Keep pages independent of HTTP/mock implementation details. |
| Services → transport | REST factory accepts `ApiClient` | Introduce a concrete client only with auth/error/retry design. |
| Realtime | Event map and gateway interface only | Do not claim Socket.IO support yet. |
| Persistence | None | Local/mock updates must remain labeled non-persistent. |
| Authentication | None | No route or action is protected. |
| AI/ML | None | Current recommendations are deterministic demo data. |

## Target system architecture — planned

The following is a direction for an approved backend/AI phase, not current code or a commitment to every technology.

```mermaid
flowchart TB
  WEB[React operations web app]
  MOBILE[Planned React Native driver app]
  API[Planned Express TypeScript API]
  RT[Planned authenticated Socket.IO gateway]
  DB[(Planned PostgreSQL + PostGIS)]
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

- PostgreSQL should become authoritative for durable operational state.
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
