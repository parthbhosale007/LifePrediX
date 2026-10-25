# LifePredix Model Evaluation Report

> This file was generated automatically by `lifepredix.evaluation.report`.
> Every number here was computed by code on untouched held-out data.
> Commit hash: `14289a79ccf94dcfd8f7daa1844b8b2818a9fa37`

## 1. Evaluation Setup & Partitions

- **Training Period:** 2025-04-01 to 2025-09-30 (Q2 + Q3 2025)
- **Validation Period (Calibration & Threshold Selection):** 2025-10-01 to 2025-12-31 (Q4 2025)
- **Untouched Test Period:** 2026-01-01 to 2026-03-31 (Q1 2026 out-of-time cohort)
- **Drive Disjointness:** Strictly enforced. Drives in the training set never appear in validation or test.
- **Class Balance:** Validation and Test evaluated on natural class balance (no negative sub-sampling).
- **Target Task:** $P(\text{drive fails in } (t, t+30\text{ days}] \mid \text{telemetry up to } t)$.

## 2. Comparison to Required Baselines (Untouched Test Cohort)

All models evaluated on the exact same held-out test cohort:

| Model / Baseline | PR-AUC | Precision @ Cutoff | Recall @ Cutoff | F1 Score | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Rule Heuristic** (`SMART 5,187,188,197,198 > 0`) | -- | **23.90%** | **76.53%** | **0.364** | Alert heuristic baseline |
| **Logistic Regression** (Calibrated) | **0.366** | **10.08%** | **70.33%** | **0.176** | Linear regularized baseline |
| **LightGBM** (Primary Calibrated) | **0.458** | **50.23%** | **54.45%** | **0.523** | Primary gradient-boosted trees |

## 3. Primary Model Operational Performance

- **Operational Decision Threshold:** `0.10` (selected on validation set from 10:1 cost ratio)
- **Brier Calibration Score:** `0.0294`
- **False Alarm Rate:** `662.80` false alarms per 1,000 drive-months

### Confusion Matrix @ Threshold 0.10

| | Actual Normal | Actual Failure |
| :--- | :--- | :--- |
| **Predicted Normal** | **63,605** (TN) | **1,213** (FN) |
| **Predicted High Risk** | **1,437** (FP) | **1,450** (TP) |

## 4. Leakage Verification Checklist

- [x] **No future telemetry:** All window rolling features (7-day delta, 30-day delta, 30-day max) are calculated strictly backwards (`RANGE BETWEEN INTERVAL N DAYS PRECEDING AND CURRENT ROW`).
- [x] **No random row splitting:** Splits are strictly chronological and drive-disjoint.
- [x] **No failure encoding:** Final day failure flag (`failure = 1`) is strictly excluded from feature inputs.
- [x] **Censoring properly excluded:** Drives that vanish before 30 days without failure are excluded from training and evaluation.

## 5. Honest Limitations

1. **Fleet Specificity:** Telemetry is gathered from Backblaze enterprise data centers; failure dynamics on desktop/consumer drives differ.
2. **SMART-less Failures:** Mechanical seizures and sudden circuitry shorts cannot be warned by SMART telemetry, placing an empirical ceiling on recall.
3. **Period Dependence:** Performance metrics reflect the specified 2025–2026 fleet composition.
