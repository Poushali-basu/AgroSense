"""
train_model.py
--------------
Trains the crop recommendation model and saves everything the website needs:

  model/crop_model.pkl      -> the trained ensemble model
  model/label_encoder.pkl   -> converts numbers back to crop names
  model/metrics.json        -> accuracy details for the Performance + Charts pages
  model/crop_profiles.json  -> ideal N, P, K, etc. for each crop (for soil analysis)

Run it from the backend folder:
    python train_model.py
"""

import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import (
    ExtraTreesClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
    VotingClassifier,
)
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    precision_recall_fscore_support,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.preprocessing import LabelEncoder

# ---------------------------------------------------------------
# 1. Paths
# ---------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "data" / "Crop_recommendation.csv"
MODEL_DIR = BASE_DIR / "model"
MODEL_DIR.mkdir(exist_ok=True)

FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
TARGET = "label"
RANDOM_STATE = 42


def main():
    # -----------------------------------------------------------
    # 2. Load the dataset
    # -----------------------------------------------------------
    if not DATA_FILE.exists():
        raise FileNotFoundError(
            f"Dataset not found at {DATA_FILE}\n"
            "Put Crop_recommendation.csv inside backend/data/"
        )

    df = pd.read_csv(DATA_FILE)
    df.columns = [c.strip() for c in df.columns]

    missing_cols = [c for c in FEATURES + [TARGET] if c not in df.columns]
    if missing_cols:
        raise ValueError(f"CSV is missing these columns: {missing_cols}")

    print(f"Loaded {len(df)} rows, {df[TARGET].nunique()} crops")
    print("Missing values:", int(df.isnull().sum().sum()))
    print("Duplicate rows:", int(df.duplicated().sum()))

    # -----------------------------------------------------------
    # 3. Prepare the data
    # -----------------------------------------------------------
    X = df[FEATURES]
    encoder = LabelEncoder()
    y = encoder.fit_transform(df[TARGET])
    crop_names = list(encoder.classes_)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=RANDOM_STATE
    )

    # -----------------------------------------------------------
    # 4. Compare several models
    # -----------------------------------------------------------
    candidates = {
        "Naive Bayes": GaussianNB(),
        "Random Forest": RandomForestClassifier(
            n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1
        ),
        "Extra Trees": ExtraTreesClassifier(
            n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1
        ),
        "Gradient Boosting": HistGradientBoostingClassifier(
            random_state=RANDOM_STATE
        ),
    }

    comparison = []
    for name, model in candidates.items():
        start = time.time()
        model.fit(X_train, y_train)
        acc = accuracy_score(y_test, model.predict(X_test))
        comparison.append(
            {
                "model": name,
                "accuracy": round(acc * 100, 2),
                "train_seconds": round(time.time() - start, 2),
            }
        )
        print(f"  {name:<20} {acc * 100:.2f}%")

    # -----------------------------------------------------------
    # 5. Final model: soft-voting ensemble of the four models
    # -----------------------------------------------------------
    ensemble = VotingClassifier(
        estimators=[
            ("nb", GaussianNB()),
            ("rf", RandomForestClassifier(
                n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1)),
            ("et", ExtraTreesClassifier(
                n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1)),
            ("hgb", HistGradientBoostingClassifier(random_state=RANDOM_STATE)),
        ],
        voting="soft",
    )

    start = time.time()
    ensemble.fit(X_train, y_train)
    train_seconds = round(time.time() - start, 2)

    y_pred = ensemble.predict(X_test)
    test_accuracy = accuracy_score(y_test, y_pred)

    # 5-fold cross validation on the full data (more reliable than one split)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = cross_val_score(ensemble, X, y, cv=cv, n_jobs=1)

    print(f"\nEnsemble test accuracy : {test_accuracy * 100:.2f}%")
    print(f"5-fold CV accuracy     : {cv_scores.mean() * 100:.2f}% "
          f"(+/- {cv_scores.std() * 100:.2f}%)")

    # -----------------------------------------------------------
    # 6. Detailed metrics for the Performance and Charts pages
    # -----------------------------------------------------------
    precision, recall, f1, support = precision_recall_fscore_support(
        y_test, y_pred, labels=range(len(crop_names)), zero_division=0
    )
    per_crop = [
        {
            "crop": crop_names[i],
            "precision": round(float(precision[i]) * 100, 2),
            "recall": round(float(recall[i]) * 100, 2),
            "f1": round(float(f1[i]) * 100, 2),
            "support": int(support[i]),
        }
        for i in range(len(crop_names))
    ]

    macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(
        y_test, y_pred, average="macro", zero_division=0
    )

    # Feature importance comes from a Random Forest (the ensemble has none)
    rf = RandomForestClassifier(
        n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1
    ).fit(X_train, y_train)
    importance = [
        {"feature": f, "importance": round(float(v) * 100, 2)}
        for f, v in sorted(
            zip(FEATURES, rf.feature_importances_), key=lambda p: -p[1]
        )
    ]

    metrics = {
        "dataset": {
            "rows": int(len(df)),
            "crops": int(len(crop_names)),
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "features": FEATURES,
        },
        "final_model": {
            "name": "Soft Voting Ensemble (NB + RF + ET + HGB)",
            "test_accuracy": round(test_accuracy * 100, 2),
            "cv_accuracy_mean": round(float(cv_scores.mean()) * 100, 2),
            "cv_accuracy_std": round(float(cv_scores.std()) * 100, 2),
            "cv_scores": [round(float(s) * 100, 2) for s in cv_scores],
            "precision_macro": round(float(macro_p) * 100, 2),
            "recall_macro": round(float(macro_r) * 100, 2),
            "f1_macro": round(float(macro_f1) * 100, 2),
            "train_seconds": train_seconds,
        },
        "model_comparison": comparison,
        "per_crop": per_crop,
        "feature_importance": importance,
        "confusion_matrix": {
            "labels": crop_names,
            "matrix": confusion_matrix(
                y_test, y_pred, labels=range(len(crop_names))
            ).tolist(),
        },
    }

    # -----------------------------------------------------------
    # 7. Ideal conditions per crop (used by the soil analysis page)
    # -----------------------------------------------------------
    profiles = {}
    for crop, group in df.groupby(TARGET):
        profiles[crop] = {
            feature: {
                "mean": round(float(group[feature].mean()), 2),
                "min": round(float(group[feature].min()), 2),
                "max": round(float(group[feature].max()), 2),
            }
            for feature in FEATURES
        }

    # Overall min/max, used to validate what people type into the forms
    ranges = {
        f: {"min": round(float(df[f].min()), 2), "max": round(float(df[f].max()), 2)}
        for f in FEATURES
    }

    # -----------------------------------------------------------
    # 8. Save everything
    # -----------------------------------------------------------
    joblib.dump(ensemble, MODEL_DIR / "crop_model.pkl")
    joblib.dump(encoder, MODEL_DIR / "label_encoder.pkl")

    with open(MODEL_DIR / "metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)

    with open(MODEL_DIR / "crop_profiles.json", "w") as f:
        json.dump({"profiles": profiles, "ranges": ranges}, f, indent=2)

    print(f"\nDone. Files saved in: {MODEL_DIR}")


if __name__ == "__main__":
    main()