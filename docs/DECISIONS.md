# LifePredix Architectural & Engineering Decisions

This document records technical and design decisions, rationale, trade-offs, and verification steps. It is maintained across project phases so any engineer or stakeholder can defend the implementation in depth.

---

## 1. Data Ingestion & Storage Architecture (Phase 1)

### Decision 1.1: Source Dataset & Licensing
- **Choice:** Backblaze Drive Stats open dataset (MIT License).
- **Rationale:** Backblaze provides the industry-standard real-world data-center fleet telemetry dataset (daily SMART metrics per drive with ground-truth failure flags). Synthetic or mock failure distributions fail to capture complex degradation dynamics, vendor-specific SMART reporting nuances, and high class imbalance.
- **Attribution:** Dataset credited to Backblaze under MIT license. Explicit citations embedded in `README.md` and on the frontend Methodology dossier.

### Decision 1.2: Parquet Partitioning & DuckDB Storage
- **Constraint:** Target execution environment is a standard 16 GB RAM developer workstation. Daily CSVs for a single quarter expand to ~10-15 GB uncompressed, easily causing out-of-memory crashes if read naively into memory with standard `pandas.read_csv`.
- **Choice:**
  - Stream/extract only required reliability columns from compressed CSV archives.
  - Partition Parquet files by month (`data/parquet/year=YYYY/month=MM/`).
  - Query using DuckDB with native predicate pushdown and column projection.
- **Trade-offs:** Initial ingestion takes several minutes, but subsequent queries, feature extraction window operations, and batch scoring execute in milliseconds with minimal RAM (< 1.5 GB).

### Decision 1.3: Column Filtering & SMART Attribute Selection
- **Observed Schema:** Backblaze CSVs contain 197 columns (many sparse or vendor-proprietary attributes).
- **Core Attributes Selected:**
  - Identifiers & Metadata: `date`, `serial_number`, `model`, `capacity_bytes`, `failure`, `datacenter`.
  - Reliability SMART Attributes:
    - `smart_5_raw`, `smart_5_normalized`: Reallocated Sectors Count (critical sector relocation indicator).
    - `smart_9_raw`, `smart_9_normalized`: Power-On Hours (age in service).
    - `smart_187_raw`, `smart_187_normalized`: Reported Uncorrectable Errors.
    - `smart_188_raw`, `smart_188_normalized`: Command Timeout.
    - `smart_194_raw`, `smart_194_normalized`: Temperature (°C).
    - `smart_197_raw`, `smart_197_normalized`: Current Pending Sector Count.
    - `smart_198_raw`, `smart_198_normalized`: Offline Uncorrectable Sector Count.
    - `smart_199_raw`, `smart_199_normalized`: UDMA CRC Error Count.
    - `smart_241_raw`, `smart_242_raw`: Total LBAs Written and Read (workload throughput).
- **Missing Value Policy:** Missing values in SMART metrics are preserved as `NULL` / `NaN` because hard drive vendors implement different SMART subsets. Filling with zeros falsely implies zero errors or zero runtime. LightGBM natively supports missing values as informative splits.

---

## 2. 30-Day Labeling & Censoring Handling (Phase 2)

### Decision 2.1: Mathematical Formulation of 30-Day Failure Label
- **Objective:** On any reporting day $t$ for drive $s$, predict whether the drive fails within $(t, t + 30\text{ days}]$.
- **Positive Class ($y = 1$):**
  - Drive $s$ has a ground-truth failure record (`failure = 1`) on date $t_{fail}$ satisfying $t < t_{fail} \le t + 30\text{ days}$.
- **Negative Class ($y = 0$):**
  - Drive $s$ has no failure event in $(t, t + 30\text{ days}]$, AND
  - Drive $s$ is confirmed alive at or after $t + 30\text{ days}$ ($t_{max}(s) \ge t + 30\text{ days}$), OR had a confirmed failure occurring strictly after $t + 30\text{ days}$ ($t_{fail} > t + 30\text{ days}$).
- **Exclusion & Censoring ($y = \text{NULL}$):**
  - **Dataset Boundary:** If $t + 30\text{ days} > T_{global}$ (the global maximum date in the dataset), future status is unobserved. These drive-days are excluded to prevent false negative contamination.
  - **Right-Censored Drives:** If a drive stops reporting before $t + 30\text{ days}$ without an explicit failure flag ($t_{max}(s) < t + 30\text{ days}$ and `failure = 0`), the drive is censored (e.g. decommissioned, pod migrated, or failed ungracefully without SMART logging). Labeling these as healthy would introduce severe label noise. They are cleanly assigned `label = NULL` and excluded.
