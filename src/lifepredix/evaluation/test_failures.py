import duckdb
import pickle
import numpy as np
import pandas as pd
from lifepredix.models.dataset import build_train_val_test_splits
from lifepredix.models.explain import ModelExplainer

con = duckdb.connect()
print("[*] Finding actual failure events for bucket 9 in Q1 2026...")
failures_df = con.execute("""
    SELECT
        serial_number,
        model,
        MIN(date) AS fail_date
    FROM read_parquet('data/parquet/**/*.parquet')
    WHERE year = 2026 AND month IN (1, 2, 3)
      AND failure = 1
      AND ABS(HASH(serial_number)) % 10 = 9
    GROUP BY serial_number, model
""").fetchdf()

print(f"Found {len(failures_df)} distinct drives with failure=1 in test bucket 9 in Q1 2026.")
print(failures_df.head(10))

