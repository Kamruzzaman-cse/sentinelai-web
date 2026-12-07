/* SentinelAI web interface — app (no build step, no framework).
   Alert rule = scripts/demo_video.py of the SentinelAI repository:
     fused = max(violence p, weapon w)
     RED    if fused >= RED threshold, or fire alarm
     YELLOW if YELLOW <= fused < RED, or smoke-only alarm, or zone alarm, or people >= crowd limit
     GREEN  otherwise                                                                        */
(function () {
  "use strict";
  const S = window.SENTINEL;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f3 = (v) => (+v).toFixed(3);
  const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  const ppl = (v) => (v == null ? "n/a" : v);
  const mmss = (t) => { t = Math.max(0, Math.round(+t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

  const LV = {
    GREEN: { icon: "✔", word: "Normal", todo: "No action needed.", bar: "#43A047", bg: "var(--g-bg)", fg: "var(--g-fg)" },
    YELLOW: { icon: "▲", word: "Check", todo: "Review this clip when possible.", bar: "#F9A825", bg: "var(--y-bg)", fg: "var(--y-fg)" },
    RED: { icon: "■", word: "Act now", todo: "Look at the camera now and inform security.", bar: "#E53935", bg: "var(--r-bg)", fg: "var(--r-fg)" }
  };
  const ORDER = { GREEN: 0, YELLOW: 1, RED: 2 };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("sentinel." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("sentinel." + k, JSON.stringify(v)); } catch (e) { /* storage blocked: keep in memory */ } }
  };
  const PRESETS = [
    { id: "few", name: "Fewer alarms", sub: "0.70 / 0.95", yellow: 0.70, red: 0.95 },
    { id: "bal", name: "Balanced", sub: "0.50 / 0.90", yellow: 0.50, red: 0.90 },
    { id: "more", name: "Catch more", sub: "0.30 / 0.80", yellow: 0.30, red: 0.80 }
  ];
  const REVIEW = { confirmed: "Real incident", false: "False alarm", unsure: "Not sure" };
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    const b = document.getElementById("themeBtn");
    if (b) { b.innerHTML = t === "dark" ? "☀" : "☾"; b.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode"); b.title = b.getAttribute("aria-label"); }
  }
  applyTheme(store.get("theme", null) || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  document.getElementById("themeBtn").addEventListener("click", () => {
    const t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(t); store.set("theme", t); toast(t === "dark" ? "Dark mode on" : "Light mode on");
  });
  const badge = (lv) => `<span class="badge lv-${lv}"><span aria-hidden="true">${LV[lv].icon}</span> ${lv}</span>`;

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ------------------------------------------------------------------ alert rule
  function classify(w, th) {
    const fused = Math.max(w.p, w.w);
    const red = [], yellow = [];
    if (fused >= th.red) red.push(w.p >= w.w ? "violence ≥ RED" : "weapon ≥ RED");
    if (w.fire) red.push("fire");
    if (fused >= th.yellow && fused < th.red) yellow.push(w.p >= w.w ? "violence ≥ YELLOW" : "weapon ≥ YELLOW");
    if (w.smoke && !w.fire) yellow.push("smoke");
    if (w.zone) yellow.push("restricted zone");
    if (w.people != null && w.people >= th.crowd) yellow.push("crowd");
    const level = red.length ? "RED" : yellow.length ? "YELLOW" : "GREEN";
    return { ...w, fused, level, reasons: red.concat(yellow) };
  }

  // ------------------------------------------------------------------ state (dashboard)
  const state = {
    run: null, th: null, sel: null, tab: "scores", filter: { RED: true, YELLOW: true, GREEN: true }, play: null, review: {}, played: false, guideOff: store.get("guideOff", false)
  };
  function loadDemo() {
    const d = S.demo;
    state.run = {
      name: d.id + ".mp4", title: d.title, camera: d.camera, source: d.source, isDemo: true,
      windows: d.windows.map((w, i) => ({ i, t0: w.t, t1: w.t + d.windowSeconds, p: w.p, w: w.w, people: w.people ?? null,
        fire: false, smoke: false, zone: false, note: w.note || "" }))
    };
    state.th = { yellow: d.thresholds.yellow, red: d.thresholds.red, crowd: d.crowdLimit };
    state.sel = null; stopPlay(); state.played = false;
    state.review = store.get("review." + state.run.name, {});
  }
  function stopPlay() { if (state.play) { clearInterval(state.play.timer); state.play = null; } }
  loadDemo();

  // ------------------------------------------------------------------ router
  const routes = () => ({ "": home, "dashboard": dashboard, "how": how, "privacy": privacy, "results": results, "about": about });
  function route() {
    const key = (location.hash.replace(/^#\/?/, "").split("?")[0]) || "";
    const page = routes()[key] || home;
    stopPlay(); endTour();
    const main = $("#main");
    main.innerHTML = `<div class="fade-in">${page.render()}</div>`;
    page.mount && page.mount();
    $$(".links a[data-route]").forEach((a) => a.removeAttribute("aria-current"));
    $$(".links a[data-route]").forEach((a) => { if (a.dataset.route === (key || "home")) a.setAttribute("aria-current", "page"); });
    $("#navLinks").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false");
    document.title = (page.title ? page.title + " · " : "") + "SentinelAI";
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", route);
  $("#menuBtn").addEventListener("click", () => {
    const open = $("#navLinks").classList.toggle("open");
    $("#menuBtn").setAttribute("aria-expanded", String(open));
  });

  const ICON = {
    cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h11a2 2 0 0 1 2 2v1l5-3v10l-5-3v1a2 2 0 0 1-2 2H3z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 22 12a17 17 0 0 1-3 3.6M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
    scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/></svg>',
    server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>',
    fire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z"/></svg>',
    people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14a5 5 0 0 1 5 5"/></svg>',
    zone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18v18H3z" stroke-dasharray="3 3"/><path d="M12 8v5M12 16h.01"/></svg>',
    knife: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l7-7M14 4l6 6-8 8-6-6z"/></svg>'
  };

  // ------------------------------------------------------------------ shared pieces
  function miniTimeline(ws) {
    return `<div class="strip" aria-hidden="true">${ws.map((w) => `<div class="cell" style="background:${LV[w.level].bar};height:30px;cursor:default">${w.level !== "GREEN" ? LV[w.level].icon : ""}</div>`).join("")}</div>`;
  }
  function pageHead(eyebrow, title, text) {
    return `<section class="page-head"><div class="wrap"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${text}</p></div></section>`;
  }

  // ================================================================== HOME
  const home = {
    title: "",
    render() {
      const ws = state.run.windows.map((w) => classify(w, { yellow: .5, red: .9, crowd: 10 }));
      const nY = ws.filter((w) => w.level === "YELLOW").length;
      return `
<section class="hero"><div class="wrap hero-grid">
  <div>
    <h1>See trouble sooner.<br>Show no faces.</h1>
    <p class="lead">SentinelAI watches CCTV for violence, weapons, fire and crowds. It hides people's faces, explains why it raised an alert, and tells the operator what to do with three clear levels. A person always makes the final call.</p>
    <div class="hero-ctas">
      <a class="btn btn-primary" href="#/dashboard">Try the live demo →</a>
      <a class="btn btn-light" href="#/how">How it works</a>
    </div>
    <div class="hero-note"><span>Runs offline on site</span><span>Faces hidden</span><span>Decision support only</span></div>
  </div>
  <div class="mock" aria-label="Preview of the dashboard">
    <div class="mock-bar"><i></i><i></i><i></i></div>
    <div class="verdict" style="margin:0 0 12px;background:${LV.YELLOW.bg};border-color:${LV.YELLOW.bar};color:${LV.YELLOW.fg};padding:14px 16px">
      <div class="vi" style="background:${LV.YELLOW.bar};width:46px;height:46px;flex-basis:46px;font-size:22px" aria-hidden="true">▲</div>
      <div><div class="vt" style="font-size:1.1rem">YELLOW · Check</div><div class="small">${nY} windows need a look · strongest at 0:50–0:55</div></div>
    </div>
    <div class="small muted" style="font-weight:600">Alert timeline · 60 s of CCTV, one block per 5 s</div>
    ${miniTimeline(ws)}
    <div class="axis"><span>0:00</span><span>0:30</span><span>1:00</span></div>
  </div>
</div></section>

<div class="wrap"><div class="stats">
  <div class="card stat"><div class="v">0.935</div><div class="l">AUC on UBI-Fights</div><div class="s">9,078 test windows of real CCTV</div></div>
  <div class="card stat"><div class="v">0.903</div><div class="l">AUC on unseen cameras</div><div class="s">mean over 5 test sets never used in training</div></div>
  <div class="card stat"><div class="v">0.3 s</div><div class="l">to an alert</div><div class="s">after each 5-second window, one camera</div></div>
  <div class="card stat"><div class="v">−0.001</div><div class="l">AUC cost of hiding faces</div><div class="s">blurring faces barely changes accuracy</div></div>
</div></div>

<section class="section"><div class="wrap">
  <div class="grid g2" style="align-items:center;gap:40px">
    <div>
      <span class="eyebrow">The problem</span>
      <h2>One operator, many screens</h2>
      <p class="muted">In a control room, a few people watch dozens of cameras. Studies of CCTV operators show that attention drops and incidents are missed when there are too many screens. An AI that flags the few seconds that matter can help, but only if people can trust it, and only if it respects the privacy of everyone it films.</p>
      <p class="muted">Most violence detectors are trained and tested on short clips from films and sports. On real CCTV, from cameras they have never seen, they often fail. SentinelAI was built and tested for that harder case.</p>
    </div>
    <div class="grid" style="gap:12px">
      <div class="card" style="display:flex;gap:14px"><div class="icon-chip" style="margin:0;flex:0 0 44px">${ICON.user}</div><div><h3 style="margin-bottom:4px">For the operator</h3><p class="muted small" style="margin:0">A clear verdict, the time, the reason and the next step. No raw numbers needed.</p></div></div>
      <div class="card" style="display:flex;gap:14px"><div class="icon-chip" style="margin:0;flex:0 0 44px">${ICON.shield}</div><div><h3 style="margin-bottom:4px">For the public</h3><p class="muted small" style="margin:0">Faces hidden in everything a person sees or saves. No face recognition, no cloud.</p></div></div>
      <div class="card" style="display:flex;gap:14px"><div class="icon-chip" style="margin:0;flex:0 0 44px">${ICON.scale}</div><div><h3 style="margin-bottom:4px">For the site manager</h3><p class="muted small" style="margin:0">Alert thresholds set from each camera's own footage, to a false-alarm budget.</p></div></div>
    </div>
  </div>
</div></section>

<section class="section" style="background:var(--band);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><div class="wrap">
  <span class="eyebrow">How it works</span>
  <h2>Four steps, every five seconds</h2>
  <p class="lead" style="margin-bottom:26px">The video is cut into 5-second windows. Each window goes through the same four steps.</p>
  <div class="flow">
    <div class="card"><span class="num">1</span><div class="icon-chip">${ICON.cam}</div><h3>Input</h3><p class="muted small">CCTV video, cut into 5-second windows of 16 frames.</p></div>
    <div class="card"><span class="num">2</span><div class="icon-chip">${ICON.eye}</div><h3>Privacy filter</h3><p class="muted small">Faces are hidden in the copy a person sees. The AI reads the original on the site's own computer.</p></div>
    <div class="card"><span class="num">3</span><div class="icon-chip">${ICON.brain}</div><h3>AI analysis</h3><p class="muted small">A video transformer scores violence; detectors look for weapons, fire and smoke, and count people.</p></div>
    <div class="card"><span class="num">4</span><div class="icon-chip">${ICON.bell}</div><h3>Alert</h3><p class="muted small">Each window gets GREEN, YELLOW or RED, with the reason and what to do.</p></div>
  </div>
</div></section>

<section class="section"><div class="wrap grid g2" style="gap:40px;align-items:start">
  <div>
    <span class="eyebrow">Three alert levels</span>
    <h2>Colour, icon and word</h2>
    <p class="muted">Every level is shown three ways, so it can be read by people with colour-blindness, on a dim screen, or in a printed report.</p>
    <div class="levels-list card">
      ${["GREEN", "YELLOW", "RED"].map((k) => `<div>${badge(k)}<span>${LV[k].todo}</span></div>`).join("")}
    </div>
  </div>
  <div>
    <span class="eyebrow">Design principles</span>
    <h2>Built to be trusted</h2>
    <ul class="list-check">
      <li><b>A person decides.</b> SentinelAI suggests; the operator confirms.</li>
      <li><b>Privacy by default.</b> Faces hidden; nothing leaves the site.</li>
      <li><b>Every alert has a reason.</b> Violence, weapon, fire, smoke, crowd or zone.</li>
      <li><b>Honest about limits.</b> Weak spots are measured and shown, not hidden.</li>
    </ul>
  </div>
</div></section>

<section class="section-tight"><div class="wrap"><div class="cta-band">
  <div><h2 style="margin-bottom:6px">See it on real CCTV results</h2><p>Explore a 60-second test video scored by SentinelAI, and change the alert thresholds yourself.</p></div>
  <a class="btn btn-ghost" href="#/dashboard">Open the dashboard →</a>
</div></div></section>`;
    }
  };

  // ================================================================== DASHBOARD
  const dashboard = {
    title: "Live demo",
    render() {
      return `
<div class="wrap"><div class="dash">
  <aside class="panel card" aria-label="Settings">
    <div class="step"><span class="n">1</span><span class="t">Video</span></div>
    <p class="hint">A CCTV run scored by SentinelAI.</p>
    <div id="runInfo"></div>
    <label class="filebox" id="dropZone" tabindex="0">
      <input type="file" id="csvInput" accept=".csv,text/csv">
      <b style="color:var(--accent)">Load your own events CSV</b><br>from the local app (data\\demo\\*_events.csv)
    </label>
    <button class="btn btn-sm btn-ghost" id="resetDemo" style="margin-top:10px;width:100%;justify-content:center" hidden>↺ Back to the demo video</button>

    <hr class="divider">
    <div class="step"><span class="n">2</span><span class="t">Alert sensitivity</span></div>
    <p class="hint">When a 5-second window becomes YELLOW or RED.</p>
    <div class="presets" role="group" aria-label="Sensitivity presets" id="presets">
      ${PRESETS.map((p) => `<button data-p="${p.id}"><b>${p.name}</b>${p.sub}</button>`).join("")}
    </div>
    <details><summary class="small" style="cursor:pointer;font-weight:600;margin-bottom:6px">Fine-tune with sliders</summary>
    <div class="field">
      <label for="thY"><span>▲ YELLOW from score</span><output id="thYo"></output></label>
      <input type="range" id="thY" min="0.05" max="0.95" step="0.05" aria-describedby="thYh">
      <div id="thYh" class="small muted">Lower = fewer misses, more false alarms.</div>
    </div>
    <div class="field">
      <label for="thR"><span>■ RED from score</span><output id="thRo"></output></label>
      <input type="range" id="thR" min="0.10" max="0.99" step="0.01">
    </div>
    <div class="field">
      <label for="crowd"><span>Crowd limit (people in view)</span><output id="crowdo"></output></label>
      <input type="range" id="crowd" min="1" max="20" step="1">
    </div></details>
    <div id="thErr" class="err" role="alert" hidden>RED must be higher than YELLOW.</div>
    <button class="btn btn-sm btn-ghost" id="resetTh" style="width:100%;justify-content:center;margin-top:4px">Reset to demo values (0.50 / 0.90 / 10)</button>
    <hr class="divider">
    <p class="small muted" style="margin:0">These thresholds are placeholders. A real site sets its own from its cameras' footage: at most <b>10 YELLOW</b> and <b>1 RED</b> false alarm per hour.</p>
  </aside>

  <section aria-label="Results">
    <div class="topbar">
      <div><div class="t">Results · <span id="runName"></span></div><div class="s" id="runSub"></div></div>
      <div class="pills"><button class="pill" id="guideBtn" style="cursor:pointer;color:#fff;font:inherit;font-size:.8rem">🧭 Step-by-step guide</button><button class="pill" id="tourBtn" style="cursor:pointer;color:#fff;font:inherit;font-size:.8rem">? Quick tour</button><span class="pill">● Scored offline</span><span class="pill">Privacy: whole frame pixelated</span><span class="pill">MViT-v2-S × 3</span></div>
    </div>
    <div id="guide" aria-live="polite"></div>
    <div id="verdict" aria-live="polite"></div>
    <div id="kpis" class="kpis"></div>
    <div id="diff"></div>
    <div class="card">
      <div class="tl-head"><div><h3 style="margin-bottom:2px">Alert timeline</h3>
      <div class="small muted">One block per 5-second window. Select a block for details; use ← → to move.</div></div>
      <button class="btn btn-sm btn-primary" id="playBtn">▶ Play as live</button></div>
      <div class="strip" id="strip" role="group" aria-label="Alert timeline"></div>
      <div class="axis" id="axis"></div>
      <div class="legend"><span><b style="background:${LV.GREEN.bar}"></b>✔ GREEN normal</span><span><b style="background:${LV.YELLOW.bar}"></b>▲ YELLOW check</span><span><b style="background:${LV.RED.bar}"></b>■ RED act now</span></div>
    </div>
    <div class="tabs" role="tablist" aria-label="Result views">
      <button role="tab" id="tab-scores" aria-controls="pane" data-tab="scores">📈 Scores</button>
      <button role="tab" id="tab-moment" aria-controls="pane" data-tab="moment">🔎 Window details</button>
      <button role="tab" id="tab-log" aria-controls="pane" data-tab="log">📋 Event log</button>
    </div>
    <div id="pane" role="tabpanel"></div>
  </section>
</div></div>`;
    },
    mount() {
      const th = state.th;
      const y = $("#thY"), r = $("#thR"), c = $("#crowd");
      y.value = th.yellow; r.value = th.red; c.value = th.crowd;
      const sync = () => {
        th.yellow = +y.value; th.red = +r.value; th.crowd = +c.value;
        $("#thYo").textContent = f2(th.yellow); $("#thRo").textContent = f2(th.red); $("#crowdo").textContent = th.crowd;
        $("#thErr").hidden = th.red > th.yellow;
        dashUpdate();
      };
      [y, r, c].forEach((el) => el.addEventListener("input", sync));
      $$("#presets button").forEach((b) => b.addEventListener("click", () => {
        const p = PRESETS.find((q) => q.id === b.dataset.p); y.value = p.yellow; r.value = p.red; sync(); toast(`Preset: ${p.name}`);
      }));
      $("#playBtn").addEventListener("click", togglePlay);
      $("#tourBtn").addEventListener("click", () => startTour(0));
      $("#guideBtn").addEventListener("click", () => { state.guideOff = false; store.set("guideOff", false); dashUpdate(); $("#guide").scrollIntoView({ block: "center", behavior: "smooth" }); });
      if (!store.get("toured", false)) setTimeout(() => { if ($("#verdict") && !$("#tourOffer")) offerTour(); }, 500);
      $("#resetTh").addEventListener("click", () => { y.value = .5; r.value = .9; c.value = 10; sync(); toast("Thresholds reset to the demo values"); });
      $$(".tabs button").forEach((b) => b.addEventListener("click", () => { state.tab = b.dataset.tab; dashUpdate(); }));
      $(".tabs").addEventListener("keydown", (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        const tabs = $$(".tabs button"); let i = tabs.findIndex((b) => b.dataset.tab === state.tab);
        i = (i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length; state.tab = tabs[i].dataset.tab; dashUpdate(); tabs[i].focus();
      });
      const inp = $("#csvInput"), dz = $("#dropZone");
      inp.addEventListener("change", () => inp.files[0] && readCsv(inp.files[0]));
      dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
      ["dragover", "dragenter"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
      ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("drag")));
      dz.addEventListener("drop", (e) => { e.preventDefault(); e.dataTransfer.files[0] && readCsv(e.dataTransfer.files[0]); });
      $("#resetDemo").addEventListener("click", () => { loadDemo(); route(); toast("Demo video loaded"); });
      sync();
    }
  };

  function scored() { return state.run.windows.map((w) => classify(w, state.th)); }

  function dashUpdate() {
    const run = state.run, all = scored(), th = state.th;
    const k = state.play ? state.play.k : all.length;
    const ws = all.slice(0, k), n = ws.length, N = all.length;
    const cnt = { GREEN: 0, YELLOW: 0, RED: 0 }; ws.forEach((w) => cnt[w.level]++);
    const worst = ws.reduce((a, w) => (ORDER[w.level] > ORDER[a] ? w.level : a), "GREEN");
    const peak = ws.filter((w) => w.level === worst).sort((a, b) => b.fused - a.fused)[0];
    const L = LV[worst];
    const dur = N ? all[N - 1].t1 : 0;
    $$("#presets button").forEach((b) => { const p = PRESETS.find((q) => q.id === b.dataset.p); b.setAttribute("aria-pressed", String(Math.abs(p.yellow - th.yellow) < 1e-9 && Math.abs(p.red - th.red) < 1e-9)); });
    const pb = $("#playBtn"); if (pb) pb.innerHTML = state.play ? "■ Stop" : "▶ Play as live";

    $("#runName").textContent = run.name;
    $("#runSub").textContent = `${run.title} · ${N} windows · ${mmss(dur)} analysed`;
    $("#runInfo").innerHTML = `<table class="kv small"><tr><td class="muted">File</td><td>${esc(run.name)}</td></tr>
      <tr><td class="muted">Analysed</td><td>${mmss(dur)} → ${N} windows</td></tr>
      ${run.camera ? `<tr><td class="muted">Camera</td><td>${esc(run.camera)}</td></tr>` : ""}
      ${run.isDemo ? `<tr><td class="muted">Computed</td><td>${S.demo.computeSeconds} s for 60 s of video</td></tr>` : ""}</table>
      <p class="small muted" style="margin:10px 0">${esc(run.source || "")}</p>`;
    $("#resetDemo").hidden = run.isDemo;

    const alerts = all.filter((w) => w.level !== "GREEN"), done = alerts.filter((w) => state.review[w.i]).length;
    const prog = alerts.length ? `<div class="small" style="margin-top:6px">Operator review: <b>${done} of ${alerts.length}</b> alerts checked${done < alerts.length ? " · open a YELLOW or RED window to review it" : " ✔"}</div>` : "";
    let text;
    if (state.play) {
      text = n ? `<span class="live-dot" aria-hidden="true"></span>Playing as live (5× speed) · now at ${mmss(ws[n - 1].t1)} of ${mmss(dur)}.` : "Starting…";
    } else if (worst !== "GREEN") {
      text = `Strongest alert at <b>${mmss(peak.t0)}–${mmss(peak.t1)}</b> · ${peak.p >= peak.w ? "violence" : "weapon"} score ${f2(peak.fused)}. Reason: ${esc(peak.reasons.join(" + "))}.`;
    } else text = "No window crossed the YELLOW threshold.";
    $("#verdict").innerHTML = `<div class="verdict" style="background:${L.bg};border-color:${L.bar};color:${L.fg}">
      <div class="vi" style="background:${L.bar}" aria-hidden="true">${L.icon}</div>
      <div><div class="vt">${worst} · ${L.word}</div><div>${text}</div><div class="vtodo">What to do: ${L.todo}</div>${state.play ? "" : prog}</div></div>`;

    const pct = (k) => `${Math.round((100 * cnt[k]) / Math.max(n, 1))}% of windows`;
    const base = all.map((w) => classify(w, { yellow: S.demo.thresholds.yellow, red: S.demo.thresholds.red, crowd: S.demo.crowdLimit }));
    const bc = { GREEN: 0, YELLOW: 0, RED: 0 }; base.forEach((w) => bc[w.level]++);
    const changed = !state.play && (bc.YELLOW !== cnt.YELLOW || bc.RED !== cnt.RED || th.yellow !== S.demo.thresholds.yellow || th.red !== S.demo.thresholds.red || th.crowd !== S.demo.crowdLimit);
    $("#diff").innerHTML = changed ? `<div class="diff" role="status">Compared with the default settings (0.50 / 0.90 / 10): <b>YELLOW ${bc.YELLOW} → ${cnt.YELLOW}</b>, <b>RED ${bc.RED} → ${cnt.RED}</b>. ${cnt.YELLOW + cnt.RED > bc.YELLOW + bc.RED ? "More alerts: fewer misses, but more for the operator to check." : cnt.YELLOW + cnt.RED < bc.YELLOW + bc.RED ? "Fewer alerts: less work, but a real incident may be missed." : "Same number of alerts."}</div>` : "";
    $("#kpis").innerHTML = `
      <div class="kpi"><div class="l">Windows analysed</div><div class="v">${n}${state.play ? `<span class="small muted"> / ${N}</span>` : ""}</div><div class="s">${mmss(dur)} of video</div></div>
      <div class="kpi" style="border-left:5px solid ${LV.GREEN.bar}"><div class="l">✔ GREEN · normal</div><div class="v">${cnt.GREEN}</div><div class="s">${pct("GREEN")}</div></div>
      <div class="kpi" style="border-left:5px solid ${LV.YELLOW.bar}"><div class="l">▲ YELLOW · check</div><div class="v">${cnt.YELLOW}</div><div class="s">${pct("YELLOW")}</div></div>
      <div class="kpi" style="border-left:5px solid ${LV.RED.bar}"><div class="l">■ RED · act now</div><div class="v">${cnt.RED}</div><div class="s">${pct("RED")}</div></div>`;

    $("#strip").innerHTML = all.map((w) => w.i >= n ? `<button class="cell pending" disabled aria-label="${mmss(w.t0)} not analysed yet"></button>` : `<button class="cell${state.play && w.i === n - 1 ? " now" : ""}" style="background:${LV[w.level].bar}" data-i="${w.i}"
        aria-pressed="${state.sel === w.i}" aria-label="${mmss(w.t0)} to ${mmss(w.t1)}, ${w.level}, violence ${f2(w.p)}, weapon ${f2(w.w)}"
        title="${mmss(w.t0)}–${mmss(w.t1)} · ${w.level} · violence ${f3(w.p)} · weapon ${f3(w.w)}">${w.level !== "GREEN" ? LV[w.level].icon : ""}</button>`).join("");
    $$("#strip .cell:not(.pending)").forEach((b) => {
      b.addEventListener("click", () => selectWin(+b.dataset.i));
      b.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault(); const j = Math.min(n - 1, Math.max(0, +b.dataset.i + (e.key === "ArrowRight" ? 1 : -1)));
          selectWin(j); $(`#strip .cell[data-i="${j}"]`).focus();
        }
      });
    });
    $("#axis").innerHTML = `<span>0:00</span><span>${mmss(dur / 2)}</span><span>${mmss(dur)}</span>`;

    $$(".tabs button").forEach((b) => { const on = b.dataset.tab === state.tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
    const pane = $("#pane");
    pane.setAttribute("aria-labelledby", "tab-" + state.tab);
    if (state.tab === "scores") { pane.innerHTML = chartHtml(ws, th, N); mountChart(ws); }
    else if (state.tab === "moment") pane.innerHTML = detailHtml(ws, peak);
    else { pane.innerHTML = logHtml(ws); mountLog(ws); }
    renderGuide(all);
  }

  function togglePlay() {
    if (state.play) { stopPlay(); state.played = true; dashUpdate(); toast("Playback stopped"); return; }
    state.sel = null; state.tab = "scores";
    state.play = { k: 0, timer: null };
    const tick = () => {
      if (!state.play) return;
      state.play.k++;
      const all = scored(), w = all[state.play.k - 1];
      dashUpdate();
      if (w && ORDER[w.level] > 0) {
        toast(`${LV[w.level].icon} ${w.level} at ${mmss(w.t0)}–${mmss(w.t1)}: ${w.reasons.join(" + ")}`);
        const v = $("#verdict .verdict"); v && v.classList.add("flash");
      }
      if (state.play.k >= all.length) { stopPlay(); state.played = true; setTimeout(() => { if ($("#strip")) { dashUpdate(); toast("Playback finished"); } }, 900); }
    };
    state.play.timer = setInterval(tick, 1000); tick();
  }
  function setReview(i, v) {
    if (state.review[i] === v) delete state.review[i]; else state.review[i] = v;
    store.set("review." + state.run.name, state.review); dashUpdate();
    toast(state.review[i] ? `Saved: ${REVIEW[v]}` : "Review cleared");
  }
  const TOUR = [
    { sel: "#verdict", t: "The verdict", d: "The most important answer first: the highest alert level, when it happened, why, and what to do." },
    { sel: "#strip", t: "The timeline", d: "One block per 5 seconds of video. Colour, icon and word show the level. Select a block to see its details." },
    { sel: "#presets", t: "Alert sensitivity", d: "Pick how sensitive the alerts are. Each site chooses its own setting from its own cameras' footage." },
    { sel: "#playBtn", t: "Play as live", d: "Watch the alerts appear window by window, the way an operator would see them on a live camera." },
    { sel: ".tabs", t: "Details and review", d: "See the scores, check each alert, mark it as a real incident or a false alarm, and download the event log." }
  ];
  let tourI = -1;
  function offerTour() {
    const box = document.createElement("div");
    box.className = "card tour-offer fade-in"; box.id = "tourOffer";
    box.innerHTML = `<div><b>New here?</b> <span class="muted">Take a 30-second tour of the dashboard.</span></div><div style="display:flex;gap:8px"><button class="btn btn-sm btn-ghost" id="tourNo">No thanks</button><button class="btn btn-sm btn-primary" id="tourYes">Start tour</button></div>`;
    $("#verdict").before(box);
    $("#tourYes").onclick = () => { box.remove(); startTour(0); };
    $("#tourNo").onclick = () => { box.remove(); store.set("toured", true); };
  }
  function startTour(i) {
    endTour(); const off = $("#tourOffer"); off && off.remove();
    if (i >= TOUR.length) { store.set("toured", true); toast("Tour finished. Press “? Quick tour” to see it again."); return; }
    const st = TOUR[i], el = $(st.sel); if (!el) return; tourI = i;
    el.classList.add("tour-focus"); el.scrollIntoView({ block: "center" });
    const pop = document.createElement("div"); pop.className = "tour-pop"; pop.id = "tourPop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", st.t);
    pop.innerHTML = `<div class="tp-step">Step ${i + 1} of ${TOUR.length}</div><h4>${st.t}</h4><p>${st.d}</p><div class="tp-btns"><button class="btn btn-sm btn-ghost" id="tpSkip">Skip tour</button><button class="btn btn-sm btn-primary" id="tpNext">${i === TOUR.length - 1 ? "Finish" : "Next →"}</button></div>`;
    document.body.appendChild(pop);
    const place = () => { if (!pop.isConnected) return; const r = el.getBoundingClientRect(); pop.style.top = (r.bottom + window.scrollY + 12) + "px"; pop.style.left = Math.min(Math.max(16, r.left + window.scrollX), window.innerWidth - pop.offsetWidth - 16) + "px"; };
    place(); setTimeout(place, 300);
    $("#tpNext").onclick = () => startTour(i + 1); $("#tpSkip").onclick = () => { endTour(); store.set("toured", true); };
    $("#tpNext").focus({ preventScroll: true });
  }
  function endTour() { $$(".tour-focus").forEach((e) => e.classList.remove("tour-focus")); const p = document.getElementById("tourPop"); p && p.remove(); tourI = -1; }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && tourI >= 0) { endTour(); store.set("toured", true); } });


  // ---- step-by-step guide: tells a first-time user which button to press next
  function renderGuide(all) {
    const box = $("#guide"); if (!box) return;
    $$(".guide-pulse").forEach((e) => e.classList.remove("guide-pulse"));
    if (state.guideOff) { box.innerHTML = ""; return; }
    const alerts = all.filter((w) => w.level !== "GREEN");
    const todo = alerts.filter((w) => !state.review[w.i]);
    const selW = state.sel != null ? all[state.sel] : null;
    let step, text, btn = "", act = null, target = null;
    if (state.play) {
      step = 1; text = "Watching the video as if it were live. A message pops up when an alert appears. Wait until it finishes, or press <b>■ Stop</b>.";
      target = "#playBtn";
    } else if (!state.played && !Object.keys(state.review).length) {
      step = 1; text = "Start here: press <b>▶ Play as live</b> to watch the alerts arrive one by one, like a live camera.";
      btn = "▶ Play now"; act = () => togglePlay(); target = "#playBtn";
    } else if (!alerts.length) {
      step = 4; text = "No alerts in this video, so there is nothing to check. Every window is GREEN.";
    } else if (selW && selW.level !== "GREEN" && !state.review[selW.i]) {
      step = 3; text = `You are looking at the alert at <b>${mmss(selW.t0)}–${mmss(selW.t1)}</b>. Read <b>Why</b> it was flagged, then decide: <b>Real incident</b>, <b>False alarm</b> or <b>Not sure</b>.`;
      btn = "Show the decision buttons"; act = () => { const r = $(".review"); r && r.scrollIntoView({ block: "center", behavior: "smooth" }); }; target = ".review";
    } else if (todo.length) {
      const nx = todo[0], done = alerts.length - todo.length;
      step = 2; text = done ? `Saved. <b>${done} of ${alerts.length}</b> alerts checked. Now open the next alert at <b>${mmss(nx.t0)}–${mmss(nx.t1)}</b>.`
        : `<b>${alerts.length} alert${alerts.length > 1 ? "s" : ""}</b> need a look. Click the first ${LV[nx.level].icon} ${nx.level} block on the timeline (${mmss(nx.t0)}–${mmss(nx.t1)}).`;
      btn = done ? "Next alert →" : "Open the first alert →";
      act = () => { selectWin(nx.i); const pn = $("#pane"); pn && pn.scrollIntoView({ block: "start", behavior: "smooth" }); };
      target = `#strip .cell[data-i="${nx.i}"]`;
    } else if (state.tab !== "log") {
      step = 4; text = `All <b>${alerts.length}</b> alerts are checked. Last step: save a record of your decisions in the <b>Event log</b>.`;
      btn = "Open the Event log"; act = () => { state.tab = "log"; dashUpdate(); }; target = '.tabs [data-tab="log"]';
    } else {
      step = 4; text = "Press <b>⬇ Download CSV</b> to save every alert and your decision. You are done.";
      btn = "⬇ Download CSV"; act = () => { const d = $("#dl"); d && d.click(); }; target = "#dl";
    }
    const dots = [1, 2, 3, 4].map((k) => `<span class="g-dot${k < step ? " done" : k === step ? " on" : ""}" aria-hidden="true"></span>`).join("");
    const names = ["Watch", "Open an alert", "Decide", "Save"];
    box.innerHTML = `<div class="guide" role="region" aria-label="Step-by-step guide">
      <div class="g-head"><span class="g-dots">${dots}</span><span class="g-step">Step ${step} of 4 · ${names[step - 1]}</span>
        <button class="g-close" id="gHide" aria-label="Hide the guide">Hide guide ✕</button></div>
      <div class="g-row"><div class="g-text">${text}</div>${btn ? `<button class="btn btn-sm btn-primary" id="gAct">${btn}</button>` : ""}</div></div>`;
    if (act) $("#gAct").onclick = act;
    $("#gHide").onclick = () => { state.guideOff = true; store.set("guideOff", true); renderGuide(all); toast("Guide hidden. Press “🧭 Step-by-step guide” to show it again."); };
    const t = target && $(target); t && t.classList.add("guide-pulse");
  }

  function selectWin(i) { stopPlay(); state.played = true; state.sel = i; if (state.tab === "scores") state.tab = "moment"; dashUpdate(); }

  // ---- score chart (SVG)
  function chartHtml(ws, th, N) {
    const W = 860, H = 340, m = { l: 46, r: 110, t: 20, b: 44 }, iw = W - m.l - m.r, ih = H - m.t - m.b, n = N || ws.length;
    const x = (i) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)), y = (v) => m.t + (1 - v) * ih;
    const band = (a, b, col) => `<rect x="${m.l}" y="${y(b)}" width="${iw}" height="${y(a) - y(b)}" fill="${col}" opacity=".13"/>`;
    const line = (key, col, dash) => `<polyline fill="none" style="stroke:${col}" stroke-width="2.6" ${dash ? 'stroke-dasharray="7 5"' : ""} points="${ws.map((w, i) => `${x(i)},${y(w[key])}`).join(" ")}"/>`;
    const dots = (key, col) => ws.map((w, i) => `<circle cx="${x(i)}" cy="${y(w[key])}" r="4.5" style="fill:${col};stroke:var(--card)" stroke-width="1.5"/>`).join("");
    const step = n > 24 ? Math.ceil(n / 12) : 1;
    const xt = ws.map((w, i) => (i % step === 0 ? `<text x="${x(i)}" y="${H - m.b + 20}" text-anchor="middle" font-size="12" class="ax-t">${mmss(w.t0)}</text>` : "")).join("");
    const yt = [0, .25, .5, .75, 1].map((v) => `<line x1="${m.l}" x2="${m.l + iw}" y1="${y(v)}" y2="${y(v)}" class="grid-l"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" class="ax-t">${v.toFixed(2)}</text>`).join("");
    const sel = state.sel != null ? `<rect x="${x(state.sel) - Math.max(6, iw / Math.max(n - 1, 1) / 2)}" y="${m.t}" width="${Math.max(12, iw / Math.max(n - 1, 1))}" height="${ih}" fill="#3949AB" opacity=".08"/>` : "";
    return `<div class="card"><h3 style="margin-bottom:2px">Scores per window</h3>
      <div class="small muted" style="margin-bottom:10px">Shaded zones show where a window becomes GREEN, YELLOW or RED. Hover or tap a point; select it to see details.</div>
      <div class="chart-wrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Violence and weapon scores for each 5-second window, with the YELLOW and RED zones">
        ${band(0, th.yellow, "#43A047")}${band(th.yellow, Math.max(th.yellow, th.red), "#F9A825")}${band(th.red, 1, "#E53935")}
        ${yt}${sel}
        <line x1="${m.l}" x2="${m.l + iw}" y1="${y(th.yellow)}" y2="${y(th.yellow)}" stroke="#B07A00" stroke-dasharray="4 4"/>
        <line x1="${m.l}" x2="${m.l + iw}" y1="${y(th.red)}" y2="${y(th.red)}" stroke="#C62828" stroke-dasharray="4 4"/>
        <text x="${m.l + iw + 8}" y="${y(th.red) + 4}" font-size="12" font-weight="700" style="fill:var(--r-fg)">■ RED ${f2(th.red)}</text>
        <text x="${m.l + iw + 8}" y="${y(th.yellow) + 4}" font-size="12" font-weight="700" style="fill:var(--y-fg)">▲ YELLOW ${f2(th.yellow)}</text>
        ${line("w", "var(--wcol)", true)}${line("p", "var(--pcol)")}${dots("w", "var(--wcol)")}${dots("p", "var(--pcol)")}
        ${xt}<text x="${m.l + iw / 2}" y="${H - 4}" text-anchor="middle" font-size="12" class="ax-t">window start (min:s)</text>
        <g id="hit">${ws.map((w, i) => `<rect data-i="${i}" x="${x(i) - Math.max(8, iw / Math.max(n - 1, 1) / 2)}" y="${m.t}" width="${Math.max(16, iw / Math.max(n - 1, 1))}" height="${ih}" fill="transparent" style="cursor:pointer"/>`).join("")}</g>
      </svg><div class="tip" id="tip"></div></div>
      <div class="legend"><span><svg width="26" height="10" aria-hidden="true"><line x1="0" x2="26" y1="5" y2="5" stroke="#C62828" stroke-width="3"/></svg> Violence score (MViT-v2-S, mean of 3 models)</span>
      <span><svg width="26" height="10" aria-hidden="true"><line x1="0" x2="26" y1="5" y2="5" stroke="#1E3A8A" stroke-width="3" stroke-dasharray="6 4"/></svg> Weapon score (YOLO11s)</span></div>
      <p class="small muted" style="margin:10px 0 0">The alert uses the higher of the two scores. Moving the sliders on the left re-scores every window with the same rule as the SentinelAI software.</p></div>`;
  }
  function mountChart(ws) {
    const svg = $("#pane svg"), tip = $("#tip"), wrap = $("#pane .chart-wrap");
    $$("#hit rect").forEach((r) => {
      const show = () => {
        const w = ws[+r.dataset.i], box = wrap.getBoundingClientRect(), rb = r.getBoundingClientRect();
        tip.innerHTML = `<b>${mmss(w.t0)}–${mmss(w.t1)}</b> · ${w.level}<br>violence ${f3(w.p)} · weapon ${f3(w.w)}<br>people ${ppl(w.people)}`;
        tip.style.left = rb.left - box.left + rb.width / 2 + "px"; tip.style.top = "40px"; tip.style.opacity = 1;
      };
      r.addEventListener("mouseenter", show); r.addEventListener("touchstart", show, { passive: true });
      r.addEventListener("mouseleave", () => (tip.style.opacity = 0));
      r.addEventListener("click", () => selectWin(+r.dataset.i));
    });
    svg.addEventListener("mouseleave", () => (tip.style.opacity = 0));
  }

  // ---- window details
  function detailHtml(ws, peak) {
    const w = state.sel != null ? ws[state.sel] : peak || ws[0];
    if (!w) return `<div class="card">No windows.</div>`;
    const L = LV[w.level];
    const meter = (v, col) => `<div class="bar"><i style="width:${Math.round(v * 100)}%;background:${col}"></i></div>`;
    return `<div class="detail">
      <div class="card">
        <div class="mosaic"><canvas id="mos" width="48" height="27" aria-hidden="true"></canvas>
          <div class="ov" style="background:${L.bar}"><span>${L.icon} ${w.level} · ${L.word}</span><span>${mmss(w.t0)}–${mmss(w.t1)}</span></div>
          <div class="cap">Illustration. The real frames are not published: the dataset is for research use only, and the public copy is always fully pixelated.</div></div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-sm btn-ghost" id="prevW" ${w.i === 0 ? "disabled" : ""}>← Previous window</button>
          <button class="btn btn-sm btn-ghost" id="nextW" ${w.i === ws.length - 1 ? "disabled" : ""}>Next window →</button>
          ${state.sel == null ? `<span class="small muted" style="align-self:center">Showing the strongest alert. Select any block on the timeline.</span>` : ""}
        </div>
      </div>
      <div class="card">
        <h3>Window ${w.i + 1} of ${ws.length}</h3>
        <table class="kv">
          <tr><td class="muted">Time</td><td>${mmss(w.t0)}–${mmss(w.t1)}</td></tr>
          <tr><td class="muted">Alert</td><td>${badge(w.level)}</td></tr>
          <tr><td class="muted">Violence score${meter(w.p, "#C62828")}</td><td>${f3(w.p)}</td></tr>
          <tr><td class="muted">Weapon score${meter(w.w, "#1E3A8A")}</td><td>${f3(w.w)}</td></tr>
          <tr><td class="muted">People in view</td><td>${ppl(w.people)}</td></tr>
          <tr><td class="muted">Why</td><td>${esc(w.reasons.join(" + ") || "below YELLOW")}</td></tr>
        </table>
        <p style="margin:14px 0 0;font-weight:700;color:${L.fg}">What to do: ${L.todo}</p>
        ${w.level !== "GREEN" ? `<div style="margin-top:14px"><div class="small" style="font-weight:700">Operator review: what did you see?</div>
          <div class="review" role="group" aria-label="Operator review">${Object.entries(REVIEW).map(([k, v]) => `<button data-v="${k}" aria-pressed="${state.review[w.i] === k}">${k === "confirmed" ? "■" : k === "false" ? "✔" : "?"} ${v}</button>`).join("")}</div>
          <div class="small muted" style="margin-top:6px">Saved in this browser only. SentinelAI suggests; you decide.</div></div>` : ""}
        ${w.note ? `<p class="note small" style="margin-top:12px"><b>Researcher's note:</b> ${esc(w.note)}</p>` : ""}
      </div></div>`;
  }

  // ---- event log
  function logHtml(ws) {
    const rows = ws.filter((w) => state.filter[w.level]);
    return `<div class="chips" role="group" aria-label="Filter levels">${["RED", "YELLOW", "GREEN"].map((k) => `<button class="chip" data-k="${k}" aria-pressed="${state.filter[k]}">${LV[k].icon} ${k} (${ws.filter((w) => w.level === k).length})</button>`).join("")}
      <button class="btn btn-sm btn-ghost" id="dl" style="margin-left:auto">⬇ Download CSV</button></div>
      <div class="table-wrap"><table class="log"><thead><tr><th scope="col">#</th><th scope="col">Time</th><th scope="col">Level</th><th scope="col">Violence</th><th scope="col">Weapon</th><th scope="col">People</th><th scope="col">Reason</th><th scope="col">Review</th></tr></thead>
      <tbody>${rows.map((w) => `<tr data-i="${w.i}" tabindex="0"><td>${w.i + 1}</td><td>${mmss(w.t0)}–${mmss(w.t1)}</td><td>${badge(w.level)}</td><td>${f3(w.p)}</td><td>${f3(w.w)}</td><td>${ppl(w.people)}</td><td>${esc(w.reasons.join(" + ") || "–")}</td><td>${state.review[w.i] ? `<span class="rv">${REVIEW[state.review[w.i]]}</span>` : (w.level !== "GREEN" ? `<span class="small muted">to review</span>` : "")}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">No windows at the selected levels.</td></tr>`}</tbody></table></div>`;
  }
  function mountLog(ws) {
    $$(".chip").forEach((c) => c.addEventListener("click", () => { state.filter[c.dataset.k] = !state.filter[c.dataset.k]; dashUpdate(); }));
    $$("table.log tbody tr[data-i]").forEach((tr) => {
      const go = () => selectWin(+tr.dataset.i);
      tr.addEventListener("click", go); tr.addEventListener("keydown", (e) => e.key === "Enter" && go());
    });
    $("#dl").addEventListener("click", () => {
      const head = "window,t_start,t_end,level,p_violence,w_weapon,fused,people,reasons,operator_review\n";
      const body = ws.map((w) => [w.i, w.t0, w.t1, w.level, w.p, w.w, f2(w.fused), w.people ?? "", `"${w.reasons.join("+")}"`, state.review[w.i] || ""].join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([head + body], { type: "text/csv" }));
      a.download = state.run.name.replace(/\.[^.]+$/, "") + "_events.csv"; a.click();
      toast("Event log downloaded");
    });
  }

  // ---- mosaic illustration (no real pixels)
  const drawMosaic = () => {
    const c = $("#mos"); if (!c) return;
    const g = c.getContext("2d"); let s = 7 + (state.sel || 0) * 13;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let yy = 0; yy < 27; yy++) for (let xx = 0; xx < 48; xx++) {
      let base = yy < 7 ? [96, 110, 104] : xx < 14 ? [88, 122, 72] : xx > 36 ? [140, 146, 152] : [150, 104, 86];
      const k = 0.78 + rnd() * 0.4; g.fillStyle = `rgb(${base.map((v) => Math.min(255, v * k) | 0)})`; g.fillRect(xx, yy, 1, 1);
    }
  };
  const obs = new MutationObserver(() => { drawMosaic(); bindDetailNav(); bindReview(); });
  function bindReview() {
    $$(".review button").forEach((b) => {
      if (b._b) return; b._b = true;
      b.addEventListener("click", () => {
        const ws = scored(); const worst = ws.reduce((a, w) => (ORDER[w.level] > ORDER[a] ? w.level : a), "GREEN");
        const i = state.sel != null ? state.sel : ws.filter((w) => w.level === worst).sort((a, c) => c.fused - a.fused)[0].i;
        state.sel = i; setReview(i, b.dataset.v);
      });
    });
  }
  obs.observe(document.getElementById("main"), { childList: true, subtree: true });
  function bindDetailNav() {
    const p = $("#prevW"), n = $("#nextW"); if (!p || p._b) return; p._b = true;
    const cur = () => (state.sel != null ? state.sel : (() => { const ws = scored(); const worst = ws.reduce((a, w) => (ORDER[w.level] > ORDER[a] ? w.level : a), "GREEN"); return ws.filter((w) => w.level === worst).sort((a, b) => b.fused - a.fused)[0].i; })());
    p.addEventListener("click", () => { state.sel = Math.max(0, cur() - 1); dashUpdate(); });
    n.addEventListener("click", () => { state.sel = Math.min(state.run.windows.length - 1, cur() + 1); dashUpdate(); });
  }

  // ---- CSV loading (events CSV written by demo_video.py / live_demo.py)
  function readCsv(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const lines = String(rd.result).trim().split(/\r?\n/);
        const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
        const head = split(lines[0]).map((h) => h.trim());
        const col = (r, k) => r[head.indexOf(k)];
        if (head.indexOf("p_violence") < 0 || head.indexOf("t_start") < 0) throw new Error("columns t_start and p_violence are needed");
        const bool = (v) => /^(true|1)$/i.test(String(v || "").trim());
        const wins = lines.slice(1).filter(Boolean).map((l, i) => {
          const r = split(l), t0 = +col(r, "t_start"), t1 = head.includes("t_end") ? +col(r, "t_end") : t0 + 5;
          return { i, t0, t1, p: +col(r, "p_violence") || 0, w: head.includes("w_weapon") ? +col(r, "w_weapon") || 0 : 0,
            people: head.includes("people") ? +col(r, "people") || 0 : 0, fire: bool(col(r, "fire_alarm")), smoke: bool(col(r, "smoke_alarm")), zone: bool(col(r, "zone_alarm")), note: "" };
        });
        if (!wins.length) throw new Error("no rows");
        state.run = { name: file.name.replace(/_events\.csv$/i, ""), title: "Your run (loaded from CSV)", camera: "", source: "Loaded in your browser only; nothing is uploaded.", isDemo: false, windows: wins };
        state.sel = null; route(); toast(`Loaded ${wins.length} windows from ${file.name}`);
      } catch (e) { toast("Could not read this CSV: " + e.message); }
    };
    rd.readAsText(file);
  }

  // ================================================================== HOW IT WORKS
  const how = {
    title: "How it works",
    render() {
      const mod = (ic, t, d, facts) => `<div class="card"><div class="icon-chip">${ic}</div><h3>${t}</h3><p class="muted small">${d}</p><table class="kv small">${facts.map(([a, b]) => `<tr><td class="muted">${a}</td><td>${b}</td></tr>`).join("")}</table></div>`;
      return `${pageHead("How it works", "From camera to alert in five seconds", "Every 5-second window of video passes through five detectors. Their scores are combined by simple, fixed rules into one of three alert levels, with the reason attached.")}
<section class="section"><div class="wrap">
  <h2>Five detectors</h2>
  <div class="grid g3" style="margin-top:20px">
    ${mod(ICON.brain, "Violence", "A video transformer reads 16 frames and scores how likely the window shows violence.", [["Model", "MViT-v2-S"], ["Ensemble", "3 models, scores averaged"], ["Speed", "110 ms per window"]])}
    ${mod(ICON.knife, "Weapon", "An object detector looks for guns and knives in the same 16 frames.", [["Model", "YOLO11s, fine-tuned"], ["Score", "highest box confidence"], ["Known issue", "dark bags taken for rifles"]])}
    ${mod(ICON.fire, "Fire and smoke", "A second detector looks for flames and smoke.", [["Model", "YOLO11s on D-Fire"], ["mAP@50", "0.780"], ["Rule", "fire → RED, smoke → YELLOW"]])}
    ${mod(ICON.people, "People count", "Counts people in each frame and takes the median of 16 frames.", [["Model", "person detector"], ["Use", "crowd limit per site"], ["Status", "rule built, not yet validated"]])}
    ${mod(ICON.zone, "Restricted zone", "Raises an alert when someone stays inside a zone drawn by the site.", [["Trigger", "feet inside for 8 of 16 frames"], ["Ends", "after 2 empty windows"], ["Status", "rule built, not yet validated"]])}
    <div class="card" style="background:var(--accent-bg);border-color:#C5CAE9"><div class="icon-chip" style="background:var(--card)">${ICON.info}</div><h3>Why 5-second windows?</h3><p class="small" style="margin:0">Five seconds is long enough to see an action, and short enough to warn quickly. The result is ready about 0.3 s after each window ends on one RTX 3050 GPU; with all detectors and video writing, 60 s of video took 41 s.</p></div>
  </div>
</div></section>

<section class="section" style="background:var(--band);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><div class="wrap">
  <h2>The alert rule</h2>
  <p class="lead">The violence and weapon scores are combined by taking the higher one. Fixed rules then set the level. The same rule runs in the SentinelAI software and in the dashboard on this site.</p>
  <div class="grid g3" style="margin-top:22px">
    <div class="card" style="border-top:5px solid ${LV.RED.bar}">${badge("RED")}<h3 style="margin-top:12px">Act now</h3><ul class="small" style="padding-left:18px;margin:0"><li>combined score ≥ RED threshold</li><li>or fire seen in 2 or more sampled frames</li></ul></div>
    <div class="card" style="border-top:5px solid ${LV.YELLOW.bar}">${badge("YELLOW")}<h3 style="margin-top:12px">Check</h3><ul class="small" style="padding-left:18px;margin:0"><li>combined score between YELLOW and RED</li><li>or smoke only</li><li>or someone stays in a restricted zone</li><li>or more people than the crowd limit</li></ul></div>
    <div class="card" style="border-top:5px solid ${LV.GREEN.bar}">${badge("GREEN")}<h3 style="margin-top:12px">Normal</h3><p class="small" style="margin:0">None of the above. Every reason that applies is written in the event log, so the operator always sees why.</p></div>
  </div>
  <p class="note" style="margin-top:22px"><b>Thresholds are set per site.</b> One fixed threshold does not work on every camera. SentinelAI sets each camera's thresholds from its own footage, to a budget of at most 10 YELLOW and 1 RED false alarm per hour. In tests this gave 2.3 to 18 times fewer false alarms than one global threshold, though false alarms were still above the budget on the test sites.</p>
</div></section>

<section class="section"><div class="wrap grid g2" style="gap:40px;align-items:start">
  <div><h2>Where it runs</h2>
  <p class="muted">The AI runs on the site's own computer, with no internet connection needed. Only the result (a level, a time and a reason) and an anonymised video copy are shown to the operator.</p>
  <ul class="list-check"><li>Local web app for recorded video</li><li>Live mode for a webcam, IP camera or phone stream</li><li>Event log saved as a CSV file after every window</li></ul></div>
  <div class="card"><div class="icon-chip">${ICON.server}</div><h3>This website</h3><p class="muted small" style="margin:0">Video AI needs a GPU, so it does not run on a public web server. This site shows results that the SentinelAI models computed offline, and re-applies the alert rule in your browser when you change a threshold. You can also load an events CSV from the local app; it never leaves your browser.</p></div>
</div></section>`;
    }
  };

  // ================================================================== PRIVACY
  const privacy = {
    title: "Privacy",
    render() {
      const maxd = 0.14;
      return `${pageHead("Privacy by design", "Watch for harm, not for people", "SentinelAI looks for what is happening, not who is there. Faces are hidden in everything a person sees, nothing is sent to the cloud, and no one is identified.")}
<section class="section"><div class="wrap grid g3">
  <div class="card"><div class="icon-chip">${ICON.server}</div><h3>The AI reads, people see a copy</h3><p class="muted small" style="margin:0">The models read the original frames on the site's own computer. Hiding is applied only to the copy shown to the operator or saved, so it never changes an alert.</p></div>
  <div class="card"><div class="icon-chip">${ICON.eye}</div><h3>Two privacy modes</h3><p class="muted small" style="margin:0"><b>Faces blurred:</b> faces and heads hidden, the scene stays clear for checking. <b>Whole frame pixelated:</b> nothing recognisable, for any clip that leaves the control room.</p></div>
  <div class="card"><div class="icon-chip">${ICON.shield}</div><h3>No identification</h3><p class="muted small" style="margin:0">No face recognition, no tracking of who someone is, no cloud upload. The local app only listens on the same computer.</p></div>
</div></section>

<section class="section" style="background:var(--band);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><div class="wrap grid g2" style="gap:40px;align-items:start">
  <div>
    <h2>Does hiding people hurt accuracy?</h2>
    <p class="muted">We hid different parts of every test video and measured the change in the violence model's AUC. Hiding faces costs almost nothing, because on CCTV faces are small and rarely visible: only about 0.21 faces were found per person. Hiding whole bodies or the people themselves costs much more, because the action is in the body.</p>
    <p class="note small">So SentinelAI hides <b>faces and heads</b> for the operator's view, and pixelates the <b>whole frame</b> for anything shared outside.</p>
  </div>
  <div class="card" role="img" aria-label="Change in AUC when hiding: faces minus 0.001, heads minus 0.013, low resolution minus 0.046, bodies minus 0.081, background only minus 0.137">
    <h3>Change in AUC when hiding…</h3>
    ${S.privacy.map((r) => `<div class="hbar" style="grid-template-columns:170px 1fr 64px"><div class="nm"><b>${r.mode}</b></div><div class="track"><div class="fill" style="width:${Math.max(1.5, (-r.delta / maxd) * 100)}%;background:${-r.delta < 0.02 ? "#43A047" : -r.delta < 0.06 ? "#F9A825" : "#E53935"}"></div></div><div class="val">${r.delta.toFixed(3)}</div></div>`).join("")}
    <p class="small muted" style="margin:8px 0 0">Shorter bar = less accuracy lost. MViT-v2-S, test sets of Chapter 7.</p>
  </div>
</div></section>

<section class="section"><div class="wrap">
  <h2>What we learned the hard way</h2>
  <div class="grid g2" style="margin-top:18px">
    <div class="card"><h3>A detector can miss a person</h3><p class="muted small" style="margin:0">In testing, a man lying on his back was not found by the pose model, so his face stayed visible. Automatic blurring is never perfect. That is why every clip shown outside the lab uses whole-frame pixelation, and the app warns the user to check a picture before sharing it.</p></div>
    <div class="card"><h3>Earlier versions failed first</h3><p class="muted small" style="margin:0">Blurring the top of each body leaked faces of people bending or lying down; a face-only detector missed faces seen from a high CCTV angle and was 25 times slower; blurring whole bodies hid the action itself. The current design came from these failures.</p></div>
  </div>
</div></section>`;
    }
  };

  // ================================================================== RESULTS
  const results = {
    title: "Results",
    render() {
      const lo = 0.5;
      const bar = (v, final) => `<div class="track"><div class="fill ${final ? "final" : ""}" style="width:${((v - lo) / (1 - lo)) * 100}%"></div></div>`;
      return `${pageHead("Research results", "Tested on cameras it had never seen", "SentinelAI was trained on four datasets and tested on five more, from cameras and places never used in training. Copies of the same video across datasets were searched for and removed before testing, so the models were not tested on clips they had already seen.")}
<section class="section" style="padding-bottom:0"><div class="wrap"><div class="note"><b>What is AUC?</b> Take one random violent window and one random normal window. AUC is the chance that the model gives the violent one the higher score. <b>1.0</b> = always right, <b>0.5</b> = guessing. It does not depend on any one alert threshold.</div></div></section>
<section class="section"><div class="wrap grid g2" style="gap:28px;align-items:start">
  <div class="card">
    <h3>Accuracy on UBI-Fights CCTV, step by step</h3>
    <p class="small muted">AUC on 9,078 test windows (1.0 = perfect, 0.5 = guessing). Axis starts at 0.5.</p>
    ${S.progression.map((r, i) => `<div class="hbar"><div class="nm"><b>${r.name}</b><span>${r.note}</span></div>${bar(r.ubi, i === S.progression.length - 1)}<div class="val">${r.ubi.toFixed(3)}</div></div>`).join("")}
    <p class="small muted" style="margin:10px 0 0">The biggest gain came from training on real CCTV, not from a bigger model.</p>
  </div>
  <div class="card">
    <h3>Accuracy on 5 unseen camera sets</h3>
    <p class="small muted">Mean AUC on UCF-Crime, SurvFight, CAVIAR, UT-Interaction and BEHAVE (7,170 windows). Axis starts at 0.5.</p>
    ${S.unseen.map((r, i) => `<div class="hbar"><div class="nm"><b>${r.name}</b></div>${bar(r.auc, i === S.unseen.length - 1)}<div class="val">${r.auc.toFixed(3)}</div></div>`).join("")}
    <table class="kv small" style="margin-top:12px">
      <tr><td class="muted">Training data</td><td>RLVS, UBI-Fights, SCVD, Bus Violence · 9,559 clips</td></tr>
      <tr><td class="muted">Unseen test data</td><td>5 datasets · 7,170 windows</td></tr>
      <tr><td class="muted">Statistics</td><td>clustered bootstrap, Holm correction</td></tr>
    </table>
  </div>
</div></section>

<section class="section" style="background:var(--band);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><div class="wrap">
  <h2>Honest findings</h2>
  <p class="lead">Good research reports what did not work as clearly as what did.</p>
  <div class="grid g3" style="margin-top:20px">
    <div class="card"><span class="eyebrow">Shortcut found</span><h3>Zoom gives the answer away</h3><p class="muted small" style="margin:0">On popular lab datasets, the size of the people in the frame alone predicts the label (AUC 0.925 and 0.939). Models trained there learn the zoom, not the violence. SentinelAI trains on CCTV instead.</p></div>
    <div class="card"><span class="eyebrow">Not supported</span><h3>Heat maps cannot verify an alarm</h3><p class="muted small" style="margin:0">Grad-CAM heat maps fall on people, but no more on true alarms than on false ones (AUC 0.583, not significant). They help explain, not check.</p></div>
    <div class="card"><span class="eyebrow">Per-site needed</span><h3>One threshold does not fit all</h3><p class="muted small" style="margin:0">At a fixed 0.5, false alarms ranged from 1.9% to 47.3% of windows across sites. Thresholds must be set per camera.</p></div>
    <div class="card"><span class="eyebrow">Weak spot</span><h3>Running and close contact</h3><p class="muted small" style="margin:0">Chasing, running, hugging and handshakes are often flagged. These are the main false alarms.</p></div>
    <div class="card"><span class="eyebrow">Weak spot</span><h3>Weapons on CCTV</h3><p class="muted small" style="margin:0">The weapon detector works on clear photos but takes dark bags for rifles on CCTV. Its alerts always need a person's check.</p></div>
    <div class="card"><span class="eyebrow">Not yet tested</span><h3>A real site</h3><p class="muted small" style="margin:0">All results come from public datasets. A pilot on a real site, with its own cameras and operators, is the next step.</p></div>
  </div>
</div></section>

<section class="section-tight"><div class="wrap"><div class="cta-band">
  <div><h2 style="margin-bottom:6px">See the alert rule in action</h2><p>Change the thresholds and watch the levels change on a real test video.</p></div>
  <a class="btn btn-ghost" href="#/dashboard">Open the dashboard →</a>
</div></div></section>`;
    }
  };

  // ================================================================== ABOUT
  const about = {
    title: "About",
    render() {
      return `${pageHead("About the project", "SentinelAI", "An explainable, privacy-preserving CCTV safety monitor. Final Year Design Project, Department of Computer Science and Engineering, Daffodil International University, 2026.")}
<section class="section"><div class="wrap grid g2" style="gap:28px;align-items:start">
  <div class="card">
    <h3>Team</h3>
    <table class="kv"><tr><td class="muted">Author</td><td>Md. Kamruzzaman Amit</td></tr>
    <tr><td class="muted">Supervisor</td><td>Ms. Nazmun Nessa Moon</td></tr>
    <tr><td class="muted">Department</td><td>CSE, Daffodil International University</td></tr>
    <tr><td class="muted">Type</td><td>Final Year Design Project (FYDP)</td></tr></table>
    <h3 style="margin-top:22px">Why this project</h3>
    <p class="muted small" style="margin:0">Violence harms people, and help often comes late because no one saw it happen. SentinelAI is built only to protect people: to help a human operator notice harm sooner, while respecting the privacy of everyone the camera sees.</p>
  </div>
  <div class="card">
    <h3>Ethics</h3>
    <ul class="list-check">
      <li>Decision support only: a trained person makes every decision.</li>
      <li>No face recognition and no identification of anyone.</li>
      <li>Faces hidden; whole-frame pixelation for anything shared.</li>
      <li>Runs offline on site; no cloud upload.</li>
      <li>Public research datasets only, used under their licences.</li>
      <li>Weak spots and failed ideas reported openly.</li>
    </ul>
    <p class="note warn small" style="margin-top:16px"><b>Not yet tested:</b> fairness across groups of people, and use on a real site. Both are needed before any real deployment.</p>
  </div>
</div></section>`;
    }
  };

  route();
})();
