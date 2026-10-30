# Phase 28 — Guarded Autonomous Dispatch

## Outcome

DispatchIQ now has a guarded assignment command that supports:

- `DISABLED`, `RECOMMEND`, and `AUTO` policy modes
- Dry-run preview without assignment mutation
- Configurable maximum pickup ETA
- Configurable maximum active workload
- Configurable driver-location freshness
- Manual dispatcher escalation for ambiguous orders
- Explainable candidate ranking and eligibility reasons
- Serializable transaction execution
- Database-level prevention of multiple active assignments for one order

The command is available to authenticated administrators and dispatchers:

- `POST /api/v1/guarded-dispatch/orders/:orderId/preview`
- `POST /api/v1/guarded-dispatch/orders/:orderId/run` with `{ "dryRun": true|false }`

State-changing requests retain the existing CSRF protection.

## Hard eligibility gates

Automatic assignment requires:

1. The order is `UNASSIGNED` and has no active assignment.
2. Pickup coordinates and a future promised deadline are available.
3. Driver account is active, on duty, available, and authorized in the same organization.
4. Driver location exists and is within the configured freshness window.
5. Active assignments are below both driver capacity and configured workload limit.
6. Geographic pickup ETA is within the configured limit.
7. Pickup ETA plus the current estimated delivery duration does not exceed the promised deadline.

The geographic estimate is a deterministic 30 km/h baseline. It is not a road-network ETA and is not a probability.

Orders without enough evidence, stale locations, or no eligible candidate return an escalation result. The system never turns an ambiguous case into an automatic assignment.

## Transaction and concurrency design

Non-dry-run execution:

1. Re-reads the order, automation policy, drivers, locations, and active assignments inside a serializable PostgreSQL transaction.
2. Revalidates all hard gates.
3. Optimistically updates the order version from `UNASSIGNED`.
4. Creates a dispatch decision, assignment, delivery event, and audit record atomically.
5. Returns a conflict when another transaction wins, the order changes, or the database unique active-order index rejects a race.

The migration adds a partial unique index on `assignments(order_id)` for `approved` and `active` statuses. Picked-up/in-transit orders are never candidates for this command, so no post-pickup transfer is possible.

## Audit and explainability

Each preview, escalation, and assignment records the actor, request ID, policy version, candidate score, eligibility reasons, pickup ETA, and outcome. The ranking score is explicitly a heuristic rank where lower is better; it is not confidence or probability.

Manual cancellation and override remain separate authorized order/assignment operations. This phase does not automatically reassign existing packages or run an LLM.

## Evaluation plan

The implementation exposes the data needed for an identical-scenario comparison:

- Manual: dispatcher performs the existing approval path.
- Recommendation: preview mode records candidate reasoning without mutation.
- Guarded auto: run mode assigns only when all gates pass.

Future seeded simulation should record assignment latency, on-time completion, workload balance, invalid assignment count, and manual intervention rate with a fixed clock and random seed. No comparative performance result is claimed here because a repeatable scenario runner and representative evaluation fixture are not yet present.

## Verification

Passed:

- Prisma schema validation and client generation
- Guarded-dispatch migration deployment to local PostgreSQL
- Backend typecheck, build, and lint
- Frontend production build
- Guarded eligibility tests: eligible ranking, stale/over-capacity/deadline rejection, and missing-data escalation
- `git diff --check`

Frontend lint retains four pre-existing warnings in unrelated pages/components.

Not run:

- Two authenticated database commands racing against the same seeded order
- Full API authorization tests for the new routes
- End-to-end manual/recommend/auto comparison
- Production route ETA provider integration

These remain required before enabling AUTO in a production environment.
