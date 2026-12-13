/* charts.js - graphs for the model results */

const GREENS = ["#4ade80", "#86efac", "#bef264", "#34d399", "#22c55e", "#a3e635"];

function makeChart(id, config) {
  config.options = Object.assign({ responsive: true, maintainAspectRatio: false }, config.options);
  return new Chart($(id), config);
}

function confusionTable(labels, matrix) {
  const short = (s) => esc(s.slice(0, 3));
  let html = `<table class="cm-table"><thead><tr><th></th>` +
    labels.map((l) => `<th title="${esc(l)}">${short(l)}</th>`).join("") + `</tr></thead><tbody>`;
  matrix.forEach((row, i) => {
    html += `<tr><th title="${esc(labels[i])}">${short(labels[i])}</th>`;
    row.forEach((v, j) => {
      let style = "color:rgba(255,255,255,.25)";
      if (v > 0 && i === j) style = "background:rgba(74,222,128,.55);color:#fff;font-weight:700";
      if (v > 0 && i !== j) style = "background:rgba(251,191,36,.8);color:#222;font-weight:700";
      html += `<td style="${style}">${v === 0 ? "·" : v}</td>`;
    });
    html += `</tr>`;
  });
  return html + `</tbody></table>`;
}

(async function () {
  await startPage("charts");

  let data;
  try {
    data = await api("/metrics");
  } catch (err) {
    toast(err.message, "error");
    return;
  }

  const m = data.crop;
  $("cm").innerHTML = confusionTable(m.confusion_matrix.labels, m.confusion_matrix.matrix);

  if (typeof Chart === "undefined") {
    $("chartWarn").classList.remove("hidden");
    return;
  }
  Chart.defaults.color = "#d6efe0";
  Chart.defaults.borderColor = "rgba(255,255,255,0.12)";

  makeChart("cCompare", {
    type: "bar",
    data: { labels: m.model_comparison.map((c) => c.model),
            datasets: [{ data: m.model_comparison.map((c) => c.accuracy),
                         backgroundColor: GREENS, borderRadius: 8 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 90, max: 100 } } },
  });

  makeChart("cImportance", {
    type: "bar",
    data: { labels: m.feature_importance.map((f) => f.feature),
            datasets: [{ data: m.feature_importance.map((f) => f.importance),
                         backgroundColor: "#4ade80", borderRadius: 8 }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } } },
  });

  makeChart("cCv", {
    type: "line",
    data: { labels: m.final_model.cv_scores.map((_, i) => "Fold " + (i + 1)),
            datasets: [{ data: m.final_model.cv_scores, borderColor: "#bef264",
                         backgroundColor: "rgba(190,242,100,0.2)", fill: true, tension: 0.3, pointRadius: 5 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 95, max: 100 } } },
  });

  makeChart("cF1", {
    type: "bar",
    data: { labels: m.per_crop.map((c) => cap(c.crop)),
            datasets: [{ data: m.per_crop.map((c) => c.f1), backgroundColor: "#34d399", borderRadius: 6 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 80, max: 100 } } },
  });

  const h = data.soil && data.soil.history;
  if (h && h.accuracy && h.val_accuracy) {
    $("soilCharts").classList.remove("hidden");
    const epochs = h.accuracy.map((_, i) => "Epoch " + (i + 1));
    makeChart("cSoil", {
      type: "line",
      data: { labels: epochs, datasets: [
        { label: "Training accuracy", data: h.accuracy, borderColor: "#4ade80", tension: 0.3 },
        { label: "Validation accuracy", data: h.val_accuracy, borderColor: "#bef264", tension: 0.3 },
        { label: "Validation loss", data: h.val_loss, borderColor: "#fb7185", tension: 0.3, hidden: true },
      ] },
      options: { scales: { y: { beginAtZero: true } } },
    });
  }
})();