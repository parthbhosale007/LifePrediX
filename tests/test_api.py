"""Contract tests for LifePredix FastAPI REST endpoints."""

import pytest
from fastapi.testclient import TestClient

from lifepredix.api.app import app


@pytest.fixture
def client():
    """Create test client instance."""
    return TestClient(app)


def test_root_endpoint(client):
    """Verify service discovery root endpoint."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["product"] == "LifePredix"
    assert data["status"] == "online"


def test_api_meta_endpoint(client):
    """Verify /api/meta schema and fields."""
    response = client.get("/api/meta")
    assert response.status_code == 200
    data = response.json()
    assert "as_of_date" in data
    assert "dataset_provenance" in data
    assert "Backblaze" in data["dataset_provenance"]
    assert "threshold" in data
    assert isinstance(data["threshold"], float)
    assert isinstance(data["available_dates"], list)


def test_api_fleet_endpoint(client):
    """Verify /api/fleet pagination, filtering, and drive records."""
    response = client.get("/api/fleet?page=1&page_size=5")
    assert response.status_code == 200
    data = response.json()
    assert "total_scored" in data
    assert "above_threshold" in data
    assert "drives" in data
    assert len(data["drives"]) <= 5

    if data["drives"]:
        drive = data["drives"][0]
        assert "serial" in drive
        assert "model" in drive
        assert "risk" in drive
        assert "status" in drive
        assert drive["status"] in ("high", "elevated", "normal")


def test_api_fleet_trend_endpoint(client):
    """Verify /api/fleet/trend returns quarterly trajectory points."""
    response = client.get("/api/fleet/trend")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 4
    for pt in data:
        assert "quarter" in pt
        assert "count" in pt
        assert "threshold" in pt


def test_api_drive_detail_endpoint(client):
    """Verify /api/drives/{serial} returns dossier with attributions."""
    response = client.get("/api/drives/ZJV25KMN")
    assert response.status_code == 200
    data = response.json()
    assert data["serial"] == "ZJV25KMN"
    assert "status" in data
    assert "attributions" in data
    assert isinstance(data["attributions"], list)
    assert len(data["attributions"]) > 0
    assert "recommended_action" in data


def test_api_analyze_post_endpoint(client):
    """Verify POST /api/analyze evaluates telemetry and detects out-of-distribution cases."""
    # Standard high-risk input
    payload = {
        "model": "WUH721816ALE6L4",
        "capacity_bytes": 16000000000000,
        "smart_5_raw": 128,
        "smart_9_raw": 28410,
        "smart_187_raw": 44,
        "smart_194_raw": 39,
        "smart_197_raw": 56,
    }
    response = client.post("/api/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "risk" in data
    assert 0.0 <= data["risk"] <= 1.0
    assert data["status"] in ("high", "elevated", "normal")
    assert "main_signal" in data
    assert "attributions" in data

    # Out-of-distribution input (abnormal temperature 65C)
    payload_ood = {
        "model": "WUH721816ALE6L4",
        "smart_194_raw": 65,  # Too high
    }
    response_ood = client.post("/api/analyze", json=payload_ood)
    assert response_ood.status_code == 200
    data_ood = response_ood.json()
    assert data_ood["reliability_note"] is True
    assert "thermal" in data_ood["reliability_message"].lower()


def test_api_model_metrics_endpoint(client):
    """Verify /api/model/metrics returns PR curve, baselines, and confusion matrix."""
    response = client.get("/api/model/metrics")
    assert response.status_code == 200
    data = response.json()
    assert "baselines" in data
    assert "rule_heuristic" in data["baselines"]
    assert "logistic_regression" in data["baselines"]
    assert "lightgbm" in data["baselines"]
    assert "confusion_matrix" in data
    assert "tp" in data["confusion_matrix"]
    assert "fp" in data["confusion_matrix"]


def test_api_fleet_stats_endpoint(client):
    """Verify /api/fleet/stats returns genuine aggregate counts and brand breakdown."""
    response = client.get("/api/fleet/stats")
    assert response.status_code == 200
    data = response.json()
    assert data["total_drives"] > 0
    assert "critical_drives" in data
    assert "warning_drives" in data
    assert "healthy_drives" in data
    assert isinstance(data["brands"], list)
    assert len(data["brands"]) >= 3


def test_api_analyze_presets_endpoint(client):
    """Verify /api/analyze/presets returns authentic Backblaze presets."""
    response = client.get("/api/analyze/presets")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) == 3
    assert data[0]["id"] == "healthy"
    assert data[2]["id"] == "critical"
    assert data[2]["serial"] == "ZHZ3DV02"


def test_api_drift_endpoint(client):
    """Verify /api/drift returns PSI metrics across tracked variables."""
    response = client.get("/api/drift?period_a=Q4%202025&period_b=Q1%202026")
    assert response.status_code == 200
    data = response.json()
    assert "max_psi" in data
    assert "drift_status" in data
    assert "features" in data
    assert len(data["features"]) >= 3

