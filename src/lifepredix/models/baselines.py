"""Baseline models: Rule heuristic and Calibrated Logistic Regression."""

from typing import Dict, List, Optional
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler


class RuleHeuristicBaseline(BaseEstimator, ClassifierMixin):
    """Industry standard heuristic rule:
    Alert if any of SMART 5, 187, 188, 197, 198 raw values is strictly above zero.
    """

    def __init__(self, alert_attributes: Optional[List[str]] = None):
        if alert_attributes is None:
            self.alert_attributes = [
                "smart_5_raw",
                "smart_187_raw",
                "smart_188_raw",
                "smart_197_raw",
                "smart_198_raw",
            ]
        else:
            self.alert_attributes = alert_attributes

    def fit(self, X: pd.DataFrame, y: np.ndarray):
        # Rule heuristic is non-parametric
        self.classes_ = np.array([0, 1])
        return self

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        preds = self.predict(X)
        proba_1 = preds.astype(float)
        proba_0 = 1.0 - proba_1
        return np.column_stack([proba_0, proba_1])

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        # Check if any specified attribute is > 0
        condition = np.zeros(len(X), dtype=bool)
        for col in self.alert_attributes:
            if col in X.columns:
                vals = X[col].to_numpy()
                condition |= (vals > 0) & (~np.isnan(vals))
        return condition.astype(int)


def train_logistic_regression(
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    random_state: int = 42,
) -> Pipeline:
    """Train a calibrated L2-regularized Logistic Regression baseline pipeline."""
    pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(
            class_weight="balanced",
            max_iter=1000,
            C=0.1,
            random_state=random_state,
        )),
    ])
    pipe.fit(X_train, y_train)
    return pipe

