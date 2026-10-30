# DispatchIQ AI Capability Matrix

**Audit date:** 2026-10-30
**Evidence rule:** A label, UI score, route heuristic, or incident rule is not called machine learning without learned parameters, data provenance, an artifact, and held-out evaluation.

## Summary

DispatchIQ currently contains deterministic algorithms and simulated/mock recommendations, not a trained AI/ML system. This is acceptable for an FYP if the contribution is described as explainable heuristic dispatch support and deterministic optimization. It is not acceptable to claim ETA model accuracy, ML confidence, or automatic AI dispatch.

## Capability matrix

| Capability | Classification | Method type | Current evidence | Missing for production/research claim |
|---|---|---|---|---|
| Nearest-driver baseline | Missing as a reproducible experiment | Baseline policy | No experiment runner or stored benchmark result found. Geographic distance utilities exist in route code. | Scenario manifest, eligible-driver policy, fixed seed, repeated runs, metrics. |
| Workload-aware dispatch | Mock-only / partial | Heuristic policy | Mock recommendations and dispatch preference types exist; no verified complete backend dispatcher command. | Versioned scoring policy, hard eligibility gates, approval transaction, audit, benchmark. |
| ML ETA-assisted dispatch | Missing | Machine learning | No dataset, training pipeline, artifact, inference service, or metrics found. | Provenance, target definition, temporal split, baseline MAE/RMSE, artifact, fallback, monitoring. |
| Multi-stop routing | Partially working | Greedy heuristic/optimization-like sequencing | `route-optimizer.ts` uses precedence, capacity, deadline ordering, Haversine distance, and fixed speed. | Road provider, objective definition, comparison against baselines, repeated scenarios, route-source telemetry. |
| Delay-risk prediction | Missing | Machine learning/classification | Incident engine has deterministic deadline-risk rules, not a learned predictor. | Label definition, leakage analysis, prevalence baseline, precision/recall/PR-AUC/calibration. |
| Disruption detection | Partially working | Rule-based policy | Incident engine detects stale GPS, offline, deadline, workload, failures, rejected assignments, and routing unavailable. | Durable event source coverage, scheduled execution, threshold validation, operational response metrics. |
| Recovery recommendation | Partially working | Rule-based decision support | Recommendations are explained, persisted, deduplicated, role-protected, and approval-recorded. | Authorized action executors, handover workflow, cooldown/idempotency, outcome measurement. |
| Automatic dispatch | Missing | Background automation | No worker/scheduler/queue or verified automatic assignment trigger. | Trigger policy, transaction-safe command, retries, conflict handling, kill switch, audit and monitoring. |

## What can be claimed academically

The defensible contribution is an explainable operations prototype combining:

- Explicit role and state constraints.
- Deterministic route sequencing with capacity and pickup/dropoff precedence.
- Rule-based disruption detection.
- Human-reviewed recovery recommendations.
- Secure persistence and audit boundaries.

The project may call these **intelligent dispatch-support heuristics** or **deterministic optimization**, but not trained AI, calibrated confidence, or predictive accuracy.

## Required future experiment design

### Research question

Under identical seeded scenarios, does the workload-aware deterministic policy improve lateness and balance relative to nearest eligible driver without increasing hard-constraint violations?

### Methods

1. Nearest eligible driver.
2. Workload-aware deterministic score.
3. Disruption-aware recovery policy after injected incidents.
4. ML ETA-assisted policy only if a real model is later trained and held out.

### Scenarios

Low demand, high demand, limited drivers, uneven availability, deadline pressure, driver offline, delayed pickup, and reassignment conflict.

### Metrics

- Average and p95 pickup ETA.
- Average and p95 delivery delay.
- On-time percentage.
- Total distance with source labelled as geographic or road.
- Workload standard deviation.
- Computation time.
- Unassigned orders and constraint violations.
- Recovery time from incident creation to approved/executed action.

### Reproducibility

Record a fixed seed, simulated clock, scenario manifest, policy version, weights, threshold values, package lockfiles, raw per-run metrics, and failure logs. Keep simulated records separate from any future real data.

## ML readiness gate

Do not begin with a complex model. First obtain approved, privacy-preserving data and define:

- Prediction point and target, such as remaining delivery minutes.
- Features available at prediction time only.
- Temporal/grouped train-validation-test split.
- Global/segment median and deterministic route baselines.
- MAE, RMSE, median absolute error, p95 error, segment error, and calibration if probabilities are used.
- Versioned preprocessing plus model artifact.
- Authenticated bounded inference with timeout and deterministic fallback.

Until these artifacts exist, ML-assisted dispatch remains **not implemented**.
