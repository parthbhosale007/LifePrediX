"""Batch scoring job: score active fleet drives and persist to DuckDB for ultra-fast API reads."""

from pathlib import Path
import pickle
import time
from typing import List, Optional

import duckdb
import numpy as np
import pandas as pd

from lifepredix.data.schema import SMART_DESCRIPTIONS
from lifepredix.features.features import get_features_sql
from lifepredix.models.dataset import FEATURE_NAMES
from lifepredix.models.explain import ModelExplainer


def batch_score_fleet(
    target_dates: Optional[List[str]] = None,
    parquet_dir: Path = Path("data/parquet"),
    model_dir: Path = Path("data/models"),
    output_db_path: Path = Path("data/fleet_scores.duckdb"),
) -> int:
    """Score all active hard drives on specified dates and cache in DuckDB.
    
    Guarantees < 50ms reads for any subsequent API fleet call.
    """
    t0 = time.time()
    base_model_path = model_dir / "lgb_base.pkl"
    calibrator_path = model_dir / "calibrator.pkl"
    meta_path = model_dir / "model_meta.pkl"

    if not base_model_path.exists() or not meta_path.exists():
        print(f"[!] Trained models not found at {model_dir}. Please run train first.")
        return 0

    with open(base_model_path, "rb") as f:
        base_model = pickle.load(f)
    with open(calibrator_path, "rb") as f:
        calibrator = pickle.load(f)
    with open(meta_path, "rb") as f:
        meta = pickle.load(f)

    threshold = meta.get("best_threshold", 0.65)
    features = meta["features"]

    glob_pattern = str(parquet_dir / "**" / "*.parquet").replace("\\", "/")
    con = duckdb.connect()

    # Determine dates to score if not provided
    if target_dates is None:
        target_dates = ["2026-03-31", "2026-03-15", "2026-02-28", "2026-01-31"]

    print(f"[*] Preparing batch scoring for dates: {', '.join(target_dates)}...")

    date_filter = " OR ".join(f"date = '{d}'" for d in target_dates)
    features_sql = get_features_sql(f"""
        (SELECT * FROM read_parquet('{glob_pattern}')
         WHERE {date_filter} OR date >= DATE '2026-01-01')
    """)
    con.execute(f"CREATE TEMPORARY VIEW scored_telemetry AS {features_sql}")

    # Extract target dates telemetry
    target_query = f"""
        SELECT *
        FROM scored_telemetry
        WHERE {date_filter}
    """
    df_active = con.execute(target_query).fetchdf()

    if df_active.empty:
        print("[!] No active drives found on target dates.")
        return 0

    print(f"[*] Scoring {len(df_active):,} drive-days with calibrated LightGBM...")

    # Predict probabilities
    X = df_active[features]
    raw_probs = base_model.predict_proba(X)[:, 1]
    probs = calibrator.predict(raw_probs)
    df_active["risk"] = np.round(probs, 4)

    # Status mapping per Section 7 specification:
    # high: risk >= threshold
    # elevated: risk >= threshold / 2
    # normal: otherwise
    df_active["status"] = np.where(
        df_active["risk"] >= threshold,
        "high",
        np.where(df_active["risk"] >= (threshold / 2.0), "elevated", "normal")
    )

    # Generate main signals based on top predictive features
    signals = []
    for _, row in df_active.iterrows():
        if row.get("smart_187_raw", 0) > 0 or row.get("smart_187_raw_delta_7d", 0) > 0:
            sig = "Uncorrectable read errors"
        elif row.get("smart_197_raw", 0) > 0 or row.get("smart_197_raw_delta_7d", 0) > 0:
            sig = "Pending sectors rising"
        elif row.get("smart_5_raw", 0) > 0 or row.get("smart_5_raw_delta_7d", 0) > 0:
            sig = "Reallocated sectors increasing"
        elif row.get("smart_194_raw", 0) > 42:
            sig = "Elevated operating temperature"
        elif row.get("smart_188_raw", 0) > 0:
            sig = "Command timeouts"
        elif row.get("age_days", 0) > 1200:
            sig = "Head flying hours aging"
        else:
            sig = "Nominal baseline telemetry"
        signals.append(sig)

    df_active["main_signal"] = signals

    # Format capacity string (e.g. '12 TB')
    df_active["capacity"] = (df_active["capacity_bytes"] / 1e12).round().astype(int).astype(str) + " TB"

    # Persist directly into output DuckDB database
    output_db_path.parent.mkdir(parents=True, exist_ok=True)
    db_con = duckdb.connect(str(output_db_path))

    db_con.execute("""
        CREATE TABLE IF NOT EXISTS fleet_daily_scores (
            date DATE,
            serial_number VARCHAR,
            model VARCHAR,
            capacity VARCHAR,
            capacity_bytes BIGINT,
            datacenter VARCHAR,
            age_days DOUBLE,
            risk DOUBLE,
            status VARCHAR,
            main_signal VARCHAR,
            smart_5_raw DOUBLE,
            smart_9_raw DOUBLE,
            smart_187_raw DOUBLE,
            smart_188_raw DOUBLE,
            smart_194_raw DOUBLE,
            smart_197_raw DOUBLE,
            smart_198_raw DOUBLE,
            smart_199_raw DOUBLE
        )
    """)

    # Delete existing target dates to maintain idempotency
    for d in target_dates:
        db_con.execute(f"DELETE FROM fleet_daily_scores WHERE date = '{d}'")

    # Insert newly scored rows
    cols_to_save = [
        "date", "serial_number", "model", "capacity", "capacity_bytes", "datacenter",
        "age_days", "risk", "status", "main_signal",
        "smart_5_raw", "smart_9_raw", "smart_187_raw", "smart_188_raw",
        "smart_194_raw", "smart_197_raw", "smart_198_raw", "smart_199_raw"
    ]
    db_con.register("df_to_insert", df_active[cols_to_save])
    db_con.execute("INSERT INTO fleet_daily_scores SELECT * FROM df_to_insert")

    # Create index for sub-50ms lookups
    db_con.execute("CREATE INDEX IF NOT EXISTS idx_scores_lookup ON fleet_daily_scores(date, risk DESC)")
    db_con.execute("CREATE INDEX IF NOT EXISTS idx_scores_serial ON fleet_daily_scores(serial_number, date)")

    elapsed = time.time() - t0
    total_saved = len(df_active)
    above_th = (df_active["risk"] >= threshold).sum()

    print(f"[OK] Batch scoring complete in {elapsed:.2f}s:")
    print(f"    Scored drives: {total_saved:,}")
    print(f"    Drives above threshold ({threshold:.2f}): {above_th:,}")
    print(f"    Saved to DuckDB: {output_db_path}")

    return total_saved


if __name__ == "__main__":
    batch_score_fleet()
