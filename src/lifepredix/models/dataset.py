"""High-performance, memory-bounded dataset extraction with DuckDB."""

from pathlib import Path
from typing import Dict, List, Optional, Tuple
import duckdb
import numpy as np
import pandas as pd

from lifepredix.data.schema import ALL_SELECTED_COLUMNS
from lifepredix.features.features import get_features_sql, TREND_ATTRIBUTES

FEATURE_NAMES: List[str] = [
    # Static & capacity
    "capacity_bytes",
    "age_days",
    # Raw SMART telemetry
    "smart_5_raw",
    "smart_9_raw",
    "smart_187_raw",
    "smart_188_raw",
    "smart_194_raw",
    "smart_197_raw",
    "smart_198_raw",
    "smart_199_raw",
    "smart_241_raw",
    "smart_242_raw",
    # Normalized SMART
    "smart_5_normalized",
    "smart_9_normalized",
    "smart_187_normalized",
    "smart_188_normalized",
    "smart_194_normalized",
    "smart_197_normalized",
    "smart_198_normalized",
    "smart_199_normalized",
]

# Add trend features
for attr in TREND_ATTRIBUTES:
    FEATURE_NAMES.extend([
        f"smart_{attr}_raw_delta_7d",
        f"smart_{attr}_raw_delta_30d",
        f"smart_{attr}_raw_max_30d",
    ])


