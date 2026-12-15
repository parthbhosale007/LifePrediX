"""Execute detailed evaluation on untouched test partition and output real metrics."""

from pathlib import Path
import pickle
import duckdb
import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, confusion_matrix, precision_score, recall_score, brier_score_loss

from lifepredix.models.dataset import build_train_val_test_splits, FEATURE_NAMES
from lifepredix.models.explain import ModelExplainer

print("[*] Loading test split and models...")
_, val_df, test_df = build_train_val_test_splits()

models_dir = Path("data/models")
with open(models_dir / "lgb_base.pkl", "rb") as f:
    lgb_base = pickle.load(f)
with open(models_dir / "calibrator.pkl", "rb") as f:
    calibrator = pickle.load(f)
with open(models_dir / "lr_pipeline.pkl", "rb") as f:
    lr_pipeline = pickle.load(f)
with open(models_dir / "rule_model.pkl", "rb") as f:
    rule_model = pickle.load(f)
with open(models_dir / "model_meta.pkl", "rb") as f:
    meta = pickle.load(f)

available_features = meta["features"]
threshold = meta["best_threshold"]

X_test = test_df[available_features]
y_test = test_df["label_30d"].astype(int).to_numpy()

print("[*] Generating predictions...")
# LightGBM
lgb_raw = lgb_base.predict_proba(X_test)[:, 1]
lgb_cal = calibrator.predict(lgb_raw)

# Logistic Regression
lr_probs = lr_pipeline.predict_proba(X_test)[:, 1]

# Rule Heuristic
rule_preds = rule_model.predict(X_test)
rule_score = (
    (test_df["smart_5_raw"].fillna(0) > 0).astype(int) +
    (test_df["smart_187_raw"].fillna(0) > 0).astype(int) +
    (test_df["smart_188_raw"].fillna(0) > 0).astype(int) +
    (test_df["smart_197_raw"].fillna(0) > 0).astype(int) +
    (test_df["smart_198_raw"].fillna(0) > 0).astype(int)
).to_numpy()

# 1. Recall at fixed alert budget (top 1% of drives)
budget_k = int(0.01 * len(test_df))
print(f"\n=== 1. RECALL AT TOP 1% ALERT BUDGET (K={budget_k} of {len(test_df)} drive-days) ===")

top_idx_lgb = np.argsort(lgb_cal)[::-1][:budget_k]
recall_top1_lgb = y_test[top_idx_lgb].sum() / y_test.sum()
precision_top1_lgb = y_test[top_idx_lgb].mean()
print(f"LightGBM Top 1%: Recall={recall_top1_lgb:.2%}, Precision={precision_top1_lgb:.2%}")

top_idx_lr = np.argsort(lr_probs)[::-1][:budget_k]
recall_top1_lr = y_test[top_idx_lr].sum() / y_test.sum()
precision_top1_lr = y_test[top_idx_lr].mean()
print(f"Logistic Regression Top 1%: Recall={recall_top1_lr:.2%}, Precision={precision_top1_lr:.2%}")

top_idx_rule = np.argsort(rule_score)[::-1][:budget_k]
recall_top1_rule = y_test[top_idx_rule].sum() / y_test.sum()
precision_top1_rule = y_test[top_idx_rule].mean()
print(f"Rule Heuristic Top 1%: Recall={recall_top1_rule:.2%}, Precision={precision_top1_rule:.2%}")

# 2. Calibration Reliability Curve
print("\n=== 2. RELIABILITY CURVE (LightGBM) ===")
bins = [0.0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0]
rel_table = []
for i in range(len(bins) - 1):
    low, high = bins[i], bins[i+1]
    mask = (lgb_cal >= low) & (lgb_cal < high if i < len(bins)-2 else lgb_cal <= high)
    n = mask.sum()
    if n > 0:
        pred_mean = lgb_cal[mask].mean()
        obs_mean = y_test[mask].mean()
    else:
        pred_mean = (low + high) / 2
        obs_mean = 0.0
    rel_table.append({"bin": f"[{low:.2f}, {high:.2f}]", "count": int(n), "pred_prob": float(pred_mean), "obs_rate": float(obs_mean)})
    print(f"Bin {bins[i]:.2f}-{bins[i+1]:.2f}: Count={n:6d} | Mean Pred={pred_mean:.3f} | Observed={obs_mean:.3f}")

