"""Automated tests for DispatchIQ ML ETA FastAPI service."""

from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["modelVersion"] == "eta-gbr-v1"
    assert body["featureSchemaVersion"] == "v1"


def test_predict_eta_valid_request() -> None:
    response = client.post(
        "/predict/eta",
        json={
            "distance_km": 8.5,
            "driver_active_orders": 2,
            "order_priority_code": 1,
            "hour_of_day": 18,
            "is_weekend": 0,
            "vehicle_type_code": 0,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["predictedEtaMinutes"] >= 4.0
    assert body["lowerBoundMinutes"] <= body["predictedEtaMinutes"] <= body["upperBoundMinutes"]
    assert body["baselineEtaMinutes"] > 0
    assert body["modelVersion"] == "eta-gbr-v1"
    assert len(body["topFactors"]) == 3


def test_predict_eta_rejects_invalid_distance() -> None:
    response = client.post(
        "/predict/eta",
        json={
            "distance_km": -3.0,
            "driver_active_orders": 1,
            "order_priority_code": 0,
            "hour_of_day": 12,
            "is_weekend": 0,
            "vehicle_type_code": 1,
        },
    )
    assert response.status_code == 422


if __name__ == "__main__":
    test_health_endpoint()
    test_predict_eta_valid_request()
    test_predict_eta_rejects_invalid_distance()
    print("All ML service tests passed.")
