import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import worker, {onRequestPost} from "../server/index.js";
import {deliverNotification, maintainLeads} from "../server/notifications.js";
import {createDatabase} from "../scripts/local-db.mjs";

const body=(overrides={})=>({assessmentVersion:"outcomes-v2",submissionId:randomUUID(),stage:"review",score:67,answers:Array(14).fill(2),wish:"Less double handling",profile:{name:"Synthetic Owner",email:"synthetic@example.com",company:"Synthetic QA",industry:"dental",goal:"capacity",staff:"2-9",role:"decision",horizon:"90",records:"yes",budget:"1000-2500",consent:true},...overrides});
const request=(value,headers={})=>new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(value)});
const post=(value,env,headers)=>onRequestPost({request:request(value,headers),env});
const configured=DB=>({DB,RESEND_API_KEY:"synthetic-test-key",LEAD_TO_EMAIL:"test@example.com",LEAD_FROM_EMAIL:"test@example.com"});
const notification=(db,id)=>db.sqlite.prepare("SELECT * FROM lead_notifications WHERE id = ?").get(id+"/review");

await test("duplicate review requests have one durable notification and one provider send",async t=>{
  const db=createDatabase();t.after(()=>db.close());let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return Response.json({id:"synthetic-receipt"})});
  const value=body();
  assert.equal((await post(value,configured(db))).status,201);
  const first=db.records.get(value.submissionId)[1];
  assert.equal((await post(value,configured(db))).status,201);
  assert.equal(db.records.size,1);assert.equal(calls,1);
  assert.equal(db.records.get(value.submissionId)[1],first);
  assert.equal(notification(db,value.submissionId).status,"sent");
});

await test("notification failure preserves the lead, then retries the same message and key",async t=>{
  const db=createDatabase();t.after(()=>db.close());const sent=[];
  t.mock.method(console,"error",()=>{});
  t.mock.method(globalThis,"fetch",async(_url,options)=>{sent.push(options);return sent.length===1?new Response("unavailable",{status:503}):Response.json({id:"retried-receipt"})});
  const value=body();const response=await post(value,configured(db));
  assert.equal(response.status,201);assert.equal((await response.json()).stored,true);
  const row=notification(db,value.submissionId);assert.equal(row.status,"retry");
  const altered={...configured(db),LEAD_TO_EMAIL:"changed@example.com"};
  assert.equal(await deliverNotification(db,altered,value.submissionId,"review",row.next_attempt_at),"sent");
  assert.equal(sent.length,2);assert.equal(sent[0].body,sent[1].body);
  assert.equal(sent[0].headers["Idempotency-Key"],sent[1].headers["Idempotency-Key"]);
  assert.equal(notification(db,value.submissionId).provider_id,"retried-receipt");
});

await test("concurrent notification workers claim only one send",async t=>{
  const db=createDatabase();t.after(()=>db.close());let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return Response.json({id:"one-receipt"})});
  const value=body();await post(value,{DB:db});
  await Promise.all([deliverNotification(db,configured(db),value.submissionId,"review"),deliverNotification(db,configured(db),value.submissionId,"review")]);
  assert.equal(calls,1);assert.equal(notification(db,value.submissionId).attempts,1);
});

await test("ambiguous responses never mark notification sent and old attempts need attention",async t=>{
  const db=createDatabase();t.after(()=>db.close());let calls=0;t.mock.method(console,"error",()=>{});
  t.mock.method(globalThis,"fetch",async()=>{calls++;return Response.json({ok:true})});
  const value=body();await post(value,configured(db));
  const row=notification(db,value.submissionId);assert.equal(row.status,"retry");
  assert.equal(await deliverNotification(db,configured(db),value.submissionId,"review",row.first_attempt_at+23*60*60*1000),"attention");
  assert.equal(calls,1);assert.equal(notification(db,value.submissionId).status,"attention");
});

await test("missing email configuration leaves a durable pending notification",async t=>{
  const db=createDatabase();t.after(()=>db.close());t.mock.method(globalThis,"fetch",()=>{throw Error("must not send")});
  const value=body();assert.equal((await post(value,{DB:db})).status,201);
  assert.equal(notification(db,value.submissionId).status,"pending");
});

await test("outbox insert failure rolls back the whole lead transaction",async t=>{
  const db=createDatabase();t.after(()=>db.close());t.mock.method(console,"error",()=>{});
  db.sqlite.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON lead_notifications BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END;");
  assert.equal((await post(body(),{DB:db})).status,503);assert.equal(db.records.size,0);
});

await test("streamed body limit applies without Content-Length and foreign origins are rejected",async t=>{
  const db=createDatabase();t.after(()=>db.close());
  assert.equal((await post(body({wish:"x".repeat(26000)}),{DB:db})).status,413);
  assert.equal((await post(body(),{DB:db},{origin:"https://unrelated.example"})).status,403);
  assert.equal((await post(body(),{DB:db},{"sec-fetch-site":"cross-site"})).status,403);
  assert.equal(db.records.size,0);
});

await test("untrusted payload extras are not persisted and contact header injection is rejected",async t=>{
  const db=createDatabase();t.after(()=>db.close());const value=body();
  value.untrustedSecret="must-not-store";value.profile.untrustedSecret="must-not-store";
  await post(value,{DB:db});assert.doesNotMatch(db.records.get(value.submissionId)[7],/must-not-store|untrustedSecret/);
  const malicious=body();malicious.profile.company="Example\nBcc: injected@example.com";
  assert.equal((await post(malicious,{DB:db})).status,400);
});

await test("rate limit blocks the thirteenth request without storing a raw network address",async t=>{
  const db=createDatabase();t.after(()=>db.close());const ip="192.0.2.123";
  for(let i=0;i<12;i++)assert.equal((await post(body(),{DB:db},{"cf-connecting-ip":ip})).status,201);
  assert.equal((await post(body(),{DB:db},{"cf-connecting-ip":ip})).status,429);
  const rows=db.sqlite.prepare("SELECT * FROM request_limits").all();assert.equal(rows.length,1);
  assert.match(rows[0].id,/^[0-9a-f]{64}$/);assert.doesNotMatch(JSON.stringify(rows),/192\.0\.2\.123/);
});

await test("retention removes expired leads and related notifications, preserving recent records",async t=>{
  const db=createDatabase();t.after(()=>db.close());t.mock.method(console,"log",()=>{});
  const old=body(),recent=body();await post(old,{DB:db});await post(recent,{DB:db});
  db.sqlite.prepare("UPDATE leads SET created_at = ? WHERE id = ?").run("2020-01-01T00:00:00.000Z",old.submissionId);
  await maintainLeads({DB:db});assert.equal(db.records.size,1);assert.ok(db.records.has(recent.submissionId));
  assert.equal(notification(db,old.submissionId),undefined);assert.ok(notification(db,recent.submissionId));
});

await test("analytics stores only fixed aggregate dimensions, never supplied contact data",async t=>{
  const db=createDatabase();t.after(()=>db.close());
  const event=async value=>worker.fetch(new Request("https://example.com/api/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(value)}),{DB:db});
  const value={event:"page_view",page:"index",source:"direct",email:"must-not-store@example.com"};
  assert.equal((await event(value)).status,200);assert.equal((await event(value)).status,200);
  assert.equal((await event({...value,page:"someone@example.com"})).status,400);
  const rows=db.sqlite.prepare("SELECT * FROM event_counts").all();assert.equal(rows.length,1);assert.equal(rows[0].count,2);
  assert.doesNotMatch(JSON.stringify(rows),/must-not-store/);
});
