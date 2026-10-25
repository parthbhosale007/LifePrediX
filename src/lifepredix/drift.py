"""Population Stability Index (PSI) and data drift analytics module."""

import math
from pathlib import Path
from typing import Any, Dict, List, Tuple

import duckdb
import numpy as np
import pandas as pd

from lifepredix.data.schema import SMART_ATTRIBUTES, SMART_DESCRIPTIONS

DRIFT_FEATURES = [
    "smart_9_raw",    # Power-on hours
    "smart_194_raw",  # Operating temperature
    "smart_197_raw",  # Current pending sectors
    "smart_187_raw",  # Reported uncorrectable errors
    "smart_5_raw",    # Reallocated sectors
    "smart_188_raw",  # Command timeout
]


def calculate_psi(
    expected: np.ndarray,
    actual: np.ndarray,
    num_bins: int = 5,
    epsilon: float = 1e-4,
) -> Tuple[float, List[str], List[float], List[float]]:
    """Compute Population Stability Index (PSI) between two 1D numerical distributions."""
    # Drop NaNs
    exp = expected[~np.isnan(expected)]
    act = actual[~np.isnan(actual)]

    if len(exp) == 0 or len(act) == 0:
        return 0.0, [], [], []

    # Calculate bin edges using percentiles on expected distribution
    percentiles = np.linspace(0, 100, num_bins + 1)
    bin_edges = np.percentile(exp, percentiles)
    # Ensure distinct bin edges
    bin_edges = np.unique(bin_edges)
    if len(bin_edges) < 2:
        return 0.0, ["all"], [100.0], [100.0]

    # Calculate frequencies in bins
    exp_counts, _ = np.histogram(exp, bins=bin_edges)
    act_counts, _ = np.histogram(act, bins=bin_edges)

    # Convert to proportions with smoothing
    exp_pct = (exp_counts + epsilon) / (len(exp) + epsilon * len(exp_counts))
    act_pct = (act_counts + epsilon) / (len(act) + epsilon * len(act_counts))

    # Compute PSI: sum((actual - expected) * ln(actual / expected))
    psi_val = np.sum((act_pct - exp_pct) * np.log(act_pct / exp_pct))

    bin_labels = []
    for i in range(len(bin_edges) - 1):
        bin_labels.append(f"{bin_edges[i]:.0f}–{bin_edges[i+1]:.0f}")

    exp_pct_display = [round(float(p * 100), 1) for p in exp_pct]
    act_pct_display = [round(float(p * 100), 1) for p in act_pct]

    return float(psi_val), bin_labels, exp_pct_display, act_pct_display


def analyze_fleet_drift(
    parquet_dir: Path = Path("data/parquet"),
    period_a_filter: str = "year = 2025 AND month IN (10, 11, 12)",
    period_b_filter: str = "year = 2026 AND month IN (1, 2, 3)",
    period_a_label: str = "Q4 2025",
    period_b_label: str = "Q1 2026",
    sample_size: int = 25000,
) -> Dict[str, Any]:
    """Compute PSI across tracked reliability features between two cohorts using DuckDB."""
    glob_pattern = str(parquet_dir / "**" / "*.parquet").replace("\\", "/")
    con = duckdb.connect()

    # Get cohort counts
    q_counts = f"""
    SELECT
        COUNT(CASE WHEN {period_a_filter} THEN 1 END) AS count_a,
        COUNT(CASE WHEN {period_b_filter} THEN 1 END) AS count_b
    FROM read_parquet('{glob_pattern}')
    WHERE {period_a_filter} OR {period_b_filter}
    """
    counts_res = con.execute(q_counts).fetchdf().iloc[0]
    count_a = int(counts_res["count_a"])
    count_b = int(counts_res["count_b"])

    # Sample representative cohorts efficiently across all drift features in a single pass
    cols_sql = ", ".join(DRIFT_FEATURES)
    q_sample = f"""
    SELECT *, 'A' AS cohort FROM (
        SELECT {cols_sql}
        FROM read_parquet('{glob_pattern}')
        WHERE {period_a_filter}
    ) USING SAMPLE {sample_size} ROWS
    UNION ALL
    SELECT *, 'B' AS cohort FROM (
        SELECT {cols_sql}
        FROM read_parquet('{glob_pattern}')
        WHERE {period_b_filter}
    ) USING SAMPLE {sample_size} ROWS
    """
    df_sample = con.execute(q_sample).fetchdf()
    df_a = df_sample[df_sample["cohort"] == "A"]
    df_b = df_sample[df_sample["cohort"] == "B"]

    features_report = []
    max_psi = 0.0
    max_psi_feature = ""

    for col in DRIFT_FEATURES:
        attr_id = int(col.split("_")[1])
        desc = SMART_DESCRIPTIONS.get(attr_id, col)

        vals_a = df_a[col].dropna().to_numpy()
        vals_b = df_b[col].dropna().to_numpy()

        if len(vals_a) > 0 and len(vals_b) > 0:
            psi, bins, exp_pct, act_pct = calculate_psi(vals_a, vals_b)
        else:
            psi, bins, exp_pct, act_pct = 0.0, [], [], []

        status = "high" if psi >= 0.25 else "moderate" if psi >= 0.1 else "low"
        if psi > max_psi:
            max_psi = psi
            max_psi_feature = desc

        features_report.append({
            "name": desc,
            "feature": col,
            "psi": round(psi, 3),
            "status": status,
            "distribution": {
                "bins": bins,
                "period_a_counts": exp_pct,
                "period_b_counts": act_pct,
            },
        })

    drift_status = (
        "Significant distribution shift - retrain recommended"
        if max_psi >= 0.25
        else "Nominal operational gradient - drift stable"
        if max_psi < 0.1
        else "Moderate distribution shift in fleet telemetry"
    )

    return {
        "period_a": period_a_label,
        "period_b": period_b_label,
        "period_a_count": count_a,
        "period_b_count": count_b,
        "max_psi": round(max_psi, 3),
        "max_psi_feature": max_psi_feature,
        "drift_status": drift_status,
        "features": features_report,
    }

