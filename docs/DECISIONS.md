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


