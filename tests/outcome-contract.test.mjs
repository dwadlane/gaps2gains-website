import test from "node:test";
import assert from "node:assert/strict";
import {ASSESSMENT_VERSION, QUESTIONS, LABELS, PROFILE_OPTIONS, scoreAnswers, qualify} from "../shared/gapcheck.js";
import {onRequestPost} from "../server/index.js";
import {createDatabase} from "../scripts/local-db.mjs";

export const fit={industry:"dental",staff:"2-9",goal:"revenue",role:"decision",horizon:"90",records:"partial",budget:"1000-2500"};
test("the outcome assessment has 14 behaviour-based questions and no technology-purchase scoring",()=>{
  assert.equal(QUESTIONS.length,14);assert.equal(new Set(QUESTIONS.map(q=>q.id)).size,14);
  for(const d of Object.keys(LABELS))assert.equal(QUESTIONS.filter(q=>q.d===d).length,2);
  for(const q of QUESTIONS){assert.equal(q.a.length,4);assert.doesNotMatch(q.q,/AI strategy|AI initiatives|AI training|approved.*AI/i)}
  assert.equal(scoreAnswers(Array(14).fill(0)).score,0);assert.equal(scoreAnswers(Array(14).fill(3)).score,100);
});
test("budget, authority, timing and evidence qualify the lead independently of headcount and score",()=>{
  for(const staff of PROFILE_OPTIONS.staff.map(([value])=>value))assert.equal(qualify({...fit,staff}).status,"ready");
  assert.deepEqual(qualify({...fit,budget:"unsure"}),{status:"clarify",reasons:["budget_to_clarify"],qualified:false});
  for(const patch of [{role:"research"},{records:"no"}])assert.equal(qualify({...fit,...patch}).status,"clarify");
  for(const patch of [{budget:"under-1000"},{horizon:"later"},{horizon:"none"}])assert.equal(qualify({...fit,...patch}).status,"later");
});
test("capture requires contact, role and consent, and preserves supplied qualification",async t=>{
  const DB=createDatabase();t.after(()=>DB.close());
  const body={assessmentVersion:ASSESSMENT_VERSION,submissionId:crypto.randomUUID(),stage:"score",answers:Array(14).fill(2),score:67,wish:"Less chasing",profile:{...fit,name:"Synthetic Owner",email:"synthetic@example.com",company:"Synthetic Practice",consent:true}};
  const post=value=>onRequestPost({request:new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(value)}),env:{DB}});
  const response=await post(body);assert.equal(response.status,201);const receipt=await response.json();
  assert.equal(receipt.assessmentVersion,ASSESSMENT_VERSION);assert.equal(receipt.fit.status,"ready");assert.equal(receipt.bookingUrl,"");
  const saved=JSON.parse(DB.records.get(body.submissionId)[7]);assert.deepEqual(saved.fit,qualify(fit));assert.equal(saved.profile.budget,fit.budget);
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) AS n FROM lead_notifications").get().n,1);
  for(const key of ["name","email","consent","role"]){
    const profile={...body.profile};delete profile[key];assert.equal((await post({...body,submissionId:crypto.randomUUID(),profile})).status,400,key);
  }
  assert.equal((await post({...body,assessmentVersion:"legacy"})).status,400);
});
