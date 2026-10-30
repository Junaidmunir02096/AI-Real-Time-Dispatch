# Phase 27 — Delivery Delay Risk

## Research question and method classification

**Question:** Can DispatchIQ identify active deliveries whose current deterministic delivery estimate exceeds, or is close to, the promised deadline using only data available at scan time?

The delivered method is **rule-based deadline risk**, not machine learning. It is versioned as `rule-based-deadline-v1` and reports a risk level (`low`, `medium`, `high`, or `unavailable`) rather than a probability or confidence score. It uses:

- Current order status (`assigned` or `in_transit`)
- Promised delivery deadline
- Current estimated delivery minutes
- Server scan time

The forecast is `scan time + estimated delivery minutes`. High risk means the forecast is after the deadline; medium risk means 30 minutes or less of buffer remains; low risk has more than 30 minutes of buffer. Missing or invalid inputs produce `unavailable` and never generate a fabricated alert.

## Data validation and ML blocker

The repository contains PostgreSQL order records and delivery-event structures, but no versioned historical export, data dictionary, provenance manifest, training pipeline, model artifact, calibration report, or held-out evaluation set. The frontend remains mock-composed by default. Existing development records are fictional seed/demo data and are not suitable evidence of real-world delay performance.

Consequently, no classifier was trained and no precision, recall, F1, calibration, or accuracy result is reported. A defensible ML phase requires an approved sanitized history containing, at minimum, prediction-time features and a later-known delivery label, with source labels separating real and simulated records.

Required future dataset checks:

1. Valid UTC requested, promised, dispatch, pickup, and delivery timestamps.
2. No negative or impossible durations and no labels derived from post-prediction fields.
3. Chronological train/validation/test split, grouped by order and preferably driver/day where correlated.
4. Missingness, duplicate, class-balance, geography, and time-window analysis.
5. Baselines: prevalence/rule baseline, global/segment rule, and deterministic ETA.
6. Precision, recall, F1, PR-AUC where appropriate, Brier/calibration, and false-positive/false-negative review.

## API and persistence

Protected dispatcher/admin endpoints:

- `GET /api/v1/delay-risks`
- `POST /api/v1/delay-risks/scan`
- `POST /api/v1/delay-risks/:predictionId/acknowledge`

Predictions are stored in `delay_risk_predictions` with organization and order ownership, prediction time, deadline, forecast, method/model version, explanation, suggested action, and acknowledgement actor/time. The current record is upserted per order; it is an operational projection, not an immutable experiment log.

Risk warnings use the existing `DELIVERY_DELAY` notification type. A 30-minute server-side cooldown and event deduplication key prevent repeated notification spam. Notifications are sent only to active administrators and dispatchers, after the prediction record is written. Acknowledgement is organization-scoped and CSRF-protected.

## Dashboard

The protected **At-Risk Deliveries** page shows order reference, deadline, forecast, risk level, explanation, suggested action, method/version, prediction time, and acknowledgement state. Mock mode is labelled through the existing simulated service boundary. The UI does not display a probability or imply trained ML.

## Verification

Passed:

- `backend`: `npm run db:validate`
- `backend`: `npm run db:generate`
- `backend`: `npm run typecheck`
- `backend`: `npm run build`
- `backend`: `npm run lint`
- frontend: `npm run build`
- isolated rule-engine tests: missing data, on-time, late, and explanation safety

Frontend lint retains four pre-existing warnings in unrelated Fleet, Public Tracking, Notification Center, and Driver Dashboard files.

Not run:

- ML training/evaluation: no approved historical dataset or model toolchain exists.
- Production inference service: no approved model artifact exists.
- End-to-end authorization/database alert integration tests: the repository has no dedicated Phase 27 API fixture yet.

## Limitations and next evidence gate

The fallback estimates from the current `estimatedDeliveryMinutes` field; it does not calculate a road-network ETA or consume live GPS. It should inform review, not automatically reassign orders or claim causal delay. Before enabling automatic recovery, add a real event producer/worker, transactional recovery commands, concurrency tests, and a validated dataset/model comparison.
