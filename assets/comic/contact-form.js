// Contact form on /call. Posts to /api/contact (GHL). Start time feeds the server's bot check.
const f = document.querySelector("[data-contact]");
if (f) {
  const startedAt = Date.now(), msg = f.querySelector("[data-contact-msg]"), btn = f.querySelector("[type=submit]");
  f.addEventListener("submit", async e => {
    e.preventDefault();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    btn.disabled = true; msg.textContent = "";
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.elements.name.value, email: f.elements.email.value, message: f.elements.message.value, website: f.elements.website.value, consent: f.elements.consent.checked, startedAt }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) { f.innerHTML = '<h2 class="h3">Thanks, message received.</h2><p>I\'ll reply by email.</p>'; return; }
      msg.textContent = d.error || "Something went wrong. Please try again.";
    } catch { msg.textContent = "Something went wrong. Please try again."; }
    btn.disabled = false;
  });
}
