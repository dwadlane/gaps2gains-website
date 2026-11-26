import {deliverGhl,purgeGhlAssessments} from './ghl.js';
// Durable outbox. GHL owns production lead follow-up; Resend remains an optional adapter.
export async function deliverNotification(db, env, id, stage, now = Date.now()) {
  if(env.GHL_LOCATION_ID)return deliverGhl(db,env,id,stage,now);
  if (!env.RESEND_API_KEY || !env.LEAD_TO_EMAIL || !env.LEAD_FROM_EMAIL) return "not-configured";
  const key = `${id}/${stage}`;
  const row = await db.prepare("SELECT * FROM lead_notifications WHERE id = ?").bind(key).first();
  if (!row) return "not-queued";
  if (row.status === "sent") return "duplicate";
  if (row.status === "attention") return "attention";
  // Resend retains keys for 24h. Never retry an ambiguous send past that window.
  if (row.first_attempt_at && now - row.first_attempt_at >= 23 * 60 * 60 * 1000) {
    await db.prepare("UPDATE lead_notifications SET status = 'attention' WHERE id = ? AND status != 'sent'").bind(key).run();
    console.error(JSON.stringify({event:"notification_needs_attention", id:key}));
    return "attention";
  }
  if (row.next_attempt_at > now) return "queued";
  const detail = JSON.parse(row.detail);
  const message = row.message || JSON.stringify({
    from:env.LEAD_FROM_EMAIL, to:[env.LEAD_TO_EMAIL], reply_to:detail.email,
    subject:`GapCheck ${stage === "review" ? "scoping request" : "lead"}: ${detail.company || detail.name}`,
    text:`${detail.name} (${detail.email}) completed GapCheck${stage === "review" ? " and requested a scoping conversation" : ""}.\nCompany: ${detail.company || "Not supplied"}\nProcess score: ${detail.score}/100, not a financial estimate\nScoping fit: ${detail.fitStatus || (detail.qualified ? "ready" : "clarify")}\nReasons: ${(detail.fitReasons || []).join(", ") || "No automatic flags; confirm fit manually"}\n${detail.fitText || ""}\nPriority in their words: ${detail.wish || "Not supplied"}\nReference: ${id}\n\n${detail.answersText || ""}\n\nThis is a stored inquiry, not a confirmed calendar booking or acceptance for paid work.`
  });
  const claim = await db.prepare("UPDATE lead_notifications SET status = 'sending', message = ?, first_attempt_at = COALESCE(first_attempt_at, ?), next_attempt_at = ?, attempts = attempts + 1 WHERE id = ? AND status IN ('pending', 'retry', 'sending') AND next_attempt_at <= ?").bind(message, now, now + 60000, key, now).run();
  if (!claim.meta?.changes) return "queued";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method:"POST", signal:AbortSignal.timeout(5000),
      headers:{authorization:`Bearer ${env.RESEND_API_KEY}`,"content-type":"application/json","Idempotency-Key":`gapcheck/${key}`}, body:message
    });
    if (!response.ok) throw new Error("Notification not acknowledged");
    const receipt = await response.json();
    if (typeof receipt.id !== "string" || !receipt.id) throw new Error("Missing notification receipt");
    await db.prepare("UPDATE lead_notifications SET status = 'sent', provider_id = ? WHERE id = ?").bind(receipt.id, key).run();
    return "sent";
  } catch {
    await db.prepare("UPDATE lead_notifications SET status = 'retry', next_attempt_at = ? WHERE id = ? AND status != 'sent'").bind(now + Math.min(3600000, 60000 * 2 ** row.attempts), key).run();
    console.error(JSON.stringify({event:"gapcheck_notification_failed", id:key}));
    return "failed";
  }
}

export async function maintainLeads(env, now = Date.now()) {
  const db = env.DB || env.LEADS_DB;
  if (!db) throw new Error("Lead storage is not configured");
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  const crmDeleted=env.GHL_LOCATION_ID?await purgeGhlAssessments(db,env,cutoff.toISOString()):null;
  const purged = await db.batch(crmDeleted!==null?[
    db.prepare("DELETE FROM request_limits WHERE expires_at < ?").bind(now)
  ]:[
    db.prepare("DELETE FROM lead_notifications WHERE lead_id IN (SELECT id FROM leads WHERE created_at <= ?)").bind(cutoff.toISOString()),
    db.prepare("DELETE FROM leads WHERE created_at <= ?").bind(cutoff.toISOString()),
    db.prepare("DELETE FROM request_limits WHERE expires_at < ?").bind(now)
  ]);
  const pending = await db.prepare("SELECT lead_id, stage FROM lead_notifications WHERE status IN ('pending', 'retry', 'sending') AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT 20").bind(now).all();
  for (const row of pending.results) await deliverNotification(db, env, row.lead_id, row.stage, now);
  console.log(JSON.stringify({event:"lead_maintenance", deleted:crmDeleted??purged[1].meta.changes, checked:pending.results.length}));
}
