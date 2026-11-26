// Gaps2Gains: shared behaviour for all pages.
document.documentElement.classList.add("js");
// Palette lab (design phase, internal): ?picker shows the panel; ?accent=<name> picks one. Remembered per tab.
// [sky, sky-2, deep, night, accent, accent-2, second pop, cyan]
const PALETTES = {
  "Gold Rush":       ["#1652e0", "#2f74ff", "#0b2a7a", "#061238", "#ffc61a", "#ff9f0a", "#ff7a1a", "#3fdcff"],
  "Blaze":           ["#1652e0", "#2f74ff", "#0b2a7a", "#061238", "#ff7a1a", "#ff4f00", "#ffc61a", "#3fdcff"],
  "Volt Night":      ["#2b2be0", "#4d4dff", "#14136b", "#0a0838", "#d4ff1f", "#9be000", "#ff3d8b", "#3fdcff"],
  "Hot Pink Punch":  ["#6a2cff", "#8f5bff", "#2e0f87", "#14063d", "#ff4d9d", "#e0006b", "#ffd23f", "#3fdcff"],
  "Tropical Coral":  ["#0a9fa5", "#14c4c4", "#06545e", "#022a33", "#ff6b4a", "#ff3d2e", "#ffd23f", "#b8fff0"],
  "Black Gold":      ["#2a2a36", "#3d3d4d", "#141419", "#060609", "#ffc61a", "#ff9f0a", "#ff7a1a", "#3fdcff"],
  "Royal Purple":    ["#7b3fe4", "#9a66ff", "#3a1585", "#1a073f", "#ffc61a", "#ff9f0a", "#2bffc6", "#2bffc6"],
  "Mint Pop":        ["#1652e0", "#2f74ff", "#0b2a7a", "#061238", "#2bffc6", "#00d9a0", "#ff7a1a", "#ffd23f"],
  "Cobalt Coral":    ["#1652e0", "#2f74ff", "#0b2a7a", "#061238", "#ff6b4a", "#ff3d2e", "#ffd23f", "#3fdcff"]
};
const VARS = ["--sky", "--sky-2", "--deep", "--night", "--gold", "--gold-2", "--orange", "--cyan"];
const logoSvg = p => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${p[3]}"/><path d="M42 25 34 33C31 29 28 28 24 28C17 28 12 33 12 40C12 47 17 52 24 52C30 52 34 49 35 44H24V35H46V42C45 54 37 61 24 61C11 61 2 52 2 40C2 27 11 18 24 18C32 18 38 20 42 25Z" fill="${p[7]}"/><path d="M43 10C44 5 47 3 52 3C58 3 62 6 62 11C62 14 60 16 56 19L52 22H62V27H42V22L53 13C56 11 56 8 52 8C50 8 49 9 49 11H43Z" fill="${p[4]}"/></svg>`);
const applyPalette = name => {
  const p = PALETTES[name]; if (!p) return;
  const r = document.documentElement.style; VARS.forEach((v, i) => r.setProperty(v, p[i]));
  const swap = () => document.querySelectorAll(".logo img").forEach(img => img.src = name === "Gold Rush" ? "/assets/favicon.svg" : logoSvg(p));
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", swap) : swap();
  try { sessionStorage.setItem("g2g-accent", name); } catch {}
};
try {
  const qs = new URLSearchParams(location.search), q = qs.get("accent"), norm = t => t.toLowerCase().replace(/[^a-z]/g, "");
  if (q) applyPalette(Object.keys(PALETTES).find(k => norm(k).startsWith(norm(q))) || (q === "orange" ? "Blaze" : "Gold Rush"));
  else applyPalette(sessionStorage.getItem("g2g-accent"));
  if (qs.has("picker")) sessionStorage.setItem("g2g-picker", "1");
} catch {}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Mobile menu
const menu = $(".menu-btn"), nav = $(".nav");
menu?.addEventListener("click", () => { const o = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", o); });

// Font size FAB (persisted per viewer)

// Scroll reveal
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
$$(".reveal").forEach(el => io.observe(el));

// Lightbox
const box = $("dialog.lightbox");
$$("[data-zoom]").forEach(a => a.addEventListener("click", e => {
  if (!box) return; e.preventDefault();
  const img = $("img", box); img.src = a.getAttribute("href"); img.alt = a.dataset.zoom; box.showModal();
}));
box?.addEventListener("click", e => { if (e.target === box || e.target.matches("button")) box.close(); });

// Flip cards
$$(".flip").forEach(f => f.addEventListener("click", () => f.setAttribute("aria-pressed", f.getAttribute("aria-pressed") !== "true")));

// Hotspots: numbered pins on an illustration explain each layer
$$("[data-hotspots]").forEach(hot => {
  const layers = JSON.parse($("script[type='application/json']", hot).textContent);
  const cap = $(".hot-caption", hot);
  const pick = i => {
    $$("[data-layer]", hot).forEach(b => b.setAttribute("aria-pressed", +b.dataset.layer === i));
    $(".layer", cap).textContent = "Point " + layers[i].n + " of " + layers.length;
    $("h3", cap).textContent = layers[i].t;
    $("p", cap).textContent = layers[i].d;
  };
  $$("[data-layer]", hot).forEach(b => b.addEventListener("click", () => pick(+b.dataset.layer)));
  pick(0);
});

// Tabs
$$("[role=tablist]").forEach(list => {
  const tabs = $$("[role=tab]", list);
  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => { const on = x === t; x.setAttribute("aria-selected", on); document.getElementById(x.getAttribute("aria-controls")).hidden = !on; });
  }));
});

