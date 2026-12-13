from fastapi import FastAPI
from pydantic import BaseModel
from typing import List
import numpy as np

app = FastAPI(title="Smart Flat Management AI Microservice", version="1.0.0")


class SynthesizeRequest(BaseModel):
    system_prompt: str
    user_prompt: str


class ForecastRequest(BaseModel):
    monthly_totals_paise: List[int]


@app.get("/health")
def health():
    return {"status": "ok", "service": "ai-service"}


@app.post("/api/ai/synthesize")
def synthesize(req: SynthesizeRequest):
    # Lightweight statistical/templated response when invoked without external LLM keys
    return {"text": f"AI Service Summary: {req.user_prompt[:500]}"}


@app.post("/api/ai/forecast")
def forecast(req: ForecastRequest):
    vals = req.monthly_totals_paise
    if len(vals) < 3:
        return {"insufficient_data": True, "message": "At least 3 months of data required."}
    arr = np.array(vals, dtype=float)
    x = np.arange(len(arr))
    slope, intercept = np.polyfit(x, arr, 1)
    next_pred = max(0, int(round(slope * len(arr) + intercept)))
    std = int(round(np.std(arr)))
    return {
        "insufficient_data": False,
        "next_month_forecast_paise": next_pred,
        "low_paise": max(0, next_pred - std),
        "high_paise": next_pred + std,
    }
