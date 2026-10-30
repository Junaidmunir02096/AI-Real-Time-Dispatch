# Phase 20 — Dispatch Exception and Recovery Engine

## Scope

DispatchIQ now has a deterministic, rule-based incident scan for operational disruptions. It is not a trained ML model and does not produce probabilities or calibrated confidence.

The scan evaluates:

- GPS freshness (10-minute incident threshold)
- Offline/off-duty drivers with active orders
- Deadline risk from the current deterministic delivery estimate
- Rejected assignments in the last 24 hours
- Workload at or above driver capacity
- Repeated delivery failures (two or more in 24 hours)
- Route-provider fallback/unavailability

Incidents use stable fingerprints such as `stale_gps:<driverId>` and are refreshed while open rather than duplicated. A resolved or dismissed incident can be recreated if the same condition returns.

## Recovery safety

Recommendations are persisted as proposed decisions and require dispatcher/admin approval. Approval currently records the operational decision and audit event; it does not pretend to execute unsupported side effects such as contacting a driver or changing an assignment.

`reassign_unpicked` is explicitly denied when the current order is `in_transit`. Picked-up parcels require a separate handover workflow. Recommendations are scoped to the authenticated organization and protected by role and CSRF middleware.

## UI and limitations

The Incident Center provides active incident review, severity, evidence explanation, impact estimate, and approve/reject controls. The mock composition root includes a clearly simulated stale-GPS incident for supervisor demonstration. Production scans use the protected backend route and authoritative database state.

The current engine does not yet execute contact, route recalculation, priority changes, or replacement-driver commands. Those actions should be implemented as separately authorized domain operations with concurrency checks before being automated.
