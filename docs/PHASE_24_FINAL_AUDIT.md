# Phase 24 — FYP evaluation, security and final engineering audit

**Audit date:** 2026-10-30
**Repository:** DispatchIQ
**Evidence standard:** This report distinguishes implemented code, simulated behavior, planned interfaces, and checks that were not run. Synthetic or deterministic behavior is not presented as real-world validation.

## 1. Executive conclusion

DispatchIQ is a strong FYP prototype with a PostgreSQL-backed Express foundation, authenticated browser sessions, role middleware, delivery evidence, tracking links, route planning, incident detection, notifications, bulk imports, and operational reporting. The frontend remains mock-composed for operational screens, however. The repository does not contain a trained ETA/dispatch model, dataset, model artifact, inference service, experiment runner, or real road-routing provider.

The defensible academic claim is therefore:

> DispatchIQ demonstrates a typed React operations prototype and a partially integrated, security-conscious backend foundation with deterministic, explainable dispatch-support services. It does not yet demonstrate measured ML improvement, production realtime synchronization, real-world route accuracy, or production deployment readiness.

No verified high-priority vulnerability was fixed during this audit. The most important follow-up risks are the incomplete frontend-to-backend migration, missing concurrency/reconnect evidence for dispatch, absent backup/restore execution evidence, and lack of an actual experimental evaluation pipeline.

## 2. Scope and evidence boundaries

Reviewed:

- React/Vite frontend, service contracts, mock composition, routing, PWA additions, and UI build/lint.
- Express/TypeScript API, Prisma schema/migrations, PostgreSQL repositories, authentication, authorization, delivery evidence, tracking, imports, reports, incidents, routes, and Socket.IO server.
- Existing backend tests, route optimizer tests, incident tests, environment validation, migration state, dependency manifests, and documentation.
- Repository file search for datasets, notebooks, model artifacts, inference services, backup/restore scripts, and experiment tooling.

Not available in the repository:

- A production deployment or production database.
- A trained model or real operational dataset.
- A real map/road-network provider.
- A frontend component/E2E/accessibility test runner.
- A load-test, backup/restore, or Socket.IO reconnect harness.
- Mobile-device test evidence.

## 3. Feature classification

| Capability | Classification | Evidence and qualification |
|---|---|---|
| React dashboard layout, routes, responsive primitives | Fully implemented and build-verified | Mock data remains the default composition. |
| PostgreSQL/Prisma schema and migrations | Fully implemented and locally verified | Migration deployment reported no pending migrations on the local database. |
| Authentication, sessions, CSRF, role middleware | Partially implemented | Backend negative API tests exist; browser production/session lifecycle testing is incomplete. |
| Driver/order/dashboard REST modules | Partially implemented | Backend persistence and API tests exist; operational frontend pages do not consume them by default. |
| Proof of delivery and failed delivery records | Partially implemented | Server validation, private evidence storage, ownership rules, and tests exist; deployment/storage retention operations are not proven. |
| Public tracking links | Partially implemented | Opaque hashed tokens and sanitised DTOs exist; public production rate-limit and expiry operations need deployment verification. |
| Route optimization | Partially implemented | Deterministic greedy deadline heuristic with Haversine fallback; not road-network optimality. |
| Exception/recovery engine | Partially implemented | Rule-based detection and decision recording exist; approval does not execute contact, reassignment, or route actions automatically. |
| Notifications | Partially implemented | Persistent records and user rooms exist; browser client/reconnect reconciliation is incomplete. |
| Bulk CSV import/reporting | Partially implemented | Validation, duplicate policy, transactional import, history, reports, and formula-safe export exist; frontend REST integration requires end-to-end verification. |
| Socket.IO transport | Partially implemented | Authenticated server and rooms exist; no verified client subscription/reconnect/snapshot workflow. |
| ML ETA or delay model | Not implemented | No dataset, training code, artifact, inference service, evaluation, or model registry found. |
| Real road routing/GIS | Not implemented | Geographic distance and fixed-speed fallback are explicitly labelled as a fallback. |
| Production backup/restore | Not implemented in evidence | Documentation may describe a plan, but no backup and restore run was available for this audit. |
| React Native driver application | Not implemented | Driver PWA work is web-only and is not a mobile application. |

## 4. Experimental evaluation

