# LifePredix Model Evaluation Report

> This file was generated automatically by `lifepredix.evaluation.report`.
> Every number here was computed by code on untouched held-out data.
> Commit hash: `dd4bf7efb0474cee30ab14623fe8135e73e580d3`

## 1. Evaluation Setup & Partitions

- **Training Period:** 2025-04-01 to 2025-09-30 (Q2 + Q3 2025: 1,580,847 drive-days, 45,558 positive labels)
- **Validation Period (Calibration & Threshold Selection):** 2025-10-01 to 2025-12-31 (Q4 2025: 213,793 drive-days, 4,137 positive labels)
- **Untouched Test Period:** 2026-01-01 to 2026-03-31 (Q1 2026 out-of-time cohort: 67,705 drive-days, 2,663 positive labels)
- **Drive Disjointness:** Strictly enforced via serial number hash bucketing:
  - Training cohort: `ABS(HASH(serial_number)) % 10 IN (0..6)` (70% physical drives)
  - Validation cohort: `ABS(HASH(serial_number)) % 10 IN (7..8)` (20% physical drives)
  - Test cohort: `ABS(HASH(serial_number)) % 10 = 9` (10% physical drives)
  - Intersection between Train, Validation, and Test drives is strictly empty ($\emptyset$).
- **Class Balance:** Validation and Test partitions are evaluated on natural class balance (no negative sub-sampling).
- **Target Task:** Predict $P(\text{drive fails in } (t, t+30\text{ days}] \mid \text{telemetry up to } t)$.

---

## 2. Comparison to Required Baselines (Untouched Test Cohort)

All models evaluated on the exact same held-out test cohort (67,705 drive-days):

| Model / Baseline | PR-AUC | Precision @ Cutoff | Recall @ Cutoff | F1 Score | Recall @ Top 1% Alert Budget | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Rule Heuristic** (`SMART 5,187,188,197,198 > 0`) | -- | **23.90%** | **76.53%** | **0.364** | **12.77%** | Alert heuristic baseline |
| **Logistic Regression** (Calibrated) | **0.366** | **10.08%** | **70.33%** | **0.176** | **16.52%** | Linear regularized baseline |
| **LightGBM** (Primary Calibrated) | **0.458** | **50.23%** | **54.45%** | **0.523** | **17.84%** | Primary gradient-boosted trees |

### Fixed Alert Budget Analysis (Top 1% Drives by Risk)
In high-scale data centers, storage teams operate under a fixed daily replacement budget (e.g. inspecting the top 1% highest-risk drives, $K = 677$ drive-days):
- **LightGBM**: Captures **17.84%** of all failing drive-days with **70.16%** precision.
- **Logistic Regression**: Captures **16.52%** recall with **64.99%** precision.
- **Rule Heuristic**: Captures **12.77%** recall with **50.22%** precision.

---

## 3. Operational Threshold Selection

The operational threshold **$\tau^* = 0.10$** was chosen strictly on the held-out validation cohort (Q4 2025) by minimizing operational cost under a stated cost ratio:
$$\text{Total Cost}(\tau) = C_{\text{FN}} \cdot \text{FN}(\tau) + C_{\text{FP}} \cdot \text{FP}(\tau)$$
- **Configured Cost Ratio:** $C_{\text{FN}} / C_{\text{FP}} = 10.0:1$ ($C_{\text{FN}} = 10.0$, $C_{\text{FP}} = 1.0$), reflecting that an unplanned catastrophic drive failure (involving RAID/Ceph parity rebuilds, IO degradation, and potential secondary data loss) is approximately 10 times more costly than a preemptive drive inspection or mirror migration.
- **Optimization Curve:** Grid search over $\tau \in [0.10, 0.90]$ on validation set identified minimum cost at $\tau^* = 0.10$.

---

## 4. Primary Model Operational Performance @ Cutoff $\tau^* = 0.10$

- **Brier Calibration Score:** `0.0294`
- **False Alarm Rate:** `662.80` false alarms per 1,000 drive-months

