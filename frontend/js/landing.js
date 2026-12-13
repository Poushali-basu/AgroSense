/* landing.js - all the interaction on the landing page
   Order: helpers -> small tools -> sections (hero ... footer) -> boot
   Each section is wrapped in safe(), so one bug can't break the others. */
(function () {
  "use strict";

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const qs = (s, r = document) => r.querySelector(s);
  const qsa = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (t) => { const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML; };
  const hasGsap = typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined";
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const wipe = $("wipe");
  let USER = "guest";

  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  function safe(fn) { try { fn(); } catch (err) { console.error("[landing]", fn.name, err); } }

  function toast(msg, type = "info") {
    let box = qs(".l-toasts");
    if (!box) { box = document.createElement("div"); box.className = "l-toasts"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "l-toast " + type; t.textContent = msg;
    box.appendChild(t); setTimeout(() => t.remove(), 3800);
  }

  // Wraps every word in a mask so it can slide up. Returns the inner spans.
  function splitWords(el) {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.innerHTML = text.split(/\s+/).map((w) => `<span class="w"><span class="wi">${esc(w)}</span></span>`).join(" ");
    return qsa(".wi", el);
  }

  // 3D tilt that follows the mouse
  function tilt(el, max = 10) {
    if (!hasGsap || !fine) return;
    el.addEventListener("mousemove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(el, { rotationY: x * max, rotationX: -y * max, transformPerspective: 900, duration: 0.4, ease: "power2.out" });
    });
    el.addEventListener("mouseleave", () => gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.6, ease: "power3.out" }));
  }

  // Page change with a green wipe. "#something" just scrolls.
  function go(href) {
    if (href.startsWith("#")) {
      const t = qs(href); if (t) t.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (!hasGsap) { location.href = href; return; }
    gsap.fromTo(wipe, { yPercent: 100, autoAlpha: 1 }, {
      yPercent: 0, duration: 0.6, ease: "power3.inOut", onComplete: () => { location.href = href; },
    });
  }

  function closePopups() {
    $("profile").classList.remove("open");
    $("header").classList.remove("open");
    $("search").classList.remove("open");
    closeModal(); closeCart();
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#profile")) $("profile").classList.remove("open");
    const a = e.target.closest("a[href]");
    if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const h = a.getAttribute("href");
    if (h.startsWith("tel:") || h.startsWith("mailto:")) return;
    e.preventDefault();
    if (h === "#") return;
    $("header").classList.remove("open"); $("search").classList.remove("open"); closeCart();
    go(h);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePopups(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted && hasGsap) gsap.set(wipe, { autoAlpha: 0 }); });

  /* ---------- cursor ---------- */
  function initCursor() {
    if (!hasGsap || !fine) return;
    document.documentElement.classList.add("has-cursor");
    const dot = $("dot"), ring = $("ring");
    gsap.set([dot, ring], { xPercent: -50, yPercent: -50 });
    const dx = gsap.quickTo(dot, "x", { duration: 0.1 }), dy = gsap.quickTo(dot, "y", { duration: 0.1 });
    const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" }), ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
    window.addEventListener("mousemove", (e) => {
      document.documentElement.classList.add("cursor-on");
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
    });
    document.addEventListener("mouseover", (e) => ring.classList.toggle("big", !!e.target.closest("a,button,input,.orb")));
  }

  /* ---------- header, progress, search ---------- */
  const SEARCH_ITEMS = [
    { t: "Home", h: "#home" }, { t: "About", h: "#about" },
    { t: "Soil analysis", h: "/pages/dashboard.html#soil" }, { t: "Crop prediction", h: "/pages/dashboard.html#crop" },
    { t: "Upload a soil photo", h: "/pages/upload.html" }, { t: "Model performance", h: "/pages/performance.html" },
    { t: "Charts", h: "/pages/charts.html" }, { t: "Shop", h: "#shop" }, { t: "Contact", h: "#contact" },
  ];

  function initHeader() {
    $("profileBtn").addEventListener("click", () => $("profile").classList.toggle("open"));
    $("burger").addEventListener("click", () => $("header").classList.toggle("open"));
    $("logoutBtn").addEventListener("click", async () => {
      try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch (e) { /* ignore */ }
      go("/pages/login.html");
    });

    // search overlay
    const box = $("search"), input = $("searchInput"), list = $("searchList");
    function renderSearch() {
      const q = input.value.trim().toLowerCase();
      const items = SEARCH_ITEMS.concat(PRODUCTS.map((p) => ({ t: p.name + " (shop)", h: "#shop" })))
        .filter((i) => !q || i.t.toLowerCase().includes(q));
      list.innerHTML = items.length
        ? items.map((i, n) => `<a href="${i.h}" class="${n === 0 ? "first" : ""}"><span>${esc(i.t)}</span><span>→</span></a>`).join("")
        : `<p style="padding:12px;opacity:.7">Nothing found.</p>`;
    }
    $("searchBtn").addEventListener("click", () => { box.classList.add("open"); input.value = ""; renderSearch(); input.focus(); });
    box.addEventListener("click", (e) => { if (e.target === box) box.classList.remove("open"); });
    input.addEventListener("input", renderSearch);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { const f = qs("a", list); if (f) f.click(); } });

    if (!hasGsap) return;
    // progress bar
    gsap.to($("progress"), { scaleX: 1, ease: "none", scrollTrigger: { trigger: document.body, start: "top top", end: "bottom bottom", scrub: 0.2 } });
    // hide header going down, show going up
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => {
      if (s.direction === 1 && s.scroll() > 240) gsap.to($("header"), { yPercent: -140, duration: 0.4, overwrite: "auto" });
      else if (s.direction === -1) gsap.to($("header"), { yPercent: 0, duration: 0.4, overwrite: "auto" });
    } });
    // highlight the link of the section on screen
    const links = qsa("#menu a");
    links.forEach((a) => {
      const t = qs(a.getAttribute("href")); if (!t) return;
      ScrollTrigger.create({ trigger: t, start: "top 55%", end: "bottom 55%",
        onToggle: (s) => { if (s.isActive) links.forEach((l) => l.classList.toggle("active", l === a)); } });
    });
    // back to top
    ScrollTrigger.create({ start: 600, end: "max", onToggle: (s) => $("toTop").classList.toggle("show", s.isActive) });
  }

  /* ---------- hero ---------- */
  function initHero() {
    const v = $("heroVideo"); if (v) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    $("playCard").addEventListener("click", openModal);
    if (!hasGsap) return;
    const words = splitWords($("heroTitle"));
    const tl = gsap.timeline({ delay: 0.6 });
    tl.from(words, { yPercent: 115, duration: 1.1, stagger: 0.12, ease: "power4.out" })
      .from("#heroCopy", { opacity: 0, y: 20, duration: 0.8 }, "-=0.6")
      .from(".hero-bottom > *", { opacity: 0, y: 20, stagger: 0.1, duration: 0.6 }, "-=0.5")
      .from("#playCard", { opacity: 0, y: 40, scale: 0.9, duration: 0.8 }, "-=0.6");
    gsap.from("#header", { y: -80, opacity: 0, duration: 0.9, delay: 0.7, ease: "power3.out" });
    const st = { trigger: ".hero", start: "top top", end: "bottom top", scrub: true };
    gsap.to("#heroVideo", { yPercent: 12, ease: "none", scrollTrigger: st });
    gsap.to("#heroTitle", { yPercent: -14, ease: "none", scrollTrigger: st });
  }

  function openModal() {
    const m = $("modal"), v = $("modalVideo");
    v.src = "/assets/video/hero.mp4"; m.classList.add("open");
    const p = v.play(); if (p && p.catch) p.catch(() => {});
  }
  function closeModal() {
    const m = $("modal"), v = $("modalVideo");
    if (!m.classList.contains("open")) return;
    m.classList.remove("open"); v.pause(); v.removeAttribute("src"); v.load();
  }
  $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) closeModal(); });

  /* ---------- mission ---------- */
  function initMission() {
    if (!hasGsap) return;
    gsap.from(splitWords($("missionTitle")), { yPercent: 115, duration: 1, stagger: 0.07, ease: "power4.out",
      scrollTrigger: { trigger: "#missionTitle", start: "top 85%" } });
    gsap.from(".mission .tag, .mission .two p, .mission .btn-yellow", { opacity: 0, y: 30, stagger: 0.12, duration: 0.8,
      scrollTrigger: { trigger: ".mission", start: "top 70%" } });
    gsap.to(".bw-track", { xPercent: -50, ease: "none", duration: 28, repeat: -1 });

    const orbs = qsa(".orb");
    gsap.from(orbs, { scale: 0, opacity: 0, duration: 1.1, stagger: 0.12, ease: "back.out(1.6)",
      scrollTrigger: { trigger: "#orbs", start: "top 80%" } });
    orbs.forEach((o, i) => gsap.to(qs(".orb-in", o), {
      y: (i % 2 ? -1 : 1) * (14 + i * 2), x: (i % 3 - 1) * 10,
      duration: 3 + i * 0.4, repeat: -1, yoyo: true, ease: "sine.inOut" }));

    // mouse movement: each circle moves by its own depth
    const movers = orbs.map((o) => ({ d: +o.dataset.depth || 20,
      x: gsap.quickTo(o, "x", { duration: 0.9, ease: "power3" }), y: gsap.quickTo(o, "y", { duration: 0.9, ease: "power3" }) }));
    const sec = qs(".mission");
    sec.addEventListener("mousemove", (e) => {
      const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
      movers.forEach((m) => { m.x(-nx * m.d * 2); m.y(-ny * m.d * 2); });
    });
    sec.addEventListener("mouseleave", () => movers.forEach((m) => { m.x(0); m.y(0); }));
  }

  /* ---------- offers ---------- */
  function initOffers() {
    qsa(".o-card").forEach((c) => tilt(c, 8));
    if (!hasGsap) return;
    gsap.from(splitWords($("offersTitle")), { yPercent: 115, duration: 1, stagger: 0.08, ease: "power4.out",
      scrollTrigger: { trigger: "#offersTitle", start: "top 85%" } });
    gsap.from(".o-card", { opacity: 0, y: 80, duration: 0.9, stagger: 0.15, ease: "power3.out",
      scrollTrigger: { trigger: ".o-grid", start: "top 80%" } });
  }

  /* ---------- about + live numbers ---------- */
  function countUp(el, target) {
    const dec = String(target).includes(".") ? 1 : 0;
    const fmt = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (!hasGsap) { el.textContent = fmt(target); return; }
    const o = { v: 0 };
    gsap.to(o, { v: target, duration: 2, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); } });
  }

  async function initAbout() {
    // big ABOUT letters
    const word = $("aboutWord"), txt = word.textContent.trim();
    word.setAttribute("aria-label", txt);
    word.innerHTML = txt.split("").map((c) => `<span class="c">${esc(c)}</span>`).join("");
    if (hasGsap) {
      gsap.from(qsa(".c", word), { yPercent: 110, duration: 1, stagger: 0.08, ease: "power4.out",
        scrollTrigger: { trigger: word, start: "top 85%" } });
      gsap.to("#aboutBg", { yPercent: 8, ease: "none", scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: true } });
      qsa(".stat").forEach((s, i) => gsap.to(s, { y: -30 - i * 18, ease: "none",
        scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: true } }));
      gsap.from(".about-text > *", { opacity: 0, y: 40, stagger: 0.12, duration: 0.9,
        scrollTrigger: { trigger: ".about-text", start: "top 85%" } });
    }

    // numbers come from the trained models (same file as the Performance page)
    const nums = qsa("[data-i]");
    let values = [null, null, null, null];
    try {
      const r = await fetch("/api/metrics", { credentials: "same-origin" });
      if (r.ok) {
        const m = await r.json(), f = m.crop.final_model;
        values = [f.test_accuracy, f.cv_accuracy_mean, null, m.crop.dataset.crops];
        if (m.soil && m.soil.accuracy != null) values[2] = m.soil.accuracy;
        else { values[2] = m.crop.dataset.rows; $("s3unit").textContent = ""; $("s3label").textContent = "Records used to train the crop model"; }
      }
    } catch (e) { /* leaves dashes */ }
    nums.forEach((el, i) => { el.textContent = values[i] == null ? "—" : "0"; });
    const run = () => nums.forEach((el, i) => { if (values[i] != null) countUp(el, values[i]); });
    if (hasGsap) ScrollTrigger.create({ trigger: "#stats", start: "top 80%", once: true, onEnter: run });
    else run();
  }

  /* ---------- soil & crop rows + moving pills ---------- */
  function initSolutions() {
    if (!hasGsap) return;
    gsap.from(splitWords($("solTitle")), { yPercent: 115, duration: 1, stagger: 0.07, ease: "power4.out",
      scrollTrigger: { trigger: "#solTitle", start: "top 85%" } });
    gsap.from(".row", { opacity: 0, y: 60, stagger: 0.12, duration: 0.8,
      scrollTrigger: { trigger: ".rows", start: "top 80%" } });
    gsap.to(".solutions", { backgroundPosition: "0 0" }); // keeps section ready for CSS changes

    if (!fine) return;
    const follow = $("follow"), rows = qs(".rows"), ring = $("ring");
    gsap.set(follow, { xPercent: -50, yPercent: -50, scale: 0, opacity: 1 });
    const fx = gsap.quickTo(follow, "x", { duration: 0.4, ease: "power3" }), fy = gsap.quickTo(follow, "y", { duration: 0.4, ease: "power3" });
    rows.addEventListener("mousemove", (e) => { fx(e.clientX); fy(e.clientY); });
    rows.addEventListener("mouseenter", () => { ring.classList.add("hide"); gsap.to(follow, { scale: 1, duration: 0.35, ease: "back.out(2)" }); });
    rows.addEventListener("mouseleave", () => { ring.classList.remove("hide"); gsap.to(follow, { scale: 0, duration: 0.25 }); });
  }

  function initPills() {
    const items = [
      { t: "Seed Supply" }, { i: "pill1.jpg" }, { t: "Crop Planning" }, { i: "pill2.jpg" }, { t: "Soil Testing" },
      { i: "pill3.jpg" }, { t: "Farm Machinery" }, { i: "pill4.jpg" }, { t: "Crop Protection" }, {i: "pill5.jpg" },
    ];
    const one = items.map((x) => x.t
      ? `<div class="pill-item t">${esc(x.t)}</div>`
      : `<div class="pill-item i"><img src="/assets/img/${x.i}" alt=""></div>`).join("");
    const track = $("pillTrack");
    track.innerHTML = one + one;                       // two equal halves = seamless loop
    if (!hasGsap) return;
    const tw = gsap.to(track, { xPercent: -50, ease: "none", duration: 36, repeat: -1 });
    track.addEventListener("mouseenter", () => gsap.to(tw, { timeScale: 0.2, duration: 0.4 }));
    track.addEventListener("mouseleave", () => gsap.to(tw, { timeScale: 1, duration: 0.4 }));
  }

  /* ---------- reviews slider + wheat that follows the cursor ---------- */
  const REVIEWS = [
    { q: "I typed in my soil readings and got a clear crop suggestion with the reasons. It saved me a long trip to the advisory office.", n: "Ravi Kumar", r: "Farmer" },
    { q: "The photo upload told me my field is red soil, and the crop list matched what my neighbours grow.", n: "Meena Das", r: "Home gardener" },
    { q: "Great for learning. The performance page explains every metric instead of just showing a number.", n: "Arjun Sen", r: "Agriculture student" },
    { q: "Simple on my phone, and my history is saved, so I can compare one season with the next.", n: "Sana Khan", r: "Small-farm owner" },
  ];

  function initReviews() {
    const list = $("qList"), n = REVIEWS.length;
    const html = (x) => `<div class="q-item"><blockquote>“${esc(x.q)}”</blockquote>
      <div class="who"><span class="av">${esc(x.n[0])}</span><div><b>${esc(x.n)}</b><small>${esc(x.r)}</small></div></div></div>`;
    list.innerHTML = REVIEWS.concat([REVIEWS[0]]).map(html).join("");   // copy of first, so the last one has a "next"
    const items = qsa(".q-item", list);
    let idx = 0, timer;

    function show(i) {
      idx = (i + n) % n;
      items.forEach((el, k) => el.classList.toggle("on", k === idx || (idx === n - 1 && false)));
      const h = items[0].offsetHeight;
      if (hasGsap) gsap.to(list, { y: -idx * h, duration: 0.8, ease: "power3.inOut" });
      else list.style.transform = `translateY(${-idx * h}px)`;
    }
    const auto = () => { clearInterval(timer); timer = setInterval(() => show(idx + 1), 6000); };
    $("qUp").addEventListener("click", () => { show(idx - 1); auto(); });
    $("qDown").addEventListener("click", () => { show(idx + 1); auto(); });
    $("qView").addEventListener("mouseenter", () => clearInterval(timer));
    $("qView").addEventListener("mouseleave", auto);
    window.addEventListener("resize", () => show(idx));
    show(0); auto();

    if (!hasGsap) return;
    gsap.from(".q-wrap, .wheat-box", { opacity: 0, y: 60, stagger: 0.2, duration: 1,
      scrollTrigger: { trigger: ".reviews", start: "top 75%" } });
    // wheat leans toward the mouse
    const sec = qs(".reviews"), wheat = $("wheat");
    gsap.set(wheat, { transformOrigin: "30% 100%" });
    sec.addEventListener("mousemove", (e) => {
      const r = sec.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(wheat, { rotation: nx * 9, x: nx * 40, y: ny * 16, duration: 1.1, ease: "power3.out" });
    });
    sec.addEventListener("mouseleave", () => gsap.to(wheat, { rotation: 0, x: 0, y: 0, duration: 1.4, ease: "elastic.out(1,0.5)" }));
  }

  /* ---------- shop ---------- */
  const PRODUCTS = [
    { id: 1, name: "Hybrid Maize Seeds", cat: "Seeds", price: 420, img: "shop1.jpg", desc: "High-germination seed pack, 1 kg." },
    { id: 2, name: "Paddy Seed Pack", cat: "Seeds", price: 360, img: "shop2.jpg", desc: "Quality rice seed for wet fields, 1 kg." },
    { id: 3, name: "Organic Compost", cat: "Fertilizer", price: 299, img: "shop3.jpg", desc: "Rich farmyard compost, 5 kg bag." },
    { id: 4, name: "NPK 19-19-19", cat: "Fertilizer", price: 540, img: "shop4.jpg", desc: "Balanced water-soluble nutrients, 1 kg." },
    { id: 5, name: "Digital Soil pH Meter", cat: "Tools", price: 1199, img: "shop5.jpg", desc: "Quick pH reading for any bed or field." },
    { id: 6, name: "Neem Bio-Spray", cat: "Protection", price: 380, img: "shop6.jpg", desc: "Plant-based pest control, 500 ml." },
  ];
  const rupee = (n) => "₹" + n.toLocaleString("en-IN");
  let cart = {};
  const cartKey = () => "agri_cart_" + USER;
  const saveCart = () => { try { localStorage.setItem(cartKey(), JSON.stringify(cart)); } catch (e) { /* ignore */ } };

  function openCart() { $("drawer").classList.add("open"); $("scrim").classList.add("open"); }
  function closeCart() { $("drawer").classList.remove("open"); $("scrim").classList.remove("open"); }

  function renderCart() {
    const ids = Object.keys(cart).filter((id) => PRODUCTS.some((p) => p.id == id) && cart[id] > 0);
    let total = 0, count = 0;
    $("cartList").innerHTML = ids.length ? ids.map((id) => {
      const p = PRODUCTS.find((x) => x.id == id), q = cart[id];
      total += p.price * q; count += q;
      return `<div class="c-item"><div><b>${esc(p.name)}</b><br><small>${rupee(p.price)} each</small></div>
        <div class="qty"><button data-act="minus" data-id="${p.id}">−</button><span>${q}</span><button data-act="plus" data-id="${p.id}">+</button></div></div>`;
    }).join("") : `<p style="opacity:.7">Your cart is empty.</p>`;
    $("cartTotal").textContent = rupee(total);
    $("cartCount").textContent = count;
    if (hasGsap) gsap.fromTo($("cartCount"), { scale: 1.5 }, { scale: 1, duration: 0.4, ease: "back.out(3)" });
  }

  function initShop() {
    try { cart = JSON.parse(localStorage.getItem(cartKey()) || "{}") || {}; } catch (e) { cart = {}; }
    const grid = $("pGrid"), cats = ["All"].concat(Array.from(new Set(PRODUCTS.map((p) => p.cat))));
    let current = "All", entered = !hasGsap;
    $("filters").innerHTML = cats.map((c, i) => `<button class="chip-f${i ? "" : " on"}" data-cat="${c}">${c}</button>`).join("");

    function render() {
      const list = PRODUCTS.filter((p) => current === "All" || p.cat === current);
      grid.innerHTML = list.map((p) => `<article class="p-card">
        <div class="p-img"><img src="/assets/img/${p.img}" alt="${esc(p.name)}"></div>
        <div class="p-body"><span class="p-cat">${esc(p.cat)}</span><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>
        <div class="p-foot"><span class="price">${rupee(p.price)}</span><button class="btn-liquid" data-add="${p.id}">Add to cart</button></div></div></article>`).join("");
      const cards = qsa(".p-card", grid);
      cards.forEach((c) => tilt(c, 7));
      if (!hasGsap) return;
      if (entered) gsap.fromTo(cards, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.06 });
      else gsap.set(cards, { opacity: 0, y: 40 });
    }

    $("filters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]"); if (!b) return;
      current = b.dataset.cat;
      qsa(".chip-f").forEach((x) => x.classList.toggle("on", x === b));
      render();
    });
    grid.addEventListener("click", (e) => {
      const b = e.target.closest("[data-add]"); if (!b) return;
      const id = b.dataset.add; cart[id] = (cart[id] || 0) + 1;
      saveCart(); renderCart();
      toast(PRODUCTS.find((p) => p.id == id).name + " added to cart", "success");
    });
    $("cartList").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const id = b.dataset.id; cart[id] = (cart[id] || 0) + (b.dataset.act === "plus" ? 1 : -1);
      if (cart[id] <= 0) delete cart[id];
      saveCart(); renderCart();
    });
    $("cartBtn").addEventListener("click", openCart);
    $("cartClose").addEventListener("click", closeCart);
    $("scrim").addEventListener("click", closeCart);
    $("checkout").addEventListener("click", () => {
      if (!Object.keys(cart).length) { toast("Your cart is empty.", "error"); return; }
      cart = {}; saveCart(); renderCart(); closeCart();
      toast("Demo store: no payment was taken. Thanks for trying it!", "success");
    });

    render(); renderCart();
    if (!hasGsap) return;
    gsap.from(splitWords($("shopTitle")), { yPercent: 115, duration: 1, stagger: 0.07, ease: "power4.out",
      scrollTrigger: { trigger: "#shopTitle", start: "top 85%" } });
    ScrollTrigger.create({ trigger: grid, start: "top 88%", once: true, onEnter: () => {
      entered = true;
      gsap.to(qsa(".p-card", grid), { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: "power3.out" });
    } });
  }

  /* ---------- footer ---------- */
  function initFooter() {
    $("toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    $("subForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("subEmail").value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { toast("Please enter a valid email address.", "error"); return; }
      try {
        const all = JSON.parse(localStorage.getItem("agri_subs") || "[]");
        if (!all.includes(v)) all.push(v);
        localStorage.setItem("agri_subs", JSON.stringify(all));
      } catch (err) { /* ignore */ }
      $("subEmail").value = ""; toast("Subscribed. Thank you!", "success");
    });
    if (!hasGsap) return;
    gsap.from("#fBig", { yPercent: 40, opacity: 0, duration: 1.2, ease: "power4.out", scrollTrigger: { trigger: "#contact", start: "top 70%" } });
    gsap.from(".f-glass > div", { opacity: 0, y: 40, stagger: 0.15, duration: 0.9, scrollTrigger: { trigger: ".f-glass", start: "top 90%" } });
  }

  /* ---------- images that fail to load just disappear (gradient shows) ---------- */
  function hideBrokenImages() {
    const hide = (img) => { img.style.visibility = "hidden"; };
    qsa("img").forEach((img) => { if (img.complete && img.naturalWidth === 0) hide(img); });
    document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") hide(e.target); }, true);
  }

  /* ---------- start ---------- */
  async function boot() {
    try {
      const r = await fetch("/api/me", { credentials: "same-origin" });
      if (!r.ok) { location.replace("/pages/login.html"); return; }
      USER = (await r.json()).username;
    } catch (e) {
      document.body.innerHTML = "<p style='padding:40px;font-family:sans-serif'>Cannot reach the server. Is app.py running?</p>";
      return;
    }
    $("profileBtn").textContent = USER.charAt(0).toUpperCase() + USER.slice(1);
    if (!hasGsap) toast("Animations could not load. Check your internet connection.", "error");

    hideBrokenImages();
    [initCursor, initHeader, initHero, initMission, initOffers, initAbout, initSolutions, initPills, initReviews, initShop, initFooter].forEach(safe);

    if (hasGsap) {
      gsap.fromTo(wipe, { yPercent: 0, autoAlpha: 1 }, { yPercent: -100, duration: 0.9, ease: "power4.inOut",
        onComplete: () => gsap.set(wipe, { autoAlpha: 0 }) });
      window.addEventListener("load", () => ScrollTrigger.refresh());
    }
  }
  boot();
})();