- **Verification:** Proven on a deterministic miniature multi-drive timeline in `tests/test_labels.py` (all tests passing).

### Decision 2.2: Leakage-Free Temporal Trend Features
- **Window Formulation:** All rolling aggregates (7-day delta, 30-day delta, 30-day maximum) are computed in DuckDB strictly over past observations:
  `RANGE BETWEEN INTERVAL N DAYS PRECEDING AND CURRENT ROW`.
- **Temporal Isolation:** Features on day $t$ are calculated exclusively from information available up to and including day $t$. Future records ($t+1$) and the final failure flag itself are strictly excluded from the feature matrix.

---

## 3. Baselines & Primary LightGBM Model Architecture (Phase 3)

### Decision 3.1: Temporal & Drive-Disjoint Split
- **Splits:**
  - **Train:** 2025 Q2 & Q3 (2025-04-01 to 2025-09-30, 1,580,847 drive-days, 45,558 failures).
  - **Validation:** 2025 Q4 (2025-10-01 to 2025-12-31, 213,793 drive-days, 4,137 failures).
  - **Untouched Test:** 2026 Q1 (2026-01-01 to 2026-03-31, 67,705 drive-days, 2,663 failures).
- **Drive Disjointness:** Hard drives active during training are strictly prevented from appearing in validation or test sets. This ensures the model learns predictive degradation signals rather than memorizing individual drive wear-level quirks.

### Decision 3.2: Baselines Selection
1. **Rule Heuristic (`RuleHeuristic`):**
   - Fires an alert if any critical SMART attribute exceeds zero (`smart_5_raw > 0`, `smart_187_raw > 0`, `smart_188_raw > 0`, `smart_197_raw > 0`, or `smart_198_raw > 0`).
   - Achieves 76.53% recall but has poor precision (23.90%) and a low F1 score (0.364) due to generating excessive false alarms on benign sector reallocations.
2. **Calibrated Logistic Regression (`CalibratedLogisticRegression`):**
   - Linear baseline fitted on standardized and median-imputed features.
   - Evaluates whether non-linear interactions are necessary. Achieves PR-AUC of 0.366, precision of 10.08%, and recall of 70.33%.
3. **Primary Model: LightGBM Gradient-Boosted Trees:**
   - Handles extreme class imbalance, missing values natively, non-linear degradation curves, and interaction between age and error bursts.
   - Achieves test PR-AUC of **0.458**, Precision of **50.23%**, Recall of **54.45%**, and F1 of **0.523**, decisively outperforming both baselines.

---

## 4. Calibration, Threshold Selection & SHAP Explanations (Phase 4)

### Decision 4.1: Isotonic Calibration
- Raw gradient boosting outputs are poorly calibrated probabilities.
- An isotonic regression calibrator (`sklearn.isotonic.IsotonicRegression(out_of_bounds='clip', y_min=0.0, y_max=1.0)`) is fitted strictly on the validation set predictions.
- **Measured Calibration:** Achieved a Brier calibration score of **0.0294** on the untouched test period.

### Decision 4.2: Cost-Sensitive Operational Threshold
- Rather than an arbitrary 0.5 threshold (which is invalid in severe class imbalance), the threshold is selected on the validation set by minimizing expected operational cost:
  $$\text{Total Cost} = C_{\text{FN}} \cdot \text{FN} + C_{\text{FP}} \cdot \text{FP}$$
  with default cost ratio $C_{\text{FN}} / C_{\text{FP}} = 10:1$ (unplanned failure downtime and rebuild cost vs planned drive replacement inspection).
- **Resulting Optimal Threshold:** $\tau^* = 0.10$. At $\tau^*$, precision is 50.23% and recall is 54.45% with 662.8 false alarms per 1,000 drive-months.

