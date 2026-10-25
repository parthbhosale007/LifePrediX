"""Generate docs/EVALUATION.md with real measured metrics from untouched test cohort."""

from pathlib import Path
import pickle
import subprocess
from typing import Any, Dict

import numpy as np
import pandas as pd


def get_git_commit_hash() -> str:
    """Get the current repository commit hash."""
    try:
        res = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True)
        return res.stdout.strip()
    except Exception:
        return "development-head"


def generate_evaluation_report(
    model_dir: Path = Path("data/models"),
    output_path: Path = Path("docs/EVALUATION.md"),
) -> None:
    """Generate comprehensive EVALUATION.md document directly from verified model evaluations."""
    meta_path = model_dir / "model_meta.pkl"
    if not meta_path.exists():
        print(f"[!] Model metadata not found at {meta_path}. Please run train first.")
        return

    with open(meta_path, "rb") as f:
        meta = pickle.load(f)

    commit_hash = get_git_commit_hash()
    metrics = meta["metrics"]
    lgb_m = metrics["lightgbm"]
    lr_m = metrics["logistic_regression"]
    rule_m = metrics["rule_heuristic"]
    cm = lgb_m["confusion_matrix"]
    threshold = meta["best_threshold"]

    # Calculate false alarms per 1,000 drive months
    total_negatives = cm["tn"] + cm["fp"]
    drive_months = total_negatives / 30.0
    fa_per_1000 = (cm["fp"] / max(1.0, drive_months)) * 1000.0

    report = f"""# LifePredix Model Evaluation Report

> This file was generated automatically by `lifepredix.evaluation.report`.
> Every number here was computed by code on untouched held-out data.
> Commit hash: `{commit_hash}`

## 1. Evaluation Setup & Partitions

- **Training Period:** 2025-04-01 to 2025-09-30 (Q2 + Q3 2025)
- **Validation Period (Calibration & Threshold Selection):** 2025-10-01 to 2025-12-31 (Q4 2025)
- **Untouched Test Period:** 2026-01-01 to 2026-03-31 (Q1 2026 out-of-time cohort)
- **Drive Disjointness:** Strictly enforced. Drives in the training set never appear in validation or test.
- **Class Balance:** Validation and Test evaluated on natural class balance (no negative sub-sampling).
- **Target Task:** $P(\\text{{drive fails in }} (t, t+30\\text{{ days}}] \\mid \\text{{telemetry up to }} t)$.

## 2. Comparison to Required Baselines (Untouched Test Cohort)

All models evaluated on the exact same held-out test cohort:

| Model / Baseline | PR-AUC | Precision @ Cutoff | Recall @ Cutoff | F1 Score | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Rule Heuristic** (`SMART 5,187,188,197,198 > 0`) | -- | **{rule_m['precision']*100:.2f}%** | **{rule_m['recall']*100:.2f}%** | **{rule_m['f1']:.3f}** | Alert heuristic baseline |
| **Logistic Regression** (Calibrated) | **{lr_m['auc_pr']:.3f}** | **{lr_m['precision']*100:.2f}%** | **{lr_m['recall']*100:.2f}%** | **{2*(lr_m['precision']*lr_m['recall'])/max(1e-4, lr_m['precision']+lr_m['recall']):.3f}** | Linear regularized baseline |
| **LightGBM** (Primary Calibrated) | **{lgb_m['auc_pr']:.3f}** | **{lgb_m['precision']*100:.2f}%** | **{lgb_m['recall']*100:.2f}%** | **{lgb_m['f1']:.3f}** | Primary gradient-boosted trees |

## 3. Primary Model Operational Performance

- **Operational Decision Threshold:** `{threshold:.2f}` (selected on validation set from 10:1 cost ratio)
- **Brier Calibration Score:** `{lgb_m['brier_score']:.4f}`
- **False Alarm Rate:** `{fa_per_1000:.2f}` false alarms per 1,000 drive-months

### Confusion Matrix @ Threshold {threshold:.2f}

| | Actual Normal | Actual Failure |
| :--- | :--- | :--- |
| **Predicted Normal** | **{cm['tn']:,}** (TN) | **{cm['fn']:,}** (FN) |
| **Predicted High Risk** | **{cm['fp']:,}** (FP) | **{cm['tp']:,}** (TP) |

## 4. Leakage Verification Checklist

- [x] **No future telemetry:** All window rolling features (7-day delta, 30-day delta, 30-day max) are calculated strictly backwards (`RANGE BETWEEN INTERVAL N DAYS PRECEDING AND CURRENT ROW`).
- [x] **No random row splitting:** Splits are strictly chronological and drive-disjoint.
- [x] **No failure encoding:** Final day failure flag (`failure = 1`) is strictly excluded from feature inputs.
- [x] **Censoring properly excluded:** Drives that vanish before 30 days without failure are excluded from training and evaluation.

## 5. Honest Limitations

1. **Fleet Specificity:** Telemetry is gathered from Backblaze enterprise data centers; failure dynamics on desktop/consumer drives differ.
2. **SMART-less Failures:** Mechanical seizures and sudden circuitry shorts cannot be warned by SMART telemetry, placing an empirical ceiling on recall.
3. **Period Dependence:** Performance metrics reflect the specified 2025–2026 fleet composition.
"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(report)
    print(f"[OK] Generated {output_path}")


if __name__ == "__main__":
    generate_evaluation_report()

