/* dashboard.js - soil analysis, crop prediction and history */

const FIELDS = [
  { key: "N", label: "Nitrogen (N)" },
  { key: "P", label: "Phosphorus (P)" },
  { key: "K", label: "Potassium (K)" },
  { key: "temperature", label: "Temperature (°C)" },
  { key: "humidity", label: "Humidity (%)" },
  { key: "ph", label: "Soil pH" },
  { key: "rainfall", label: "Rainfall (mm)" },
];
const SAMPLE = { N: 90, P: 42, K: 43, temperature: 20.9, humidity: 82, ph: 6.5, rainfall: 203 };
const KIND_LABEL = { crop: "Crop prediction", soil: "Soil analysis", image: "Soil photo" };

let META = null;

function buildFields(prefix, box) {
  box.innerHTML = FIELDS.map((f) => {
    const r = META.ranges[f.key];
    return `<label class="field"><span>${f.label}</span>
      <input type="number" step="any" id="${prefix}_${f.key}" min="${r.min}" max="${r.max}"
             placeholder="${r.min} to ${r.max}" required>
      <small>Accepted: ${r.min} to ${r.max}</small></label>`;
  }).join("");
}

function readValues(prefix) {
  const values = {};
  FIELDS.forEach((f) => { values[f.key] = $(`${prefix}_${f.key}`).value; });
  return values;
}

function fillSample(prefix) {
  FIELDS.forEach((f) => { $(`${prefix}_${f.key}`).value = SAMPLE[f.key]; });
}

