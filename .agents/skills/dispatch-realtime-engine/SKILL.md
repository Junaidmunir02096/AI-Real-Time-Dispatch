---
name: dispatch-realtime-engine
description: Use for DispatchIQ driver availability, order lifecycle, assignment eligibility/scoring, GPS tracking, routes, Socket.IO events, synchronization, concurrency, reassignment, simulation, and dispatch audit behavior.
---

# Dispatch and realtime engineering

## Trigger conditions

Load for any task involving driver/order status, capacity, assignment or reassignment, recommendation factors, GPS/location, maps backed by real data, Socket.IO, state synchronization, route/travel-time estimates, dispatch simulation, concurrency, or operational audit logs.

## Purpose and scope

Protect dispatch correctness under concurrent and unreliable conditions. Separate hard eligibility and state invariants from ranking, optimization, ML, UI, and transport concerns. The current repository has simulated locations/recommendations and event interfaces only—no realtime server, authenticated client, route engine, or atomic assignment store.

Read [architecture](../../../docs/ARCHITECTURE.md) and [development standards](../../../docs/DEVELOPMENT_STANDARDS.md). Also load backend/frontend, AI/ML, UI/UX, and testing/security skills for the layers involved.

## Required engineering principles

- Durable backend state is authoritative; clients and sockets are projections.
- Hard safety/eligibility constraints are separate from ranking preferences.
- Commands are authorized and transactionally validated at execution time.
- Events describe committed state and are safe under duplication, delay, and reconnection.
- Location collection is minimized, freshness-aware, and privacy-controlled.
- Every recommendation, override, transition, and exception is explainable and auditable.

## Workflow

1. Define actor, command, current state, allowed transition, invariants, and failure semantics.
2. Identify authoritative records, transaction/locking needs, event consumers, and sensitive location data.
3. Specify eligibility, score meaning, freshness/capacity policy, and audit fields.
4. Design command and event contracts, including idempotency and version/reconnect behavior.
5. Implement domain policy before UI or transport-specific orchestration.
6. Commit durable state atomically, then publish events and update projections.
7. Test concurrency, stale input, duplicate/reordered events, disconnects, fallbacks, and forbidden transitions.
8. Report simulation versus real evidence and unresolved operational risks.

## Critical business invariants

These must be enforced at the authoritative backend/database boundary, not only in the UI:

1. An order has at most one conflicting active assignment.
2. A driver cannot receive an assignment when unavailable, unauthorized, stale beyond policy, outside capability/service constraints, or above capacity.
3. Assignment approval revalidates current eligibility; a recommendation is not a reservation.
4. Driver location updates require authenticated driver identity/device context and authorization for that driver.
5. Coordinates, timestamp, accuracy, and plausible movement are validated; older updates do not overwrite newer authoritative location.
6. Completed or cancelled deliveries cannot silently return to pending/in-transit states.
7. Reassignment after pickup requires an explicit authorized handover/exception process and audit trail.
8. Every accepted state transition and dispatch decision records actor/system, time, previous/new state, and reason/version.
9. Socket events are emitted only for committed state and never replace durable authority.
10. Reconnecting clients synchronize from authoritative backend state and tolerate duplicate, delayed, missing, and out-of-order events.

## Domain modeling

### Driver availability

Do not collapse availability into one mutable boolean. Evaluate:

- Account/authorization and active employment/registration state.
- Declared operational status (`available`, `on_trip`, `offline`, and future break/suspended states).
- Vehicle capability and capacity currently consumed/reserved.
- Location presence, timestamp/freshness, accuracy, and service area.
- Existing assignments and legal/business constraints.
- Device/connectivity state only as a signal; disconnect does not automatically prove driver unavailability.

Record why a driver is ineligible. Eligibility reasons should be stable codes plus user-readable explanations.

### Orders and delivery lifecycle

Define a state machine with allowed actor/command transitions rather than allowing arbitrary status patches. A candidate lifecycle might include `unassigned → assigned → accepted → at_pickup → picked_up → in_transit → delivered`, with explicit cancellation/failure/reassignment paths. Do not add states until product semantics are approved.

Each transition should define preconditions, authorized actors, timestamps, side effects, idempotency behavior, and forbidden regressions.

## Assignment workflow

1. Read an authoritative order snapshot and candidate driver snapshots.
2. Apply hard eligibility gates: order state, driver state, capacity, location freshness, service area, vehicle needs, active load, and permissions.
3. Estimate route/travel features with source and freshness.
4. Rank eligible candidates using an explainable versioned policy/algorithm.
5. Return recommendation ID/version, candidate, score meaning, factor values, data timestamps, and expiry—not a guaranteed assignment.
6. On approval, start a transaction and re-read/lock relevant order, driver, and active assignment state.
7. Revalidate all hard constraints; create assignment and update required states atomically.
8. Record decision/audit data, commit, then publish events.
9. Return conflict when snapshots are stale or another assignment won; let the client refresh/recommend again.

Prefer database uniqueness/partial constraints plus transaction locking or serializable logic appropriate to PostgreSQL. Application `find-then-create` checks alone are unsafe.

## Scoring and route estimation