def build_train_val_test_splits(
    parquet_dir: Path = Path("data/parquet"),
    negative_sample_rate: float = 0.03,
    sample_seed: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Extract train, validation, and untouched test splits efficiently with DuckDB.
    
    Guarantees:
    - Time-split: strictly separated chronological partitions:
        - Train: 2025 Q2 + Q3 (2025-04 to 2025-09)
        - Val:   2025 Q4 (2025-10 to 2025-12)
        - Test:  2026 Q1 (2026-01 to 2026-03)
    - Drive-disjointness: Hash partitioning guarantees disjoint physical drive populations.
    - Leakage prevention: Rolling features strictly backwards-looking.
    - Memory bounding: Lightweight streaming through DuckDB (< 1 GB RAM).
    """
    glob_pattern = str(parquet_dir / "**" / "*.parquet").replace("\\", "/")
    con = duckdb.connect()

    print("[*] Indexing fleet outcomes and drive lifespans with DuckDB...")

    # 1. Map failures and drive lifespans
    con.execute(f"""
        CREATE TEMPORARY TABLE drive_lifespans AS
        SELECT
            serial_number,
            MAX(model) AS model,
            MAX(capacity_bytes) AS capacity_bytes,
            MIN(date) AS min_date,
            MAX(date) AS max_date,
            MIN(CASE WHEN failure = 1 THEN date END) AS failure_date,
            MAX(failure) AS ever_failed,
            ABS(HASH(serial_number)) % 10 AS drive_bucket
        FROM read_parquet('{glob_pattern}')
        GROUP BY serial_number
    """)

    con.execute(f"""
        CREATE TEMPORARY VIEW global_dataset_bounds AS
        SELECT MAX(date) AS global_max_date FROM read_parquet('{glob_pattern}')
    """)

    print("[*] Identifying positive drive-days and stratified negative candidates...")
    
    # 2. Select drives for train, val, test splits
    # Train: drive_bucket 0..6 (70% disjoint drives)
    # Val:   drive_bucket 7..8 (20% disjoint drives)
    # Test:  drive_bucket 9    (10% disjoint drives)
    con.execute(f"""
        CREATE TEMPORARY TABLE selected_drives AS
        SELECT
            l.*,
            CASE
                WHEN l.drive_bucket < 7 THEN 'train'
                WHEN l.drive_bucket IN (7, 8) THEN 'val'
                ELSE 'test'
            END AS split_assignment
        FROM drive_lifespans l
        WHERE
            -- Exclude drives that were immediately censored without observation
            (l.failure_date IS NOT NULL OR l.max_date - l.min_date >= 15)
            AND (
                -- Keep all failed drives in their respective split
                l.ever_failed = 1
                -- Or sample healthy drives
                OR (ABS(HASH(l.serial_number || 'sample')) % 1000 < {int(negative_sample_rate * 1000)})
            )
    """)

    # 3. Pull telemetry strictly for selected drives and compute features with zero copy
    con.execute(f"""
        CREATE TEMPORARY VIEW raw_selected_telemetry AS
        SELECT r.*
        FROM read_parquet('{glob_pattern}') r
        JOIN selected_drives s ON r.serial_number = s.serial_number
    """)

    features_sql = get_features_sql("raw_selected_telemetry")
    con.execute(f"CREATE TEMPORARY TABLE fleet_features AS {features_sql}")

    # 4. Apply 30-day failure labeling
    print("[*] Applying 30-day ground-truth labeling with censoring handling...")
    con.execute("""
        CREATE TEMPORARY TABLE labeled_features AS
        SELECT
            f.*,
            s.split_assignment,
            s.failure_date,
            s.max_date AS drive_last_date,
            strftime(f.date, '%Y-%m') AS year_month,
            CASE
                -- Positive label: fails in (t, t + 30 days]
                WHEN s.failure_date IS NOT NULL 
                     AND s.failure_date > f.date 
                     AND s.failure_date <= f.date + INTERVAL 30 DAYS
                THEN 1

                -- Excluded: exceeds global dataset bounds
                WHEN f.date + INTERVAL 30 DAYS > b.global_max_date
                THEN NULL

                -- Excluded: right-censored before t + 30
                WHEN s.failure_date IS NULL AND s.max_date < f.date + INTERVAL 30 DAYS
                THEN NULL

                -- Clean negative: observed alive >= t + 30 or failed after t + 30
                WHEN (s.max_date >= f.date + INTERVAL 30 DAYS) 
                     OR (s.failure_date > f.date + INTERVAL 30 DAYS)
                THEN 0

                ELSE NULL
            END AS label_30d
        FROM fleet_features f
        JOIN selected_drives s ON f.serial_number = s.serial_number
        CROSS JOIN global_dataset_bounds b
        WHERE f.date IS NOT NULL
    """)

    # 5. Extract Chronological Partitions
    # Train: 2025 Q2 + Q3 (2025-04 to 2025-09)
    print("[*] Assembling Train partition (2025 Q2 – Q3)...")
    train_df = con.execute("""
        SELECT *
        FROM labeled_features
        WHERE split_assignment = 'train'
          AND year_month BETWEEN '2025-04' AND '2025-09'
          AND label_30d IS NOT NULL
    """).fetchdf()

    # Val: 2025 Q4 (2025-10 to 2025-12)
    print("[*] Assembling Validation partition (2025 Q4)...")
    val_df = con.execute("""
        SELECT *
        FROM labeled_features
        WHERE split_assignment = 'val'
          AND year_month BETWEEN '2025-10' AND '2025-12'
          AND label_30d IS NOT NULL
    """).fetchdf()

    # Test: 2026 Q1 (2026-01 to 2026-03)
    print("[*] Assembling Untouched Out-of-Time Test partition (2026 Q1)...")
    test_df = con.execute("""
        SELECT *
        FROM labeled_features
        WHERE split_assignment = 'test'
          AND year_month BETWEEN '2026-01' AND '2026-03'
          AND label_30d IS NOT NULL
    """).fetchdf()

    print("[OK] Partitions created with real telemetry:")
    print(f"    Train: {len(train_df):,} drive-days ({(train_df['label_30d'] == 1).sum():,} positive labels)")
    print(f"    Val:   {len(val_df):,} drive-days ({(val_df['label_30d'] == 1).sum():,} positive labels)")
    print(f"    Test:  {len(test_df):,} drive-days ({(test_df['label_30d'] == 1).sum():,} positive labels)")

    return train_df, val_df, test_df

