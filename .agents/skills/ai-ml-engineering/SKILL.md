---
name: ai-ml-engineering
description: Use for DispatchIQ heuristics, optimization algorithms, datasets, feature engineering, ETA or delay prediction, model evaluation, FastAPI inference, explainability, experiments, and academically defensible FYP AI/ML claims.
---

# AI and machine learning engineering

## Trigger conditions

Load when a task mentions AI, ML, prediction, optimization, dispatch scoring, recommendation confidence, datasets, features, training, evaluation, FastAPI inference, model monitoring/versioning, experiments, research methodology, or performance claims.

## Purpose and scope

Make DispatchIQ's intelligent behavior technically honest, reproducible, and useful. The current repository contains deterministic mock recommendations and analytics only; no dataset, training pipeline, model artifact, inference service, optimizer evaluation, or measured accuracy exists.

Read [project context](../../../docs/PROJECT_CONTEXT.md), [architecture](../../../docs/ARCHITECTURE.md), and [development standards](../../../docs/DEVELOPMENT_STANDARDS.md). Load `dispatch-realtime-engine` for domain constraints and `testing-security` for evidence/privacy.

## Required engineering principles

- Start from a falsifiable research question, deployment-time data, and simple baseline.
- Keep safety/domain constraints outside probabilistic or heuristic ranking.
- Preserve data provenance, privacy, split integrity, reproducibility, and model/policy versions.
- Evaluate on unseen or repeated scenario evidence with task-appropriate metrics and error analysis.
- Prefer the simplest method that provides defensible value and bounded inference behavior.
- State uncertainty and negative results honestly; never fabricate data, metrics, or model capability.

## Workflow

1. Classify the proposed method and define the decision/prediction point.
2. Specify research question, users, constraints, baseline, metric, and acceptance threshold.
3. Audit data provenance, privacy, quality, temporal availability, and leakage risk.
4. Create reproducible splits/scenarios, preprocessing, seeds, and baseline implementation.
5. Train/tune or optimize using only permitted development evidence.
6. Evaluate once on held-out data or repeated seeded scenarios, then perform segment/error and sensitivity analysis.
7. Package versioned inference with validation, timeout, fallback, and domain enforcement when deployment is approved.
8. Document commands, artifacts, results, null findings, and threats to validity.

## Classify the method correctly

- **Rule-based policy:** explicit conditions, thresholds, or ordered rules.
- **Heuristic score:** hand-designed weighted factors used for ranking.
- **Optimization:** objective and constraints solved algorithmically; it may use no learned model.
- **Machine learning:** parameters learned from data to generalize to unseen cases.
- **Simulation:** generated environment used to compare policies; it is not real-world validation.

Do not call rules/optimization “trained AI,” heuristic scores “confidence,” or model output “probability” without calibration evidence. A strong FYP can combine optimization and ML if each contribution is named and evaluated separately.

## Required research questions

Before implementation, define:

1. What decision or prediction is being improved?
2. Who uses it, at what time, with which available data?
3. What simple baseline currently solves the task?
4. What metric represents operational/research value?
5. What constraints and harms must never be traded for score?
6. What data is real, simulated, derived, or unavailable?
7. What evidence would falsify the claimed improvement?

## Dataset quality workflow

### Provenance and scope

- Record source, collection/generation process, time range, geography, unit of observation, labels, license/consent, privacy constraints, and known biases.
- Mark every field as real, simulated, imputed, derived, or external.
- Create a data dictionary with type, units, null semantics, allowed range, and availability time.
- Never combine simulated and real records without preserving source and reporting metrics separately.

### Quality assessment

- Check duplicates, missingness, invalid coordinates/times, impossible durations/speeds, outliers, label consistency, class imbalance, drift over time/area, and correlated records.
- Verify labels are known only after the prediction point and are not proxies for the outcome.
- Protect driver/customer identity and exact location; minimize, pseudonymize, restrict, and define retention.
- Keep raw data immutable; version processed datasets and transformations.

### Split strategy and leakage

- Split by time for future ETA/delay claims when deployment predicts future operations.
- Group by order/route/driver/day as needed so related observations do not cross splits.
- Fit preprocessing only on training data.
- Prevent target leakage from actual arrival/delivery time, post-dispatch status, future GPS points, final route, and aggregates computed beyond prediction time.
- Keep the test set untouched until model/threshold decisions are complete.

## ETA prediction

Define target precisely, such as remaining minutes from dispatch or pickup to delivery. Useful candidate features may include route distance, route travel-time baseline, time/day, service area, stop/load count, order priority, location freshness, and weather/traffic only if legitimately available at inference time.

Required comparisons:

1. Global median ETA.
2. Segment median (for example distance band/service area/time band) if support is adequate.
3. Route-provider or deterministic travel-time baseline when available.
4. Simple interpretable regression.
5. More complex model only if it provides validated value.

