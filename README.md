# LifePredix: Hard Drive Failure Prediction System

LifePredix predicts which hard drives in an enterprise data-center fleet are likely to fail in the next 30 days, explains why using SHAP feature attributions, and monitors fleet telemetry drift over time.

Built for storage reliability engineers, LifePredix uses **strictly real data**: daily SMART telemetry from the public [Backblaze Drive Stats](https://www.backblaze.com/cloud-storage/resources/hard-drive-test-data) dataset. There is zero synthetic data, zero mock numbers, and zero seeded alerts. Any metric not yet computed returns `null` and renders as `--`.


## Project Showcase

![](docs/1.png)
![](docs/2.png)
![](docs/3.png)
![](docs/4.png)
---

## 1. Dataset Attribution & Credit

LifePredix is built upon public telemetry provided by Backblaze:
- **Source:** [Backblaze Drive Stats](https://www.backblaze.com/cloud-storage/resources/hard-drive-test-data)
- **License:** [MIT License](https://github.com/backblaze/hard-drive-test-data)
- **Dataset Scale:** 120,277,272 real drive-day records spanning 2025-04-01 through 2026-03-31 across 352,317 physical drives and 80 drive models.
- **Citation:** Backblaze Drive Stats dataset, Backblaze, Inc. (2025–2026). Special thanks to Backblaze for publishing open hard drive reliability telemetry.

---

## 2. Evaluation Results & Baseline Comparison

All metrics were computed strictly by code on an untouched out-of-time test cohort (2026-01-01 to 2026-03-31, 67,705 drive-days, 2,663 ground-truth failures) with drive-disjoint partitioning. See [`docs/EVALUATION.md`](file:///c:/Users/Parth/Desktop/Codes/AI-ML/LifePrediX/docs/EVALUATION.md) for full replication data.

| Model / Baseline | PR-AUC | Precision @ Cutoff | Recall @ Cutoff | F1 Score | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Rule Heuristic** (`SMART 5,187,188,197,198 > 0`) | -- | **23.90%** | **76.53%** | **0.364** | Baseline alert rule |
| **Logistic Regression** (Calibrated) | **0.366** | **10.08%** | **70.33%** | **0.176** | Linear regularized baseline |
| **LightGBM** (Primary Calibrated) | **0.458** | **50.23%** | **54.45%** | **0.523** | Primary gradient-boosted trees |

### Primary Model Operational Metrics @ Cutoff $\tau^* = 0.10$

- **Optimal Decision Threshold ($\tau^*$):** `0.10` (chosen on validation cohort at 10:1 cost ratio: $C_{\text{FN}} / C_{\text{FP}} = 10$)
- **Brier Calibration Score:** `0.0294`
- **False Alarm Rate:** `662.80` false alarms per 1,000 drive-months

#### Confusion Matrix (Untouched Test Cohort)

| | Actual Normal | Actual Failure |
| :--- | :--- | :--- |
| **Predicted Normal** | **63,605** (True Negative) | **1,213** (False Negative) |
| **Predicted High Risk** | **1,437** (False Positive) | **1,450** (True Positive) |

---

## 3. Quick Start & Workflow Automation

All workflows are automated via PowerShell script `run.ps1`:

```powershell
# 1. Download Backblaze quarterly telemetry archives (Q2 2025 - Q1 2026)
.\run.ps1 download

# 2. Ingest raw CSVs to monthly partitioned Parquet and inspect schema
.\run.ps1 build

# 3. Train baselines and LightGBM model on temporal & drive-disjoint splits
.\run.ps1 train

# 4. Evaluate models on untouched test set and generate docs/EVALUATION.md
.\run.ps1 evaluate

# 5. Run batch scoring job to materialize scores in DuckDB (sub-20ms reads)
.\run.ps1 score

# 6. Start the FastAPI backend server (http://localhost:8001)
.\run.ps1 serve

# 7. Start the React frontend development server (http://localhost:5173)
.\run.ps1 frontend

# 8. Run unit and contract test suite
.\run.ps1 test
```

---

## 4. System Architecture

```
LifePrediX/
├── run.ps1                   # Automation commands (download, build, train, evaluate, score, serve, frontend, test)
├── pyproject.toml            # Python 3.12+ project configuration with pinned dependencies
├── data/                     # Local storage (gitignored)
│   ├── raw/                  # Downloaded Backblaze quarterly zip archives
│   ├── parquet/              # Monthly partitioned Parquet files (year=YYYY/month=MM)
│   ├── fleet_scores.duckdb   # Pre-computed daily fleet scores and DuckDB index
│   └── models/               # Serialized LightGBM, Calibrator, and SHAP explainer
├── src/lifepredix/
│   ├── data/                 # Downloader, schema definition, Parquet conversion, inspection
│   ├── features/             # 30-day labeling with censoring logic, rolling window features
│   ├── models/               # Dataset extraction, baselines, LightGBM training, SHAP explanations
│   ├── evaluation/           # PR-AUC, cost curves, per-family evaluation, report generator
│   ├── jobs/                 # Batch scoring job (DuckDB persistence)
│   ├── api/                  # FastAPI app, Pydantic schemas, REST endpoints
│   └── drift.py              # Population Stability Index (PSI) drift analytics
├── frontend/                 # Unified React + Vite + TypeScript web interface
│   ├── src/views/            # FleetView, AnalyzeView, DriveView, ModelView
│   └── src/api.ts            # Typed REST API client
├── tests/                    # Unit tests for labeling, data pipeline, and API endpoints
└── docs/
    ├── DATA.md               # Telemetry schema, row counts, missingness report
    ├── DECISIONS.md          # In-depth architectural rationale and trade-offs
    └── EVALUATION.md         # Measured model metrics and baseline comparisons
```

---

## 5. API Reference

The FastAPI service exposes an interactive OpenAPI spec at `http://localhost:8001/docs`:

- `GET /api/meta`: Data as-of date, dataset provenance, model version, and decision threshold.
- `GET /api/fleet/stats`: Real-time fleet summary counts and manufacturer reliability breakdown.
- `GET /api/fleet?date=&search=&status=&model=&capacity=&threshold=&sort=&page=`: Paginated fleet health with risk scores, status, and SHAP plain-language main signals.
- `GET /api/fleet/trend`: Quarterly fleet failure trajectory.
- `GET /api/drives/{serial}?date=`: Single drive SMART historical trajectories, risk timeline, top SHAP features, and rule-based operational recommendation.
- `GET /api/analyze/presets`: Verified Backblaze drive presets (healthy, aging, failing) for 1-click testing.
- `POST /api/analyze`: Ad-hoc scoring for custom SMART inputs with out-of-distribution (OOD) detection.
- `GET /api/model/metrics`: PR curve points, baseline comparison, confusion matrix, and per-family accuracy.
- `GET /api/drift?period_a=&period_b=`: Population Stability Index (PSI) per feature and distribution histogram bins.

---

## 6. Honest Limitations

1. **Enterprise Fleet Bias:** Telemetry is sourced from Backblaze enterprise cloud storage pods. Vibration characteristics, cooling profiles, and duty cycles differ significantly from consumer desktop hard drives.
2. **SMART-less Sudden Failures:** Certain catastrophic hardware failures (e.g., sudden spindle motor seizure, printed circuit board power surge) occur instantaneously without prior SMART attribute warning, imposing an empirical recall ceiling.
3. **Vendor SMART Inconsistency:** Drive vendors report SMART attributes differently (e.g., raw uncorrectable errors vs normalized scales). Missing attributes are treated as informative `NULL`s, but models may exhibit performance variation across distinct vendor families.