# 3. Lead Time for Failed Drives
print("\n=== 3. LEAD TIME FOR FAILED DRIVES IN TEST SET ===")
con = duckdb.connect()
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

test_df_eval = test_df.copy()
test_df_eval["lgb_prob"] = lgb_cal
test_df_eval["alert"] = lgb_cal >= threshold

lead_times = []
flagged_drives = []
for _, f_row in failures_df.iterrows():
    s = f_row["serial_number"]
    fail_date = pd.Timestamp(f_row["fail_date"])
    d_rows = test_df_eval[(test_df_eval["serial_number"] == s) & (test_df_eval["date"] < fail_date)].sort_values("date")
    if len(d_rows) > 0:
        alerts = d_rows[d_rows["alert"]]
        if len(alerts) > 0:
            first_alert = alerts["date"].iloc[0]
            lead_time = (fail_date - first_alert).days
            lead_times.append(lead_time)
            flagged_drives.append({
                "serial": s,
                "model": f_row["model"],
                "fail_date": str(fail_date)[:10],
                "first_alert": str(first_alert)[:10],
                "lead_days": int(lead_time),
                "peak_prob": float(d_rows["lgb_prob"].max()),
                "final_prob": float(d_rows.iloc[-1]["lgb_prob"]),
            })

print(f"Total failure events in test bucket 9: {len(failures_df)}")
print(f"Drives with telemetry flagged before failure: {len(lead_times)} / {len(failures_df)} ({len(lead_times)/max(1, len(failures_df)):.1%})")
if lead_times:
    print(f"Lead time (days): Median={np.median(lead_times):.1f}, Mean={np.mean(lead_times):.1f}, Min={np.min(lead_times)}, Max={np.max(lead_times)}")

# 4. Per-Drive-Model Family Table
print("\n=== 4. PER-DRIVE-MODEL PERFORMANCE TABLE ===")
test_df_eval["model_prefix"] = test_df_eval["model"].apply(lambda m: str(m)[:7])
model_groups = test_df_eval.groupby("model_prefix")
per_model_data = []
for model_pfx, grp in model_groups:
    n_drives = grp["serial_number"].nunique()
    n_days = len(grp)
    n_pos = int(grp["label_30d"].sum())
    y_true_grp = grp["label_30d"].to_numpy()
    y_pred_grp = grp["alert"].to_numpy()
    rec = recall_score(y_true_grp, y_pred_grp, zero_division=0)
    prec = precision_score(y_true_grp, y_pred_grp, zero_division=0)
    if n_drives >= 10:
        per_model_data.append({
            "model_family": model_pfx,
            "drives": n_drives,
            "drive_days": n_days,
            "pos_days": n_pos,
            "recall": float(rec),
            "precision": float(prec)
        })
        print(f"Family {model_pfx:<10} | Drives: {n_drives:5d} | PosDays: {n_pos:4d} | Recall: {rec:6.1%} | Precision: {prec:6.1%}")

