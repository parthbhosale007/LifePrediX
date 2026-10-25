"""Feature engineering SQL and window functions for temporal drive telemetry."""

from typing import List, Optional
import duckdb
import pandas as pd

from lifepredix.data.schema import ALL_SELECTED_COLUMNS, SMART_ATTRIBUTES

TREND_ATTRIBUTES: List[int] = [5, 9, 187, 194, 197, 198]


def get_features_sql(table_or_view: str) -> str:
    """Generate DuckDB SQL to compute static, latest, and windowed trend features.
    
    Guarantees zero future leakage by restricting all window frames to:
    RANGE BETWEEN INTERVAL N DAYS PRECEDING AND CURRENT ROW.
    """
    trend_cols_sql = []
    for attr in TREND_ATTRIBUTES:
        col = f"smart_{attr}_raw"
        trend_cols_sql.extend([
            f"""COALESCE({col} - FIRST_VALUE({col}) OVER (
                PARTITION BY serial_number ORDER BY date 
                RANGE BETWEEN INTERVAL 7 DAYS PRECEDING AND CURRENT ROW
            ), 0.0) AS {col}_delta_7d""",

            f"""COALESCE({col} - FIRST_VALUE({col}) OVER (
                PARTITION BY serial_number ORDER BY date 
                RANGE BETWEEN INTERVAL 30 DAYS PRECEDING AND CURRENT ROW
            ), 0.0) AS {col}_delta_30d""",

            f"""MAX({col}) OVER (
                PARTITION BY serial_number ORDER BY date 
                RANGE BETWEEN INTERVAL 30 DAYS PRECEDING AND CURRENT ROW
            ) AS {col}_max_30d""",
        ])

    sql = f"""
    SELECT
        date,
        serial_number,
        model,
        capacity_bytes,
        failure,
        datacenter,
        ROUND(COALESCE(smart_9_raw / 24.0, 0), 1) AS age_days,
        
        -- Raw telemetry values
        smart_5_raw,
        smart_9_raw,
        smart_187_raw,
        smart_188_raw,
        smart_194_raw,
        smart_197_raw,
        smart_198_raw,
        smart_199_raw,
        smart_241_raw,
        smart_242_raw,

        -- Normalized SMART values
        smart_5_normalized,
        smart_9_normalized,
        smart_187_normalized,
        smart_188_normalized,
        smart_194_normalized,
        smart_197_normalized,
        smart_198_normalized,
        smart_199_normalized,

        -- Trend window features (7-day and 30-day delta and 30-day maximum)
        {', '.join(trend_cols_sql)}
    FROM {table_or_view}
    """
    return sql


def extract_features_df(df: pd.DataFrame) -> pd.DataFrame:
    """Extract full feature set from a DataFrame using DuckDB with zero copy."""
    con = duckdb.connect()
    con.register("df_raw", df)
    sql = get_features_sql("df_raw")
    return con.execute(sql).fetchdf()
