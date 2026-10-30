# Phase 25 Readiness Backlog

This backlog is the implementation-oriented companion to [PRODUCT_READINESS_AUDIT.md](./PRODUCT_READINESS_AUDIT.md), [AI_CAPABILITY_MATRIX.md](./AI_CAPABILITY_MATRIX.md), and [TECHNICAL_DEBT.md](./TECHNICAL_DEBT.md).

## Release gates

### Gate 0 — Preserve the FYP baseline

- Keep all simulator/mock labels truthful.
- Keep fictional seed data isolated from production.
- Do not add a model claim, road-routing claim, or realtime claim without evidence.
- Resolve the local test fixture mismatch in an isolated database/fixture setup.

### Gate 1 — Durable operational slice

- Browser authentication and session restoration.
- Driver/order/dashboard reads from PostgreSQL.
- One safe mutation with backend authorization, CSRF, validation, audit, and error handling.
- Explicit mock mode for demo only; no silent fallback.

### Gate 2 — Dispatch correctness

- Assignment command with transaction/locking and database uniqueness.
- Eligibility reasons for availability, freshness, capacity, organization, and lifecycle.
- Concurrent approval, stale recommendation, retry, cancellation, and reassignment tests.
- Audit and notification after commit.

### Gate 3 — Realtime and recovery

- Versioned event envelope and authorized rooms.
- Client reconnect snapshot reconciliation.
- Duplicate/missing/reordered event tests.
- Durable incident scan job with cooldown and safe recommendation/action boundaries.

### Gate 4 — Operations assurance

- Encrypted backup/restore drill.
- Location and POD retention/deletion policy.
- Monitoring, alert thresholds, graceful shutdown, and runbooks.
- Representative load and query-plan evidence.

### Gate 5 — Research claim

- Reproducible seeded experiment runner.
- Nearest-driver and workload-aware baselines.
- Scenario-level metrics and failure logs.
- ML only if data/artifact/evaluation evidence exists.

## Recommended sequencing

1. P0 assignment approval and frontend REST vertical slice.
2. P0 backup/restore and P0 realtime synchronization.
3. P1 concurrency/privacy/POD/import integration.
4. P2 experiment runner and background incident scan.
5. P3 performance characterization.
6. Optional ML research after data governance approval.

No phase after this audit is implicitly authorized; each gate should be reviewed before the next implementation phase begins.
