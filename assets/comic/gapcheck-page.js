import { QUESTIONS, LABELS, MOVES, scoreAnswers } from "../../shared/gapcheck.js";
import { buildPayload, sendLead } from "./gc-lead.js";
const root = document.getElementById("gc"), q = s => root.querySelector(s);
const view = n => { root.querySelectorAll("[data-view]").forEach(v => v.hidden = v.dataset.view !== n); };
const answers = Array(QUESTIONS.length).fill(null), areas = Object.keys(LABELS);
const submissionId = crypto.randomUUID(); // one id per check, so a retry never creates a second lead
let i = 0, profile = {}, wish = "";
q("[data-meter]").innerHTML = areas.map(() => "<i><b></b></i>").join("");

function render() {
  const item = QUESTIONS[i];
  q("[data-qcount]").textContent = `Question ${i + 1} of ${QUESTIONS.length}`;
  q("[data-left]").textContent = `About ${Math.max(1, Math.round((QUESTIONS.length - i) * 3 / QUESTIONS.length))} min left`;
  q("[data-area]").textContent = LABELS[item.d];
  q("[data-q]").textContent = item.q;
  q("[data-opts]").innerHTML = item.a.map((t, j) => `<button class="gc-opt" data-a="${j}" aria-pressed="${answers[i] === j}"><kbd>${j + 1}</kbd><span>${t}</span></button>`).join("");
  q("[data-back]").disabled = i === 0;
  q("[data-next]").disabled = answers[i] === null;
  root.querySelectorAll("[data-meter] b").forEach((b, k) => { const n = QUESTIONS.filter((x, idx) => x.d === areas[k] && answers[idx] !== null).length; b.style.width = n * 50 + "%"; });
}
// Small moments of momentum keep people going to the end
const cheers = { 3: "Nice start. Inquiries and follow-up done.", 6: "Halfway. Most owners never look this closely.", 10: "Four to go.", 13: "Last one. Your result is next." };
function cheer(msg) {
  let t = document.querySelector(".gc-toast"); if (!t) { t = document.createElement("div"); t.className = "gc-toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
}
function choose(j) {
  answers[i] = j;
  const cell = root.querySelectorAll("[data-meter] i")[areas.indexOf(QUESTIONS[i].d)]; cell?.classList.remove("bump"); void cell?.offsetWidth; cell?.classList.add("bump");
  if (cheers[i]) cheer(cheers[i]);
  render(); setTimeout(next, 260);
}
function next() { if (answers[i] === null) return; if (i < QUESTIONS.length - 1) { i++; render(); q("[data-q]").focus({ preventScroll: true }); } else { showRole(); } }

q("[data-start]").addEventListener("click", () => { view("q"); render(); q("[data-q]").focus(); });
q("[data-opts]").addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) choose(+b.dataset.a); });
q("[data-next]").addEventListener("click", next);
q("[data-back]").addEventListener("click", () => { if (i > 0) { i--; render(); } });
const pre = new URLSearchParams(location.search).get("q1");
if (/^[0-3]$/.test(pre ?? "")) { answers[0] = +pre; i = 1; view("q"); render(); }
else { view("q"); render(); } // open straight on question 1: no start button, least friction
document.addEventListener("keydown", e => { if (!q('[data-view="q"]').hidden && /^[1-4]$/.test(e.key)) choose(+e.key - 1); });

// One light qualification question. Unasked fields stay absent, never guessed.
const roleOptions = [
  ["decision", "I own the business or approve changes"],
  ["sponsor", "I'm on the team and can involve the decision-maker"],
  ["research", "I'm exploring for now"]
];
function renderRole() {
  q("[data-role-opts]").innerHTML = roleOptions.map(([value, label], j) => `<button type="button" class="gc-opt" data-role="${value}" aria-pressed="${profile.role === value}"><kbd>${j + 1}</kbd><span>${label}</span></button>`).join("");
  q("[data-role-next]").disabled = !profile.role;
}
function showRole() { view("fit"); renderRole(); q("[data-role-title]").focus({ preventScroll: true }); root.scrollIntoView({ behavior: "smooth" }); }
function showContact() { if (!profile.role) return; view("contact"); q('[name="name"]').focus({ preventScroll: true }); root.scrollIntoView({ behavior: "smooth" }); }
function chooseRole(value) { profile.role = value; renderRole(); showContact(); }
q("[data-role-opts]").addEventListener("click", e => { const button = e.target.closest("[data-role]"); if (button) chooseRole(button.dataset.role); });
q("[data-role-next]").addEventListener("click", showContact);
document.addEventListener("keydown", e => {
  if (!q('[data-view="fit"]').hidden && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-3]$/.test(e.key)) { e.preventDefault(); chooseRole(roleOptions[+e.key - 1][0]); }
});
q("[data-back-fit]").addEventListener("click", () => { view("q"); render(); q("[data-q]").focus(); });
q("[data-back-contact]").addEventListener("click", showRole);

