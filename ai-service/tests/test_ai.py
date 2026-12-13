from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_forecast_insufficient_data():
    res = client.post("/api/ai/forecast", json={"monthly_totals_paise": [1000, 2000]})
    assert res.status_code == 200
    assert res.json()["insufficient_data"] is True


def test_forecast_valid():
    res = client.post("/api/ai/forecast", json={"monthly_totals_paise": [100000, 110000, 120000, 130000]})
    assert res.status_code == 200
    data = res.json()
    assert data["insufficient_data"] is False
    assert data["next_month_forecast_paise"] >= 130000
