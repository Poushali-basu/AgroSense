# AgroSense

Soil analysis and crop recommendation website. Flask backend, plain HTML/CSS/JS frontend.

- Crop prediction: soft-voting ensemble trained on 2,200 records, 22 crops
- Soil photo analysis: MobileNetV2 transfer-learning classifier
- Login, saved history, performance page and charts

## Run it

1. Install Python 3.12.7 (TensorFlow does not support 3.14 yet).
2. Create and activate a virtual environment, then install the packages:
   ```bash
   py -3.12 -m venv venv312
   venv312\Scripts\activate
   pip install -r requirements.txt
   ```
3. Train the crop model (needs `backend/data/Crop_recommendation.csv`):
   ```bash
   cd backend
   python train_model.py
   ```
4. Start the server and open http://127.0.0.1:5000
   ```bash
   python app.py
   ```

The soil photo model files (`soil_model.keras`, `soil_classes.json`, `soil_metrics.json`) must be in `backend/model/`.

## Limits

The crop dataset is partly synthetic, so real-field accuracy will be lower. A photo can show soil type only, not N, P, K or pH.