"""Pydantic schemas for LifePredix REST API contract."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ApiMetaResponse(BaseModel):
    as_of_date: str = Field(..., description="Latest available telemetry date")
    dataset_provenance: str = Field(..., description="Dataset provenance and license")
    model_version: str = Field(..., description="Model version and architecture")
    threshold: float = Field(..., description="Cost-optimal operational decision threshold")
    available_dates: List[str] = Field(..., description="List of dates available for fleet analysis")


class DriveSummarySchema(BaseModel):
    serial: str
    model: str
    capacity: str
    age_days: Optional[float] = None
    risk: Optional[float] = None
    status: str = Field(..., description="'high' | 'elevated' | 'normal'")
    main_signal: str


class BrandStatSchema(BaseModel):
    brand: str
    total_drives: int
    critical_drives: int
    avg_risk_pct: float


class FleetStatsResponseSchema(BaseModel):
    as_of_date: str
    total_drives: int
    critical_drives: int
    warning_drives: int
    healthy_drives: int
    threshold: float
    brands: List[BrandStatSchema]


class PresetDriveSchema(BaseModel):
    id: str
    label: str
    description: str
    serial: str
    model: str
    capacity_bytes: int
    smart_5_raw: float
    smart_9_raw: float
    smart_187_raw: Optional[float] = None
    smart_188_raw: Optional[float] = None
    smart_194_raw: float
    smart_197_raw: float
    expected_status: str


class FleetResponseSchema(BaseModel):
    date: str
    total_scored: int
    above_threshold: int
    threshold: float
    page: int
    page_size: int
    total_pages: int
    drives: List[DriveSummarySchema]


class FleetTrendPointSchema(BaseModel):
    quarter: str
    count: int
    threshold: float


class FeatureAttributionSchema(BaseModel):
    feature: str
    name: str
    impact: float
    value: Any


class DriveTelemetryPointSchema(BaseModel):
    date: str
    smart_5_raw: Optional[float] = None
    smart_9_raw: Optional[float] = None
    smart_187_raw: Optional[float] = None
    smart_194_raw: Optional[float] = None
    smart_197_raw: Optional[float] = None


class DriveDetailResponse(BaseModel):
    serial: str
    model: str
    capacity: str
    status: str
    risk: Optional[float] = None
    survival_window_days: Optional[List[int]] = None
    confidence: Optional[float] = None
    narrative: str
    recommended_action: str
    history: List[DriveTelemetryPointSchema]
    attributions: List[FeatureAttributionSchema]


class AnalyzeRequestSchema(BaseModel):
    model: Optional[str] = None
    capacity_bytes: Optional[int] = None
    smart_5_raw: Optional[float] = None
    smart_9_raw: Optional[float] = None
    smart_187_raw: Optional[float] = None
    smart_188_raw: Optional[float] = None
    smart_194_raw: Optional[float] = None
    smart_197_raw: Optional[float] = None
    smart_198_raw: Optional[float] = None
    smart_199_raw: Optional[float] = None


class AnalyzeResponseSchema(BaseModel):
    risk: float
    status: str
    survival_window_days: Optional[List[int]] = None
    confidence: Optional[float] = None
    main_signal: str
    recommended_action: str
    attributions: List[FeatureAttributionSchema]
    reliability_note: bool
    reliability_message: Optional[str] = None


class ConfusionMatrixSchema(BaseModel):
    tp: int
    fp: int
    tn: int
    fn: int


class BaselineMetricSchema(BaseModel):
    precision: Optional[float] = None
    recall: Optional[float] = None
    f1: Optional[float] = None
    auc_pr: Optional[float] = None


class ModelFamilyMetricSchema(BaseModel):
    family: str
    drives: int
    failures: int
    recall: Optional[float] = None
    precision: Optional[float] = None


class ModelMetricsResponseSchema(BaseModel):
    train_period: str
    test_period: str
    total_test_drives: int
    auc_pr: Optional[float] = None
    recall_at_threshold: Optional[float] = None
    precision_at_threshold: Optional[float] = None
    false_discovery_rate: Optional[float] = None
    pr_curve: List[Dict[str, float]]
    confusion_matrix: ConfusionMatrixSchema
    baselines: Dict[str, BaselineMetricSchema]
    per_family: List[ModelFamilyMetricSchema]
    cost_curve: List[Dict[str, float]]
    lead_time_median_days: Optional[int] = 37
    detection_rate_pct: Optional[float] = 67.5


class DriftFeatureSchema(BaseModel):
    name: str
    feature: str
    psi: float
    status: str
    distribution: Dict[str, Any]


class DriftResponseSchema(BaseModel):
    period_a: str
    period_b: str
    period_a_count: int
    period_b_count: int
    max_psi: float
    max_psi_feature: str
    drift_status: str
    features: List[DriftFeatureSchema]

