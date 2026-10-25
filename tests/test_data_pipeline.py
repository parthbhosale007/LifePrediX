"""Unit tests for LifePredix Phase 1 data pipeline."""

import io
from pathlib import Path
import duckdb
import pyarrow as pa
import pyarrow.csv as pv
import pyarrow.parquet as pq
import pytest

from lifepredix.data.schema import ALL_SELECTED_COLUMNS, SMART_ATTRIBUTES, COLUMN_TYPES
from lifepredix.data.to_parquet import get_column_types_dict


def test_schema_coverage():
    """Verify that all core columns and essential SMART attributes are configured."""
    assert "date" in ALL_SELECTED_COLUMNS
    assert "serial_number" in ALL_SELECTED_COLUMNS
    assert "model" in ALL_SELECTED_COLUMNS
    assert "capacity_bytes" in ALL_SELECTED_COLUMNS
    assert "failure" in ALL_SELECTED_COLUMNS
    
    # Check key predictive SMART indicators
    for attr in [5, 9, 187, 188, 194, 197, 198, 199]:
        assert attr in SMART_ATTRIBUTES
        assert f"smart_{attr}_raw" in ALL_SELECTED_COLUMNS
        assert f"smart_{attr}_normalized" in ALL_SELECTED_COLUMNS


def test_column_types_dict():
    """Verify PyArrow types are correctly mapped for DuckDB compatibility."""
    type_map = get_column_types_dict()
    assert type_map["date"] == pa.date32()
    assert type_map["serial_number"] == pa.string()
    assert type_map["capacity_bytes"] == pa.int64()
    assert type_map["failure"] == pa.int8()
    assert type_map["smart_5_raw"] == pa.float64()
    assert type_map["smart_187_raw"] == pa.float64()


def test_parquet_conversion_and_duckdb_query(tmp_path: Path):
    """Test converting synthetic Backblaze CSV rows into partitioned Parquet and querying with DuckDB."""
    sample_csv = b"""date,serial_number,model,capacity_bytes,failure,smart_5_raw,smart_9_raw,smart_187_raw,smart_197_raw,unrelated_col
2026-03-01,SN_ALPHA,ST12000NM0007,12000000000000,0,0,12000,0,0,foo
2026-03-02,SN_ALPHA,ST12000NM0007,12000000000000,0,5,12024,1,2,bar
2026-03-03,SN_ALPHA,ST12000NM0007,12000000000000,1,12,12048,4,8,baz
2026-03-01,SN_BETA,WUH721816ALE6L4,16000000000000,0,0,8000,0,0,test
"""
    # Read with PyArrow
    pa_types = get_column_types_dict()
    cols_to_read = [c for c in ALL_SELECTED_COLUMNS if c in [
        "date", "serial_number", "model", "capacity_bytes", "failure",
        "smart_5_raw", "smart_9_raw", "smart_187_raw", "smart_197_raw"
    ]]
    col_types = {c: pa_types[c] for c in cols_to_read}
    
    opts = pv.ConvertOptions(include_columns=cols_to_read, column_types=col_types)
    table = pv.read_csv(io.BytesIO(sample_csv), convert_options=opts)
    
    # Fill remaining columns with nulls
    for col in ALL_SELECTED_COLUMNS:
        if col not in table.column_names:
            table = table.append_column(col, pa.nulls(len(table), type=pa_types[col]))
            
    # Add partition columns
    import pyarrow.compute as pc
    table = table.append_column("year", pc.year(table["date"]))
    table = table.append_column("month", pc.month(table["date"]))
    
    out_file = tmp_path / "year=2026" / "month=03" / "2026-03-01.parquet"
    out_file.parent.mkdir(parents=True)
    pq.write_table(table, str(out_file), compression="snappy")
    
    assert out_file.exists()
    
    # Query with DuckDB
    con = duckdb.connect()
    res = con.execute(f"""
        SELECT 
            COUNT(*) AS row_count,
            COUNT(DISTINCT serial_number) AS drive_count,
            SUM(failure) AS total_failures,
            MAX(smart_187_raw) AS max_uncorrectable
        FROM read_parquet('{str(out_file).replace("\\", "/")}')
    """).fetchdf().iloc[0]
    
    assert res["row_count"] == 4
    assert res["drive_count"] == 2
    assert res["total_failures"] == 1
    assert res["max_uncorrectable"] == 4.0