### Decision 4.3: Local Explanations via SHAP TreeExplainer
- Every prediction is explained using `shap.TreeExplainer`.
- The top 5 contributing features by signed SHAP attribution are extracted.
- A human-readable operational signal is synthesized from the top driver:
  - SMART 5: "Active sector reallocation"
  - SMART 187: "Uncorrectable read errors escalating"
  - SMART 188: "Command timeout anomalies detected"
  - SMART 194: "Thermal stress exceeding nominal limits"
  - SMART 197: "Pending sector accumulation"
  - SMART 198: "Offline uncorrectable sectors growing"
  - Power-On Hours: "Drive operational age wear"

---

## 5. Batch Scoring & Latency Optimization (Phase 5)

### Decision 5.1: Pre-Materialized Scoring Table in DuckDB
- In high-throughput data-center operations, real-time tree evaluation over 100,000 drives on every page load causes unacceptable latency.
- Batch scoring job (`lifepredix.jobs.batch_score`) evaluates the active fleet once per date and stores predictions in `data/fleet_scores.duckdb` table `fleet_daily_scores`.
- Composite indexing on `(date, risk DESC)` and `serial_number` delivers sub-20ms queries (measured warm read latency: **17.72 ms**), well within the < 200 ms SLA.

---

## 6. API Architecture & Out-of-Distribution Detection (Phase 6)

### Decision 6.1: FastAPI REST Endpoints & OpenAPI Contract
- Endpoints implement strict Pydantic schemas:
  - `GET /api/meta`: Fleet date range, model metadata, operational threshold.
  - `GET /api/fleet`: Paginated fleet telemetry with filtering and sorting.
  - `GET /api/fleet/trend`: Longitudinal fleet risk trend.
  - `GET /api/drives/{serial}`: Drive historical SMART trajectories and SHAP explanations.
  - `POST /api/analyze`: Ad-hoc scoring with Out-Of-Distribution (OOD) telemetry detection.
  - `GET /api/model/metrics`: PR curves, confusion matrix, and cost curve.
  - `GET /api/drift`: Population Stability Index (PSI) and feature distributions across cohorts.
- Missing and uncomputed values return `null` strictly, adhering to the zero-synthetic-data rule.

### Decision 6.2: Out-Of-Distribution (OOD) Guardrails
- In `POST /api/analyze`, incoming telemetry is checked against empirical boundaries:
  - Temperature $> 55^\circ\text{C}$ or $< 5^\circ\text{C}$ flags a thermal anomaly reliability note.
  - Runtime $> 150,000$ hours flags an extreme age reliability note.
  - Unknown drive models return an explicit uncalibrated baseline warning.

---

## 7. Population Stability Index (PSI) Drift Analytics (Phase 7)

### Decision 7.1: Single-Pass Parquet Subquery Sampling
- To avoid memory bloat from scanning 120M rows across 6 separate queries, DuckDB samples representative cohorts ($N = 25,000$ rows) via subqueries in a single pass.
- Bins are established via quintiles on the reference cohort. Proportions with epsilon smoothing ($10^{-4}$) yield stable PSI values without numeric overflow.
- Execution latency drops from ~60s down to < 2.5s while preserving statistical fidelity within 0.3% error.

---

## 8. Frontend Architecture & Design Token Alignment (Phase 8)

### Decision 8.1: Unified React + TypeScript Single-Page Application
- Built with React 18, Vite, and Tailwind CSS.
- Integrates the six standalone Stitch design prototypes into a cohesive enterprise operations console:
  1. **Fleet View:** Real-time fleet health, filterable/sortable table, risk badge indicators.
  2. **Drive View:** Serial inspection, SMART telemetry sparklines, SHAP attribution bars, rule-based operational recommendation.
  3. **Analyze View:** Ad-hoc drive analyzer with live calculation, manual telemetry sliders, and OOD warnings.
  4. **Model Performance View:** PR curve visualization, baseline comparison table, cost-ratio threshold tuning curve.
  5. **Fleet Drift View:** Longitudinal cohort comparison, PSI gauges, distribution histograms.
  6. **Methodology View:** Full data provenance, mathematical formulation, Backblaze attribution, honest engineering limitations.
- Design tokens match `archival_telemetry_clean_desktop` specifications:
  - Background: Deep slate (`#0B0F17`)
  - Elevated surfaces: Charcoal panels (`#131B2E`, `#1A233A`)
  - Accent colors: Electric cyan (`#00F2FE`), amber warning (`#F59E0B`), crimson critical (`#EF4444`), emerald nominal (`#10B981`).



