# DispatchIQ 2.0 Technical Debt Register

**Audit date:** 2026-10-30
**Purpose:** Prioritized risks and acceptance criteria for moving from FYP demonstration to controlled operational readiness.

## Prioritized implementation backlog

Complexity is relative engineering effort: **S**, **M**, **L**, or **XL**. Risk reflects the consequence of an incorrect implementation.

| Priority | Debt/capability | Business value | Dependencies | Complexity | Risk | Acceptance criteria |
|---|---|---|---|---|---|---|
| P0 | Authoritative dispatcher assignment approval | Prevent double assignment, capacity violations, and unsafe stale approvals. | Order/driver state contract, Prisma transaction/locking, audit model, API contract. | XL | High | Two simultaneous approvals produce one committed assignment and one stable conflict; unavailable/stale/over-capacity drivers are denied; audit records actor, version, reason, and outcome. |
| P0 | Frontend REST vertical slice | Make displayed operational state durable and authorized rather than demo-local. | Concrete API client hardening, CSRF/auth context, runtime DTO validation, backend endpoint parity. | L | High | Login, order list/create/cancel, driver list, and one mutation operate against PostgreSQL in a browser with loading/error/permission states; no silent mock fallback. |
| P0 | Backup/restore and recovery drill | Protect operational data and establish recoverability. | Production-like PostgreSQL, encrypted backup destination, isolated restore database, RPO/RTO targets. | M | High | A sanitized or approved non-production backup restores into an isolated database; migrations/integrity checks pass; measured RPO/RTO and runbook are recorded. |
| P0 | Realtime client synchronization | Prevent stale or divergent dispatcher/driver views. | Versioned event envelope, authoritative snapshot endpoint, client Socket.IO lifecycle. | L | High | Reconnect after missed/reordered/duplicate events fetches a current authorized snapshot; older versions cannot overwrite newer state; expiry/revocation closes access. |
| P1 | Assignment concurrency and lifecycle test matrix | Prove dispatch safety under realistic races. | P0 assignment command, representative PostgreSQL fixtures, deterministic clock. | M | High | Tests cover double approval, final capacity race, stale recommendation, cancellation during approval, duplicate retry, pre/post-pickup reassignment, and illegal regression. |
| P1 | Import/report frontend contract integration | Turn Phase 23 backend capability into a usable operational workflow. | P0 REST client, response validation, upload progress/limits. | M | Medium | Preview/confirm/history/report/export work in browser against API; unauthorized roles are denied; malformed/duplicate/formula cases are visible. |
| P1 | Location privacy and retention controls | Reduce exposure of sensitive driver movement data. | Purpose definitions, retention schedule, access audit, sanitized export policy. | M | High | Exact GPS access is role-limited and audited; stale/invalid/future/jump/rate-limit cases are tested; retention/deletion job is verified in non-production. |
| P1 | Backup-independent private POD storage lifecycle | Preserve evidence without public exposure or unbounded retention. | Durable private object storage or documented filesystem operations, malware/content scanning decision. | M | High | Evidence retrieval is authorized, content/type/size checked, storage is private, expiry/deletion policy is tested, and restore procedure is documented. |
| P1 | Operational monitoring and alerting | Detect failures before dispatchers/users report them. | Metrics/logging decision, deployment environment, alert thresholds. | L | Medium | Health/readiness, request errors/latency, DB pool, import jobs, notifications, socket connections, and fallback counts are measurable with alerts/runbook. |
| P2 | Deterministic experiment runner | Support academically defensible method comparison. | Scenario schema, fixed seed/clock, baseline policies, metric aggregation. | M | Medium | One command reproduces all eight scenarios and outputs raw/aggregate metrics for nearest, workload-aware, and recovery methods without real-world claims. |
| P2 | Real road travel provider integration | Improve ETA/distance usefulness without mislabelling geographic fallback. | Provider selection, quota/cost, timeout/cache policy, privacy review. | L | Medium | Response source/freshness is visible; provider failure falls back safely; quota/timeouts are tested; road metrics are separately reported. |
| P2 | Background incident scan and job execution | Detect disruptions without manual page refresh. | Durable job model/worker, idempotency, cooldown, observability. | L | Medium | Scheduled scan creates/refreshes deduplicated incidents, handles retries, records run outcome, and cannot execute unsafe reassignment implicitly. |
| P2 | Full notification producer coverage | Ensure important state changes reach the right recipients. | Authoritative assignment/action endpoints, event taxonomy, dedupe keys, realtime client. | M | Medium | Every supported transition emits one recipient-scoped notification after commit; preferences, retry, duplicate event, and reconnect behavior are tested. |
| P2 | Frontend quality harness | Reduce regression risk in growing UI. | Approved component/E2E/accessibility tool decision. | M | Medium | Critical auth/order/POD/tracking/import flows have deterministic browser tests and keyboard/accessibility checks; coverage is reported only if measured. |
| P3 | Load/performance characterization | Establish realistic operational limits. | Workload model, environment, thresholds, database plans. | M | Medium | p50/p95/p99 latency, error rate, throughput, DB pool, bundle/interaction and socket fan-out results are recorded for a stated environment. |
| P3 | ML ETA research | Support a genuine predictive contribution only if data justifies it. | Approved privacy-preserving dataset, split/evaluation plan, baseline, model artifact. | XL | High | Held-out temporal evaluation beats or meaningfully complements a baseline; features, leakage checks, artifact, fallback, and error segments are documented. |

## Deferred or unnecessary for current FYP

These are not required to make the current FYP defensible and should not be started without a concrete scope decision:

- React Native mobile application.
- Kubernetes, service mesh, Kafka, multi-region deployment, or microservice decomposition.
- Browser push notifications.
- PDF reporting when CSV satisfies the approved scope.
- Automatic reassignment of picked-up parcels without a custody/handover design.
- ML modelling without approved data and a baseline experiment.

## Known current code-quality debt

- Frontend mock/live composition remains a major source-of-truth ambiguity.
- REST client lacks mature timeout, abort, request correlation, CSRF integration, and runtime response validation.
- Several frontend lint warnings remain in existing pages/components.
- Backend full suite has a local seeded-driver fixture mismatch: 42 passed, 1 failed, 1 skipped in the last Phase 24 run.
- No frontend test runner, coverage tool, E2E harness, load harness, or backup verification script is configured.