### 4.1 Research question and falsifiable claim

**Question:** Under the same seeded operational scenarios, does a workload-aware deterministic policy reduce lateness and workload imbalance compared with nearest eligible driver while preserving hard constraints?

**Required baselines:**

1. Nearest eligible driver using the same geographic estimate.
2. Workload-aware deterministic policy using documented factors and hard eligibility gates.
3. ML ETA-assisted policy only if a trained model and held-out evaluation exist.
4. Disruption-aware recovery policy, evaluated separately because it responds to incidents rather than initial assignment alone.

The repository currently contains no experiment runner or stored result table. Consequently, no numerical comparison is reported here.

### 4.2 Scenario matrix

The following scenarios are required for a future reproducible run:

| Scenario | Required perturbation |
|---|---|
| Low demand | Fewer orders than eligible driver capacity. |
| High demand | More orders than available capacity, with unassigned-order count recorded. |
| Limited drivers | Remove eligible candidates while retaining deadlines. |
| Uneven availability | Concentrate orders near one driver and vary availability/freshness. |
| Deadline pressure | Mix promised timestamps and measure lateness. |
| Driver offline | Remove a driver during the run and record affected orders. |
| Delayed pickup | Add pickup delay before delivery sequencing. |
| Reassignment conflict | Compete approvals or make a recommendation stale before approval. |

Use a fixed seed, simulated clock, immutable scenario manifest, identical driver/order inputs, and a separate output file for every policy. Mark every record as simulated; do not combine it with production data.

### 4.3 Metrics and reporting format

Report mean and distribution (median, p95 where meaningful) for:

- Pickup ETA in minutes.
- Delivery delay in minutes.
- On-time delivery rate.
- Total geographic or road distance, clearly labelled by source.
- Workload balance, such as standard deviation of active loads.
- Dispatch computation time.
- Recovery time from incident creation to approved operational decision.
- Unassigned orders and hard-constraint violations.

The route optimizer currently measures geographic distance, fixed-speed fallback duration, deadline violations, and computation only at unit-test scale. Those outputs are not a comparative benchmark.

### 4.4 ML status

No trained model exists in the repository. There are no model artifacts (`.pt`, `.pkl`, `.joblib`, `.onnx`), datasets, notebooks, training scripts, inference service, feature schema, split manifest, or evaluation results. ML ETA-assisted dispatch is therefore **not run** and must not be described as a result or contribution.

### 4.5 Reproducibility protocol

A defensible future experiment should version:

- Scenario manifest and generated seed.
- Policy versions and all weights/thresholds.
- Simulated clock and event schedule.
- Dataset provenance and privacy transformation.
- Node/runtime/package lockfiles.
- Raw metrics and aggregation script.
- Failure/constraint logs, not only successful assignments.

## 5. Final architecture

```mermaid
flowchart TB
  Browser[React/Vite operations browser]
  PWA[Driver web/PWA surface]
  Pages[Pages and reusable UI primitives]
  Services[Typed AppServices composition]
  Mock[Deterministic mock services]
  Rest[REST adapter factory]
  API[Express /api/v1]
  Auth[Session auth + CSRF + role middleware]
  Domain[Controllers, validators, services]
  Prisma[Prisma Client]
  DB[(PostgreSQL)]
  RT[Authenticated Socket.IO server]
  Private[Private POD evidence storage]

  Browser --> Pages --> Services
  PWA --> Pages
  Services --> Mock
  Services -. optional adapter .-> Rest --> API
  API --> Auth --> Domain --> Prisma --> DB
  Domain --> Private
  RT --> Auth
  RT --> DB
```

**Current truth:** `Services` resolves to mock services in the frontend composition root. The REST adapter and Socket.IO server do not prove a complete live browser workflow.

## 6. Database ER diagram

