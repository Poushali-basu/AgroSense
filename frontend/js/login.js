/* login.js - log in / create account + the 3D background effects */
(async function () {
  const AFTER_LOGIN = "/pages/landing.html";

  // Already logged in? Skip the form.
  try {
    const res = await fetch("/api/me", { credentials: "same-origin" });
    if (res.ok) { location.href = AFTER_LOGIN; return; }
  } catch (err) { /* server may be off; the form will say so */ }

  /* ---------- log in / create account ---------- */
  let mode = "login";
  const tabs = document.querySelectorAll(".tabs button");
  const text = {
    login: { title: "Welcome back", sub: "Log in to your account to continue.", btn: "Log in" },
    register: { title: "Create your account", sub: "It takes a few seconds and it is free.", btn: "Create account" },
  };

  tabs.forEach((tab) => tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    tabs.forEach((t) => {
      t.classList.toggle("active", t === tab);
      t.setAttribute("aria-selected", String(t === tab));
    });
    $("confirmBox").classList.toggle("hidden", mode === "login");
    $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
    $("title").textContent = text[mode].title;
    $("subtitle").textContent = text[mode].sub;
    $("submitBtn").textContent = text[mode].btn;
    $("msg").textContent = "";
  }));

  $("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const msg = $("msg"), btn = $("submitBtn");
    msg.textContent = "";

    const username = $("username").value.trim();
    const password = $("password").value;
    if (!username || !password) { msg.textContent = "Please enter your username and password."; return; }
    if (mode === "register" && password !== $("confirm").value) {
      msg.textContent = "The two passwords do not match.";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Please wait...";
    try {
      await api(mode === "login" ? "/login" : "/register",
                { method: "POST", body: { username, password } });
      location.href = AFTER_LOGIN;
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
      btn.textContent = text[mode].btn;
    }
  });

  /* ---------- 3D effects ---------- */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // background video: some browsers need a nudge to autoplay
  const video = document.querySelector(".bg-video");
  if (video) { const p = video.play(); if (p && p.catch) p.catch(() => {}); }

  // a missing image/video just disappears, the green gradient stays
  document.addEventListener("error", (e) => {
    if (e.target.tagName === "IMG" || e.target.tagName === "SOURCE") {
      const el = e.target.tagName === "SOURCE" ? e.target.parentElement : e.target;
      el.style.display = "none";
    }
  }, true);

  // floating leaves at different depths
  const leafBox = $("leaves"), leaves = [];
  for (let i = 0; i < 14; i++) {
    const wrap = document.createElement("div");
    const leaf = document.createElement("div");
    const size = 14 + Math.random() * 40;
    wrap.className = "lw";
    wrap.style.left = Math.random() * 96 + "%";
    wrap.style.top = Math.random() * 92 + "%";
    leaf.className = "leaf";
    leaf.style.setProperty("--s", size + "px");
    leaf.style.setProperty("--b", (size > 36 ? 3 : 0) + "px");   // big ones are blurred = look closer
    leaf.style.setProperty("--r", Math.random() * 90 + "deg");
    leaf.style.setProperty("--t", 5 + Math.random() * 7 + "s");
    leaf.style.animationDelay = -Math.random() * 8 + "s";
    wrap.appendChild(leaf);
    leafBox.appendChild(wrap);
    leaves.push({ el: wrap, depth: size * 2.2 });
  }

  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (reduce || !fine) return;                                   // phones and reduced motion: calm version

  const layers = Array.from(document.querySelectorAll(".layer")).map((el) => ({ el, depth: +el.dataset.depth }));
  const card = $("card");
  let tx = 0, ty = 0, cx = 0, cy = 0;                            // target and current mouse position (-0.5 to 0.5)

  window.addEventListener("mousemove", (e) => {
    tx = e.clientX / innerWidth - 0.5;
    ty = e.clientY / innerHeight - 0.5;
  });
  document.addEventListener("mouseleave", () => { tx = 0; ty = 0; });

  (function frame() {
    cx += (tx - cx) * 0.07;                                      // smooth follow
    cy += (ty - cy) * 0.07;

    layers.forEach((l) => { l.el.style.transform = `translate3d(${-cx * l.depth}px,${-cy * l.depth}px,0)`; });
    leaves.forEach((l) => { l.el.style.transform = `translate3d(${-cx * l.depth}px,${-cy * l.depth}px,0)`; });

    card.style.setProperty("--ry", cx * 14 + "deg");            // 3D tilt
    card.style.setProperty("--rx", -cy * 14 + "deg");
    card.style.setProperty("--gx", (cx + 0.5) * 100 + "%");      // glare position
    card.style.setProperty("--gy", (cy + 0.5) * 100 + "%");
    requestAnimationFrame(frame);
  })();
})();