// Case study filters
const filt = $(".filters");
filt?.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  $$("button", filt).forEach(x => x.setAttribute("aria-pressed", x === b));
  $$("[data-kind]").forEach(c => c.hidden = b.dataset.f !== "all" && c.dataset.kind !== b.dataset.f);
});

// Coin rain in final CTA
$$(".coin-rain").forEach(r => { if (calm) return; for (let i = 0; i < 16; i++) { const c = document.createElement("i"); c.style.left = Math.random() * 100 + "%"; c.style.animationDuration = 6 + Math.random() * 8 + "s"; c.style.animationDelay = -Math.random() * 12 + "s"; c.style.transform = `scale(${.6 + Math.random() * .7})`; r.append(c); } });

// ---------- The gap machine (hero) ----------
const m = $(".machine");
if (m) {
  const svg = $("svg", m), layer = $("#coins", svg), say = $(".machine-say", m), jar = $(".m-jar-fill", svg);
  const NS = "http://www.w3.org/2000/svg", GAPS = [160, 320, 480], PIPE_Y = 190;
  const lines = {
    leak: "Every week, money slips out between the steps. Nobody sees where.",
    found: "Find what breaks: the GapCheck points to where it's leaking and why.",
    fixed: "Fix what matters: seal the gaps that pay. The gold stays in the business."
  };
  const btns = $$(".machine-controls button", m);
  let state = "leak", kept = 0, auto = !calm, coins = [], t = 0;
  const set = s => { state = s; m.dataset.state = s === "leak" ? "" : s; say.textContent = lines[s]; btns.forEach(b => b.setAttribute("aria-pressed", b.dataset.s === s)); if (s !== "fixed") { kept = 0; fill(); } };
  const fill = () => { const h = Math.min(70, kept * 3.5); jar.setAttribute("height", h); jar.setAttribute("y", 462 - h); };
  btns.forEach(b => b.addEventListener("click", () => { auto = false; set(b.dataset.s); }));
  set("leak");
  const spawn = () => {
    const c = document.createElementNS(NS, "circle"); c.setAttribute("r", 9); c.setAttribute("class", "coin");
    layer.append(c);
    if (state === "fixed") coins.push({ c, x: 60, y: PIPE_Y, vx: 3.2, vy: 0, mode: "flow" });
    else { const g = GAPS[Math.floor(Math.random() * 3)]; coins.push({ c, x: g, y: PIPE_Y + 6, vx: (Math.random() - .5) * 1.6, vy: -1.5 - Math.random(), mode: "leak" }); }
  };
  const tick = () => {
    t++;
    if (t % (state === "fixed" ? 16 : 12) === 0 && coins.length < 40) spawn();
    coins = coins.filter(k => {
      if (k.mode === "flow") { k.x += k.vx; if (k.x >= 560) { k.mode = "drop"; k.vx = 0; } }
      else { k.vy += .32; k.x += k.vx; k.y += k.vy; }
      const floor = k.mode === "drop" ? 440 : 432;
      if (k.y > floor) { k.c.remove(); if (k.mode === "drop" && state === "fixed") { kept++; fill(); } return false; }
      k.c.setAttribute("cx", k.x.toFixed(1)); k.c.setAttribute("cy", k.y.toFixed(1)); return true;
    });
    if (auto && t % 260 === 0) set(state === "leak" ? "found" : state === "found" ? "fixed" : "leak");
    requestAnimationFrame(tick);
  };
  if (!calm) {
    // Only animate while visible
    let running = false;
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !running) { running = true; tick(); } }).observe(m);
  }
}

