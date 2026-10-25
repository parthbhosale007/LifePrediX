"""Inspect Parquet datasets using DuckDB and generate data summary report."""

import sys
import time
from pathlib import Path
from typing import Dict, Any

import duckdb
from lifepredix.data.schema import ALL_SELECTED_COLUMNS, SMART_ATTRIBUTES, SMART_DESCRIPTIONS


def inspect_parquet_dataset(parquet_dir: Path = Path("data/parquet")) -> Dict[str, Any]:
    """Analyze the partitioned Parquet files using DuckDB."""
    glob_pattern = str(parquet_dir / "**" / "*.parquet").replace("\\", "/")
    parquet_files = list(parquet_dir.rglob("*.parquet"))
    
    if not parquet_files:
        print(f"[!] No parquet files found in {parquet_dir}")
        return {}

    print(f"[*] Analyzing {len(parquet_files)} parquet files via DuckDB...")
    t0 = time.time()
    con = duckdb.connect()

    # Core fleet statistics
    query_core = f"""
    SELECT
        COUNT(*) AS total_rows,
        COUNT(DISTINCT serial_number) AS unique_drives,
        COUNT(DISTINCT model) AS unique_models,
        SUM(failure) AS total_failures,
        MIN(date) AS start_date,
        MAX(date) AS end_date
    FROM read_parquet('{glob_pattern}')
    """
    core_stats = con.execute(query_core).fetchdf().iloc[0].to_dict()

    # Missing value rates for each column
    missing_cols_sql = []
    for col in ALL_SELECTED_COLUMNS:
        missing_cols_sql.append(f"ROUND(100.0 * SUM(CASE WHEN {col} IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS missing_pct_{col}")

    query_missing = f"""
    SELECT
        {', '.join(missing_cols_sql)}
    FROM read_parquet('{glob_pattern}')
    """
    missing_stats = con.execute(query_missing).fetchdf().iloc[0].to_dict()

    # Top drive models
    query_models = f"""
    SELECT
        model,
        COUNT(DISTINCT serial_number) AS drive_count,
        COUNT(*) AS drive_days,
        SUM(failure) AS failure_count,
        ROUND(100.0 * SUM(failure) / NULLIF(COUNT(DISTINCT serial_number), 0), 2) AS failure_rate_pct
    FROM read_parquet('{glob_pattern}')
    GROUP BY model
    ORDER BY drive_count DESC
    LIMIT 12
    """
    top_models_df = con.execute(query_models).fetchdf()

    dt = time.time() - t0
    print(f"[OK] DuckDB analysis completed in {dt:.2f} seconds.")

    results = {
        "files_count": len(parquet_files),
        "core_stats": core_stats,
        "missing_stats": missing_stats,
        "top_models": top_models_df,
    }
    return results


def print_and_save_report(results: Dict[str, Any], output_md: Path = Path("docs/DATA.md")) -> None:
    """Print results table and write docs/DATA.md."""
    if not results:
        print("[!] No results to report.")
        return

    core = results["core_stats"]
    missing = results["missing_stats"]
    models_df = results["top_models"]

    report_lines = [
        "# Backblaze Drive Stats Dataset Report (Phase 1)",
        "",
        "> Generated automatically by `lifepredix.data.inspect`. All metrics are directly measured on real Backblaze telemetry.",
        "",
        "## 1. Fleet Overview",
        "",
        f"- **Observation Window:** `{core['start_date']}` to `{core['end_date']}`",
        f"- **Total Drive-Days (Rows):** `{int(core['total_rows']):,}`",
        f"- **Unique Physical Hard Drives:** `{int(core['unique_drives']):,}`",
        f"- **Unique Drive Models:** `{int(core['unique_models'])}`",
        f"- **Observed Failure Events (`failure = 1`):** `{int(core['total_failures']):,}`",
        f"- **Natural Failure Rate:** `{(core['total_failures'] / core['total_rows'] * 100):.4f}%` of drive-days",
        "",
        "## 2. Telemetry Attribute Coverage & Missing-Value Rates",
        "",
        "Missing values are retained as NULL per specification (no zero-imputation), because hard drive vendors implement different SMART subsets.",
        "",
        "| Attribute | SMART ID | Description | Missing Rate (%) | Populated Rate (%) |",
        "| :--- | :--- | :--- | :--- | :--- |",
    ]

    for attr in SMART_ATTRIBUTES:
        raw_col = f"smart_{attr}_raw"
        pct_miss = missing.get(f"missing_pct_{raw_col}", 0.0)
        desc = SMART_DESCRIPTIONS.get(attr, raw_col)
        report_lines.append(
            f"| `{raw_col}` | SMART {attr} | {desc} | {pct_miss:.2f}% | {(100.0 - pct_miss):.2f}% |"
        )

    report_lines.extend([
        "",
        "## 3. Top Drive Models Across Fleet",
        "",
        "| Drive Model | Unique Drives | Drive-Days | Failures Observed | Failure Rate (%) |",
        "| :--- | :--- | :--- | :--- | :--- |",
    ])

    for _, row in models_df.iterrows():
        report_lines.append(
            f"| `{row['model']}` | {int(row['drive_count']):,} | {int(row['drive_days']):,} | {int(row['failure_count']):,} | {row['failure_rate_pct']:.2f}% |"
        )

    report_lines.extend([
        "",
        "## 4. Citation and Attribution",
        "",
        "Telemetry data provided by Backblaze under MIT license.",
        "Reference: Backblaze Hard Drive Test Data (https://www.backblaze.com/cloud-storage/resources/hard-drive-test-data).",
    ])

    report_text = "\n".join(report_lines)
    output_md.parent.mkdir(parents=True, exist_ok=True)
    with open(output_md, "w", encoding="utf-8") as f:
        f.write(report_text)

    print("\n" + "="*70)
    print(" " * 18 + "PHASE 1 DATA REPORT")
    print("="*70)
    print(f"Date Range:       {core['start_date']} to {core['end_date']}")
    print(f"Total Rows:       {int(core['total_rows']):,}")
    print(f"Unique Drives:    {int(core['unique_drives']):,}")
    print(f"Total Failures:   {int(core['total_failures']):,}")
    print(f"Unique Models:    {int(core['unique_models'])}")
    print("-"*70)
    print("Top Models Sample:")
    for _, row in models_df.head(5).iterrows():
        print(f"  {row['model']:<25} Drives: {int(row['drive_count']):<8} Failures: {int(row['failure_count'])}")
    print("="*70)
    print(f"[OK] Written report to {output_md}")


if __name__ == "__main__":
    res = inspect_parquet_dataset()
    print_and_save_report(res)
