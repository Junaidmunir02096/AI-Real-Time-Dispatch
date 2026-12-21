"""FastAPI inference service for DispatchIQ ETA prediction."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

ARTIFACT_PATH = Path(__file__).resolve().parent / "artifacts" / "eta_model_v1.joblib"

app = FastAPI(title="DispatchIQ ML ETA Service", version="1.0.0")
_artifact: dict | None = None


def get_artifact() -> dict:
    global _artifact
    if _artifact is None:
        if not ARTIFACT_PATH.exists():
            raise RuntimeError(f"Model artifact not found at {ARTIFACT_PATH}. Run train_eta_model.py first.")
        _artifact = joblib.load(ARTIFACT_PATH)
    return _artifact


class EtaPredictionRequest(BaseModel):
    distance_km: float = Field(..., gt=0.0, le=200.0, description="Pickup-to-dropoff distance in kilometers.")
    driver_active_orders: int = Field(..., ge=0, le=50, description="Active orders currently assigned to the driver.")
    order_priority_code: Literal[0, 1, 2] = Field(..., description="0=normal, 1=high, 2=urgent.")
    hour_of_day: int = Field(..., ge=0, le=23, description="Hour of day in UTC/local operational clock.")
    is_weekend: Literal[0, 1] = Field(..., description="1 if Saturday/Sunday, else 0.")
    vehicle_type_code: Literal[0, 1, 2] = Field(..., description="0=motorcycle, 1=van, 2=truck.")


class EtaPredictionResponse(BaseModel):
    predictedEtaMinutes: float
    lowerBoundMinutes: float
    upperBoundMinutes: float
    baselineEtaMinutes: float
    modelVersion: str
    featureSchemaVersion: str
    topFactors: list[str]


@app.get("/health")
def health() -> dict[str, str]:
    artifact = get_artifact()
    return {
        "status": "ok",
        "modelVersion": str(artifact["model_version"]),
        "featureSchemaVersion": str(artifact["feature_schema_version"]),
    }


@app.post("/predict/eta", response_model=EtaPredictionResponse)
def predict_eta(payload: EtaPredictionRequest) -> EtaPredictionResponse:
    artifact = get_artifact()
    model = artifact["model"]
    feature_columns: list[str] = artifact["feature_columns"]

    frame = pd.DataFrame(
        [
            {
                "distance_km": payload.distance_km,
                "driver_active_orders": payload.driver_active_orders,
                "order_priority_code": payload.order_priority_code,
                "hour_of_day": payload.hour_of_day,
                "is_weekend": payload.is_weekend,
                "vehicle_type_code": payload.vehicle_type_code,
            }
        ],
        columns=feature_columns,
    )

    predicted = float(model.predict(frame)[0])
    predicted_clamped = round(max(4.0, predicted), 2)
    lower = round(max(3.0, predicted_clamped + float(artifact["q10_residual"])), 2)
    upper = round(max(predicted_clamped, predicted_clamped + float(artifact["q90_residual"])), 2)
    baseline = round((payload.distance_km / 28.0) * 60.0 + 6.0, 2)

    top_factors = [
        f"Route distance: {payload.distance_km:.1f} km",
        f"Driver active queue: {payload.driver_active_orders} order(s)",
        f"Hour of day: {payload.hour_of_day:02d}:00",
    ]

    return EtaPredictionResponse(
        predictedEtaMinutes=predicted_clamped,
        lowerBoundMinutes=lower,
        upperBoundMinutes=upper,
        baselineEtaMinutes=baseline,
        modelVersion=str(artifact["model_version"]),
        featureSchemaVersion=str(artifact["feature_schema_version"]),
        topFactors=top_factors,
    )