```mermaid
erDiagram
  ORGANIZATION ||--o{ USER : contains
  ORGANIZATION ||--o{ DRIVER : owns
  ORGANIZATION ||--o{ ORDER : owns
  USER ||--o| DRIVER : may_represent
  DRIVER ||--o{ LOCATION_HISTORY : records
  DRIVER ||--o{ ASSIGNMENT : receives
  ORDER ||--o{ ASSIGNMENT : has_history
  ORDER ||--o{ DELIVERY_EVENT : records
  ORDER ||--o| PROOF_OF_DELIVERY : has
  ORDER ||--o{ TRACKING_TOKEN : exposes
  ORDER ||--o{ AUDIT_LOG : affects
  ORDER_IMPORT_JOB ||--o{ ORDER : creates
  ORGANIZATION ||--o{ ORDER_IMPORT_JOB : owns
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ NOTIFICATION_PREFERENCE : configures
  DRIVER ||--o{ ROUTE_PLAN : assigned
  ROUTE_PLAN ||--o{ ROUTE_STOP : contains
  ORGANIZATION ||--o{ INCIDENT : owns
  INCIDENT ||--o{ RECOVERY_RECOMMENDATION : offers
```

The exact field-level contract remains the Prisma schema and API DTOs; this diagram is a domain overview rather than a migration specification.

## 7. Use-case diagram

```mermaid
flowchart LR
  Dispatcher((Dispatcher))
  Admin((Admin))
  Driver((Driver))
  Customer((Customer))
  Dispatcher --> (Create and import orders)
  Dispatcher --> (Review and approve recommendations)
  Dispatcher --> (Plan routes)
  Dispatcher --> (Review incidents)
  Dispatcher --> (Review reports and exports)
  Admin --> (Manage drivers and settings)
  Admin --> (Review delivery evidence)
  Driver --> (Submit delivery proof or failure)
  Driver --> (View assigned work)
  Customer --> (View public tracking link)
```

## 8. Critical sequence diagrams

### Authentication and protected command

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Express API
  participant D as PostgreSQL
  B->>A: Login credentials
  A->>D: Verify password and create hashed session
  A-->>B: HttpOnly cookie and CSRF token
  B->>A: Protected command + CSRF header
  A->>D: Resolve session, role, organization
  A->>D: Validate and commit domain change
  A-->>B: Safe DTO or stable error
```

### Intended safe dispatch approval

```mermaid
sequenceDiagram
  participant UI as Dispatcher UI
  participant API as Dispatch API
  participant DB as PostgreSQL
  UI->>API: Recommendation approval/version
  API->>DB: Transaction: lock and reread order/driver
  API->>DB: Revalidate state, capacity, freshness, authorization
  alt valid
    API->>DB: Create assignment and audit decision
    API-->>UI: Committed assignment
  else stale/conflict
    API-->>UI: 409 conflict; refresh recommendation
  end
