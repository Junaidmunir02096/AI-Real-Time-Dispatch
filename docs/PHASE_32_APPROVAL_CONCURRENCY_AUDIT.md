# Phase 32 — Approval Concurrency and Audit Verification

## Outcome

The guarded approval path now has automated evidence for both Milestone 1 acceptance items:

1. Two simultaneous approvals for one order produce exactly one `200` and one `409` with code `DISPATCH_CONFLICT`.
2. A successful approval persists one inspectable dispatch decision and the corresponding audit record.

## Concurrency behavior verified

`POST /api/v1/dispatch/orders/:orderId/approve` runs inside a serializable transaction with:

- an order `UNASSIGNED` and no-active-assignment check,
- an optimistic order `version` update,
- the partial unique index on active assignments,
- `P2002`, `P2028`, and `P2034` mapped to `409 DISPATCH_CONFLICT`.

The concurrency test asserts, after both requests settle:

| Invariant | Assertion |
| --- | --- |
| Response statuses | `[200, 409]` |
| Conflict code | `DISPATCH_CONFLICT` |
| Order state | `ASSIGNED` |
| Order version | exactly `+1` |
| Assignments | exactly one `APPROVED` assignment |
| Dispatch decisions | exactly one decision for the order |
| Decision fields | approval type, driver, policy version, score, actor user, factors |
| Audit records | exactly one `dispatch.guarded.assigned` for the assignment |

The same test still verifies that a `DRIVER` session receives `403` on the approval route.

## Audit persistence

A successful approval writes, in the same transaction:

- `dispatch_decisions`: `order_id`, `driver_id`, `actor_user_id`, `type = APPROVAL`, `score`, `pickup_eta_minutes`, `policy_version = workload-aware-v1`, `reason`, and `factors` containing the candidate score, pickup ETA, active order count, capacity, distance, location age, eligibility reasons, nearest-eligible winner, both policy versions, and `mode = manual`.
- `audit_logs`: action `dispatch.guarded.assigned`, entity type `assignment`, entity ID, request ID, order ID, driver ID, pickup ETA, policy version, nearest-eligible winner, and mode.

Preview requests continue to write `dispatch.guarded.previewed` with both policy winners. The separate audit test asserts the decision and both audit records, including the actor and request correlation ID.

`score` and `actorUserId` were previously omitted from the decision row; both are now persisted.

## Frontend conflict handling

- `BrowserApiError` status `409` produces an explicit "Dispatch conflict" notice that names the conflict and states the queue was refreshed.
- The queue reloads after any approval failure, so the losing dispatcher no longer sees a stale pending order.
- The approve button is disabled while a request is in flight, preventing an accidental duplicate submission from a double click.
- The server remains the authority; the disabled button is UX only.

## Verification

Passed:

```powershell
cd backend
npx tsx --test --test-concurrency=1 tests/dispatch-phase2.api.test.ts tests/dispatch-audit.api.test.ts
# 3 tests passed, 0 failed

npm run typecheck
npm run lint

cd ..
npm run lint
npm run build
```

The tests create isolated users, drivers, locations, and orders, and delete them in `finally` blocks. A follow-up query confirmed zero leftover test users, drivers, or `TEST-` orders.

## Limitations

- The UI conflict path is implemented but not covered by a browser/E2E test; no frontend test harness exists yet.
- Preview staleness (`expectedDriverId` / `expectedOrderVersion` returning `409` when the recommendation changed between preview and approval) is not part of this phase and remains open.
- The audit trail is inspected through Prisma Studio or SQL. No read-only audit API is exposed.
- Tests run against the local development PostgreSQL database; they must not be pointed at shared production data.