// ---------- Scroll-linked: gold pipe progress, arc road fill, floating CTA ----------
const bar = $(".pipe-progress i"), road = $(".arc-road"), steps = $$(".arc-step"), floatCta = $(".float-cta");
const hero = $(".hero, .page-hero"), finale = $(".final");
let ticking = false;
function onScroll() {
  ticking = false;
  const h = document.documentElement, max = h.scrollHeight - innerHeight;
  bar?.style.setProperty("--p", max > 0 ? scrollY / max : 0);
  if (road) {
    // the road turns gold as the reader travels the journey
    const r = road.getBoundingClientRect(), vertical = innerWidth <= 1020;
    const f = vertical ? (innerHeight * .6 - r.top) / r.height : (innerHeight * .75 - r.top) / (r.height + innerHeight * .25);
    const fill = Math.max(0, Math.min(1, f));
    road.style.setProperty("--fill", fill);
    steps.forEach((s, i) => s.classList.toggle("lit", fill >= (i + (vertical ? .3 : .5)) / steps.length));
  }
  if (floatCta && hero) {
    // appears once the hero CTA is out of view, steps aside for the final CTA
    const past = hero.getBoundingClientRect().bottom < 0;
    const atEnd = finale && finale.getBoundingClientRect().top < innerHeight;
    floatCta.classList.toggle("show", past && !atEnd);
    floatCta.setAttribute("aria-hidden", !(past && !atEnd));
    $("a", floatCta).tabIndex = past && !atEnd ? 0 : -1;
  }
}
addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener("resize", onScroll); onScroll();

// ---------- Count-up stat ----------
$$("[data-count]").forEach(el => {
  const end = +el.dataset.count; if (calm) return; // the real number stays until the count starts
  new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); let n = 0; el.textContent = "0"; const t = setInterval(() => { el.textContent = ++n; if (n >= end) clearInterval(t); }, 110); }, { threshold: .6 }).observe(el);
});

// ---------- Hero magnifier lens: "find what breaks", literally ----------
$$("[data-lens]").forEach(lensFrame => {
  if (!matchMedia("(hover:hover)").matches) return;
  const img = $("img", lensFrame), lens = $(".lens", lensFrame), Z = 2.2;
  lensFrame.addEventListener("pointerenter", () => { lens.style.backgroundImage = `url(${img.currentSrc || img.src})`; lensFrame.classList.add("lensing"); });
  lensFrame.addEventListener("pointerleave", () => lensFrame.classList.remove("lensing"));
  lensFrame.addEventListener("pointermove", e => {
    const r = lensFrame.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    lens.style.left = x + "px"; lens.style.top = y + "px";
    lens.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
    lens.style.backgroundPosition = `${-(x * Z - 85)}px ${-(y * Z - 85)}px`;
  });
});

// ---------- Try question 1: carries into the GapCheck ----------
$("[data-try]")?.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  b.setAttribute("aria-pressed", "true");
  setTimeout(() => location.href = "/free-assessment?q1=" + b.dataset.a, 250);
});