function openPanel(which) {
  $("soilPanel").classList.toggle("hidden", which !== "soil");
  $("cropPanel").classList.toggle("hidden", which !== "crop");
  $("pickSoil").classList.toggle("active", which === "soil");
  $("pickCrop").classList.toggle("active", which === "crop");
  $(which === "soil" ? "soilPanel" : "cropPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}

// Table that compares the user's values with the crop's typical range
function reportTable(report) {
  const rows = report.rows.map((r) => {
    const cls = r.verdict === "In range" ? "ok" : r.verdict === "Below range" ? "low" : "high";
    const unit = r.unit ? " " + r.unit : "";
    return `<tr>
      <td><b>${esc(r.label)}</b></td>
      <td>${r.value}${unit}</td>
      <td>${esc(r.level)}</td>
      <td>${r.min} to ${r.max}${unit} <span class="muted">(avg ${r.mean})</span></td>
      <td><span class="chip ${cls}">${esc(r.verdict)}</span></td>
      <td>${esc(r.advice)}</td></tr>`;
  }).join("");
  return `<div class="table-wrap"><table>
    <thead><tr><th>Parameter</th><th>Your value</th><th>Level</th>
      <th>Range seen for ${esc(cap(report.crop))}</th><th>Status</th><th>What to do</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="muted" style="font-size:.8rem">Level is measured against the whole dataset. The range comes from
    the training data for this crop. The advice is general guidance, so check with a local agriculture
    officer before big decisions.</p>`;
}

function cropEmoji(name) {
  const map = { rice:'🌾', maize:'🌽', chickpea:'🫘', kidneybeans:'🫘', pigeonpeas:'🫛',
    mothbeans:'🌱', mungbean:'🌿', blackgram:'🌱', lentil:'🌾', pomegranate:'🍎',
    banana:'🍌', mango:'🥭', grapes:'🍇', watermelon:'🍉', muskmelon:'🍈',
    apple:'🍎', orange:'🍊', papaya:'🍈', coconut:'🥥', cotton:'🪴',
    jute:'🌿', coffee:'☕' };
  return map[(name||'').toLowerCase().replace(/\s+/g,'')] || '🌾';
}

function renderCrop(r) {
  const best = r.top[0];
  const bars = r.top.map((t) => `
    <div class="bar-row"><span>${esc(cap(t.crop))}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${t.confidence}%"></div></div>
      <span>${t.confidence}%</span></div>`).join("");
  $("cropResult").innerHTML = `
    <div class="result-hero">
      <span class="crop-emoji" aria-hidden="true">${cropEmoji(best.crop)}</span>
      <h2>${esc(cap(best.crop))}</h2>
      <p>Best crop for your field conditions</p>
      <div style="margin-top:12px;"><span class="chip ok">✓ ${best.confidence}% confidence</span></div>
    </div>
    <div><h3 style="margin-bottom:12px;">Top 3 suggestions</h3>${bars}</div>
    <div><h3 style="margin-bottom:12px;">How your field compares with ${esc(cap(best.crop))}</h3>${reportTable(r.report)}</div>`;
}

function renderSoil(r) {
  const rep = r.report;
  const how = r.source === "selected"
    ? "the crop you selected"
    : `the model's best match (${r.best_match.confidence}% confidence)`;
  $("soilResult").innerHTML = `
    <div class="result-hero"><span class="muted">Compared against ${esc(cap(rep.crop))}, ${how}</span>
      <div class="big">${rep.inside} of ${rep.total}</div>
      <span class="chip ok">values are in range</span></div>
    ${reportTable(rep)}`;
}

async function loadHistory() {
  const body = $("historyBody");
  try {
    const { items } = await api("/history");
    body.innerHTML = items.length
      ? items.map((i) => `<tr><td>${esc(i.created_at)}</td><td>${esc(KIND_LABEL[i.kind] || i.kind)}</td>
          <td>${esc(i.summary)}</td>
          <td><button class="btn btn-ghost btn-sm" data-del="${Number(i.id)}">🗑 Delete</button></td></tr>`).join("")
      : `<tr><td colspan="4" class="muted" style="text-align:center;padding:32px;">Nothing yet — run an analysis and it will appear here.</td></tr>`;
  } catch (err) {
    body.innerHTML = `<tr><td colspan="4" class="muted">${esc(err.message)}</td></tr>`;
  }
}

// Runs a form submit: disables the button, calls the API, shows the result
async function submitForm(event, { btn, path, body, render, box }) {
  event.preventDefault();
  btn.disabled = true;
  const originalHTML = btn.innerHTML;
  btn.innerHTML = '<span style="animation:shimmer 1s linear infinite;display:inline-block;">⟳</span> Working…';
  try {
    render(await api(path, { method: "POST", body }));
    loadHistory();
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    box.innerHTML = '';
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHTML;
  }
}

(async function () {
  const user = await startPage('dashboard');
  if (!user) return;
  const nameEl = $('userName');
  if (nameEl) nameEl.textContent = cap(user.username);

  try {
    META = await api("/meta");
  } catch (err) {
    toast(err.message, "error");
    return;
  }

  buildFields("soil", $("soilFields"));
  buildFields("crop", $("cropFields"));
  $("soil_crop").insertAdjacentHTML("beforeend",
    META.crops.map((c) => `<option value="${esc(c)}">${esc(cap(c))}</option>`).join(""));

  document.querySelectorAll("[data-open]").forEach((b) =>
    b.addEventListener("click", () => openPanel(b.dataset.open)));
  $("soilSample").addEventListener("click", () => fillSample("soil"));
  $("cropSample").addEventListener("click", () => fillSample("crop"));

  $("cropForm").addEventListener("submit", (e) =>
    submitForm(e, { btn: $("cropBtn"), path: "/predict-crop", body: readValues("crop"),
                    render: renderCrop, box: $("cropResult") }));

  $("soilForm").addEventListener("submit", (e) => {
    const body = readValues("soil");
    if ($("soil_crop").value) body.crop = $("soil_crop").value;
    submitForm(e, { btn: $("soilBtn"), path: "/soil-analysis", body,
                    render: renderSoil, box: $("soilResult") });
  });

  $("historyBody").addEventListener("click", async (e) => {
    const id = e.target.dataset.del;
    if (!id) return;
    try { await api("/history/" + id, { method: "DELETE" }); loadHistory(); }
    catch (err) { toast(err.message, "error"); }
  });
  $("clearHistory").addEventListener("click", async () => {
    if (!confirm("Delete all of your history?")) return;
    try { await api("/history", { method: "DELETE" }); loadHistory(); }
    catch (err) { toast(err.message, "error"); }
  });

  if (location.hash === "#soil") openPanel("soil");
  if (location.hash === "#crop") openPanel("crop");

  loadHistory();
})();