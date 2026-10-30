# Phase 30 — Performance and Reliability Optimization

## Scope and environment

This phase used the local Windows development environment, the repository's
existing Vite build, Node test runner, Express app, and PostgreSQL instance at
`localhost:5433`. No production traffic, mobile device, browser profiler, or
representative 10/50/100-driver simulation was available, so the measurements
below are local engineering evidence only.

The application still composes mock frontend services by default. The backend
database and API checks therefore measure real backend infrastructure where
explicitly stated, while UI data-volume behavior is not a production workload
measurement.

## Baseline measurements

### Frontend production build

Command:

```text
npm run build
```

Baseline local run:

- Wall time: **6,294 ms**
- Main JavaScript chunk: **501,200 bytes**
- Analytics route chunk: **391,984 bytes**
- Vite warning: a chunk exceeded the 500 kB warning threshold

The main chunk contained all eagerly imported operational pages, including
orders, drivers, fleet, incidents, automation, imports, route planning, delay
risk, and Copilot pages.

### Backend liveness

The following local benchmark issued 20 sequential requests to
`GET /api/v1/health/live` through Supertest:

- p50: **11.47 ms**
- p95: **33.57 ms**
- maximum: **165.04 ms**
- error rate: **0%**

These values include local Supertest/Express harness overhead and are not a
production SLA or network latency claim.

### Database and API inspection

The backend already bounds the main list queries with page size and page
offset, and uses organization-scoped indexes and bounded relation includes.
Orders and drivers use a transaction for list/count operations. The inspected
queries do not perform per-row application queries (no identified N+1 pattern).

The local environment did not include the `psql` executable, so PostgreSQL
`EXPLAIN (ANALYZE, BUFFERS)` output was not captured. No index migration was
invented without query-plan evidence.

## Change made

### Route-level frontend code splitting

Operational pages that were previously eagerly imported are now loaded through
React `lazy()` at route boundaries:

- Driver dashboard
- Public tracking
- Fleet
- Orders
- Dispatch
- Drivers
- Settings
- Route planning
- Incident center
- Imports and reports
- Automation center
- Delay risks
- Operations Copilot

The existing Analytics lazy boundary is preserved. A stable loading skeleton is
used while route chunks load. No service contracts, data ownership, or
workflow behavior changed.

### After measurement

After code splitting:

- Wall time: **8,295 ms** in the measured local run
- Main JavaScript chunk: **371,001 bytes**
- Analytics route chunk: **392,057 bytes**
- Additional route chunks are now loaded on demand

The main chunk decreased by **130,199 bytes (26.0%)**. The build took longer in
this single local run, so the change is reported as an initial-load payload
optimization, not a general build-speed improvement. Repeated browser
measurements on representative devices are still needed.

## Reliability review

Existing controls verified by inspection:

- Separate liveness and readiness endpoints
- Database connection pool maximum and connection timeout configuration
- Request duration/status/request-ID structured logs
- Authentication, organization scoping, role checks, CSRF protection, and API
  rate limiting
- Serializable guarded-dispatch transaction and database uniqueness constraint
- Bounded Socket.IO payload size and reconnection attempts
- Socket authentication and organization/user/driver room authorization
- Bounded database list queries and deterministic pagination

No new background queue or retry mechanism was added because the repository
does not currently have a durable worker runtime. No backup/restore test was
claimed because a configured backup target and restore environment were not
available.

## Performance budgets for the next measured environment

These are proposed acceptance budgets for a repeatable staging benchmark, not
results:

| Area | Proposed budget | Required evidence |
|---|---:|---|
| Initial main JS compressed transfer | <= 180 kB | Browser network trace on target desktop/mobile |
| Route chunk load after navigation | <= 250 ms p95 on staging LAN | 30 navigations per route |
| Read-only API p95 | <= 300 ms | 100 authenticated requests, representative DB |
| Guarded dispatch p95 | <= 500 ms | 100 valid and conflict scenarios |
| API error rate | < 1% | Same benchmark, excluding deliberate 4xx cases |
| Socket event delivery p95 | <= 250 ms | Authenticated multi-client staging test |
| Reconnect snapshot recovery | <= 2 s p95 | Network flap/reconnect test |

Budgets must be revisited after deployment topology, device class, and workload
are fixed.

## Tests and checks

Passed:

- `npm run build`
- `npm run lint` (existing warnings remain)
- `git diff --check`
- Local 20-request liveness benchmark with 0% errors

Not run:

- Browser performance trace and React Profiler session
- 10/50/100-driver and 50/250/500-order workload simulation
- PostgreSQL `EXPLAIN ANALYZE` (local `psql` unavailable)
- Concurrent guarded-dispatch benchmark
- Socket.IO latency/fan-out benchmark
- Backup and restore test
- Mobile-device measurement

## Remaining limitations

- The frontend still uses mock services by default, so data-fetching waterfalls
  and real list payload sizes were not measured.
- The backend has no durable job worker to benchmark or recover.
- Socket.IO is implemented for authenticated transport paths, but no load or
  reconnect benchmark was available.
- The local database fixture contains the known driver-count mismatch in the
  broader backend suite; this phase did not alter fixtures or production data.
- Build output contains a large Analytics chunk and should be evaluated with
  route usage and browser traces before further chart optimization.