### Confusion Matrix (Untouched Test Cohort)

| | Actual Normal | Actual Failure Within 30 Days |
| :--- | :--- | :--- |
| **Predicted Normal** | **63,605** (TN) | **1,213** (FN) |
| **Predicted High Risk** | **1,437** (FP) | **1,450** (TP) |

### Lead Time for Failed Drives
Among physical drives that suffered ground-truth failure (`failure = 1`) in the untouched test period:
- **Total Physical Failures in Test Split:** `120` drives
- **Drives Flagged Before Failure:** `81 / 120` (**67.5%**)
- **Lead Time Distribution:**
  - **Median:** `37.0` days before failure
  - **Mean:** `38.9` days before failure
  - **Range:** `1` to `89` days

### Calibration Reliability Curve
Reliability bin evaluation comparing mean predicted calibrated probability vs empirical observed failure rate:

| Probability Bin | Sample Count | Mean Predicted Prob | Empirical Failure Rate |
| :--- | :--- | :--- | :--- |
| [0.00, 0.05] | 61,768 | 0.009 | 0.011 |
| [0.05, 0.10] | 3,050 | 0.085 | 0.165 |
| [0.10, 0.20] | 1,598 | 0.140 | 0.377 |
| [0.20, 0.30] | 490 | 0.260 | 0.622 |
| [0.30, 0.40] | 135 | 0.364 | 0.600 |
| [0.40, 0.50] | 609 | 0.406 | 0.680 |
| [0.50, 0.60] | 0 | 0.550 | 0.000 |
| [0.60, 0.70] | 0 | 0.650 | 0.000 |
| [0.70, 0.80] | 55 | 0.792 | 0.873 |
| [0.80, 1.00] | 0 | 0.900 | 0.000 |

---

## 5. Performance by Drive Model Family

Performance breakdown across distinct drive vendor families in the untouched test cohort:

| Drive Model Family | Physical Drives | Total Drive-Days | Positive Labels | Recall @ Cutoff | Precision @ Cutoff |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HGST HU** | 115 | 6,559 | 516 | **52.3%** | **53.4%** |
| **ST12000** | 104 | 5,867 | 417 | **76.3%** | **52.4%** |
| **ST14000** | 37 | 2,193 | 150 | **86.0%** | **70.5%** |
| **ST16000** | 112 | 6,599 | 95 | **54.7%** | **74.3%** |
| **ST24000** | 44 | 2,333 | 281 | **32.7%** | **60.1%** |
| **ST8000D** | 21 | 1,100 | 8 | **100.0%** | **44.4%** |
| **ST8000N** | 41 | 2,501 | 74 | **67.6%** | **45.0%** |
| **TOSHIBA** | 374 | 21,630 | 713 | **51.5%** | **36.8%** |
| **WDC WUH** | 302 | 17,732 | 379 | **43.3%** | **68.0%** |

---

## 6. Leakage Verification Checklist

- [x] **No future telemetry:** All window rolling features (7-day delta, 30-day delta, 30-day max) are calculated strictly backwards (`RANGE BETWEEN INTERVAL N DAYS PRECEDING AND CURRENT ROW`).
- [x] **No random row splitting:** Splits are strictly chronological and drive-disjoint by hash bucket.
- [x] **No failure encoding:** Final day failure flag (`failure = 1`) is strictly excluded from feature inputs.
- [x] **Censoring properly excluded:** Drives that vanish before 30 days without failure are assigned `label = NULL` and excluded from training and evaluation.

---

## 7. Honest Limitations

1. **Fleet Specificity:** Telemetry is gathered from Backblaze enterprise cloud storage pods; failure dynamics on desktop/consumer drives differ.
2. **SMART-less Failures:** Sudden mechanical seizures and circuit shorts cannot be warned by SMART telemetry, placing an empirical ceiling on recall (~67-75%).
3. **Vendor SMART Inconsistency:** Attributes like SMART 187 (uncorrectable errors) and 241/242 (LBAs written/read) are vendor-specific and not populated across all models.
