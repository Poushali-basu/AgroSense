/* inner.js - effects for Dashboard, Upload, Performance, Charts.
   It only adds look and motion. The page logic files are untouched.
   Order: helpers, transition, cursor, pixels, banner, strip, header, reveal, tilt, start */
(function () {
  "use strict";
  const hasG = typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined";
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const page = location.pathname.split("/").pop().replace(".html", "");
  const IMG = "/assets/img/", born = Date.now();
  const HEAD = { dashboard: "m6.jpg", upload: "pill3.jpg", performance: "performance.jpg", charts: "charts.jpg" };
  const NAMES = { dashboard: "Dashboard", upload: "Upload", performance: "Performance", charts: "Charts" };
  const q = (s, r = document) => r.querySelector(s);
  const make = (h) => { const d = document.createElement("div"); d.innerHTML = h.trim(); return d.firstChild; };
  const safe = (f) => { try { f(); } catch (e) { console.error("[inner]", f.name, e); } };
  const lead = () => (Date.now() - born < 2500 ? 1.1 : 0);   // wait for the page-in wipe on first load
  if (hasG) gsap.registerPlugin(ScrollTrigger);

  /* ---------- page transition ---------- */
  let wipe, bar;
  function initWipe() {
    wipe = make(`<div class="wipe"><div class="wipe-in"><b class="wipe-logo">AgroSense</b>
      <span class="wipe-name"></span><i class="wipe-bar"><u></u></i></div></div>`);
    document.body.appendChild(wipe);
    if (!hasG) { wipe.remove(); wipe = null; return; }
    bar = q("u", wipe);
    q(".wipe-name", wipe).textContent = NAMES[page] || "";
    gsap.timeline()
      .fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: "power2.inOut" })
      .from(".wipe-logo", { y: 40, opacity: 0, duration: 0.6, ease: "power3.out" }, 0)
      .to(wipe, { yPercent: -100, duration: 0.9, ease: "power4.inOut" })
      .set(wipe, { autoAlpha: 0 })
      .add(() => ScrollTrigger.refresh());
    window.addEventListener("pageshow", (e) => { if (e.persisted) gsap.set(wipe, { autoAlpha: 0 }); });
  }
  function leave(href, name) {
    if (!wipe) { location.href = href; return; }
    q(".wipe-name", wipe).textContent = "Loading " + name + "…";
    gsap.set(wipe, { autoAlpha: 1, yPercent: 100 });
    gsap.timeline({ onComplete: () => { location.href = href; } })
      .to(wipe, { yPercent: 0, duration: 0.6, ease: "power3.inOut" })
      .fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power2.inOut" }, "-=0.1");
  }
  function initLinks() {
    document.addEventListener("click", (e) => {
      const brand = e.target.closest("#sidebar .brand");
      if (brand) { e.preventDefault(); leave("/pages/landing.html", "Home"); return; }
      const a = e.target.closest("a[href^='/pages/']");
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      leave(a.getAttribute("href"), a.textContent.trim() || "page");
    });
    // the header is drawn later by common.js, so add a Home link when it appears
    const sb = document.getElementById("sidebar");
    if (sb) new MutationObserver(() => {
      const nav = q(".nav", sb);
      if (nav && !q("a[href*='landing']", nav)) nav.insertAdjacentHTML("afterbegin", '<a href="/pages/landing.html">Home</a>');
    }).observe(sb, { childList: true });
  }

  /* ---------- cursor + pixel trail ---------- */
  function initCursor() {
    if (!hasG || !fine) return;
    document.documentElement.classList.add("has-cursor");
    const dot = make('<div class="dot"></div>'), ring = make('<div class="ring"></div>');
    document.body.append(dot, ring);
    gsap.set([dot, ring], { xPercent: -50, yPercent: -50 });
    const dx = gsap.quickTo(dot, "x", { duration: 0.1 }), dy = gsap.quickTo(dot, "y", { duration: 0.1 });
    const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" }), ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
    window.addEventListener("mousemove", (e) => {
      document.documentElement.classList.add("cursor-on");
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
    });
    document.addEventListener("mouseover", (e) => ring.classList.toggle("big", !!e.target.closest("a,button,label,.pick,.metric")));
  }

  function initPixels() {
    if (!fine) return;
    const cv = document.createElement("canvas"); cv.id = "px"; document.body.prepend(cv);
    const ctx = cv.getContext("2d"), S = 14, cells = new Map();
    const COL = ["255,241,161", "190,242,100", "134,239,172", "163,201,106"];
    let running = false;
    const size = () => { cv.width = innerWidth; cv.height = innerHeight; };
    size(); addEventListener("resize", size);
    function draw() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      cells.forEach((v, k) => {
        v.a -= 0.018;
        if (v.a <= 0) { cells.delete(k); return; }
        const [x, y] = k.split(",");
        ctx.fillStyle = `rgba(${v.c},${v.a * 0.35})`;
        ctx.fillRect(x * S + 1, y * S + 1, S - 2, S - 2);
      });
      if (cells.size) requestAnimationFrame(draw); else running = false;
    }
    addEventListener("mousemove", (e) => {
      const cx = (e.clientX / S) | 0, cy = (e.clientY / S) | 0;
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
        if (dx * dx + dy * dy > 5 || Math.random() < 0.45) continue;
        cells.set((cx + dx) + "," + (cy + dy), { a: 0.55 + Math.random() * 0.35, c: COL[(Math.random() * 4) | 0] });
      }
      if (!running) { running = true; requestAnimationFrame(draw); }
    });
  }

  /* ---------- banner, strip, option-card photos ---------- */
  function initHead() {
    const head = q(".page-head"); if (!head) return;
    if (HEAD[page]) {
      const img = document.createElement("img");
      img.className = "ph-img"; img.alt = ""; img.src = IMG + HEAD[page];
      head.prepend(img);
      if (hasG) {
        gsap.to(img, { yPercent: 10, ease: "none", scrollTrigger: { trigger: head, start: "top top", end: "bottom top", scrub: true } });
        if (fine) head.addEventListener("mousemove", (e) => {
          const r = head.getBoundingClientRect();
          gsap.to(img, { x: -((e.clientX - r.left) / r.width - 0.5) * 30, duration: 1, ease: "power3.out" });
        });
      }
    }
    if (hasG) gsap.from(".page-head h1, .page-head p", { y: 60, opacity: 0, duration: 1.1, stagger: 0.12,
      ease: "power4.out", delay: lead(), clearProps: "transform,opacity" });
  }

  function initStrip() {
    const head = q(".page-head"); if (!head) return;
    const T = ["Soil Analysis", "Crop Prediction", "Soil Photo", "Model Insights"], I = ["m1", "m4", "m6", "m8"];
    let set = "";   // text, image, text, image... always ends on an image
    T.forEach((t, k) => { set += `<div class="pi t">${t}</div><div class="pi i"><img src="${IMG}${I[k]}.jpg" alt=""></div>`; });
    const strip = make(`<div class="strip"><div class="strip-track">${set + set + set + set}</div></div>`);
    head.after(strip);
    if (!hasG) return;
    const tw = gsap.to(q(".strip-track", strip), { xPercent: -50, ease: "none", duration: 60, repeat: -1 });
    strip.addEventListener("mouseenter", () => gsap.to(tw, { timeScale: 0.2, duration: 0.4 }));
    strip.addEventListener("mouseleave", () => gsap.to(tw, { timeScale: 1, duration: 0.4 }));
  }

  function initPicks() {   // photos inside the two Dashboard option cards
    [["pickSoil", "offer-protect.jpg"], ["pickCrop", "offer-crop.jpg"]].forEach(([id, file]) => {
      const card = document.getElementById(id); if (!card) return;
      const img = document.createElement("img");
      img.className = "pick-img"; img.alt = ""; img.src = IMG + file;
      card.appendChild(img);
    });
  }

  /* ---------- header hides on scroll down ---------- */
  function initHeader() {
    if (!hasG) return;
    gsap.from("#sidebar", { y: -90, opacity: 0, duration: 0.9, delay: lead(), ease: "power3.out", clearProps: "transform,opacity" });
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => {
      if (s.direction === 1 && s.scroll() > 240) gsap.to("#sidebar", { yPercent: -140, duration: 0.4, overwrite: "auto" });
      else if (s.direction === -1) gsap.to("#sidebar", { yPercent: 0, duration: 0.4, overwrite: "auto" });
    } });
  }

  /* ---------- scroll reveal (also for results that appear later) ---------- */
  function reveal(root) {
    if (!hasG || root.classList.contains("hidden")) return;
    const kids = root.matches(".grid-4,.chart-grid,.fields,.grid-2") ? Array.from(root.children) : [root];
    const v = { opacity: 0, duration: 0.8, ease: "power3.out", delay: lead(), stagger: 0.08, clearProps: "transform,opacity" };
    if (root.tagName !== "TR") { v.y = 50; v.scale = 0.97; v.scrollTrigger = { trigger: root, start: "top 92%" }; }
    gsap.from(kids, v);
  }

  function initReveal() {
    const main = q(".content"); if (!main) return;
    main.querySelectorAll(":scope > h2, :scope > .card, :scope > .grid-2, :scope > .grid-4, :scope > .chart-grid, :scope > .strip").forEach(reveal);
    new MutationObserver((list) => list.forEach((m) => {
      if (m.type === "attributes") {   // a hidden panel was opened
        const t = m.target;
        if (/\bhidden\b/.test(m.oldValue || "") && !t.classList.contains("hidden") && t.matches(".card")) reveal(t);
        return;
      }
      m.addedNodes.forEach((n) => { if (n.nodeType === 1 && /^(DIV|SECTION|ARTICLE|TR|H2)$/.test(n.tagName)) reveal(n); });
    })).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }

  /* ---------- glare on every glass box, 3D tilt on option + metric cards ---------- */
  function initTilt() {
    if (!fine) return;
    document.addEventListener("mousemove", (e) => {
      const c = e.target.closest && e.target.closest(".glass"); if (!c) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty("--mx", x * 100 + "%"); c.style.setProperty("--my", y * 100 + "%");
      if (c.matches(".pick,.metric")) {
        c.style.setProperty("--ry", (x - 0.5) * 12 + "deg"); c.style.setProperty("--rx", (0.5 - y) * 12 + "deg");
      }
    });
    document.addEventListener("mouseout", (e) => {
      const c = e.target.closest && e.target.closest(".pick,.metric");
      if (c && !c.contains(e.relatedTarget)) { c.style.setProperty("--rx", "0deg"); c.style.setProperty("--ry", "0deg"); }
    });
  }
 

  /* ---------- glowing leaves that drift and follow the mouse ---------- */
  function initLeaves() {
    const box = make('<div id="leaves"></div>');
    document.body.prepend(box);
    const COLS = [["#d9f27a", "#4ade80", "rgba(74,222,128,.6)"],     // green
                  ["#fff1a1", "#bef264", "rgba(255,241,161,.55)"]];  // butter yellow
    const items = [];
    for (let i = 0; i < 16; i++) {
      const size = 16 + Math.random() * 44, c = COLS[i % 2];
      const wrap = make('<div class="lw"><div class="leaf"></div></div>');
      const leaf = q(".leaf", wrap);
      wrap.style.left = Math.random() * 96 + "%";
      wrap.style.top = Math.random() * 92 + "%";
      leaf.style.setProperty("--s", size + "px");
      leaf.style.setProperty("--b", (size > 40 ? 3 : 0) + "px");   // big ones are blurred, so they look closer
      leaf.style.setProperty("--r", Math.random() * 90 + "deg");
      leaf.style.setProperty("--t", 5 + Math.random() * 7 + "s");
      leaf.style.setProperty("--c1", c[0]); leaf.style.setProperty("--c2", c[1]); leaf.style.setProperty("--glow", c[2]);
      leaf.style.animationDelay = -Math.random() * 8 + "s";
      box.appendChild(wrap);
      items.push({ wrap, depth: size * 2.2 });
    }
    if (!hasG || !fine) return;   // phones: leaves just float, no mouse movement
    const move = items.map((it) => ({ d: it.depth,
      x: gsap.quickTo(it.wrap, "x", { duration: 1.2, ease: "power3" }),
      y: gsap.quickTo(it.wrap, "y", { duration: 1.2, ease: "power3" }) }));
    addEventListener("mousemove", (e) => {
      const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
      move.forEach((m) => { m.x(-nx * m.d); m.y(-ny * m.d); });
    });
  }

  /* ---------- start ---------- */
  document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.style.visibility = "hidden"; }, true);
   [initWipe, initLinks, initCursor, initPixels, initLeaves, initHead, initStrip, initPicks, initHeader, initReveal, initTilt].forEach(safe);
})();