// Contact, then capture. The result only appears after the server confirms it saved the lead.
q('[data-view="contact"]').addEventListener("submit", async e => {
  e.preventDefault(); const f = e.currentTarget, err = q("[data-error]");
  if (!f.checkValidity()) { f.reportValidity(); return; }
  Object.assign(profile, { name: f.elements.name.value.trim(), email: f.elements.email.value.trim(), company: f.elements.company.value.trim(), consent: f.elements.consent.checked, website: f.elements.website.value });
  const btn = f.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Saving your assessment..."; err.textContent = "";
  const payload = buildPayload({ submissionId, answers, wish, profile });
  const res = await sendLead(payload);
  btn.disabled = false; btn.innerHTML = 'Show my result <span class="arrow">&rarr;</span>';
  if (!res.ok) {
    err.innerHTML = res.status === 400 ? "Those details weren't accepted. Check your email and fields, then try again."
      : res.status === 429 ? "Too many tries. Please wait a few minutes and try again."
      : res.status === 409 ? "This check was already saved with different answers. Reload the page to start a fresh one."
      : 'We couldn\'t confirm your assessment was saved. Your answers are still here: try again, or <a href="mailto:dwad@gaps2gains.com?subject=GapCheck%20help">email Dwad</a>.';
    return;
  }
  result(res.receipt);
});

const esc=t=>String(t).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split(String.fromCharCode(34)).join("&quot;");

function result(receipt) {
  const { score, dimensions } = scoreAnswers(answers);
  const sorted = Object.entries(dimensions).sort((a, b) => a[1] - b[1]);
  const low = new Set(sorted.slice(0, 2).map(([d]) => d));
  const band = score < 40 ? ["Lots of gold in these gaps", "Several places where clearer ownership, records or follow-through could help. Worth checking the real work before choosing any fix."]
    : score < 70 ? ["Some gaps worth chasing", "Parts of the business run consistently. The areas below are the useful places to look for lost opportunities, repeated work or delays."]
    : ["Solid foundations", "Many basics are in place. Look for one specific bottleneck worth fixing, rather than assuming you need more software."];
  const booking = /^https:\/\//.test(receipt.bookingUrl || "") ? receipt.bookingUrl : "/call";
  const name = esc(profile.name.split(" ")[0]);
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  q('[data-view="result"]').innerHTML = `
    <div class="print-head print-only"><b>Gaps&sup2;Gains</b> &middot; Free Assessment result<span>${esc(profile.name)} &middot; ${esc(profile.company)} &middot; ${today}</span></div>
    <div class="result-top">
      <div class="dial" style="--v:${score}"><div>${score}<small>out of 100</small></div><em class="dial-cap">higher score = fewer gaps evident</em></div>
      <div><span class="gc-area">${name}'s score</span><h2 class="gc-q" style="margin:.4em 0 .3em">${band[0]}</h2><p style="margin:0">${band[1]}</p></div>
    </div>
    <div class="bars">${Object.entries(dimensions).map(([d, v]) => `<div class="${low.has(d) ? "low" : ""}"><span>${LABELS[d]}</span><i><b style="--v:${v}%"></b></i><strong>${v}</strong></div>`).join("")}</div>
    <h3 class="h3">Your two gaps to look at first</h3>
    <div class="gaps2">${sorted.slice(0, 2).map(([d]) => {
      const ev = QUESTIONS.map((item, j) => item.d === d ? `<li><span>${esc(item.q)}</span><b>&ldquo;${esc(item.a[answers[j]])}&rdquo;</b></li>` : "").join("");
      return `<div class="panel"><span class="pill progress">${LABELS[d]}</span><ul class="gc-ev">${ev}</ul><p style="margin:.5em 0 0"><b>First move:</b> ${MOVES[d]}</p></div>`;
    }).join("")}</div>
    <p class="fine" style="margin-top:14px">A self-reported snapshot, not a revenue estimate. An AI Roadmap checks it against the real business.</p>
    <div class="next-steps">
      <span class="script" style="font-size:1.8rem">Step 1 done. Next stop: a quick call.</span>
      <ol><li class="here">1 Free Assessment &#10003;</li><li>2 Discovery Call</li><li>3 AI Roadmap</li><li>4 Action plan</li><li>5 Implementation</li></ol>
      ${wish ? `<p class="wish-echo">You told us the one thing you would fix: <b>&ldquo;${esc(wish)}&rdquo;</b>. Bring it. On the call we start there, then check the two gaps against your real numbers.</p>` : `<p style="margin:0 0 16px">Want to know which gap is costing the most, and what to fix first? Book your free 15-minute Discovery Call. Use the same email so I have your answers in front of me.</p>`}
      <div class="btn-row no-print"><a class="btn btn-gold" href="${booking}" target="_blank" rel="noopener">Book my Discovery Call <span class="arrow">&rarr;</span></a><button class="btn" data-print>Save or print</button></div>
      <p class="print-only print-foot">Book your free 15-minute Discovery Call at gaps2gains.com/call and bring this page. dwad@gaps2gains.com</p>
    </div>`;
  view("result");
  document.dispatchEvent(new CustomEvent("g2g:win", { detail: q('[data-view="result"] .dial') }));
  q("[data-print]").addEventListener("click", () => print());
  root.scrollIntoView({ behavior: "smooth", block: "start" });
  document.title = "Your result | Gaps2Gains";
}
