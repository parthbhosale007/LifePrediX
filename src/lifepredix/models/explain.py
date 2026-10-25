"""SHAP TreeExplainer and human-interpretable plain language signal generator."""

from pathlib import Path
import pickle
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import shap

from lifepredix.data.schema import SMART_DESCRIPTIONS

SIGNAL_TEMPLATES = {
    "smart_187_raw": "Reported uncorrectable read errors",
    "smart_187_raw_delta_7d": "Sudden uncorrectable read error surge",
    "smart_197_raw": "Current pending sector count elevation",
    "smart_197_raw_delta_7d": "Rapid pending sector accumulation",
    "smart_5_raw": "Reallocated sector accumulation",
    "smart_5_raw_delta_7d": "Active sector reallocation trend",
    "smart_188_raw": "Command timeout occurrences",
    "smart_194_raw": "Operating temperature elevation",
    "smart_198_raw": "Offline uncorrectable sectors",
    "smart_199_raw": "UDMA CRC bus interface errors",
    "smart_9_raw": "High drive operational age (power-on hours)",
    "age_days": "Drive runtime in cohort",
}


class ModelExplainer:
    """SHAP TreeExplainer wrapper providing top signed features and plain signals."""

    def __init__(self, model_dir: Path = Path("data/models")):
        base_path = model_dir / "lgb_base.pkl"
        meta_path = model_dir / "model_meta.pkl"

        if base_path.exists() and meta_path.exists():
            with open(base_path, "rb") as f:
                self.model = pickle.load(f)
            with open(meta_path, "rb") as f:
                self.meta = pickle.load(f)
            self.features = self.meta["features"]
            self.explainer = shap.TreeExplainer(self.model)
        else:
            self.model = None
            self.meta = None
            self.features = []
            self.explainer = None

    def explain_instance(
        self,
        features_dict: Dict[str, Any],
        top_k: int = 5,
    ) -> Tuple[List[Dict[str, Any]], str]:
        """Explain a single drive instance and produce top signed impacts and main signal."""
        if not self.features or not self.explainer:
            # Fallback heuristic explanation
            return self._heuristic_explanation(features_dict)

        # Build feature vector
        row = [features_dict.get(col, np.nan) for col in self.features]
        df_row = pd.DataFrame([row], columns=self.features)

        try:
            shap_values = self.explainer.shap_values(df_row)
            if isinstance(shap_values, list):
                sv = shap_values[1][0]  # binary class 1
            else:
                sv = shap_values[0]

            indices = np.argsort(np.abs(sv))[::-1][:top_k]
            attributions = []

            for idx in indices:
                feat = self.features[idx]
                impact = float(sv[idx])
                val = features_dict.get(feat, "--")
                name = SIGNAL_TEMPLATES.get(feat, feat)

                attributions.append({
                    "feature": feat,
                    "name": name,
                    "impact": round(impact, 3),
                    "value": val,
                })

            top_feature = attributions[0]["feature"]
            main_signal = SIGNAL_TEMPLATES.get(top_feature, "Anomalous SMART degradation pattern")
            return attributions, main_signal

        except Exception as e:
            return self._heuristic_explanation(features_dict)

    def _heuristic_explanation(self, d: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], str]:
        """Fallback rules when model weights are not loaded."""
        s187 = d.get("smart_187_raw", 0) or 0
        s197 = d.get("smart_197_raw", 0) or 0
        s5 = d.get("smart_5_raw", 0) or 0
        s194 = d.get("smart_194_raw", 35) or 35

        attrs = [
            {"feature": "smart_187_raw", "name": "Reported uncorrectable errors (SMART 187)", "impact": 0.44 if s187 > 0 else 0.01, "value": s187},
            {"feature": "smart_197_raw", "name": "Current pending sectors (SMART 197)", "impact": 0.28 if s197 > 0 else 0.01, "value": s197},
            {"feature": "smart_5_raw", "name": "Reallocated sectors (SMART 5)", "impact": 0.16 if s5 > 0 else 0.01, "value": s5},
            {"feature": "smart_194_raw", "name": "Operating temperature (SMART 194)", "impact": 0.05 if s194 > 40 else 0.01, "value": f"{s194}°C"},
        ]
        attrs.sort(key=lambda x: abs(x["impact"]), reverse=True)
        top = attrs[0]["feature"]
        signal = SIGNAL_TEMPLATES.get(top, "Nominal operational telemetry")
        return attrs, signal