// ---------- Hero before/after: drag from the Gap Tax to the GainTrain ----------
const ba = $("[data-ba]");
if (ba) {
  const range = $(".ba-range", ba), set = v => { ba.style.setProperty("--x", v + "%"); range.value = v; $(".ba-tag-before", ba).style.opacity = v < 12 ? 0 : 1; $(".ba-tag-after", ba).style.opacity = v > 88 ? 0 : 1; };
  let touched = false;
  range.addEventListener("input", () => { touched = true; set(+range.value); });
  // one slow sweep on first view shows the transformation, then hands control to the visitor
  if (!calm) new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return; o.disconnect();
    const keys = [[0, 50], [900, 92], [2100, 8], [3200, 50]], t0 = performance.now();
    const step = now => {
      if (touched) return;
      const t = now - t0; let i = keys.findIndex(k => k[0] > t); if (i < 0) return set(50);
      const [ta, va] = keys[i - 1], [tb, vb] = keys[i], p = (t - ta) / (tb - ta), ease = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      set(va + (vb - va) * ease); requestAnimationFrame(step);
    };
    setTimeout(() => requestAnimationFrame(step), 500);
  }, { threshold: .5 }).observe(ba);
}

// ---------- Palette lab panel (internal) ----------
let pickerOn = false; try { pickerOn = sessionStorage.getItem("g2g-picker") === "1"; } catch {}
if (pickerOn) {
  const cur = (() => { try { return sessionStorage.getItem("g2g-accent") || "Gold Rush"; } catch { return "Gold Rush"; } })();
  const box = document.createElement("div"); box.className = "picker";
  box.innerHTML = `<b>Palette lab</b><span class="picker-hint">Logo, buttons and backgrounds switch live.</span>${Object.entries(PALETTES).map(([n, p]) => `<button data-acc="${n}" aria-pressed="${n === cur}"><i style="background:${p[0]}"></i><i style="background:${p[4]}"></i><i style="background:${p[6]}"></i><span>${n}</span></button>`).join("")}<button class="picker-x" aria-label="Hide palette lab">&times;</button>`;
  document.body.append(box);
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-acc]");
    if (b) { applyPalette(b.dataset.acc); $$("[data-acc]", box).forEach(x => x.setAttribute("aria-pressed", x === b)); }
    if (e.target.closest(".picker-x")) { box.remove(); try { sessionStorage.removeItem("g2g-picker"); } catch {} }
  });
}