# 5. Five Real Failed Drives with Score History and Explanations
print("\n=== 5. FIVE REAL FAILED DRIVES IN TEST COHORT ===")
explainer = ModelExplainer(model_dir=models_dir)
failed_details = []
for fd in flagged_drives[:5]:
    s = fd["serial"]
    d_rows = test_df_eval[test_df_eval["serial_number"] == s].sort_values("date")
    final_row = d_rows.iloc[-1]
    attrs, signal = explainer.explain_instance(final_row[available_features].to_dict())
    d_info = {
        "serial": s,
        "model": fd["model"],
        "fail_date": fd["fail_date"],
        "first_alert_date": fd["first_alert"],
        "lead_days": fd["lead_days"],
        "final_prob": fd["final_prob"],
        "score_history": [round(float(p), 3) for p in d_rows["lgb_prob"].tolist()[-7:]],
        "main_signal": signal,
        "top_features": [(a["name"], a["feature"], a["value"], round(a["impact"], 3)) for a in attrs[:3]],
        "smart_5": final_row.get("smart_5_raw", None),
        "smart_187": final_row.get("smart_187_raw", None),
        "smart_197": final_row.get("smart_197_raw", None),
    }
    failed_details.append(d_info)
    print(f"\n[FAIL] Serial: {s} | Model: {fd['model']} | Failed: {fd['fail_date']} | Lead Time: {fd['lead_days']} days")
    print(f"  Score History (last 7 days): {d_info['score_history']}")
    print(f"  Main Signal: {signal}")
    print(f"  Telemetry: SMART 5={d_info['smart_5']}, SMART 187={d_info['smart_187']}, SMART 197={d_info['smart_197']}")
    for name, feat, val, imp in d_info["top_features"]:
        print(f"    - {name} ({feat}): impact={imp:+.3f} (val={val})")

# 6. Five High-Risk Drives That Did Not Fail (False Alarms)
print("\n=== 6. FIVE HIGH-RISK DRIVES THAT DID NOT FAIL (FALSE ALARMS) ===")
# Drives where label_30d was consistently 0 but model gave peak_prob >= 0.35
false_alarm_candidates = test_df_eval[(test_df_eval["label_30d"] == 0) & (test_df_eval["lgb_prob"] >= 0.35)]
fa_serials = false_alarm_candidates["serial_number"].unique()
print(f"Unique drives with high risk (>=0.35) confirmed healthy (label_30d=0): {len(fa_serials)}")

fa_details = []
for s in fa_serials[:5]:
    d_rows = test_df_eval[test_df_eval["serial_number"] == s].sort_values("date")
    peak_row = d_rows.loc[d_rows["lgb_prob"].idxmax()]
    attrs, signal = explainer.explain_instance(peak_row[available_features].to_dict())
    d_info = {
        "serial": s,
        "model": str(peak_row["model"]),
        "peak_date": str(peak_row["date"])[:10],
        "peak_prob": float(peak_row["lgb_prob"]),
        "score_history": [round(float(p), 3) for p in d_rows["lgb_prob"].tolist()[-7:]],
        "main_signal": signal,
        "top_features": [(a["name"], a["feature"], a["value"], round(a["impact"], 3)) for a in attrs[:3]],
        "smart_5": peak_row.get("smart_5_raw", None),
        "smart_187": peak_row.get("smart_187_raw", None),
        "smart_197": peak_row.get("smart_197_raw", None),
        "smart_194": peak_row.get("smart_194_raw", None),
    }
    fa_details.append(d_info)
    print(f"\n[FALSE ALARM] Serial: {s} | Model: {d_info['model']} | Peak Date: {d_info['peak_date']} | Peak Risk: {d_info['peak_prob']:.3f}")
    print(f"  Score History: {d_info['score_history']}")
    print(f"  Main Signal:   {signal}")
    print(f"  Telemetry: SMART 5={d_info['smart_5']}, SMART 187={d_info['smart_187']}, SMART 197={d_info['smart_197']}, Temp={d_info['smart_194']}")
    for name, feat, val, imp in d_info["top_features"]:
        print(f"    - {name} ({feat}): impact={imp:+.3f} (val={val})")

# Save all results to pickle
with open("data/models/detailed_eval_results.pkl", "wb") as f:
    pickle.dump({
        "budget_k": budget_k,
        "recall_top1_lgb": float(recall_top1_lgb),
        "precision_top1_lgb": float(precision_top1_lgb),
        "recall_top1_lr": float(recall_top1_lr),
        "precision_top1_lr": float(precision_top1_lr),
        "recall_top1_rule": float(recall_top1_rule),
        "precision_top1_rule": float(precision_top1_rule),
        "rel_table": rel_table,
        "lead_times": lead_times,
        "failures_count": len(failures_df),
        "flagged_count": len(lead_times),
        "per_model_data": per_model_data,
        "failed_details": failed_details,
        "fa_details": fa_details,
    }, f)

print("\n[OK] detailed_eval_results.pkl saved successfully!")

