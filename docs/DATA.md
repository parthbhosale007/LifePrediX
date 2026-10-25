# Backblaze Drive Stats Dataset Report (Phase 1)

> Generated automatically by `lifepredix.data.inspect`. All metrics are directly measured on real Backblaze telemetry.

## 1. Fleet Overview

- **Observation Window:** `2025-10-01 00:00:00` to `2026-03-31 00:00:00`
- **Total Drive-Days (Rows):** `61,539,192`
- **Unique Physical Hard Drives:** `352,317`
- **Unique Drive Models:** `80`
- **Observed Failure Events (`failure = 1`):** `1,975`
- **Natural Failure Rate:** `0.0032%` of drive-days

## 2. Telemetry Attribute Coverage & Missing-Value Rates

Missing values are retained as NULL per specification (no zero-imputation), because hard drive vendors implement different SMART subsets.

| Attribute | SMART ID | Description | Missing Rate (%) | Populated Rate (%) |
| :--- | :--- | :--- | :--- | :--- |
| `smart_5_raw` | SMART 5 | Reallocated sectors | 0.68% | 99.32% |
| `smart_9_raw` | SMART 9 | Power-on hours | 0.13% | 99.87% |
| `smart_187_raw` | SMART 187 | Reported uncorrectable errors | 66.59% | 33.41% |
| `smart_188_raw` | SMART 188 | Command timeout | 66.71% | 33.29% |
| `smart_194_raw` | SMART 194 | Operating temperature | 0.13% | 99.87% |
| `smart_197_raw` | SMART 197 | Current pending sectors | 2.52% | 97.48% |
| `smart_198_raw` | SMART 198 | Offline uncorrectable sectors | 0.77% | 99.23% |
| `smart_199_raw` | SMART 199 | UDMA CRC error count | 0.68% | 99.32% |
| `smart_241_raw` | SMART 241 | Total LBAs written | 55.81% | 44.19% |
| `smart_242_raw` | SMART 242 | Total LBAs read | 55.82% | 44.18% |

## 3. Top Drive Models Across Fleet

| Drive Model | Unique Drives | Drive-Days | Failures Observed | Failure Rate (%) |
| :--- | :--- | :--- | :--- | :--- |
| `WDC WUH722222ALE6L4` | 45,672 | 7,938,187 | 67 | 0.15% |
| `TOSHIBA MG08ACA16TA` | 40,115 | 7,219,183 | 170 | 0.42% |
| `TOSHIBA MG07ACA14TA` | 37,345 | 6,772,258 | 170 | 0.46% |
| `ST16000NM001G` | 34,779 | 6,247,136 | 79 | 0.23% |
| `WDC WUH721816ALE6L4` | 26,378 | 4,787,876 | 100 | 0.38% |
| `TOSHIBA MG10ACA20TE` | 20,480 | 3,321,390 | 70 | 0.34% |
| `ST12000NM0008` | 18,771 | 3,380,267 | 241 | 1.28% |
| `HGST HUH721212ALE604` | 13,372 | 2,405,273 | 171 | 1.28% |
| `ST8000NM0055` | 13,300 | 2,394,447 | 95 | 0.71% |
| `ST12000NM001G` | 13,248 | 2,400,455 | 64 | 0.48% |
| `ST14000NM001G` | 10,557 | 1,912,895 | 55 | 0.52% |
| `HGST HUH721212ALN604` | 9,877 | 1,771,215 | 171 | 1.73% |

## 4. Citation and Attribution

Telemetry data provided by Backblaze under MIT license.
Reference: Backblaze Hard Drive Test Data (https://www.backblaze.com/cloud-storage/resources/hard-drive-test-data).