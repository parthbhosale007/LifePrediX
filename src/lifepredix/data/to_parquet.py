"""Convert Backblaze Drive Stats CSVs inside zip archives to partitioned Parquet files."""

import io
import os
import sys
import time
import zipfile
from pathlib import Path
from typing import List, Optional, Set

import pyarrow as pa
import pyarrow.csv as pv
import pyarrow.parquet as pq
import pyarrow.compute as pc

from lifepredix.data.schema import ALL_SELECTED_COLUMNS, COLUMN_TYPES


def get_column_types_dict() -> dict:
    """Build PyArrow DataType map for selected columns."""
    type_map = {
        "date": pa.date32(),
        "serial_number": pa.string(),
        "model": pa.string(),
        "capacity_bytes": pa.int64(),
        "failure": pa.int8(),
        "datacenter": pa.string(),
    }
    for col in ALL_SELECTED_COLUMNS:
        if col.startswith("smart_"):
            type_map[col] = pa.float64()
    return type_map


def convert_zip_to_parquet(
    zip_path: Path,
    output_root: Path,
    verbose: bool = True,
) -> int:
    """Extract CSVs from a Backblaze quarterly zip and save as monthly partitioned Parquet files.
    
    Returns the total number of rows converted.
    """
    output_root.mkdir(parents=True, exist_ok=True)
    total_rows = 0
    start_time = time.time()
    pa_types = get_column_types_dict()

    if not zip_path.exists():
        raise FileNotFoundError(f"Zip file not found: {zip_path}")

    with zipfile.ZipFile(zip_path, "r") as zf:
        csv_names = [name for name in zf.namelist() if name.endswith(".csv") and not name.startswith("__MACOSX")]
        csv_names.sort()

        if verbose:
            print(f"[*] Processing {zip_path.name}: found {len(csv_names)} daily CSV files.")

        for idx, csv_name in enumerate(csv_names):
            # Derive target date from filename (e.g. '2026-02-15.csv' or 'data_Q1_2026/2026-02-15.csv')
            stem = Path(csv_name).stem
            parts = stem.split("-")
            if len(parts) == 3 and len(parts[0]) == 4:
                year, month, day = parts[0], parts[1], parts[2]
                month_int = int(month)
            else:
                year, month_int = "unknown", 0

            part_dir = output_root / f"year={year}" / f"month={month_int:02d}"
            part_file = part_dir / f"{stem}.parquet"

            if part_file.exists():
                if idx % 15 == 0 and verbose:
                    print(f"    [Skip] {stem}.parquet already converted ({idx+1}/{len(csv_names)})")
                continue

            part_dir.mkdir(parents=True, exist_ok=True)

            with zf.open(csv_name) as f:
                # Read header first to find present columns
                header_line = f.readline().decode("utf-8", errors="ignore").strip()
                present_cols = [c.strip() for c in header_line.split(",")]
                present_set: Set[str] = set(present_cols)

                # Determine which of our selected columns exist in this file
                cols_to_read = [c for c in ALL_SELECTED_COLUMNS if c in present_set]
                col_types_subset = {c: pa_types[c] for c in cols_to_read if c in pa_types}

                f.seek(0)
                convert_opts = pv.ConvertOptions(
                    include_columns=cols_to_read,
                    column_types=col_types_subset,
                )
                read_opts = pv.ReadOptions(use_threads=True, block_size=10 * 1024 * 1024)

                try:
                    table = pv.read_csv(f, read_options=read_opts, convert_options=convert_opts)
                except Exception as e:
                    print(f"    [!] Error reading {csv_name}: {e}, skipping.")
                    continue

                # Add missing selected columns as null arrays so schema remains uniform
                for col in ALL_SELECTED_COLUMNS:
                    if col not in table.column_names:
                        null_arr = pa.nulls(len(table), type=pa_types[col])
                        table = table.append_column(col, null_arr)

                # Add year and month partition columns
                if "date" in table.column_names:
                    year_arr = pc.year(table["date"])
                    month_arr = pc.month(table["date"])
                else:
                    year_arr = pa.array([int(year)] * len(table), type=pa.int32())
                    month_arr = pa.array([month_int] * len(table), type=pa.int32())

                table = table.append_column("year", year_arr)
                table = table.append_column("month", month_arr)

                # Write to temporary parquet file and atomically rename
                tmp_file = part_dir / f"{stem}.parquet.tmp"
                pq.write_table(table, str(tmp_file), compression="snappy")
                if part_file.exists():
                    part_file.unlink()
                tmp_file.rename(part_file)
                total_rows += len(table)

            if verbose and (idx % 10 == 0 or idx == len(csv_names) - 1):
                elapsed = time.time() - start_time
                print(f"    Converted {idx+1}/{len(csv_names)} days -> {part_file.name} ({len(table):,} rows, {elapsed:.1f}s elapsed)")

    if verbose:
        print(f"[OK] Converted {zip_path.name}: {total_rows:,} new rows written to {output_root}.")
    return total_rows


def convert_all_raw_zips(raw_dir: Path = Path("data/raw"), parquet_dir: Path = Path("data/parquet")) -> int:
    """Find all zip files in raw_dir and convert them to Parquet."""
    zips = list(raw_dir.glob("*.zip"))
    if not zips:
        print(f"[!] No zip files found in {raw_dir}")
        return 0

    zips.sort()
    total = 0
    for z in zips:
        total += convert_zip_to_parquet(z, parquet_dir)
    return total


if __name__ == "__main__":
    raw_path = Path("data/raw")
    parquet_path = Path("data/parquet")
    if len(sys.argv) > 1:
        target_zip = Path(sys.argv[1])
        convert_zip_to_parquet(target_zip, parquet_path)
    else:
        convert_all_raw_zips(raw_path, parquet_path)
