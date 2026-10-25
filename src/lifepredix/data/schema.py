"""Schema definitions and column selections for Backblaze Drive Stats."""

from typing import Dict, List

# Core identifiers and operational metadata
CORE_COLUMNS: List[str] = [
    "date",
    "serial_number",
    "model",
    "capacity_bytes",
    "failure",
    "datacenter",
]

# Primary SMART attributes analyzed in LifePredix (both raw and normalized)
SMART_ATTRIBUTES: List[int] = [
    5,    # Reallocated Sectors Count
    9,    # Power-On Hours
    187,  # Reported Uncorrectable Errors
    188,  # Command Timeout
    194,  # Temperature (Celsius)
    197,  # Current Pending Sector Count
    198,  # Offline Uncorrectable
    199,  # UDMA CRC Error Count
    241,  # Total LBAs Written
    242,  # Total LBAs Read
]

# Build list of all selected telemetry columns
SELECTED_SMART_COLUMNS: List[str] = []
for attr in SMART_ATTRIBUTES:
    SELECTED_SMART_COLUMNS.append(f"smart_{attr}_raw")
    SELECTED_SMART_COLUMNS.append(f"smart_{attr}_normalized")

ALL_SELECTED_COLUMNS: List[str] = CORE_COLUMNS + SELECTED_SMART_COLUMNS

# DuckDB / PyArrow data types mapping
COLUMN_TYPES: Dict[str, str] = {
    "date": "DATE",
    "serial_number": "VARCHAR",
    "model": "VARCHAR",
    "capacity_bytes": "BIGINT",
    "failure": "TINYINT",
    "datacenter": "VARCHAR",
}

for attr in SMART_ATTRIBUTES:
    COLUMN_TYPES[f"smart_{attr}_raw"] = "DOUBLE"
    COLUMN_TYPES[f"smart_{attr}_normalized"] = "DOUBLE"

# Plain-English descriptions for human-interpretable outputs and UI
SMART_DESCRIPTIONS: Dict[int, str] = {
    5: "Reallocated sectors",
    9: "Power-on hours",
    187: "Reported uncorrectable errors",
    188: "Command timeout",
    194: "Operating temperature",
    197: "Current pending sectors",
    198: "Offline uncorrectable sectors",
    199: "UDMA CRC error count",
    241: "Total LBAs written",
    242: "Total LBAs read",
}

