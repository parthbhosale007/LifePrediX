"""Unit tests on hand-made tiny dataset proving 30-day labeling, censoring, and no-leakage."""

import pandas as pd
import pytest

from lifepredix.features.labels import label_dataframe
from lifepredix.features.features import extract_features_df


@pytest.fixture
def tiny_hand_made_telemetry():
    """Build a deterministic miniature fleet timeline.
    
    Timeline: 2026-01-01 to 2026-03-01 (60 days total).
    
    Drives:
    1. DRIVE_FAIL_SOON: Reports 2026-01-01..2026-01-20. Fails on 2026-01-20.
    2. DRIVE_FAIL_LATER: Reports 2026-01-01..2026-02-15. Fails on 2026-02-15 (45 days later).
    3. DRIVE_HEALTHY: Reports 2026-01-01..2026-03-01. Never fails.
    4. DRIVE_CENSORED: Reports 2026-01-01..2026-01-15. Disappears without failure flag.
    5. DRIVE_AT_END: Reports up to 2026-02-20. 30-day window passes global end (2026-03-01).
    """
    rows = []
    
    # 1. DRIVE_FAIL_SOON: Fails 2026-01-20
    for d in range(1, 21):
        dt = f"2026-01-{d:02d}"
        fail = 1 if d == 20 else 0
        rows.append({
            "date": dt,
            "serial_number": "DRIVE_FAIL_SOON",
            "model": "MODEL_A",
            "capacity_bytes": 1000,
            "datacenter": "dc1",
            "failure": fail,
            "smart_5_raw": d,
            "smart_9_raw": d * 24,
            "smart_187_raw": 0 if d < 15 else (d - 14),
            "smart_194_raw": 35,
            "smart_197_raw": 0,
            "smart_198_raw": 0,
            "smart_188_raw": 0,
            "smart_199_raw": 0,
            "smart_241_raw": 0,
            "smart_242_raw": 0,
            "smart_5_normalized": 100,
            "smart_9_normalized": 100,
            "smart_187_normalized": 100,
            "smart_188_normalized": 100,
            "smart_194_normalized": 100,
            "smart_197_normalized": 100,
            "smart_198_normalized": 100,
            "smart_199_normalized": 100,
        })

    # 2. DRIVE_FAIL_LATER: Fails on 2026-02-15 (45 days after Jan 1)
    dates_later = pd.date_range("2026-01-01", "2026-02-15")
    for dt in dates_later:
        dt_str = dt.strftime("%Y-%m-%d")
        fail = 1 if dt_str == "2026-02-15" else 0
        rows.append({
            "date": dt_str,
            "serial_number": "DRIVE_FAIL_LATER",
            "model": "MODEL_A",
            "capacity_bytes": 1000,
            "datacenter": "dc1",
            "failure": fail,
            "smart_5_raw": 0,
            "smart_9_raw": 1000,
            "smart_187_raw": 0,
            "smart_194_raw": 36,
            "smart_197_raw": 0,
            "smart_198_raw": 0,
            "smart_188_raw": 0,
            "smart_199_raw": 0,
            "smart_241_raw": 0,
            "smart_242_raw": 0,
            "smart_5_normalized": 100,
            "smart_9_normalized": 100,
            "smart_187_normalized": 100,
            "smart_188_normalized": 100,
            "smart_194_normalized": 100,
            "smart_197_normalized": 100,
            "smart_198_normalized": 100,
            "smart_199_normalized": 100,
        })

    # 3. DRIVE_HEALTHY: Reports full 60 days
    dates_healthy = pd.date_range("2026-01-01", "2026-03-01")
    for dt in dates_healthy:
        rows.append({
            "date": dt.strftime("%Y-%m-%d"),
            "serial_number": "DRIVE_HEALTHY",
            "model": "MODEL_B",
            "capacity_bytes": 2000,
            "datacenter": "dc2",
            "failure": 0,
            "smart_5_raw": 0,
            "smart_9_raw": 5000,
            "smart_187_raw": 0,
            "smart_194_raw": 32,
            "smart_197_raw": 0,
            "smart_198_raw": 0,
            "smart_188_raw": 0,
            "smart_199_raw": 0,
            "smart_241_raw": 0,
            "smart_242_raw": 0,
            "smart_5_normalized": 100,
            "smart_9_normalized": 100,
            "smart_187_normalized": 100,
            "smart_188_normalized": 100,
            "smart_194_normalized": 100,
            "smart_197_normalized": 100,
            "smart_198_normalized": 100,
            "smart_199_normalized": 100,
        })

    # 4. DRIVE_CENSORED: Reports 2026-01-01..2026-01-15, vanishes with 0 failure
    for d in range(1, 16):
        rows.append({
            "date": f"2026-01-{d:02d}",
            "serial_number": "DRIVE_CENSORED",
            "model": "MODEL_B",
            "capacity_bytes": 2000,
            "datacenter": "dc2",
            "failure": 0,
            "smart_5_raw": 0,
            "smart_9_raw": 2000,
            "smart_187_raw": 0,
            "smart_194_raw": 34,
            "smart_197_raw": 0,
            "smart_198_raw": 0,
            "smart_188_raw": 0,
            "smart_199_raw": 0,
            "smart_241_raw": 0,
            "smart_242_raw": 0,
            "smart_5_normalized": 100,
            "smart_9_normalized": 100,
            "smart_187_normalized": 100,
            "smart_188_normalized": 100,
            "smart_194_normalized": 100,
            "smart_197_normalized": 100,
            "smart_198_normalized": 100,
            "smart_199_normalized": 100,
        })

    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df["date"])
    return df