// ---------- Round 2 effects ----------
// Headline punches in word by word (keeps the text intact for screen readers)
$$(".hero h1, .page-hero h1").forEach(h => {
  if (calm) return;
  let i = 0; h.classList.add("punch");
  const walk = n => [...n.childNodes].forEach(c => {
    if (c.nodeType === 3) { const frag = document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach(t => { if (!t) return; if (/^\s+$/.test(t)) frag.append(t); else { const s = document.createElement("span"); s.className = "w"; s.style.setProperty("--i", i++); s.textContent = t; frag.append(s); } }); c.replaceWith(frag); }
    else if (c.nodeType === 1 && c.tagName !== "BR") walk(c);
  });
  h.setAttribute("aria-label", h.textContent.replace(/\s+/g, " ").trim()); walk(h);
});
// Marker underlines draw when their heading arrives
const drawIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); drawIO.unobserve(e.target); } }), { threshold: .8 });
$$(".draw").forEach(d => drawIO.observe(d));
// Key images wipe in like a panel being inked
// (watch the unclipped parent: a fully clipped image never reports as visible, and never lazy-loads)
if (!calm) {
  const wipeIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$(".wipe", e.target).forEach(i => i.classList.add("in")); wipeIO.unobserve(e.target); } }), { threshold: .15 });
  $$(".proof-card .shot img, .gainplan img, .final-art img, .case .shot img, .brain-shot img, .hot-wrap img, .origin img").forEach(img => { img.loading = "eager"; img.classList.add("wipe"); wipeIO.observe(img.parentElement); });
  setTimeout(() => $$(".wipe").forEach(i => i.classList.add("in")), 4000); // never leave an image hidden
}
// Cards lean toward the cursor (desktop pointers only)
if (!calm && matchMedia("(hover:hover)").matches) {
  $$(".arc-card, .proof-card, .demo, .brain-tiles .tile, .principles .panel, .gaps2 .panel").forEach(c => {
    c.classList.add("tilt");
    c.addEventListener("pointermove", e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.setProperty("--rx", x * 8 + "deg"); c.style.setProperty("--ry", -y * 8 + "deg"); c.style.setProperty("--lift", "-4px"); });
    c.addEventListener("pointerleave", () => { c.style.setProperty("--rx", 0); c.style.setProperty("--ry", 0); c.style.setProperty("--lift", 0); });
  });
  // Primary GapCheck buttons gently pull toward the cursor: the eye follows
  $$(".btn-gold").forEach(b => {
    b.classList.add("magnet");
    b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .15}px, ${(e.clientY - r.top - r.height / 2) * .25}px)`; });
    b.addEventListener("pointerleave", () => b.style.transform = "");
  });
}
// Sunburst rays turn with the scroll, so the page feels alive while reading
if (!calm) { const rays = $$(".rays"); addEventListener("scroll", () => rays.forEach(r => r.style.rotate = scrollY * .03 + "deg"), { passive: true }); }

// ---------- Round 3: every page earns the click ----------
// About: tick the three hiring questions; three ticks reveal the GapCheck
$$("[data-check]").forEach(box => {
  const boxes = $$("input", box), res = $(".check-result", box);
  box.addEventListener("change", () => { const n = boxes.filter(b => b.checked).length; box.dataset.score = n; res.classList.toggle("show", n === boxes.length); if (n === boxes.length) burst(res); });
});
// About: timeline arrows and progress bar
$$(".strip").forEach(strip => {
  const bar = $(".strip-bar i"), upd = () => bar && (bar.style.width = (strip.scrollLeft + strip.clientWidth) / strip.scrollWidth * 100 + "%");
  strip.addEventListener("scroll", upd, { passive: true }); upd();
  $$("[data-strip]").forEach(b => b.addEventListener("click", () => strip.scrollBy({ left: +b.dataset.strip * 340, behavior: calm ? "auto" : "smooth" })));
  // drag to scroll with a mouse
  let down = null; strip.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") down = { x: e.clientX, l: strip.scrollLeft }; });
  addEventListener("pointerup", () => down = null); strip.addEventListener("pointermove", e => { if (down) strip.scrollLeft = down.l - (e.clientX - down.x); });
});
// Case studies: the system flow lights up step by step as you read it
const flowIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("lit"); flowIO.unobserve(e.target); } }), { threshold: .9 });
$$(".flow li").forEach((li, i) => { li.style.setProperty("--d", (i % 6) * 90 + "ms"); flowIO.observe(li); });
// Call: a 15-minute clock winds down once, it really is that short
$$("[data-clock]").forEach(c => {
  const label = $("b", c), run = $(".clock-run", c); if (calm) return;
  let t = 900; const tick = () => { t = Math.max(0, t - 15); label.textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; run.style.strokeDashoffset = 100 - t / 9; if (t > 0) requestAnimationFrame(tick); else { label.textContent = "Done."; c.classList.add("done"); } };
  setTimeout(() => requestAnimationFrame(tick), 900);
});
// Gold coin burst: celebrates a finished GapCheck or a passed checklist
function burst(el) {
  if (calm || !el) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 26; i++) {
    const c = document.createElement("i"); c.className = "coin-fx"; document.body.append(c);
    const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 160;
    c.animate([{ transform: `translate(${cx}px,${cy}px) scale(.4)`, opacity: 1 }, { transform: `translate(${cx + Math.cos(a) * d}px,${cy + Math.sin(a) * d - 80}px) scale(1) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: .7 }, { transform: `translate(${cx + Math.cos(a) * d * 1.1}px,${cy + Math.sin(a) * d + 120}px) scale(.8)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => c.remove();
  }
}
document.addEventListener("g2g:win", e => setTimeout(() => burst(e.detail), 400));

// ---------- Round 4 ----------
// Footer GainTrain rolls in when the footer arrives
const trainIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("go"); trainIO.unobserve(e.target); } }), { threshold: .4 });
$$(".gaintrain").forEach(t => calm ? t.classList.add("go") : trainIO.observe(t));
// Groups pop in one after another instead of all at once
$$(".taxes, .demos, .brain-tiles, .principles, .gc-why, .creds, .stats, .hire-check").forEach(g => [...g.children].filter(c => c.classList.contains("reveal")).forEach((c, i) => c.style.transitionDelay = i * 80 + "ms"));
// Case study filters: cards fold out and back in rather than blinking
$(".filters")?.addEventListener("click", () => $$("[data-kind]").forEach(c => { if (!c.hidden) { c.classList.remove("pop-in"); void c.offsetWidth; c.classList.add("pop-in"); } }), true);
// GapCheck result: the score dial counts up and the bars grow in turn
document.addEventListener("g2g:win", e => {
  const dial = e.detail; if (!dial || calm) return;
  const end = +getComputedStyle(dial).getPropertyValue("--v"), num = dial.querySelector("div").firstChild; let n = 0;
  dial.style.setProperty("--v", 0);
  const t = setInterval(() => { n = Math.min(end, n + Math.max(1, Math.round(end / 30))); dial.style.setProperty("--v", n); num.textContent = n; if (n >= end) clearInterval(t); }, 30);
  $$(".bars b").forEach((b, i) => { const w = b.style.getPropertyValue("--v"); b.style.setProperty("--v", "0%"); setTimeout(() => b.style.setProperty("--v", w), 300 + i * 120); });
});

// ---------- Round 5 ----------
// Story rail highlights the part of the pitch you're reading
const railLinks = $$("[data-rail]");
if (railLinks.length) {
  const targets = railLinks.map(a => document.querySelector(a.getAttribute("href")));
  const rail = $(".rail"), heroEl = $(".hero");
  const mark = () => { rail.classList.toggle("show", heroEl ? heroEl.getBoundingClientRect().bottom < 0 : true); let k = 0; targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top < innerHeight * .45) k = i; }); railLinks.forEach((a, i) => a.classList.toggle("on", i === k)); };
  addEventListener("scroll", mark, { passive: true }); mark();
}
// Case-study pins tour themselves until the visitor takes over
$$("[data-hotspots]").forEach(hot => {
  if (calm) return; const pins = $$(".pin", hot); let k = 0, stop = false;
  hot.addEventListener("click", () => stop = true, { capture: true });
  const t = setInterval(() => { if (stop || !document.body.contains(hot)) return clearInterval(t); const r = hot.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) { k = (k + 1) % pins.length; pins[k].dispatchEvent(new Event("click")); stop = false; } }, 4500);
  pins.forEach(p => p.addEventListener("pointerdown", () => stop = true));
});
// Principles tick when they arrive
$$(".principles .panel").forEach(p => io.observe(p));
// One gentle nudge per visit for desktop readers who are about to leave
(() => {
  let shown = false; try { shown = sessionStorage.getItem("g2g-nudge") === "1"; } catch {}
  if (shown || !matchMedia("(hover:hover)").matches || location.pathname.startsWith("/gapcheck") || location.pathname.startsWith("/free-assessment") || location.pathname.startsWith("/call")) return;
  const t0 = Date.now();
  document.addEventListener("mouseout", e => {
    if (shown || e.relatedTarget || e.clientY > 8) return;
    const read = scrollY / (document.documentElement.scrollHeight - innerHeight);
    if (Date.now() - t0 < 15000 || read < .25) return;
    shown = true; try { sessionStorage.setItem("g2g-nudge", "1"); } catch {}
    const n = document.createElement("div"); n.className = "nudge"; n.setAttribute("role", "dialog"); n.setAttribute("aria-label", "Before you go");
    n.innerHTML = '<div class="bubble"><button class="nudge-x" aria-label="Close">&times;</button><b>Curious where time or money might be slipping through?</b> Fourteen plain questions, about three minutes, no tech talk. You\'ll see the two areas most worth a look, with a first move for each.<br><a class="btn btn-gold" href="/free-assessment">Take the Free Assessment <span class="arrow">&rarr;</span></a></div>';
    document.body.append(n); requestAnimationFrame(() => n.classList.add("show"));
    const close = () => { n.classList.remove("show"); setTimeout(() => n.remove(), 400); };
    $(".nudge-x", n).addEventListener("click", close); document.addEventListener("keydown", e => e.key === "Escape" && close(), { once: true });
  });
})();
