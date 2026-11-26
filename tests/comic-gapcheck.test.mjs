import test from "node:test";
import assert from "node:assert/strict";
import {onRequestPost} from "../server/index.js";
import {createDatabase} from "../scripts/local-db.mjs";
import {buildPayload,sendLead,validReceipt} from "../assets/comic/gc-lead.js";

const profile={goal:"revenue",industry:"moving",staff:"10-30",role:"decision",horizon:"30",records:"yes",budget:"2500-5000",name:"Synthetic QA",email:"qa@example.com",company:"Synthetic QA",consent:true,website:""};
const viaServer=DB=>(url,init)=>onRequestPost({request:new Request("https://example.com"+url,init),env:{DB}});

test("comic GapCheck payload is stored by the real lead handler and its receipt validates",async t=>{
  const DB=createDatabase();t.after(()=>DB.close());
  const payload=buildPayload({submissionId:crypto.randomUUID(),answers:Array(14).fill(1),wish:"Faster replies",profile});
  const res=await sendLead(payload,viaServer(DB));
  assert.equal(res.ok,true);assert.equal(res.receipt.id,payload.submissionId);assert.equal(res.receipt.fit.status,"ready");
  assert.ok(DB.records.get(payload.submissionId),"lead row written before any result is shown");
  assert.equal((await sendLead(payload,viaServer(DB))).ok,true,"an unchanged retry is idempotent");
});

test("comic GapCheck never shows a result without a matching durable receipt",async()=>{
  const payload=buildPayload({submissionId:crypto.randomUUID(),answers:Array(14).fill(2),profile});
  assert.equal(validReceipt({ok:true,stored:false},payload),false);
  assert.deepEqual(await sendLead(payload,async()=>new Response("{}",{status:503})),{ok:false,status:503});
  assert.deepEqual(await sendLead(payload,async()=>{throw new Error("offline")}),{ok:false,status:0});
  assert.equal((await sendLead(payload,async()=>Response.json({ok:true,stored:true,id:"other"}))).ok,false);
});


test("light intake persists missing qualification honestly and still supports retries", async t => {
  const DB=createDatabase();t.after(()=>DB.close());
  for (const role of ["decision", "sponsor", "research"]) {
    const light={name:"Synthetic Owner",email:"light@example.com",role,consent:true};
    const payload=buildPayload({submissionId:crypto.randomUUID(),answers:Array(14).fill(2),profile:light});
    const res=await sendLead(payload,viaServer(DB));
    assert.equal(res.ok,true);assert.equal(res.receipt.fit.status,"clarify");
    const saved=JSON.parse(DB.records.get(payload.submissionId)[7]);
    assert.equal(saved.qualified,false);assert.equal(saved.profile.company,"");
    for(const key of ["budget","horizon","records","industry","staff","goal"])assert.equal(Object.hasOwn(saved.profile,key),false,key);
    assert.equal((await sendLead(payload,viaServer(DB))).ok,true);
    const invalid=buildPayload({submissionId:crypto.randomUUID(),answers:Array(14).fill(2),profile:{...light,budget:"invented"}});
    assert.equal((await sendLead(invalid,viaServer(DB))).status,400);
  }
});
