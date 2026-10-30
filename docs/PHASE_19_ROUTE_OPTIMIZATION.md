# Phase 19 — Multi-stop route optimization

## Delivered scope

DispatchIQ now has a backend route-planning vertical slice and a dispatcher review surface:

- Assigned deliveries are grouped by driver.
- Pickup and drop-off coordinates are validated at the optimization boundary.
- Pickup-before-drop-off precedence is enforced.
- Driver capacity is enforced as a hard constraint.
- Promised delivery times are measured as deadlines; violations are reported, not hidden.
- Recommendations are persisted as `RoutePlan` and `RouteStop` records.
- Dispatchers can review and approve a route plan.
- Approval is transactional, version-checked, organization-scoped, and audited.
- Approval does not silently reorder assignments, change order status, or reassign a driver.

## Optimization method

The current implementation is a deterministic greedy heuristic (`greedy-deadline-v1`):

1. Start at the driver's authoritative current location.
2. Prefer the available stop with the earliest delivery deadline.
3. Break ties with geographic distance.
4. Permit a pickup only when vehicle capacity remains.
5. Permit a drop-off only after its pickup has been completed.

This is an explainable heuristic, not trained ML and not a proof of mathematical optimality.

## Travel-time source and fallback

No road-network provider or map SDK is currently installed or configured in the repository. The backend therefore uses a clearly labelled geographic baseline:

- Distance: Haversine geographic distance.
- Duration: a bounded 30 km/h fallback estimate.
- API/source label: `geographic-baseline-fallback`.
- `roadNetworkAvailable` is explicitly `false`.

The result must not be presented as a road route or live traffic ETA. A future provider adapter can supply a validated travel-time matrix without changing the route-plan approval contract.

## API

- `POST /api/v1/routes/drivers/:driverId/recommendation`
  - Authenticated admin/dispatcher only.
  - Requires CSRF protection.
  - Returns a proposed route plan with ordered stops, metrics, fallback source, computation time, and deadline violations.
- `POST /api/v1/routes/plans/:routePlanId/approve`
  - Authenticated admin/dispatcher only.
  - Requires CSRF protection and the current route-plan version.
  - Revalidates the driver's active assignments before approval.
  - Records an audit entry.

## Evaluation design

The route review surface exposes the existing assigned order sequence as the baseline and the recommended stop sequence as the proposal. Identical driver/order snapshots should be compared using:

- Total geographic distance in kilometres.
- Estimated duration in minutes.
- Deadline violation count.
- Capacity and precedence violations (must remain zero for a returned plan).
- Optimization computation time in milliseconds.

No production or real-road improvement claim is made. Real road comparison requires a selected provider, quota and timeout policy, route-matrix capture, and repeated seeded scenarios.

## Known limitations

- The frontend composition root still uses deterministic mock services, so the new review page is a labelled demo projection rather than a live REST client.
- The existing map is a simulated relative plot; it does not draw provider road geometry.
- There is no OR-Tools dependency or separate optimization service. Adding one requires an approved dependency/service decision and benchmark evidence.
- The current data model has no multi-stop sequence field on assignments; approved plans are durable route artifacts and do not alter assignment/order state.
- No authenticated route API integration test was added because seeded credentials are not available in the local environment. Pure optimizer tests cover precedence, in-transit handling, invalid coordinates, capacity, and deadline reporting.
