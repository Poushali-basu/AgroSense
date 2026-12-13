/* performance.js - accuracy details for both models */

const metricCard = (label, value, sub, wide) =>
  `<div class="card glass metric"><div class="label">${label}</div>
   <div class="value">${value}</div><div class="sub">${sub}</div></div>`;

function cropSection(m) {
  const f = m.final_model, d = m.dataset;
  const detail = [
    ["Test accuracy", f.test_accuracy + "%", "Share of unseen test samples predicted correctly"],
    ["Cross-validation accuracy", f.cv_accuracy_mean + "%", "Average over 5 different train/test splits"],
    ["Cross-validation spread", "± " + f.cv_accuracy_std + "%", "How much the score moves between splits (smaller is steadier)"],
    ["Precision (macro)", f.precision_macro + "%", "When the model names a crop, how often it is right, averaged over crops"],
    ["Recall (macro)", f.recall_macro + "%", "Of all fields that suit a crop, how many the model finds, averaged over crops"],
    ["F1-score (macro)", f.f1_macro + "%", "Balance of precision and recall"],
    ["Training time", f.train_seconds + " s", "Time to train the final model"],
  ].map((r) => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="muted">${r[2]}</td></tr>`).join("");

  const compare = m.model_comparison.map((c) =>
    `<tr><td>${esc(c.model)}</td><td>${c.accuracy}%</td><td>${c.train_seconds} s</td></tr>`).join("");
  const perCrop = m.per_crop.map((c) =>
    `<tr><td>${esc(cap(c.crop))}</td><td>${c.precision}%</td><td>${c.recall}%</td><td>${c.f1}%</td><td>${c.support}</td></tr>`).join("");

  return `
  <div class="section-heading" aria-hidden="true">Crop Prediction Model</div>
  <h2 class="section-title" style="margin-bottom:20px;">Crop Prediction Model</h2>
  <section class="card glass" style="margin-bottom:20px;"><ul class="info-list">
    <li>Model: ${esc(f.name)}</li>
    <li>Data: ${d.rows} records, ${d.crops} crops (${d.train_rows} for training, ${d.test_rows} for testing)</li>
    <li>Inputs: ${d.features.join(", ")}</li>
  </ul></section>
  <div class="grid-4" style="margin-bottom:20px;">
    ${metricCard("Accuracy", f.test_accuracy + "%", "Overall correct rate")}
    ${metricCard("Precision", f.precision_macro + "%", "Prediction correctness")}
    ${metricCard("Recall", f.recall_macro + "%", "True positive rate")}
    ${metricCard("F1-score", f.f1_macro + "%", "Harmonic mean")}
  </div>
  <section class="card glass" style="margin-bottom:20px;">
    <div class="panel-head"><h3>Detailed metrics</h3></div>
    <div class="table-wrap"><table>
    <thead><tr><th>Metric</th><th>Value</th><th>What it means</th></tr></thead><tbody>${detail}</tbody></table></div></section>
  <section class="card glass" style="margin-bottom:20px;">
    <div class="panel-head"><h3>Models compared</h3></div>
    <div class="table-wrap"><table>
    <thead><tr><th>Model</th><th>Test accuracy</th><th>Training time</th></tr></thead><tbody>${compare}</tbody></table></div>
    <p class="muted" style="font-size:.82rem;margin-top:10px;">Differences of a fraction of a percent are only a few samples out of ${d.test_rows}.
    That is why the final model is chosen on cross-validation as well.</p></section>
  <section class="card glass">
    <div class="panel-head"><h3>Results for each crop</h3><span class="badge">${d.crops} crops</span></div>
    <div class="table-wrap"><table>
    <thead><tr><th>Crop</th><th>Precision</th><th>Recall</th><th>F1</th><th>Test samples</th></tr></thead><tbody>${perCrop}</tbody></table></div></section>`;
}

function soilSection(s) {
  if (!s) {
    return `<h2>Soil photo model</h2><div class="notice">soil_metrics.json was not found in backend/model/,
      so there are no soil photo metrics to show yet.</div>`;
  }
  const perClass = s.per_class.map((c) =>
    `<tr><td>${esc(String(c.class).replace(/_/g, " "))}</td><td>${c.precision}%</td><td>${c.recall}%</td><td>${c.f1}%</td><td>${c.support}</td></tr>`).join("");
  return `
  <div class="section-heading" style="margin-top:12px;" aria-hidden="true">Soil Photo Model</div>
  <h2 class="section-title" style="margin-bottom:20px;">Soil Photo Model</h2>
  <section class="card glass" style="margin-bottom:20px;"><ul class="info-list">
    <li>Architecture: ${esc(s.architecture)}</li>
    <li>Input size: ${esc(s.input_size)} RGB images</li>
    <li>Optimizer: Adam with sparse categorical crossentropy loss</li>
    <li>Classes: ${s.classes.length} (${s.classes.map((c) => esc(String(c).replace(/_/g, " "))).join(", ")})</li>
  </ul></section>
  <div class="grid-4" style="margin-bottom:20px;">
    ${metricCard("Accuracy", s.accuracy + "%", "Overall correct rate")}
    ${metricCard("Precision", s.precision_macro + "%", "Prediction correctness")}
    ${metricCard("Recall", s.recall_macro + "%", "True positive rate")}
    ${metricCard("F1-score", s.f1_macro + "%", "Harmonic mean")}
  </div>
  <section class="card glass">
    <div class="panel-head"><h3>Results for each soil type</h3><span class="badge">${s.classes.length} classes</span></div>
    <div class="table-wrap"><table>
    <thead><tr><th>Soil type</th><th>Precision</th><th>Recall</th><th>F1</th><th>Validation images</th></tr></thead><tbody>${perClass}</tbody></table></div></section>`;
}

(async function () {
  await startPage('performance');
  try {
    const m = await api('/metrics');
    const loadEl = $('loading');
    if (loadEl) loadEl.remove();
    $('main').insertAdjacentHTML('beforeend', cropSection(m.crop) + soilSection(m.soil));
  } catch (err) {
    const loadEl = $('loading');
    if (loadEl) loadEl.textContent = err.message;
  }
})();