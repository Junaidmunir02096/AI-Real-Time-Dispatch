"""
Reproducible training and evaluation pipeline for DispatchIQ Delivery ETA prediction.

Data provenance:
  - Source: synthetic_simulation_v1 (seeded deterministic operational delivery simulator).
  - Unit of observation: one assigned delivery leg from dispatch/pickup to dropoff.
  - All features are strictly available at prediction time (no post-dispatch leakage).
  - Split strategy: chronological 70% train / 15% validation / 15% held-out test.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

SEED = 42
MODEL_VERSION = "eta-gbr-v1"
FEATURE_SCHEMA_VERSION = "v1"
DATASET_SOURCE = "synthetic_simulation_v1"

FEATURE_COLUMNS = [
    "distance_km",
    "driver_active_orders",
    "order_priority_code",
    "hour_of_day",
    "is_weekend",
    "vehicle_type_code",
]

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
ARTIFACTS_DIR = ROOT_DIR / "artifacts"


def generate_synthetic_deliveries(n_samples: int = 3000, seed: int = SEED) -> pd.DataFrame:
    """Generate a chronologically ordered synthetic delivery dataset with realistic operational dynamics."""
    rng = np.random.default_rng(seed)
    start_time = datetime(2026, 9, 1, 6, 0, tzinfo=timezone.utc)

    timestamps = [start_time + timedelta(minutes=int(i * 18 + rng.integers(0, 12))) for i in range(n_samples)]
    hours = np.array([ts.hour for ts in timestamps])
    is_weekend = np.array([1 if ts.weekday() >= 5 else 0 for ts in timestamps])

    distance_km = np.round(rng.gamma(shape=2.2, scale=4.2, size=n_samples).clip(0.6, 38.0), 2)
    driver_active_orders = rng.integers(0, 5, size=n_samples)
    order_priority_code = rng.choice([0, 1, 2], size=n_samples, p=[0.6, 0.28, 0.12])
    vehicle_type_code = rng.choice([0, 1, 2], size=n_samples, p=[0.55, 0.35, 0.10])

    # Non-linear operational travel-time dynamics (traffic peaks, load queueing, vehicle speed)
    is_morning_peak = ((hours >= 8) & (hours <= 10)).astype(float)
    is_evening_peak = ((hours >= 17) & (hours <= 20)).astype(float)
    peak_multiplier = 1.0 + (0.28 * is_morning_peak + 0.36 * is_evening_peak) * (1.0 - 0.35 * is_weekend)

    # Speed in km/h: motorcycle faster in traffic, truck slower
    base_speed_kmh = np.where(vehicle_type_code == 0, 31.0, np.where(vehicle_type_code == 1, 26.0, 22.0))
    effective_speed_kmh = base_speed_kmh / peak_multiplier

    travel_minutes = (distance_km / effective_speed_kmh) * 60.0
    # Handling + queue delay per active order, mitigated slightly by urgent priority
    handling_minutes = 4.5 + 3.2 * (driver_active_orders ** 1.15) - 1.1 * (order_priority_code == 2)
    # Interaction: long distance + peak hour + truck adds extra congestion penalty
    congestion_penalty = 0.08 * distance_km * (is_morning_peak + is_evening_peak) * (1 + 0.4 * vehicle_type_code)

    noise = rng.normal(loc=0.0, scale=1.8 + 0.12 * distance_km, size=n_samples)
    actual_delivery_minutes = np.round((travel_minutes + handling_minutes + congestion_penalty + noise).clip(4.0, 180.0), 2)

    return pd.DataFrame(
        {
            "dispatched_at": [ts.isoformat() for ts in timestamps],
            "distance_km": distance_km,
            "driver_active_orders": driver_active_orders,
            "order_priority_code": order_priority_code,
            "hour_of_day": hours,
            "is_weekend": is_weekend,
            "vehicle_type_code": vehicle_type_code,
            "actual_delivery_minutes": actual_delivery_minutes,
            "data_source": DATASET_SOURCE,
        }
    )


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    errors = np.abs(y_true - y_pred)
    return {
        "mae_minutes": round(float(np.mean(errors)), 3),
        "rmse_minutes": round(float(np.sqrt(np.mean((y_true - y_pred) ** 2))), 3),
        "median_ae_minutes": round(float(np.median(errors)), 3),
        "p95_ae_minutes": round(float(np.percentile(errors, 95)), 3),
    }


def haversine_baseline_predict(df: pd.DataFrame) -> np.ndarray:
    """Deterministic fixed-speed baseline (28 km/h + 6 min handling)."""
    return (df["distance_km"].to_numpy() / 28.0) * 60.0 + 6.0


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    df = generate_synthetic_deliveries()
    dataset_path = DATA_DIR / "synthetic_deliveries.csv"
    df.to_csv(dataset_path, index=False)

    n = len(df)
    train_end = int(n * 0.70)
    val_end = int(n * 0.85)

    train_df = df.iloc[:train_end].copy()
    val_df = df.iloc[train_end:val_end].copy()
    test_df = df.iloc[val_end:].copy()

    x_train, y_train = train_df[FEATURE_COLUMNS], train_df["actual_delivery_minutes"].to_numpy()
    x_val, y_val = val_df[FEATURE_COLUMNS], val_df["actual_delivery_minutes"].to_numpy()
    x_test, y_test = test_df[FEATURE_COLUMNS], test_df["actual_delivery_minutes"].to_numpy()

    # 1. Global median baseline
    global_median = float(np.median(y_train))
    median_test_pred = np.full_like(y_test, fill_value=global_median, dtype=float)

    # 2. Deterministic fixed-speed baseline
    haversine_test_pred = haversine_baseline_predict(test_df)

    # 3. Interpretable linear baseline (Ridge)
    ridge_pipeline = Pipeline([("scaler", StandardScaler()), ("model", Ridge(alpha=1.0, random_state=SEED))])
    ridge_pipeline.fit(x_train, y_train)
    ridge_test_pred = ridge_pipeline.predict(x_test)

    # 4. HistGradientBoostingRegressor tuned on validation set
    best_model = None
    best_val_mae = float("inf")
    best_params: dict[str, float | int] = {}

    for max_depth in (4, 6):
        for learning_rate in (0.05, 0.1):
            candidate = HistGradientBoostingRegressor(
                max_depth=max_depth,
                learning_rate=learning_rate,
                max_iter=200,
                random_state=SEED,
            )
            candidate.fit(x_train, y_train)
            val_mae = float(np.mean(np.abs(y_val - candidate.predict(x_val))))
            if val_mae < best_val_mae:
                best_val_mae = val_mae
                best_model = candidate
                best_params = {"max_depth": max_depth, "learning_rate": learning_rate, "max_iter": 200}

    assert best_model is not None
    val_residuals = y_val - best_model.predict(x_val)
    q10_residual = float(np.percentile(val_residuals, 10))
    q90_residual = float(np.percentile(val_residuals, 90))

    gbr_test_pred = best_model.predict(x_test)

    # Segment error analysis on held-out test set
    distance = test_df["distance_km"].to_numpy()
    segments = {
        "short_lt_5km": distance < 5.0,
        "medium_5_to_15km": (distance >= 5.0) & (distance <= 15.0),
        "long_gt_15km": distance > 15.0,
    }
    segment_metrics = {
        name: {
            "count": int(np.sum(mask)),
            "haversine_mae": round(float(np.mean(np.abs(y_test[mask] - haversine_test_pred[mask]))), 3),
            "gbr_mae": round(float(np.mean(np.abs(y_test[mask] - gbr_test_pred[mask]))), 3),
        }
        for name, mask in segments.items()
        if np.any(mask)
    }

    perm = permutation_importance(best_model, x_test, y_test, n_repeats=10, random_state=SEED)
    feature_importance = [
        {"feature": col, "importance_mae_drop": round(float(imp), 4)}
        for col, imp in sorted(zip(FEATURE_COLUMNS, perm.importances_mean), key=lambda item: item[1], reverse=True)
    ]

    report = {
        "modelVersion": MODEL_VERSION,
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "dataSource": DATASET_SOURCE,
        "seed": SEED,
        "splitSizes": {"train": len(train_df), "validation": len(val_df), "test": len(test_df)},
        "selectedHyperparameters": best_params,
        "residualInterval80": {"q10": round(q10_residual, 3), "q90": round(q90_residual, 3)},
        "testMetrics": {
            "global_median": compute_metrics(y_test, median_test_pred),
            "haversine_fixed_speed": compute_metrics(y_test, haversine_test_pred),
            "ridge_regression": compute_metrics(y_test, ridge_test_pred),
            "gradient_boosting": compute_metrics(y_test, gbr_test_pred),
        },
        "segmentAnalysis": segment_metrics,
        "featureImportance": feature_importance,
    }

    artifact_payload = {
        "model": best_model,
        "feature_columns": FEATURE_COLUMNS,
        "model_version": MODEL_VERSION,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "q10_residual": q10_residual,
        "q90_residual": q90_residual,
        "feature_importance": feature_importance,
    }

    joblib.dump(artifact_payload, ARTIFACTS_DIR / "eta_model_v1.joblib")
    (ARTIFACTS_DIR / "evaluation_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(json.dumps(report["testMetrics"], indent=2))


if __name__ == "__main__":
    main()
