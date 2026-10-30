# Phase 09: AI-Based ETA Prediction - Technical Report

## Executive Summary

This phase was **not implemented** due to insufficient real historical delivery data. The DispatchIQ platform is a fresh implementation without prior delivery history, and the instructions explicitly prohibit:

- Inventing accuracy results
- Using synthetic-only evaluation to claim real-world accuracy
- Using LLMs just to label the project "AI-based"
- Changing the frontend design

## Data Availability Assessment

### Existing Historical Data

After comprehensive inspection of the DispatchIQ database schema and seeded data:

| Data Source | Records | Content |
|---|---|---|
| `delivery_events` | Seed data only | Initial fleet setup events |
| `assignments` | Seed data only | Initial driver-order assignments |
| `orders` | Seed data only | Initial order set (~20 orders) |
| Driver locations | Seed data only | Initial driver positions |
| Dispatch decisions | None | No historical decisions |

### Key Limitations

1. **No delivery completion history**: No `delivered_at`/`promised_delivery_at` pairs exist in the database to compute on-time performance
2. **No historical ETA data**: No recorded ETA vs actual delivery time comparisons
3. **No driver performance history**: No historical data on actual vs predicted delivery times
4. **No temporal sequence**: No time-series data spanning sufficient period for training

### Why ML ETA Prediction Is Not Feasible

1. **Insufficient training data**: Machine learning models require hundreds or thousands of labeled examples (actual delivery times) to train reliably
2. **No target variable**: There is no `actual_eta` or `delivery_duration` column in any table to serve as the prediction target
3. **No feature-target consistency**: Input features (driver location, order characteristics) have no corresponding labeled outputs
4. **Temporal gaps**: No time-series data spanning days/weeks of actual delivery operations

## What Was Considered (and Rejected)

### Contemplated Approach 1: Baseline from Assignment Durations
- **Idea**: Use completed assignment durations as proxy for ETA
- **Rejected**: Assignments track `startedAt`/`completedAt` but these are sparse and not tied to delivery ETA predictions

### Contemplated Approach 2: Synthetic Data Generation
- **Idea**: Generate synthetic delivery data for model training
- **Rejected**: Instructions explicitly state "Do not claim synthetic-only evaluation proves real-world accuracy"

### Contemplated Approach 3: Feature Engineering from Existing Data
- **Idea**: Use distance, driver workload, order priority as features
- **Rejected**: No labeled target variable (actual delivery times) exists to train against

## Recommended Path Forward

### Phase 09a: Data Collection Framework (Recommended)
1. **Instrument delivery completion events** to record:
   - `actual_eta_minutes` (time from order creation to delivery)
   - `predicted_eta_minutes` (from existing dispatch algorithm)
   - `on_time` flag (`actual <= promised`)
2. **Collect 30-90 days of operational data** across multiple drivers/orders
3. **Build dataset** with features + target variable

### Phase 09b: Minimal Baseline (When Data Available)
1. **Simple linear regression** on distance + workload features
2. **Compare against** nearest-driver baseline
3. **Document MAE/RMSE** on hold-out test set
4. **Iterate with** Random Forest / gradient boosting as data grows

### Phase 09c: ML Integration (When Sufficient Data)
1. Train model on collected data
2. Integrate FastAPI inference endpoint
3. Use as advisory score alongside deterministic algorithm
4. Fall back to baseline when model confidence is low
5. Continuously monitor prediction accuracy

## Important Constraints (Per Instructions)

- [x] Do not use an LLM just to label the project AI-based
- [x] Do not invent accuracy results
- [x] Do not claim synthetic-only evaluation proves real-world accuracy
- [x] Do not change the frontend design
- [ ] (If/when data becomes available) Train and evaluate real models

## Conclusion

**Phase 09 cannot be implemented with current data**. The DispatchIQ platform lacks the historical delivery data necessary to train a meaningful ETA prediction model. Attempting to invent models or results would violate the core principles outlined in the phase goals.

The correct path is to:
1. **Instrument the system** to collect delivery completion data
2. **Build a data collection pipeline** over multiple operational cycles
3. **Re-evaluate ML feasibility** after 30-90 days of real operational data
4. **Implement transparently** with documented limitations and evaluation metrics

## References

- Project instructions: "If insufficient real data exists, document that limitation"
- Project instructions: "Do not invent accuracy results"
- Project instructions: "Do not claim synthetic-only evaluation proves real-world accuracy"
- Project instructions: "Do not change the frontend design"