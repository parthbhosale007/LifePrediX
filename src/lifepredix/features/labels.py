"""Label construction for 30-day hard drive failure prediction with censoring handling."""

from typing import Optional
import duckdb
import pandas as pd


def get_label_sql(table_or_view: str, global_end_date: Optional[str] = None) -> str:
    """Generate DuckDB SQL to assign 30-day failure labels and censoring flags.
    
    Rules per LifePredix Specification Section 3:
    1. Positive (label = 1): drive has failure = 1 on a day in (t, t + 30 days].
    2. Negative (label = 0): drive does not fail in (t, t + 30 days], and either:
       - continues reporting on or after day t + 30 days (t_max >= t + 30), or
       - experienced failure strictly after t + 30 days.
    3. Excluded (label = NULL / is_censored = 1):
       - drive-days where t + 30 days extends past global dataset end date, OR
       - censored drives that disappear before t + 30 days without a failure flag.
    """
    global_end_expr = (
        f"DATE '{global_end_date}'" if global_end_date else "(SELECT MAX(date) FROM source_data)"
    )

    sql = f"""
    WITH source_data AS (
        SELECT * FROM {table_or_view}
    ),
    drive_outcomes AS (
        SELECT
            serial_number,
            MAX(date) AS max_date,
            MIN(CASE WHEN failure = 1 THEN date END) AS failure_date,
            MAX(failure) AS ever_failed
        FROM source_data
        GROUP BY serial_number
    ),
    dataset_bounds AS (
        SELECT {global_end_expr} AS global_max_date
    )
    SELECT
        s.*,
        o.failure_date,
        o.max_date AS drive_last_date,
        b.global_max_date,
        CASE
            -- Case 1: Positive label
            -- Drive fails within (t, t + 30 days]
            WHEN o.failure_date IS NOT NULL 
                 AND o.failure_date > s.date 
                 AND o.failure_date <= s.date + INTERVAL 30 DAYS
            THEN 1

            -- Case 3a: Excluded due to running past global end of dataset
            WHEN s.date + INTERVAL 30 DAYS > b.global_max_date
            THEN NULL

            -- Case 3b: Excluded due to censoring (disappears before t + 30 without failure)
            WHEN o.failure_date IS NULL AND o.max_date < s.date + INTERVAL 30 DAYS
            THEN NULL

            -- Case 2: Clean negative label
            -- Drive still active on or after t + 30 days without failure in the window
            WHEN (o.max_date >= s.date + INTERVAL 30 DAYS)
                 OR (o.failure_date > s.date + INTERVAL 30 DAYS)
            THEN 0

            ELSE NULL
        END AS label_30d,
        CASE
            WHEN (s.date + INTERVAL 30 DAYS > b.global_max_date)
                 OR (o.failure_date IS NULL AND o.max_date < s.date + INTERVAL 30 DAYS)
            THEN 1
            ELSE 0
        END AS is_censored_or_end
    FROM source_data s
    JOIN drive_outcomes o ON s.serial_number = o.serial_number
    CROSS JOIN dataset_bounds b
    """
    return sql


def label_dataframe(df: pd.DataFrame, global_end_date: Optional[str] = None) -> pd.DataFrame:
    """Convenience helper to apply labeling logic directly to a Pandas DataFrame using DuckDB."""
    con = duckdb.connect()
    con.register("df_input", df)
    sql = get_label_sql("df_input", global_end_date=global_end_date)
    return con.execute(sql).fetchdf()

