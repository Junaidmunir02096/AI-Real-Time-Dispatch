# Phase 34 - Simulated delivery lifecycle and on-time measurement (Milestone 2)

## Scope

Milestone 2 extends the deterministic experiment runner and the authenticated order API so a seeded order can move through pickup, in-transit, waypoint risk evaluation, and programmatic delivery completion. It also verifies the database-backed on-time metric and compares Nearest Eligible with the DispatchIQ workload-aware policy over the same seeded scenarios.

All results below are synthetic and deterministic. They are not production measurements and no statistical significance is claimed.

## Implemented behavior

### 1. Pickup and in-transit progression

- The admin/dispatcher order status endpoint accepts an optional `simulatedAt` timestamp and `driverLocation`.
- `POST /api/v1/orders/:orderId/status` with `status: "in_transit"`:
  - updates the assignment to `ACTIVE` and records `started_at`;
  - sets the driver to `ON_TRIP`;
  - writes a location-history row and current driver location at the pickup point (or the supplied location);
  - writes an `IN_TRANSIT` delivery event;
  - increments the order version through the existing optimistic update.
- The driver portal still requires delivery proof before a driver can mark an order delivered. The programmatic path is restricted to the admin/dispatcher route.

### 2. Waypoints and delay-risk evaluation

- `backend/src/simulation/experiment-runner.ts` generates four route waypoints at 25%, 50%, 75%, and 100% of the pickup-to-drop-off leg.
- Each waypoint records `offsetMin`, `remainingMin`, `forecastDeliveryMin`, `slackMin`, `delayAppliedMin`, and `isLateRisk`.
- An optional `transitDelayMin` and `transitDelayAtFraction` simulate an unexpected mid-route delay. Waypoints before the delay remain on time; waypoints at and after it recompute the forecast and flip to late risk. This is covered by the test `Waypoint ETA flips to late risk after an unexpected mid-route delay`.
- The persisted At-Risk Deliveries API remains the existing rule-based forecast (`now + estimated_delivery_minutes`) over `ASSIGNED` and `IN_TRANSIT` orders. The API test verifies that an in-transit order with a breached promised deadline appears as `high` risk with `orderStatus: "in_transit"` and a forecast delivery timestamp.

### 3. Programmatic delivery completion

`POST /api/v1/orders/:orderId/status` with `status: "delivered"` and `simulatedAt`:

- sets `orders.delivered_at` to the simulated timestamp;
- marks the assignment `COMPLETED` and records `completed_at`;
- releases driver capacity by setting the driver to `AVAILABLE` when no other active assignment remains;
- writes the drop-off location and a `DELIVERED` delivery event;
- keeps the audit entry, including `simulated: true`.

The existing delivery-proof endpoint remains the driver-facing completion path and is covered by `tests/delivery.api.test.ts`.

### 4. Database-backed on-time metric

`backend/src/repositories/dashboard.repository.ts` evaluates delivered orders with:

```sql
COUNT(*) FILTER (WHERE "delivered_at" <= "promised_delivery_at")
```

over delivered orders where both timestamps are present. The controlled API test creates 10 delivered orders (8 on time, 2 late) in an isolated organization and asserts:

- 10 evaluated deliveries;
- 8 on-time deliveries;
- exactly 80.00% on-time rate.

### 5. Comparative full-lifecycle benchmark

The same seeded scenarios, drivers, and order list are run under Nearest Eligible, Workload-Aware Guarded (DispatchIQ), and the supplementary Disruption Recovery policy. The lifecycle includes pickup travel, transit, waypoint risk, delivery completion, and driver availability.

Latest aggregate results from `backend/docs/experiments/latest_benchmark.json`:

| Policy | Avg pickup ETA (min) | On-time rate | Mean delay (min) | Workload imbalance (std dev) | Unassigned | Total distance (km) |
|---|---:|---:|---:|---:|---:|---:|
| Nearest Eligible | 3.2 | 74.2% | 7.2 | ±1.38 | 0 | 191.9 |
| Workload-Aware Guarded (DispatchIQ) | 3.7 | 86.7% | 1.0 | ±0.61 | 0 | 211.5 |
| Disruption Recovery (supplementary) | 3.8 | 87.5% | 1.0 | ±0.61 | 0 | 212.7 |

Scenario-level results:

