# Phase 26 — AI Automation Control Center

## Delivered

DispatchIQ now has a PostgreSQL-backed Automation Center for six operational workflows:

- New-order dispatch recommendation
- Safe automatic order assignment
- Delay-risk monitoring
- Offline-driver detection
- Recovery recommendation
- Daily operational summary

Each workflow has an explicit `DISABLED`, `RECOMMEND`, or `AUTO` policy, pause state, retry limit, and audited update history. Automation runs use a unique organization/workflow/event key so repeated events do not create duplicate executions. Runs record their trigger reason, mode, attempt, outcome, and failure/dead-letter status.

The web dashboard is protected by the existing administrator/dispatcher role boundary and CSRF controls. It exposes policy configuration, pause/resume, emergency stop, execution history, and manual review context. Mock mode is labelled as simulated.

## Safety boundaries

Automatic order assignment is rejected with a conflict response until a verified transactional assignment command is available. The current handlers do not mutate orders, assignments, driver state, or incidents. `RECOMMEND` therefore records a recommendation requiring operational approval rather than pretending to perform the action.

The `shouldFail` request field is a deterministic test hook and is honored only when `NODE_ENV=test`; it cannot force a failure in other environments. It should be removed from the public contract when dedicated integration fixtures replace it.

## Persistence and processing model

The implementation uses PostgreSQL policy and run records because the repository has no durable worker or queue infrastructure and no new dependency was approved for this phase. The current API trigger performs one bounded synchronous handler attempt. A failed run is marked `FAILED` until its configured attempt limit is reached, then `DEAD_LETTER`; there is not yet a delayed worker retry scheduler.

Before enabling production `AUTO` behavior, add:

1. A durable worker or queue with lease/visibility timeouts.
2. Actual domain handlers wired to order, incident, driver, and reporting events.
3. Transactional state transitions and post-commit event publication.
4. Retry backoff, dead-letter replay, and operator recovery controls.
5. Integration tests for organization isolation, concurrent duplicate events, emergency stop races, and authorization.

## Verification

Passed:

- `backend`: `npm run db:validate`
- `backend`: `npm run db:generate`
- `backend`: `npm run typecheck`
- `backend`: `npm run build`
- `backend`: `npm run lint`
- `backend`: `npm run db:migrate:deploy` (local PostgreSQL)
- frontend: `npm run build`

Frontend lint completed with four pre-existing warnings in Fleet, Public Tracking, Notification Center, and Driver Dashboard files; no warning originated in the Automation Center implementation.

The full backend suite retains the previously documented local fixture mismatch: the repository expects three seeded drivers while the local database contains four. This is not presented as a Phase 26 pass.
