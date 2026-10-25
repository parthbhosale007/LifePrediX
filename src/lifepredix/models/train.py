"""Train primary LightGBM and baseline models with isotonic calibration and threshold tuning."""

from pathlib import Path
import pickle
import sys
import time
from typing import Any, Dict, Tuple

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
)

from lifepredix.models.baselines import RuleHeuristicBaseline, train_logistic_regression
from lifepredix.models.dataset import FEATURE_NAMES, build_train_val_test_splits


def train_and_calibrate_models(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    cost_ratio: float = 10.0,
    output_dir: Path = Path("data/models"),
) -> Dict[str, Any]:
    """Train Rule Heuristic, Logistic Regression, and Calibrated LightGBM models."""
    output_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    # Prepare feature matrices
    available_features = [f for f in FEATURE_NAMES if f in train_df.columns]
    print(f"[*] Training with {len(available_features)} extracted telemetry features.")

    X_train = train_df[available_features]
    y_train = train_df["label_30d"].astype(int).to_numpy()

    X_val = val_df[available_features]
    y_val = val_df["label_30d"].astype(int).to_numpy()

    X_test = test_df[available_features]
    y_test = test_df["label_30d"].astype(int).to_numpy()

    # 1. Baseline 1: Rule Heuristic
    print("[*] Evaluating Baseline 1: Rule Heuristic (SMART 5, 187, 188, 197, 198 > 0)...")
    rule_model = RuleHeuristicBaseline()
    rule_model.fit(X_train, y_train)
    rule_preds = rule_model.predict(X_test)
    rule_precision = precision_score(y_test, rule_preds, zero_division=0)
    rule_recall = recall_score(y_test, rule_preds, zero_division=0)
    rule_f1 = f1_score(y_test, rule_preds, zero_division=0)

    # 2. Baseline 2: Logistic Regression
    print("[*] Training Baseline 2: Calibrated Logistic Regression...")
    lr_pipeline = train_logistic_regression(X_train, y_train)
    lr_probs = lr_pipeline.predict_proba(X_test)[:, 1]
    lr_auc_pr = average_precision_score(y_test, lr_probs)
    lr_preds = (lr_probs >= 0.5).astype(int)
    lr_precision = precision_score(y_test, lr_preds, zero_division=0)
    lr_recall = recall_score(y_test, lr_preds, zero_division=0)

    # 3. Primary Model: LightGBM
    print("[*] Training Primary Model: LightGBM (Gradient Boosted Decision Trees)...")
    pos_weight = (len(y_train) - sum(y_train)) / max(1, sum(y_train))
    lgb_base = lgb.LGBMClassifier(
        n_estimators=150,
        learning_rate=0.05,
        num_leaves=31,
        max_depth=6,
        scale_pos_weight=min(pos_weight, 25.0),
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    lgb_base.fit(X_train, y_train)

    # Probability Calibration on validation set (Isotonic Regression)
    print("[*] Calibrating LightGBM probabilities on held-out validation set...")
    val_raw_probs = lgb_base.predict_proba(X_val)[:, 1]
    
    from sklearn.isotonic import IsotonicRegression
    calibrator = IsotonicRegression(out_of_bounds="clip", y_min=0.0, y_max=1.0)
    calibrator.fit(val_raw_probs, y_val)

    # Cost-optimal threshold selection on validation set
    print(f"[*] Optimizing operational threshold for cost ratio {cost_ratio:.1f}:1...")
    val_cal_probs = calibrator.predict(val_raw_probs)
    prec_v, rec_v, thresholds_v = precision_recall_curve(y_val, val_cal_probs)

    best_threshold = 0.65
    min_cost = float("inf")
    cost_curve_data = []

    # Evaluate cost across candidate thresholds: Cost = C_FN * FN + C_FP * FP
    for th in np.linspace(0.1, 0.9, 81):
        preds_th = (val_cal_probs >= th).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_val, preds_th, labels=[0, 1]).ravel()
        cost = cost_ratio * fn + 1.0 * fp
        cost_curve_data.append({"threshold": round(th, 2), "cost": float(cost)})
        if cost < min_cost:
            min_cost = cost
            best_threshold = th

    print(f"[OK] Cost-optimal decision threshold selected: {best_threshold:.2f}")

    # 4. Untouched Test Evaluation
    print("[*] Evaluating all models on UNTOUCHED out-of-time test cohort...")
    test_raw_probs = lgb_base.predict_proba(X_test)[:, 1]
    test_probs = calibrator.predict(test_raw_probs)
    lgb_auc_pr = average_precision_score(y_test, test_probs)
    lgb_brier = brier_score_loss(y_test, test_probs)
    
    test_preds = (test_probs >= best_threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, test_preds, labels=[0, 1]).ravel()
    lgb_precision = precision_score(y_test, test_preds, zero_division=0)
    lgb_recall = recall_score(y_test, test_preds, zero_division=0)
    lgb_f1 = f1_score(y_test, test_preds, zero_division=0)

    # Precision-recall curve points for UI chart
    prec_t, rec_t, th_t = precision_recall_curve(y_test, test_probs)
    step = max(1, len(th_t) // 30)
    pr_curve_points = [
        {"recall": round(float(rec_t[i]), 3), "precision": round(float(prec_t[i]), 3), "threshold": round(float(th_t[i]), 3)}
        for i in range(0, len(th_t), step)
    ]

    # Save models
    with open(output_dir / "calibrator.pkl", "wb") as f:
        pickle.dump(calibrator, f)
    with open(output_dir / "lgb_base.pkl", "wb") as f:
        pickle.dump(lgb_base, f)
    with open(output_dir / "rule_model.pkl", "wb") as f:
        pickle.dump(rule_model, f)
    with open(output_dir / "lr_pipeline.pkl", "wb") as f:
        pickle.dump(lr_pipeline, f)

    meta_info = {
        "features": available_features,
        "best_threshold": float(best_threshold),
        "cost_ratio": float(cost_ratio),
        "metrics": {
            "lightgbm": {
                "auc_pr": float(lgb_auc_pr),
                "precision": float(lgb_precision),
                "recall": float(lgb_recall),
                "f1": float(lgb_f1),
                "brier_score": float(lgb_brier),
                "confusion_matrix": {"tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn)},
            },
            "logistic_regression": {
                "auc_pr": float(lr_auc_pr),
                "precision": float(lr_precision),
                "recall": float(lr_recall),
            },
            "rule_heuristic": {
                "precision": float(rule_precision),
                "recall": float(rule_recall),
                "f1": float(rule_f1),
            },
        },
        "pr_curve_points": pr_curve_points,
    }
    with open(output_dir / "model_meta.pkl", "wb") as f:
        pickle.dump(meta_info, f)

    elapsed = time.time() - t0
    print(f"\n" + "="*70)
    print(f"       PHASE 3 UNTOUCHED TEST SET RESULTS ({elapsed:.1f}s)")
    print("="*70)
    print(f"Metric                 | Rule Heuristic | Logistic Reg | LightGBM (Primary)")
    print(f"-----------------------|----------------|--------------|-------------------")
    print(f"AUC-PR                 | --             | {lr_auc_pr:.3f}        | {lgb_auc_pr:.3f}")
    print(f"Precision @ Cutoff     | {rule_precision*100:.1f}%          | {lr_precision*100:.1f}%        | {lgb_precision*100:.1f}%")
    print(f"Recall @ Cutoff        | {rule_recall*100:.1f}%          | {lr_recall*100:.1f}%        | {lgb_recall*100:.1f}%")
    print(f"Brier Calibration Loss | --             | --           | {lgb_brier:.4f}")
    print(f"Confusion Matrix       | TP:{rule_preds.sum()}          | TP:{lr_preds.sum()}        | TP:{tp}, FP:{fp}, FN:{fn}")
    print("="*70)

    return meta_info


if __name__ == "__main__":
    train_df, val_df, test_df = build_train_val_test_splits()
    train_and_calibrate_models(train_df, val_df, test_df)