| Scenario | Policy | Delivered / total | On-time | Mean delay | Workload imbalance |
|---|---|---:|---:|---:|---:|
| Low Demand | Nearest | 4/4 | 100% | 0 | ±0.40 |
| Low Demand | Workload-aware | 4/4 | 100% | 0 | ±0.40 |
| High Demand | Nearest | 16/16 | 81.3% | 3.8 | ±1.33 |
| High Demand | Workload-aware | 16/16 | 81.3% | 0.6 | ±0.40 |
| Limited Drivers | Nearest | 8/8 | 87.5% | 1.5 | ±1.96 |
| Limited Drivers | Workload-aware | 8/8 | 75.0% | 1.3 | ±1.96 |
| Uneven Availability | Nearest | 8/8 | 50.0% | 17.1 | ±2.73 |
| Uneven Availability | Workload-aware | 8/8 | 100% | 0 | ±0.49 |
| Deadline Pressure | Nearest | 10/10 | 40.0% | 28.7 | ±2.10 |
| Deadline Pressure | Workload-aware | 10/10 | 50.0% | 5.5 | ±0.63 |
| Driver Offline | Nearest | 8/8 | 100% | 0 | ±0.80 |
| Driver Offline | Workload-aware | 8/8 | 100% | 0 | ±0.49 |
| Delayed Pickup | Nearest | 8/8 | 75.0% | 1.8 | ±0.49 |
| Delayed Pickup | Workload-aware | 8/8 | 87.5% | 0.3 | ±0.49 |
| Reassignment Conflict | Nearest | 10/10 | 60.0% | 4.8 | ±1.26 |
| Reassignment Conflict | Workload-aware | 10/10 | 100% | 0 | ±0.00 |

## Model assumptions and limitations

- The experiment runner is a deterministic, sequential queue model. Orders are processed in seeded order; a driver can start the next pickup only after the previous delivery completes (`availableAt` and `requestedOffsetMin` are respected).
- Assignment feasibility uses the driver's current-position pickup ETA plus the order's estimated transit time. It intentionally does not include the driver's queue backlog, so an assigned order can still finish late when the driver has earlier deliveries. This is how the benchmark produces late outcomes; it is a simulation assumption, not a production ETA model.
- Driver capacity is released when the simulated delivery completes. Workload imbalance is the population standard deviation of assigned-order counts per driver, not concurrent active load.
- The At-Risk Deliveries API is still rule-based; waypoint risk is simulated in the offline experiment runner and is not persisted as a progress forecast.
- `simulatedAt` and `driverLocation` are accepted on the admin/dispatcher status endpoint without a production-only permission or environment gate. This is suitable for the FYP simulation but should be hardened before production use.
- The 80% controlled test set is a metric verification fixture; it is not a model-accuracy claim.
- No statistical significance test or confidence interval is produced. Results should be reported as deterministic synthetic benchmark outputs.

## Verification

Commands run on 2026-11-24:

```text
cd backend
npm run typecheck
npm run lint
npx tsx --test --test-concurrency=1 tests/simulation-lifecycle.test.ts tests/experiment-runner.test.ts
npx tsx --test --test-concurrency=1 tests/simulation-lifecycle.api.test.ts
npx tsx --test --test-concurrency=1 tests/dispatch-phase2.api.test.ts tests/delivery.api.test.ts
npm test
npm run experiment
```

Observed outcomes:

- Backend typecheck: passed.
- Backend lint: passed.
- Simulation tests: 8 passed, 0 failed.
- Lifecycle API test: 1 passed, 0 failed (10 evaluated / 8 on-time / 80%).
- Dispatch and delivery regression tests: 3 passed, 0 failed.
- Full backend suite: 74 passed, 0 failed.
- Frontend lint (`npm run lint` at repository root): passed.
- Frontend production build (`npm run build` at repository root): passed.
- Experiment runner regenerated the single canonical artifact at `backend/docs/experiments/latest_benchmark.json`.

## Files changed

- `backend/src/simulation/experiment-runner.ts`
- `backend/src/services/order.service.ts`
- `backend/src/controllers/order.controller.ts`
- `backend/src/validators/order.validators.ts`
- `backend/tests/experiment-runner.test.ts`
- `backend/tests/simulation-lifecycle.test.ts`
- `backend/tests/simulation-lifecycle.api.test.ts`
- `backend/docs/experiments/latest_benchmark.json`
- `docs/PHASE_34_SIMULATED_LIFECYCLE.md`
- `docs/PROJECT_CONTEXT.md`