- Hard constraints never become soft penalties that allow invalid assignments.
- Keep factors in interpretable units: pickup ETA minutes, remaining capacity, active stops, distance, priority impact, location age.
- Normalize/weight only with documented rationale and version the policy.
- A weighted heuristic score is not a probability. Avoid “96% confidence” unless calibrated and validated.
- Distinguish straight-line distance, route distance, travel-time estimate, and observed travel time.
- Use the Haversine formula only as an explicit geographic baseline, not road travel truth.
- External route estimates need timeout, cache/freshness policy, quota handling, and a documented fallback.
- Evaluate dispatch outcomes against simple baselines with the AI/ML skill.

## GPS and location rules

- Longitude: `[-180, 180]`; latitude: `[-90, 90]`; reject non-finite values.
- Require client event time and server receipt time; define clock-skew tolerance.
- Capture accuracy and source if available; avoid false precision.
- Define freshness per use case (display, eligibility, ETA) rather than one universal threshold.
- Detect impossible jumps/speeds as suspect; do not silently rewrite history.
- Apply server-side per-driver/device rate limits and payload limits.
- Throttle/coalesce browser broadcasts independently from durable ingestion so UI load does not dictate data loss.
- Retain only location detail needed for operations/research; restrict access and sanitize exports.

## Socket.IO architecture

### Connection and authorization

- Authenticate during handshake using the approved session/token strategy; never trust driver/user IDs in event payloads.
- Authorize room membership and each command/event. Rooms should derive from server-trusted workspace/user/driver identity.
- Limit origins, message size, event rate, and connection count as deployment requires.
- Handle token/session expiry and revoked access; disconnect or reauthenticate safely.

### Event contracts

Define direction and authority. Server events should generally include:

```ts
type EventEnvelope<T> = {
  eventId: string
  entityId: string
  entityVersion: number
  occurredAt: string
  data: T
}
```

Exact shape requires approved contracts. Event names/payloads need compatibility/version policy. Commands require acknowledgement with success or stable error; events should be idempotently consumable.

### Disconnect, reconnect, and synchronization

- Use bounded reconnection backoff with jitter and clear offline/reconnecting UI.
- Do not assume all events were received while disconnected.
- On reconnect, fetch a current authorized snapshot or replay from a supported cursor; reconcile by entity version/time.
- Ignore duplicate events and prevent older versions from overwriting newer state.
- Define presence separately from durable driver availability.
- Test server restart, network flap, delayed acknowledgement, duplicate event, missed event, and expired credentials.

## Safe reassignment and exceptions

- Before pickup: cancel/replace assignment atomically with reason and notifications.
- After pickup: require explicit exception/handover policy, custody confirmation, actors, and audit entries.
- Never delete assignment history to represent reassignment.
- Define what happens when driver rejects, times out, disconnects, vehicle fails, route becomes invalid, or order is cancelled.
- Keep manual override available to authorized dispatchers and record why algorithm advice was overridden.

## Simulation environments

- Use seeded, deterministic scenarios with an explicit simulated clock and reproducible events.
- Separate simulator identities/data from production and label the UI/source.
- Cover normal load, no eligible drivers, stale GPS, priority conflict, bursts, disconnects, route-provider failure, and concurrent approvals.
- Do not present simulation metrics as field performance.

## Common mistakes to avoid

- Treating a recommendation as a locked assignment.
- Trusting UI state or Socket.IO order for concurrency correctness.
- Broadcasting before transaction commit.
- Using socket connection status as driver availability.
- Accepting location payload identity, timestamps, or coordinates without validation.
- Replacing complete snapshots with incremental events without version/reconciliation logic.
- Hiding stale location, route fallback, or score semantics from dispatchers.
- Reassigning after pickup as an ordinary foreign-key update.

## Verification checklist

Required edge-case tests:

- [ ] Two dispatchers approve different drivers for one order simultaneously.
- [ ] Two orders attempt the final capacity slot for one driver.
- [ ] Driver becomes unavailable or location becomes stale after recommendation but before approval.
- [ ] Duplicate approval/request/event is retried.
- [ ] Order is cancelled/delivered while recommendation is open.
- [ ] Location is invalid, future-dated, older, duplicated, too frequent, or an impossible jump.
- [ ] Unauthorized user/device updates another driver or joins another workspace room.
- [ ] Socket disconnect/reconnect misses and reorders events; snapshot restores correct state.
- [ ] Server restarts after database commit but before/after broadcast.
- [ ] Route/ML provider times out or returns invalid data; fallback is visible and safe.
- [ ] Reassignment before and after pickup follows distinct policy and preserves history.
- [ ] Completed/cancelled status cannot regress through API, socket, retry, or stale client.

## Definition of Done

- State machines, eligibility, score meaning, freshness, capacity, and audit rules are explicit.
- Critical invariants hold under database-backed concurrency tests.
- Events are authenticated/authorized, committed-before-publish, version-aware, and reconcilable.
- Location privacy, retention, validation, and stale/offline UX are addressed.
- Failure, duplicate, reconnect, reassignment, and fallback scenarios are tested and reported.

## Expected output format

Report: **domain outcome**, **invariants/state transitions**, **eligibility and scoring semantics**, **transaction/concurrency design**, **event and synchronization contracts**, **privacy/failure behavior**, **tests passed/failed/not run**, and **remaining simulation or production limitations**.
