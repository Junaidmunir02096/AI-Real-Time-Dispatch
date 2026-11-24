# DispatchIQ project context

## Overview

DispatchIQ — AI Real-Time Dispatch & Operations Engine is a Final Year Project for coordinating delivery fleets. Its product goal is to help operations teams manage drivers and orders, review explainable assignment recommendations, monitor delivery progress, identify delays, and evaluate whether intelligent dispatch methods improve operational outcomes.

The current repository is an interactive **frontend prototype**, not a production dispatch platform. Simulated labels in the UI are intentional and must remain clear until real services exist.

## Core users

- **Fleet manager:** reviews fleet availability, utilization, and settings.
- **Dispatcher:** creates orders, reviews recommendations, and approves assignments.
- **Operations administrator:** manages driver/order records and operational configuration.
- **Driver (planned mobile user):** receives assignments and sends authorized status/location updates.
- **FYP evaluator/researcher:** reviews architecture, reproducibility, baselines, metrics, and limitations.

## Verified current implementation

### Installed stack

- React 19 and React DOM
- Vite 8
- TypeScript 7 configuration with no-emit build checking
- Tailwind CSS 4 through the Vite plugin
- React Router 7
- Lucide React icons
- Recharts
- Oxlint
- Express 5 backend foundation
- PostgreSQL 17 local Docker development option
- Prisma ORM, Prisma Client, and PostgreSQL adapter pinned to 7.10.1
- Zod runtime/environment validation
- Node.js test runner and Supertest backend tests

Version numbers describe the currently installed package manifest and may evolve; inspect `package.json` before relying on them.

### Existing functionality

- Routes for operations overview, live fleet, orders, dispatch center, drivers, analytics, settings, and not-found handling.
- Responsive sidebar/top bar and reusable UI primitives.
- Deterministic dashboards, analytics charts, filters, tables, dialogs, and form interactions.
- Driver and order create/edit/cancel/assignment interactions stored in local component or mock state.
- A simulated CSS fleet map with static marker coordinates; it is not a GIS map.
- Loading, error, empty, success/notice, and confirmation patterns in much of the UI.
- Domain types, service interfaces, API envelope/endpoint definitions, mock services, and a transport-injected REST adapter factory.
- Environment placeholders for data source, API base URL, and Socket URL.
- Versioned Express API infrastructure with security middleware, structured errors/logging, and `GET /api/v1/health`.
- PostgreSQL relational schema for organizations, users, drivers, current/location history, orders, assignments, delivery events, dispatch decisions, and audit logs.
- Reviewed initial migration, fictional idempotent development seed, database repositories, and database-backed integration tests.
- Argon2id password hashing, opaque PostgreSQL sessions, HttpOnly cookies, CSRF protection, login throttling, and ADMIN/DISPATCHER/DRIVER authorization foundations.
- React login and access-denied screens, in-memory authentication state, refresh restoration, protected dashboard routes, and logout.
- Authenticated PostgreSQL-backed APIs for driver CRUD/activation, order CRUD/cancellation/status history, and dashboard metrics, including pagination, filtering, sorting, optimistic versions, audit logs, and legal state validation.
- Database-backed driver onboarding: admins create a driver profile with a unique email, receive a one-time expiring invitation link, and drivers set their own password before entering the driver portal.
- Milestone 2 simulated delivery lifecycle: pickup/in-transit progression with `started_at`, simulated route waypoints with deadline risk, programmatic delivery completion with `delivered_at`, driver-capacity release, database-backed on-time rate, and a deterministic Nearest vs DispatchIQ lifecycle benchmark. See `docs/PHASE_34_SIMULATED_LIFECYCLE.md`.

### Current data flow

1. Pages call the `appServices` composition point.
2. `appServices` resolves to the authenticated REST adapter when `VITE_DATA_SOURCE=rest`; mock services are available only when mock mode is explicitly selected.
3. Mock services read deterministic datasets from `src/data` and are not a silent fallback for REST failures.
4. `useServiceResource` exposes loading, error, and resolved data.
5. The Dispatch Center is an implemented vertical-slice exception: its queue, recommendation, order creation, and approval use authenticated PostgreSQL APIs; the queue refreshes from versioned `order:status.updated` events, driver duty changes refresh the directory, and notification data uses the persisted notification API and Socket.IO event projection.
6. The Orders page and Driver Portal now use authenticated PostgreSQL APIs. Orders refresh from authoritative state after realtime status events; other page mutations remain local until migrated.
7. The Dashboard metric cards now consume the authenticated PostgreSQL dashboard aggregate endpoint in REST mode. The dashboard map, recommendation panel, and recent-delivery details remain explicitly empty until their dedicated persisted contracts are integrated.
8. The Fleet page consumes the authenticated fleet tracking snapshot, validates GPS coordinates and timestamps at the browser boundary, refreshes after Socket.IO reconnects, and labels online, stale, and offline locations separately.
9. Analytics consumes the authenticated operational report API in REST mode, supports bounded date ranges, displays persisted delivery/driver/dispatch/exception aggregates, and exports the authorized report as CSV.
10. Incident Center and At-Risk Deliveries consume authenticated PostgreSQL incident and rule-based delay-risk endpoints in REST mode. Scan, recovery decision, and acknowledgement commands include CSRF protection; duplicate recommendations and stale picked-up reassignment recommendations are rejected by the backend.
11. Automation Center consumes authenticated PostgreSQL automation policies and run history in REST mode. Policy updates, pause/resume, and emergency stop include CSRF protection, persist audit records, and use database uniqueness for retry-safe automation event keys. General company and notification settings remain local until their backend contracts are implemented.
12. Workspace Company, Dispatch, and Notification settings now use authenticated, organization-scoped REST endpoints backed by PostgreSQL. Settings mutations validate input, require CSRF, and create audit records; settings are restored after refresh.

