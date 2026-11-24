# Phase 31 — Dual-Policy Dispatch Comparison

## Outcome

The guarded dispatch preview and approval command now evaluate the same eligible driver set under two deterministic policies:

| Policy | Version | Ranking | Role |
| --- | --- | --- | --- |
| Nearest Eligible | `nearest-eligible-v1` | Pickup ETA ascending, then driver ID | Baseline for comparison only |
| Workload-Aware (DispatchIQ) | `workload-aware-v1` | `pickupEtaMinutes + activeOrderCount × 5` ascending, then pickup ETA, then driver ID | Approval policy |

Both rankings apply the identical hard eligibility gates defined in [Phase 28](PHASE_28_GUARDED_AUTONOMOUS_DISPATCH.md). The baseline never bypasses a gate and is never used for approval. Approval always assigns the top Workload-Aware candidate.

The dispatcher must be able to see both rankings before approving. The score is a heuristic rank where lower is better; it is not confidence or a calibrated probability.

## API contract

`POST /api/v1/dispatch/orders/:orderId/recommendation` and `POST /api/v1/dispatch/orders/:orderId/approve` return:

```jsonc
{
  "orderId": "uuid",
  "mode": "dry_run | manual | auto",
  "eligible": true,
  "assigned": false,
  "assignment": null,
  "reason": "At least one driver satisfies all guarded assignment constraints.",
  "policies": {
    "nearestEligible": {
      "policyVersion": "nearest-eligible-v1",
      "policyLabel": "Nearest Eligible",
      "candidates": [
        {
          "driverId": "uuid",
          "driverName": "Driver name",
          "pickupEtaMinutes": 2,
          "activeOrderCount": 2,
          "capacity": 3,
          "distanceKm": 1.0,
          "locationAgeSeconds": 30,
          "score": 12,
          "reasons": ["fresh_location", "within_capacity", "within_pickup_eta", "deadline_safe"]
        }
      ]
    },
    "workloadAware": {
      "policyVersion": "workload-aware-v1",
      "policyLabel": "Workload-Aware",
      "candidates": []
    }
  },
  "candidates": [],
  "ineligibleDrivers": [
    { "driverId": "uuid", "driverName": "Driver name", "reasons": ["location_stale"] }
  ],
  "scoreMeaning": "Lower score ranks eligible candidates; it is a heuristic rank, not a probability.",
  "policyComparisonNote": "Both policies apply the same hard eligibility gates. ..."
}
```

`candidates` remains the Workload-Aware ranking for backward compatibility with existing callers. `ineligibleDrivers` exposes why a driver was excluded, but the UI never treats an excluded driver as an approval option.

## Approval and audit behavior

- `POST /api/v1/dispatch/orders/:orderId/approve` continues to force `{ "dryRun": false, "mode": "manual" }`.
- A manual approval now records `mode: "manual"` instead of the previous hardcoded `"auto"`.
- `DispatchDecision.policyVersion` is `workload-aware-v1`; decision factors record the candidate score, pickup ETA, active order count, capacity, distance, location age, eligibility reasons, and the nearest-eligible top driver.
- Assignment audit details and the `DRIVER_ASSIGNED` delivery event record the approval policy version and mode.
- Previews record both policy winners in the audit details without mutating state.

## Frontend behavior

- `src/services/dispatch-service.ts` parses both policy rankings and rejects malformed responses.
- `src/components/dispatch/PolicyComparison.tsx` shows the approved policy and the baseline side by side, states each policy's ranking rule, and explicitly labels the baseline "Comparison only".
- When the policies disagree, the panel names both drivers and explains that DispatchIQ balances workload.
- Excluded drivers are listed in a keyboard-accessible disclosure with human-readable eligibility reasons.
- Layout stacks on small screens and uses two columns from the `md` breakpoint. No critical data is hidden on mobile.
- Mock mode includes one order where the policies disagree so the comparison is visible without a live backend.

## Evidence

Passed:

- `npx tsx --test tests/guarded-dispatch-engine.test.ts` — 5 tests: deterministic both-policy ranking, independent winners, hard-gate rejection, missing-data escalation, tie-breaking.
- `npx tsx --test --test-concurrency=1 tests/dispatch-phase2.api.test.ts tests/dispatch-audit.api.test.ts` — dual-policy response, concurrent approval conflict, decision and audit persistence against PostgreSQL. See [Phase 32](PHASE_32_APPROVAL_CONCURRENCY_AUDIT.md).
- `npm run typecheck` (backend, including Prisma client generation)
- `npm run lint` (backend and frontend)
- `npm run build` (frontend production build)

Not run / not yet implemented:

- Stale preview protection (`expectedDriverId` / `expectedOrderVersion` conflict handling) — planned for Week 2.
- Comparative on-time evaluation — belongs to Milestone 2, not this phase.

The driver handshake and realtime queue refresh planned for Week 2 are now implemented and verified; see [Phase 33](PHASE_33_DRIVER_HANDSHAKE_REALTIME.md).

## Limitations

- The pickup ETA remains a deterministic 30 km/h geographic baseline, not a road-network estimate.
- Policy weights (`5` minutes per active order) are fixed product defaults, not learned or calibrated values.
- Mock-mode candidates are illustrative and are labeled through the existing mock data source; they are not simulation results.
