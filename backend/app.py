import os
import json
import math
import secrets
import sqlite3
from datetime import datetime
from functools import wraps
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flask import Flask, g, jsonify, redirect, request, session
from PIL import Image
from werkzeug.security import check_password_hash, generate_password_hash

# ------------------------------------------------------------------
# Paths and app setup
# ------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "frontend"
MODEL_DIR = BASE_DIR / "model"
DB_FILE = Path(os.environ.get("DB_PATH") or BASE_DIR / "agrosense.db")
SECRET_FILE = BASE_DIR / "secret.key"

# The frontend folder is served by Flask itself, so pages and API share
# one address and we don't need CORS.
app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024      # 6 MB upload limit
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0             # no stale CSS/JS while editing


def load_secret():
    # Saved in a file so logins survive a server restart.
    if not SECRET_FILE.exists():
        SECRET_FILE.write_text(secrets.token_hex(32))
    return SECRET_FILE.read_text().strip()


app.secret_key = os.environ.get("SECRET_KEY") or load_secret()

FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
LABELS = {"N": "Nitrogen", "P": "Phosphorus", "K": "Potassium",
          "temperature": "Temperature", "humidity": "Humidity",
          "ph": "Soil pH", "rainfall": "Rainfall"}
UNITS = {"N": "", "P": "", "K": "", "temperature": "°C",
         "humidity": "%", "ph": "", "rainfall": "mm"}

ADVICE = {  # (when below the crop's range, when above it)
    "N": ("Add nitrogen: urea, compost or farmyard manure.",
          "Nitrogen is high. Skip nitrogen fertiliser this season."),
    "P": ("Add phosphorus: single super phosphate or bone meal.",
          "Phosphorus is high. Skip phosphate fertiliser."),
    "K": ("Add potassium: muriate of potash or wood ash.",
          "Potassium is high. Hold off on potash."),
    "temperature": ("Cooler than this crop likes. Consider a warmer sowing window.",
                    "Warmer than this crop likes. Consider shade or an earlier sowing."),
    "humidity": ("Air is drier than ideal. Mulch and irrigate more often.",
                 "Air is more humid than ideal. Watch for fungal disease."),
    "ph": ("Soil is too acidic. Agricultural lime helps.",
           "Soil is too alkaline. Gypsum or organic matter helps."),
    "rainfall": ("Less rain than ideal. Plan irrigation.",
                 "More rain than ideal. Make sure the field drains well."),
}

# General agronomy notes for each soil type (not taken from the dataset).
SOIL_INFO = {
    "alluvial": ("Fertile, river-deposited soil that holds water well.",
                 ["rice", "wheat", "sugarcane", "maize", "jute", "pulses"]),
    "black": ("Clay-rich soil that holds moisture for a long time.",
              ["cotton", "soybean", "sorghum", "sunflower", "chickpea", "wheat"]),
    "clay": ("Heavy soil with slow drainage and strong nutrient holding.",
             ["rice", "wheat", "cabbage", "broccoli", "beans"]),
    "red": ("Iron-rich, well-drained soil, usually low in nutrients.",
            ["groundnut", "millets", "pulses", "potato", "tobacco", "cotton"]),
    "laterite": ("Acidic, iron-rich soil that drains fast and needs organic matter.",
                 ["cashew", "tea", "coffee", "rubber", "tapioca"]),
    "yellow": ("Light, acidic soil that is low in nutrients and responds well to manure.",
               ["groundnut", "millets", "pulses", "tobacco"]),
    "peat": ("Dark, organic-rich soil that holds a lot of water and is often acidic.",
             ["vegetables", "potato", "rice", "sugarcane"]),
    "cinder": ("Porous volcanic-type soil that drains very fast.",
               ["fruit trees", "vegetables", "ornamental plants"]),
}

# ------------------------------------------------------------------
# Load the trained files once, when the server starts
# ------------------------------------------------------------------
def read_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


try:
    crop_model = joblib.load(MODEL_DIR / "crop_model.pkl")
    encoder = joblib.load(MODEL_DIR / "label_encoder.pkl")
    crop_metrics = read_json(MODEL_DIR / "metrics.json")
    _prof = read_json(MODEL_DIR / "crop_profiles.json")
    profiles, ranges = _prof["profiles"], _prof["ranges"]
except FileNotFoundError as err:
    raise SystemExit(
        f"\nMissing model file: {err.filename}\n"
        "Run  python train_model.py  first (inside the backend folder).\n"
    )

soil = {"model": None, "classes": [], "metrics": None, "error": None}