def test_positive_label_within_30_days(tiny_hand_made_telemetry):
    """DRIVE_FAIL_SOON fails on 2026-01-20. All days in (2026-01-20 - 30d, 2026-01-20) must be positive."""
    labeled = label_dataframe(tiny_hand_made_telemetry, global_end_date="2026-03-01")
    soon_drive = labeled[labeled["serial_number"] == "DRIVE_FAIL_SOON"]
    
    # On 2026-01-01: failure occurs in 19 days -> must be 1
    day1 = soon_drive[soon_drive["date"] == pd.Timestamp("2026-01-01")].iloc[0]
    assert day1["label_30d"] == 1.0
    
    # On 2026-01-19: failure occurs tomorrow -> must be 1
    day19 = soon_drive[soon_drive["date"] == pd.Timestamp("2026-01-19")].iloc[0]
    assert day19["label_30d"] == 1.0


def test_negative_label_when_failure_is_beyond_30_days(tiny_hand_made_telemetry):
    """DRIVE_FAIL_LATER fails on 2026-02-15 (45 days after Jan 1).
    On 2026-01-01, failure is 45 days away (> 30 days), drive is active at Day 31 -> must be 0.
    """
    labeled = label_dataframe(tiny_hand_made_telemetry, global_end_date="2026-03-01")
    later_drive = labeled[labeled["serial_number"] == "DRIVE_FAIL_LATER"]
    
    day1 = later_drive[later_drive["date"] == pd.Timestamp("2026-01-01")].iloc[0]
    assert day1["label_30d"] == 0.0

    # On 2026-01-25: failure is on Feb 15 (21 days away, <= 30 days) -> must transition to 1!
    day25 = later_drive[later_drive["date"] == pd.Timestamp("2026-01-25")].iloc[0]
    assert day25["label_30d"] == 1.0


def test_clean_healthy_negative_label(tiny_hand_made_telemetry):
    """DRIVE_HEALTHY reports for 60 days without failure.
    Days with >= 30 days of future observation must be clean negative (0).
    """
    labeled = label_dataframe(tiny_hand_made_telemetry, global_end_date="2026-03-01")
    healthy = labeled[labeled["serial_number"] == "DRIVE_HEALTHY"]
    
    # Jan 1 has 59 days of future observation -> label 0
    day1 = healthy[healthy["date"] == pd.Timestamp("2026-01-01")].iloc[0]
    assert day1["label_30d"] == 0.0
    
    # Jan 20 has 40 days of future observation -> label 0
    day20 = healthy[healthy["date"] == pd.Timestamp("2026-01-20")].iloc[0]
    assert day20["label_30d"] == 0.0


def test_censored_drive_is_excluded(tiny_hand_made_telemetry):
    """DRIVE_CENSORED disappeared on 2026-01-15 without failure flag.
    On 2026-01-01, 30 days reaches Jan 31, but drive vanished at Jan 15.
    Outcome is unknown -> must be NULL (excluded from training/test), never 0.
    """
    labeled = label_dataframe(tiny_hand_made_telemetry, global_end_date="2026-03-01")
    censored = labeled[labeled["serial_number"] == "DRIVE_CENSORED"]
    
    for _, row in censored.iterrows():
        assert pd.isna(row["label_30d"]), f"Censored drive on {row['date']} must be NULL"
        assert row["is_censored_or_end"] == 1


def test_end_of_dataset_is_excluded(tiny_hand_made_telemetry):
    """Global dataset ends on 2026-03-01.
    Any drive-day after 2026-01-30 has a 30-day window exceeding 2026-03-01 -> must be NULL.
    """
    labeled = label_dataframe(tiny_hand_made_telemetry, global_end_date="2026-03-01")
    healthy = labeled[labeled["serial_number"] == "DRIVE_HEALTHY"]
    
    # 2026-02-15 + 30 days = 2026-03-17 > 2026-03-01 -> must be NULL
    day_late = healthy[healthy["date"] == pd.Timestamp("2026-02-15")].iloc[0]
    assert pd.isna(day_late["label_30d"]), "Drive-day near dataset end must be NULL"
    assert day_late["is_censored_or_end"] == 1


def test_no_feature_leakage(tiny_hand_made_telemetry):
    """Verify trend features strictly look backwards in time."""
    features = extract_features_df(tiny_hand_made_telemetry)
    soon = features[features["serial_number"] == "DRIVE_FAIL_SOON"].sort_values("date")
    
    # smart_5_raw was constructed as d (1, 2, 3...)
    # On day 10, smart_5_raw = 10. 7-day delta should be 10 - 3 = 7.
    day10 = soon[soon["date"] == pd.Timestamp("2026-01-10")].iloc[0]
    assert day10["smart_5_raw_delta_7d"] == 7.0
    
    # smart_187_raw starts rising on day 15. On day 14, delta must be 0.
    day14 = soon[soon["date"] == pd.Timestamp("2026-01-14")].iloc[0]
    assert day14["smart_187_raw"] == 0.0
    assert day14["smart_187_raw_delta_7d"] == 0.0