```

This is the required target contract. The current repository does not provide a complete dispatch approval API proving this sequence end to end.

## 9. Security and OWASP ASVS-oriented review

### Positive controls verified in code/tests

- Argon2id password hashing and opaque hashed session tokens.
- HttpOnly cookie session design with configurable SameSite and production HTTPS-origin validation.
- CSRF checks for cookie-authenticated state-changing requests.
- Role middleware with tested `403` behavior for unauthorized authenticated users.
- Organization-scoped repository queries in implemented backend modules.
- Zod request/environment validation.
- Private POD evidence storage with media/size/magic-byte validation.
- Opaque hashed public tracking tokens with expiration/revocation support.
- CSV row/size limits, duplicate policy, transactional import, and formula-injection-safe export.
- PostgreSQL uniqueness/check constraints and optimistic version checks where implemented.
- Helmet, CORS allowlist, rate limits, request IDs, structured errors, and health/readiness foundations.

### Findings and residual risk

| Priority | Finding | Status/impact |
|---|---|---|
| High | Frontend operational pages still use mock services by default; a successful UI interaction is not proof of durable backend authorization or persistence. | Open integration risk; use explicit demo labelling and complete one vertical slice before production claims. |
| High | No verified concurrent dispatch approval test against a dispatch command API. | Open correctness risk; implement transaction/locking tests before enabling live assignment. |
| High | No verified backup and restore execution. | Open recoverability risk; test encrypted backup, restore to isolated database, integrity checks, and RPO/RTO. |
| Medium | Socket.IO server rooms/authentication exist, but no client reconnect/snapshot reconciliation test was found. | Open synchronization risk; events may be missed without authoritative resync. |
| Medium | Location retention/deletion policy is not demonstrated as an executed control. | Privacy risk; define purpose-specific retention, access audit, and sanitized export policy. |
| Medium | No load or representative performance benchmark. | Capacity claims are unsupported. |
| Low | Frontend lint has four existing warnings involving effect state updates and hook dependencies. | Regression/maintainability risk; not a demonstrated security issue. |

No security certification or OWASP ASVS compliance claim is made. The table is a risk review, not a penetration test.

## 10. Verification evidence

### Passed

- `backend`: `npm run db:validate`
- `backend`: `npm run db:migrate:deploy` — no pending migrations on local PostgreSQL at `localhost:5433`
- `backend`: `npm run typecheck`
- `backend`: `npm run build`
- `backend`: `npm run lint`
- `frontend`: `npm run build`
- Frontend and backend production dependency audits: `npm audit --omit=dev --audit-level=high` — zero vulnerabilities reported
- Focused Phase 23 tests: CSV parsing/formula safety/report validation, 4 passed
- Existing route optimizer, incident, delivery, environment, health, auth, and API tests passed within the suite

### Failed

- `backend`: `npm test` — 42 passed, 1 failed, 1 skipped.
- Failure: `tests/repositories/database.repositories.test.ts` expects 3 seeded drivers but the current local database returns 4. This is a local fixture/database-state mismatch already known before this audit; it was not hidden or silently corrected.

### Not run

- Frontend component tests, E2E tests, and automated accessibility tests: no approved runner is configured.
- Concurrent assignment race tests: no complete live dispatch approval API/test harness is present.
- Socket.IO reconnect, missed-event ordering, server restart, and snapshot reconciliation tests: no verified browser client workflow/test harness.
- Backup/restore: no safe isolated backup artifact and restore environment was provided; destructive/reset operations were not performed.
- Mobile phone and desktop browser manual matrix: no browser/device test session was available in this audit.
- Load/performance benchmark: no workload thresholds, harness, or representative deployment environment.
- Real-world dispatch comparison: no operational dataset.
- ML ETA evaluation: no model or dataset exists.

## 11. Supervisor demo checklist

Use a clearly labelled fictional development environment:

1. Start PostgreSQL and apply migrations.
2. Seed the fictional development organization.
3. Start the backend and verify liveness/readiness.
4. Start the frontend in mock/demo mode and state that operational screens are simulated unless a verified REST composition is used.
5. Sign in with a development role; demonstrate denied access for an unauthorized role.
6. Show driver/order/dashboard workflow and explain which state is local/mock versus durable.
7. Demonstrate POD validation and failed-delivery controls without uploading real personal data.
8. Demonstrate an opaque public tracking link and show that GPS, phone, and internal scores are not exposed.
9. Demonstrate route planning as a deterministic geographic fallback, not road-network optimality.
10. Demonstrate incident detection and explain that approval records a decision; it does not silently reassign or contact a driver.
11. Demonstrate notification history and import/reporting validation with sanitized fictional CSV data.
12. Show the architecture, ER diagram, experiment limitations, and the failed local fixture test honestly.
13. Do not claim ML accuracy, real-time production behavior, real road distance, backup recoverability, or production readiness.

## 12. Future React Native scope

The mobile phase should begin only after the backend command and tracking contracts are stable:

- Authenticated driver session/device registration and revocation.
- Assigned-order snapshot and version-aware synchronization.
- Explicit state-transition commands with offline queue/idempotency policy.
- Location permission, foreground/background policy, accuracy/freshness validation, throttling, and purpose-based retention.
- POD capture with private upload progress, retry, and duplicate protection.
- Reconnect snapshot reconciliation and safe stale-event handling.
- Native accessibility, low-connectivity UX, battery policy, crash/observability, and store privacy disclosures.

The app must not become a second source of truth; PostgreSQL-backed backend commands remain authoritative.

## 13. Recommended Phase 25 priorities

1. Resolve the local seed/test fixture mismatch in an isolated test database or fixture setup, rather than weakening the assertion.
2. Complete one authenticated frontend REST vertical slice and remove ambiguity around mock/live mode.
3. Implement and integration-test transactionally safe dispatch approval with concurrent conflicts and capacity races.
4. Add Socket.IO client synchronization from authoritative snapshots and reconnect tests.
5. Execute an isolated encrypted backup/restore drill and record RPO/RTO evidence.
6. Build a deterministic simulation runner for the scenario matrix before making comparative FYP claims.
7. Only then assess whether ethically sourced operational data supports an ETA model; otherwise present deterministic methods as the contribution.