Report MAE in minutes as a primary interpretable metric; include RMSE to expose large errors and median/percentile absolute error. Break down errors by distance, area, time, priority, and data source. Consider prediction intervals/quantiles if operational uncertainty matters.

## Delay-risk prediction

- Define delay threshold and prediction time before selecting features.
- Compare against prevalence, simple rule, and interpretable classifier.
- Report precision, recall, F1, PR-AUC (especially for imbalance), ROC-AUC where useful, confusion matrix, and calibration/Brier score for probability claims.
- Select thresholds from operational cost: missed delays versus false alarms.
- Do not report accuracy alone for imbalanced outcomes.

## Dispatch optimization and evaluation

- Encode hard eligibility/capacity/state constraints outside learned ranking.
- Define objective components and units: pickup ETA, lateness, route distance/time, utilization balance, priority, reassignment cost.
- Compare proposed policy with random eligible, nearest eligible, earliest-available/round-robin, and current heuristic baselines as applicable.
- Evaluate total/mean pickup time, on-time rate, unassigned orders, distance, workload balance, constraint violations, compute latency, and robustness under demand bursts.
- Use repeated seeded simulations/scenarios and report distribution/uncertainty, not one favorable run.
- Perform ablation/sensitivity analysis for important factors/weights.

## Experiment workflow

1. Write hypothesis, outcome, baseline, metric, constraints, and acceptance threshold before training/tuning.
2. Version code, dataset, split manifest, seed, environment, features, hyperparameters, and model artifact.
3. Build the simplest baseline end to end.
4. Train on training data; tune on validation/cross-validation only.
5. Evaluate the final selected approach once on held-out test data.
6. Perform segment and worst-case error analysis, leakage checks, and sensitivity/ablation.
7. Record negative/null results and limitations.
8. Produce a reproducible command/notebook pipeline without hidden manual steps.

Never fabricate, round deceptively, cherry-pick, or claim significance without appropriate analysis.

## Inference architecture

If a Python/FastAPI service is approved:

- Use versioned request/response schemas with units and feature timestamps.
- Load a pinned model artifact and preprocessing pipeline together; expose model/feature-schema version in responses.
- Validate all inputs and outputs. Reject or flag out-of-domain/missing/stale inputs according to policy.
- Apply authentication/service authorization, body/rate limits, timeout, and privacy-safe logging.
- Keep inference stateless; do not make it the authority for order/assignment state.
- Backend enforces eligibility/invariants and controls fallback.
- Define timeout/unavailable/invalid-output behavior: route heuristic or conservative baseline, reason code, and visible fallback status.
- Cache only when feature identity/freshness and privacy permit it.

## Explainability

- Prefer globally understandable baselines and feature documentation.
- For individual output, show factors based on actual model/method behavior; do not generate plausible-sounding reasons unrelated to the calculation.
- Include prediction value/units, model or policy version, input freshness, fallback state, and uncertainty where validated.
- Separate explanation from causal claim. Feature importance does not prove causation.
- Give dispatchers override controls and capture reason/outcome for later analysis without forcing blind acceptance.

## Common mistakes to avoid

- Starting with a complex model before defining target, baseline, or deployment-time data.
- Training and evaluating on the same or randomly leaked delivery records.
- Using generated data while claiming real operational accuracy.
- Optimizing proxy metrics that violate capacity, priority, or fairness constraints.
- Reporting only mean performance and hiding bad geographic/temporal segments.
- Saving a model without preprocessing, schema, dataset, and code versions.
- Letting inference failure block safe manual dispatch without fallback.
- Using LLM-generated explanations as evidence of model reasoning.

## Verification checklist

Required FYP research documentation:

- [ ] Problem statement, research question, hypothesis, and contribution.
- [ ] Related-work summary and rationale for chosen methods.
- [ ] Dataset provenance, dictionary, ethics/privacy, limitations, and source labels.
- [ ] Prediction/decision time and leakage analysis.
- [ ] Baselines, proposed method, features, objective/constraints, and hyperparameters.
- [ ] Train/validation/test or simulation design, seeds, and reproducibility instructions.
- [ ] MAE/RMSE or task-appropriate metrics with segment/error analysis.
- [ ] Baseline comparison, ablation/sensitivity, compute latency, and failure analysis.
- [ ] Model/policy versioning, inference contract, fallback, and monitoring proposal.
- [ ] Honest threats to validity and no fabricated results.

## Definition of Done

- Method classification and claims match the actual implementation.
- Data provenance, leakage prevention, reproducibility, privacy, and split strategy are documented.
- The proposed method beats or meaningfully complements relevant simple baselines on held-out/repeated evidence—or a null result is reported honestly.
- Metrics include operational interpretation and segment/error analysis.
- Inference is versioned, validated, bounded by domain invariants, and has a tested fallback.

## Expected output format

Report: **research question/method classification**, **data provenance and split**, **baselines**, **features/model or optimizer**, **metrics and error analysis**, **reproducibility evidence**, **inference/fallback behavior**, **experiments passed/failed/not run**, and **limitations/threats to validity**.
