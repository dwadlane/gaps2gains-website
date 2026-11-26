// GapCheck lead capture: same /api/lead contract as the live site (D1 first, then GHL contact, task and opportunity).
import { ASSESSMENT_VERSION, scoreAnswers } from "../../shared/gapcheck.js";

export function buildPayload({ submissionId, stage = "score", answers, wish = "", profile }) {
  return { assessmentVersion: ASSESSMENT_VERSION, submissionId, stage, score: scoreAnswers(answers).score, answers: [...answers], wish, profile };
}

// A result is only shown when the server's receipt matches what we sent.
export function validReceipt(receipt, payload) {
  const canonical = scoreAnswers(payload.answers);
  return receipt?.ok === true && receipt.stored === true && receipt.id === payload.submissionId && receipt.stage === payload.stage &&
    receipt.assessmentVersion === ASSESSMENT_VERSION && receipt.score === canonical.score &&
    Object.entries(canonical.dimensions).every(([k, v]) => receipt.dimensions?.[k] === v) &&
    ["ready", "clarify", "later"].includes(receipt.fit?.status);
}

export async function sendLead(payload, fetchImpl = fetch) {
  try {
    const res = await fetchImpl("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { ok: false, status: res.status };
    const receipt = await res.json();
    return validReceipt(receipt, payload) ? { ok: true, receipt } : { ok: false, status: 502 };
  } catch { return { ok: false, status: 0 }; }
}