def load_soil_model():
    model_file = MODEL_DIR / "soil_model.keras"
    classes_file = MODEL_DIR / "soil_classes.json"
    metrics_file = MODEL_DIR / "soil_metrics.json"

    if metrics_file.exists():
        soil["metrics"] = read_json(metrics_file)
    if not (model_file.exists() and classes_file.exists()):
        soil["error"] = ("Soil photo model not found. Put soil_model.keras and "
                         "soil_classes.json inside backend/model/.")
        return
    try:
        import tensorflow as tf
        soil["model"] = tf.keras.models.load_model(model_file)
        soil["classes"] = read_json(classes_file)
    except Exception as err:  # wrong TF version, missing TF, broken file...
        soil["error"] = f"Soil photo model could not be loaded: {err}"


# ------------------------------------------------------------------
# Database (SQLite)
# ------------------------------------------------------------------
def init_db():
    db = sqlite3.connect(DB_FILE)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            kind TEXT NOT NULL,
            summary TEXT NOT NULL,
            input_json TEXT,
            result_json TEXT,
            created_at TEXT NOT NULL
        );
    """)
    db.commit()
    db.close()


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_FILE)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def save_history(kind, summary, inputs, result):
    db = get_db()
    db.execute(
        "INSERT INTO history (user_id, kind, summary, input_json, result_json, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (session["user_id"], kind, summary, json.dumps(inputs), json.dumps(result),
         datetime.now().strftime("%d %b %Y, %H:%M")),
    )
    db.commit()


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify(error="Please log in first."), 401
        return fn(*args, **kwargs)
    return wrapper


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------
def read_values(data):
    """Turn the form data into floats and check they are inside the trained range."""
    values = {}
    for f in FEATURES:
        try:
            num = float(data.get(f))
        except (TypeError, ValueError):
            raise ValueError(f"{LABELS[f]} must be a number.")
        if not math.isfinite(num):
            raise ValueError(f"{LABELS[f]} must be a normal number.")
        lo, hi = ranges[f]["min"], ranges[f]["max"]
        if not lo <= num <= hi:
            raise ValueError(
                f"{LABELS[f]} must be between {lo} and {hi} "
                "(the range the model was trained on).")
        values[f] = num
    return values


def predict_top(values, count=3):
    row = pd.DataFrame([values], columns=FEATURES)
    probs = crop_model.predict_proba(row)[0]
    order = probs.argsort()[::-1][:count]
    return [{"crop": str(encoder.classes_[i]),
             "confidence": round(float(probs[i]) * 100, 2)} for i in order]


def build_report(values, crop):
    """Compare the field values with what the dataset shows for this crop."""
    prof = profiles[crop]
    rows, inside = [], 0
    for f in FEATURES:
        v = values[f]
        lo, hi = ranges[f]["min"], ranges[f]["max"]
        third = (hi - lo) / 3
        if f == "ph":
            level = "Acidic" if v < 5.5 else "Alkaline" if v > 7.5 else "Neutral"
        else:
            level = "Low" if v < lo + third else "Medium" if v < lo + 2 * third else "High"

        if v < prof[f]["min"]:
            verdict, advice = "Below range", ADVICE[f][0]
        elif v > prof[f]["max"]:
            verdict, advice = "Above range", ADVICE[f][1]
        else:
            verdict, advice, inside = "In range", "Looks good for this crop.", inside + 1

        rows.append({"key": f, "label": LABELS[f], "unit": UNITS[f], "value": v,
                     "level": level, "min": prof[f]["min"], "max": prof[f]["max"],
                     "mean": prof[f]["mean"], "verdict": verdict, "advice": advice})
    return {"crop": crop, "inside": inside, "total": len(FEATURES), "rows": rows}


# ------------------------------------------------------------------
# Pages
# ------------------------------------------------------------------
@app.route("/")
def home():
    return redirect("/pages/login.html")


# ------------------------------------------------------------------
# Account routes
# ------------------------------------------------------------------
@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))

    if not 3 <= len(username) <= 30 or not username.replace("_", "").isalnum():
        return jsonify(error="Username must be 3-30 letters, numbers or underscores."), 400
    if len(password) < 6:
        return jsonify(error="Password must be at least 6 characters."), 400

    db = get_db()
    try:
        cur = db.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)",
                         (username, generate_password_hash(password)))
        db.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="That username is already taken."), 409

    session.clear()
    session["user_id"], session["username"] = cur.lastrowid, username
    return jsonify(username=username)


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))

    user = get_db().execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Wrong username or password."), 401

    session.clear()
    session["user_id"], session["username"] = user["id"], user["username"]
    return jsonify(username=user["username"])


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/me")
@login_required
def me():
    return jsonify(username=session["username"])


# ------------------------------------------------------------------
# Data for the pages
# ------------------------------------------------------------------
@app.get("/api/meta")
@login_required
def meta():
    return jsonify(crops=sorted(profiles.keys()), ranges=ranges,
                   soil_ready=soil["model"] is not None)


@app.get("/api/metrics")
@login_required
def metrics():
    return jsonify(crop=crop_metrics, soil=soil["metrics"])


# ------------------------------------------------------------------
# Crop prediction
# ------------------------------------------------------------------
@app.post("/api/predict-crop")
@login_required
def predict_crop():
    data = request.get_json(silent=True) or {}
    try:
        values = read_values(data)
    except ValueError as err:
        return jsonify(error=str(err)), 400

    top = predict_top(values)
    report = build_report(values, top[0]["crop"])
    result = {"top": top, "report": report}
    save_history("crop", f"{top[0]['crop'].title()} ({top[0]['confidence']}% confidence)",
                 values, result)
    return jsonify(result)


# ------------------------------------------------------------------
# Soil analysis (from typed values)
# ------------------------------------------------------------------
@app.post("/api/soil-analysis")
@login_required
def soil_analysis():
    data = request.get_json(silent=True) or {}
    try:
        values = read_values(data)
    except ValueError as err:
        return jsonify(error=str(err)), 400

    best = predict_top(values, 1)[0]
    chosen = str(data.get("crop", "")).strip().lower()
    if chosen:
        if chosen not in profiles:
            return jsonify(error="Unknown crop selected."), 400
        crop, source = chosen, "selected"
    else:
        crop, source = best["crop"], "best match"

    report = build_report(values, crop)
    result = {"report": report, "source": source, "best_match": best}
    save_history("soil", f"{crop.title()}: {report['inside']} of {report['total']} values in range",
                 values, result)
    return jsonify(result)


# ------------------------------------------------------------------
# Soil photo
# ------------------------------------------------------------------
@app.post("/api/upload-soil")
@login_required
def upload_soil():
    if soil["model"] is None and soil["error"] is None:
        load_soil_model()
    if soil["model"] is None:
        return jsonify(error=soil["error"] or "Soil photo model is not loaded."), 503

    file = next(iter(request.files.values()), None)  
    if file is None or not file.filename:
        return jsonify(error="Please choose an image."), 400
    try:
        img = Image.open(file.stream).convert("RGB").resize((128, 128))
    except Exception:
        return jsonify(error="That file is not a readable image."), 400

    # The model rescales pixels itself, so we pass raw 0-255 values.
    batch = np.asarray(img, dtype="float32")[None, ...]
    probs = soil["model"].predict(batch, verbose=0)[0]
    order = probs.argsort()[::-1]
    best = int(order[0])

    name = soil["classes"][best].replace("_", " ")
    description, crops = "", []
    for key, (desc, crop_list) in SOIL_INFO.items():
        if key in name.lower():
            description, crops = desc, crop_list
            break

    result = {
        "soil_type": name,
        "confidence": round(float(probs[best]) * 100, 2),
        "probabilities": [{"name": soil["classes"][i].replace("_", " "),
                           "confidence": round(float(probs[i]) * 100, 2)} for i in order],
        "description": description,
        "crops": crops,
        "low_confidence": bool(probs[best] < 0.5),
    }
    save_history("image", f"{name} ({result['confidence']}% confidence)",
                 {"file": file.filename}, result)
    return jsonify(result)


# ------------------------------------------------------------------
# History
# ------------------------------------------------------------------
@app.get("/api/history")
@login_required
def history():
    rows = get_db().execute(
        "SELECT id, kind, summary, created_at FROM history "
        "WHERE user_id = ? ORDER BY id DESC LIMIT 50", (session["user_id"],)).fetchall()
    return jsonify(items=[dict(r) for r in rows])


@app.delete("/api/history/<int:item_id>")
@login_required
def delete_history_item(item_id):
    db = get_db()
    db.execute("DELETE FROM history WHERE id = ? AND user_id = ?", (item_id, session["user_id"]))
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/history")
@login_required
def clear_history():
    db = get_db()
    db.execute("DELETE FROM history WHERE user_id = ?", (session["user_id"],))
    db.commit()
    return jsonify(ok=True)


@app.errorhandler(413)
def too_big(_e):
    return jsonify(error="That file is too large (6 MB max)."), 413


# ------------------------------------------------------------------
init_db()
if os.environ.get("LAZY_SOIL") == "1":      # on small servers, load the photo model only when first used
    _mf = MODEL_DIR / "soil_metrics.json"
    if _mf.exists():
        soil["metrics"] = read_json(_mf)
else:
    load_soil_model()

if __name__ == "__main__":
    print("\nCrop model : loaded")
    print("Soil model :", "loaded" if soil["model"] is not None else soil["error"])
    print("Open       : http://127.0.0.1:5000\n")
    app.run(host="127.0.0.1", port=5000, debug=False)