`VITE_DATA_SOURCE=rest` activates the concrete authenticated HTTP adapter. REST failures are surfaced to the page rather than replaced with mock data. Socket.IO remains an event projection with authoritative REST refreshes.

The backend persistence, dashboard authentication, and driver/order/dashboard APIs are implemented. Dispatch Center, Orders, Drivers, Driver Portal, and notifications now consume backend data; the remaining operational pages still require incremental migration.

## Main domain entities

- Driver and `FleetDriver`
- Order, `DispatchOrder`, and `OperationsOrder`
- Assignment and assignment recommendation/reasons
- Driver and order statuses
- Geographic point and simulated fleet marker
- Fleet snapshot and dashboard overview
- Analytics report and date range
- Company, dispatch, notification, and workspace settings

The TypeScript source of truth is currently `src/types/dispatch.ts` plus service input contracts in `src/services/contracts.ts`. These frontend models are provisional until backend/domain contracts are jointly designed.

## Planned capabilities — not implemented here

- Dispatch recommendation/assignment and settings business REST endpoints
- PostGIS or another geospatial strategy if later query requirements justify it
- Expanded resource-level authorization as business endpoints are introduced
- Expanded Socket.IO tracking and operational events beyond order-status and notification projections
- Real geospatial map, route/travel-time provider, and location freshness processing
- Concurrency-safe assignment and complete order/driver state machines
- Python/FastAPI inference service
- ETA and delay-risk models, optimization algorithms, experiment tracking, and model registry/versioning
- React Native driver application
- Production observability, deployment, and operations

Planned choices require an approved architecture phase and may change after feasibility research. Their mention is not installation approval.

## FYP goals

1. Deliver a coherent operations workflow with clear mock/live boundaries.
2. Implement safe domain rules for drivers, orders, assignment, tracking, and delivery state.
3. Evaluate an explainable dispatch method against simple baselines using reproducible scenarios or data.
4. If sufficient data exists, evaluate ETA/delay prediction with honest train/validation/test methodology.
5. Demonstrate realtime synchronization and operational failure handling at an FYP-appropriate scale.
6. Document decisions, limitations, security/privacy considerations, and measurable results.

## Current limitations and risks

- Most operational pages still use mock services. Dispatch Center, Orders, Drivers, Fleet, Analytics, Incident Center, Delay Risk, Automation Center, Driver Portal, notifications, and Dashboard metrics are connected to authenticated backend APIs; order-status, notification, duty, and location refresh delivery are available through the authenticated Socket.IO server. Driver assignment acceptance/rejection, version-aware refresh, reconnect refresh, incident deduplication, automation run idempotency, and concurrent approval conflict handling are implemented and tested. Delay risk remains rule-based; ML code and the mobile app remain unimplemented.
- The Milestone 2 lifecycle benchmark is a deterministic synthetic simulation, not production evidence. Its assignment feasibility forecast does not include driver queue backlog, its workload metric is assigned-order count rather than concurrent load, and no statistical significance is claimed. See `docs/PHASE_34_SIMULATED_LIFECYCLE.md`.
- The admin/dispatcher order status endpoint accepts simulation-only `simulatedAt` and `driverLocation` fields. A production permission/environment gate and monotonic timestamp validation remain unimplemented.
- Backend API/repository tests exist; frontend component/E2E tests and coverage tooling do not.
- No Figma source, Figma URL, exported design specification, or comparison screenshots were found. The working frontend is the current visual reference until design evidence is supplied.
- The map is simulated and uses UI percentages rather than latitude/longitude rendering.
- Most operational pages still use mock services, but the Drivers directory, Orders page, Driver Portal, and driver onboarding flow are connected to PostgreSQL and survive browser refresh.
- Repeated hard-coded timestamps/date labels and zero coordinates are demo fixtures, not live data.
- No frontend error boundary, protected routes, session lifecycle, or server-state cache is implemented.
- API and Socket environment values can be configured even though no real clients consume them; UI and docs must not imply connectivity.
- PostgreSQL is locally configured on host port `5433` to avoid an existing service on `5432`; deployment/database hosting remains undecided.
- Accessibility has useful foundations, but needs formal keyboard, screen-reader, contrast, chart, and responsive verification.
- Large JSX expressions and minimal automated checks increase regression risk as the prototype grows.

## Product and data language

Use **simulated**, **mock**, **recommendation**, and **heuristic score** accurately. Reserve **live**, **real-time**, **prediction**, **probability**, and **AI/ML model** for implementations supported by evidence. Driver location data is sensitive operational/personal data and requires purpose limitation, authorization, retention rules, and sanitized research exports.
