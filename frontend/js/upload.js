/* upload.js - soil photo analysis */
(async function () {
  await startPage("upload");

  const input = $("file"), drop = $("drop"), preview = $("preview");
  const btn = $("analyseBtn"), out = $("result");
  let chosen = null;

  function pick(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast("Please choose an image file.", "error"); return; }
    if (file.size > 5 * 1024 * 1024) { toast("That image is bigger than 5 MB.", "error"); return; }
    chosen = file;
    preview.src = URL.createObjectURL(file);
    preview.classList.remove("hidden");
    $("dropText").textContent = file.name;
    btn.disabled = false;
  }

  input.addEventListener("change", () => pick(input.files[0]));
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.add("over");
  }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.remove("over");
  }));
  drop.addEventListener("drop", (e) => pick(e.dataTransfer.files[0]));

  btn.addEventListener("click", async () => {
    if (!chosen) return;
    const form = new FormData();
    form.append("image", chosen);

    btn.disabled = true;
    btn.innerHTML = '<span>⟳</span> Analysing…';
    out.innerHTML = `<div style="display:flex;align-items:center;gap:12px;color:var(--text-secondary);padding:20px 0;"><span style="font-size:1.5rem;">🔍</span><span>Looking at your soil photo…</span></div>`;
    try {
      const r = await api("/upload-soil", { method: "POST", body: form });
      const bars = r.probabilities.map((p) => `
        <div class="bar-row"><span>${esc(p.name)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${p.confidence}%"></div></div>
          <span>${p.confidence}%</span></div>`).join("");
      const crops = r.crops.length
        ? `<div><h3>Crops that usually suit it</h3><div class="chips" style="margin-top:8px">
            ${r.crops.map((c) => `<span class="chip ok">${esc(cap(c))}</span>`).join("")}</div>
            <p class="muted" style="font-size:.8rem;margin-top:8px">General farming guidance, not from the crop dataset.
            For a data-based suggestion, use Crop Prediction.</p></div>`
        : "";
      const soilEmojis = { 'Alluvial':'🌊', 'Black':'⬛', 'Clay':'🪨', 'Red':'🔶' };
      const soilEmoji = soilEmojis[r.soil_type] || '🌍';
      out.innerHTML = `
        <div class="result-hero">
          <span class="crop-emoji" aria-hidden="true">${soilEmoji}</span>
          <h2>${esc(r.soil_type)} Soil</h2>
          <p>Soil type detected from your photo</p>
          <div style="margin-top:12px;"><span class="chip ok">✓ ${r.confidence}% confidence</span></div>
        </div>
        ${r.low_confidence ? `<div class="notice"><span aria-hidden="true">⚠️</span><span>The model is not very sure. Try a clearer, close-up photo of bare soil in good daylight.</span></div>` : ""}
        ${r.description ? `<div class="glass-emerald" style="padding:16px;border-radius:var(--r-md);"><p style="font-size:0.88rem;color:var(--text-secondary);line-height:1.65;">${esc(r.description)}</p></div>` : ""}
        ${crops}
        <div><h3 style="margin-bottom:12px;">All soil-type probabilities</h3>${bars}</div>`;
    } catch (err) {
      out.innerHTML = `<div class="notice">${esc(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>🔍</span> Analyse photo';
    }
  });
})();