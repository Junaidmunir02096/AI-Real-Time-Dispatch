# Phase 33 — Driver Handshake and Realtime Verification

## Outcome

Milestone 1's driver handshake and realtime loop is now complete and verified:

1. A driver can accept or reject an approved assignment through the portal API.
2. Both commands are concurrency-safe, audited, and publish a versioned order-status event only after the transaction commits.
3. The dispatcher queue subscribes to realtime order/duty events and reconciles against authoritative state instead of trusting the event payload.
4. Authenticated Socket.IO handshakes and event delivery are covered by an integration test.

## Handshake transitions

| Command | Precondition | Committed effect | Realtime event |
| --- | --- | --- | --- |
| Accept | Assignment is `APPROVED` and belongs to the authenticated driver | Assignment `ACTIVE`, order `ASSIGNED`, both versions incremented | `order:status.updated` `{ orderId, status: assigned, version }` |
| Reject | Assignment is `APPROVED` and belongs to the authenticated driver | Assignment `REJECTED`, order `UNASSIGNED`, both versions incremented | `order:status.updated` `{ orderId, status: unassigned, version }` |
| Duplicate accept | Assignment already `ACTIVE` | `409 ALREADY_ACCEPTED` | none |
| Duplicate reject | Assignment already `REJECTED` | `409 ALREADY_REJECTED` | none |
| Unknown assignment | No approved/active assignment for this driver and order | `404 NO_ACTIVE_ASSIGNMENT` | none |

The command reads the assignment, then performs a conditional update:

```ts
transaction.assignment.updateMany({
  where: { id, organizationId, status: AssignmentStatus.APPROVED },
  data: { status: AssignmentStatus.ACTIVE, version: { increment: 1 } },
})
```

Only one concurrent request can move `APPROVED -> ACTIVE`. The loser gets `0` rows and receives `409`, so two simultaneous accepts cannot both succeed. The same guard protects rejection.

`order.service` remains the only path for `IN_TRANSIT` and `DELIVERED`; accept/reject do not change the driver's operational status, so the system does not broadcast a duty event that disagrees with the database.

## Audit trail

Both commands write an audit row inside the same transaction and use the request correlation ID:

| Action | Entity | Details |
| --- | --- | --- |
| `driver.assignment_accepted` | `assignment` | order ID, driver ID, previous status, new status, order status, order version |
| `driver.assignment_rejected` | `assignment` | order ID, driver ID, previous status, new status, order status, order version |

The existing `ASSIGNMENT_ACCEPTED` / `ASSIGNMENT_REJECTED` notifications to admins and dispatchers are unchanged and are published after commit.

## Realtime contract

- Handshake: session cookie is validated by `authenticateSession`; invalid or missing sessions receive `connect_error` and join no room.
- Rooms are server-derived: `organization:<id>`, `user:<id>`, and `driver:<driverId>`.
- Events are emitted after commit by the controller: `order:status.updated` for accept, reject, approval, and delivery transitions; `order:status.updated` is also emitted after guarded approval.
- Events carry `orderId`, `status`, and the authoritative order `version`.
- The dispatcher page ignores events whose version is not newer than the version it already knows (`shouldRefreshForOrderEvent`) and then reloads the authoritative queue, recommendation, and driver directory. Refreshes are coalesced with a 250 ms debounce so bursty events do not create a request storm.
- Reconnects trigger the same refresh path, so a missed event cannot leave a stale queue.
- Driver Portal already refreshes on `order:status.updated` with the same version guard.

## Verification

Passed:

```powershell
cd backend
npx tsx --test --test-concurrency=1 tests/dispatch-phase2.api.test.ts tests/dispatch-audit.api.test.ts tests/realtime.api.test.ts
# 5 tests passed, 0 failed

npm run typecheck
npm run lint

cd ..
npm run lint
npm run build
```

Covered by tests:

- Unauthenticated Socket.IO connection is rejected with `Authentication required`.
- Authenticated driver and admin sockets connect with session cookies.
- Accept emits `order:status.updated` `{ status: assigned, version: previous + 1 }` to the driver.
- Reject emits `order:status.updated` `{ status: unassigned, version: previous + 1 }` to the dispatcher room.
- Guarded approval emits `order:status.updated` after commit.
- Two simultaneous accepts for a fresh `APPROVED` assignment produce exactly one `200` and one `409 ALREADY_ACCEPTED`, with the assignment ending `ACTIVE` at version `2`.
- Accept and reject audit rows exist with the acting driver and correct entity IDs.
- Test fixtures are removed in `finally` blocks; the realtime server and HTTP listener are closed.

## Limitations

- Socket.IO broadcasting is in-process only. No Redis adapter, durable outbox, or replay cursor exists, so a server restart can drop events. Clients recover by reloading authoritative snapshots on reconnect.
- The dispatcher realtime path is verified at the contract level and through the shared client helper; there is still no browser/E2E test harness.
- Events are not persisted or replayable. Delivery is best-effort; version-guarded snapshot reload is the recovery mechanism.
- Stale preview protection (`expectedDriverId` / `expectedOrderVersion` returning `409` when the recommendation changed between preview and approval) remains open and is not part of this phase.
