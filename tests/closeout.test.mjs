import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker,{onRequestPost} from "../server/index.js";
import {createDatabase} from "../scripts/local-db.mjs";
import {ASSESSMENT_VERSION,scoreAnswers} from "../shared/gapcheck.js";

const body=()=>({assessmentVersion:ASSESSMENT_VERSION,submissionId:crypto.randomUUID(),stage:"score",answers:Array(14).fill(2),score:67,wish:"Less repeated work",profile:{name:"Synthetic QA",email:"qa@example.com",company:"Synthetic QA",industry:"services",goal:"capacity",staff:"2-9",role:"decision",horizon:"90",records:"partial",budget:"1000-2500",consent:true}});
const post=(payload,DB)=>onRequestPost({request:new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)}),env:{DB}});

test("reusing a captured id with different answers never acknowledges unsaved answers",async t=>{
  const DB=createDatabase();t.after(()=>DB.close());const first=body();
  assert.equal((await post(first,DB)).status,201);
  const different={...first,answers:Array(14).fill(3),...scoreAnswers(Array(14).fill(3))};
  const response=await post(different,DB);assert.equal(response.status,409);assert.equal((await response.json()).stored,undefined);
  const saved=JSON.parse(DB.records.get(first.submissionId)[7]);assert.equal(saved.score,67);
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) AS n FROM lead_notifications").get().n,1);
});

test("reusing a captured id with different contact or fit never claims that change was saved",async t=>{
  const DB=createDatabase();t.after(()=>DB.close());const first=body();await post(first,DB);
  for(const patch of [{email:"someone-else@example.com"},{budget:"unsure"},{goal:"team"}]){
    assert.equal((await post({...first,profile:{...first.profile,...patch}},DB)).status,409);
  }
  assert.equal((await post(first,DB)).status,201,"An unchanged retry must still work");
});

test("asset responses carry explicit browser protections without caching personal results",async()=>{
  const response=await worker.fetch(new Request("https://example.com/"),{ASSETS:{fetch:async()=>new Response("<h1>Test</h1>",{headers:{"content-type":"text/html"}})}});
  assert.match(response.headers.get("content-security-policy")||"",/frame-ancestors 'none'/);
  assert.match(response.headers.get("content-security-policy")||"",/connect-src 'self'/);
  assert.equal(response.headers.get("x-content-type-options"),"nosniff");
  assert.equal(response.headers.get("referrer-policy"),"strict-origin-when-cross-origin");
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.match(response.headers.get("permissions-policy")||"",/camera=\(\)/);
});

test('public HTTP and www URLs redirect to the same HTTPS apex path without losing attribution',async()=>{
 for(const origin of ['http://gaps2gains.com','http://www.gaps2gains.com','https://www.gaps2gains.com']){
  const response=await worker.fetch(new Request(origin+'/gapcheck.html?utm_source=test'),{});
  assert.equal(response.status,308);
  assert.equal(response.headers.get('location'),'https://gaps2gains.com/gapcheck.html?utm_source=test');
 }
});

test("a missing stored row cannot produce a success receipt despite reported write metadata",async t=>{
  t.mock.method(console,"error",()=>{});
  const DB={prepare:()=>({bind:()=>({})}),batch:async()=>[{success:true,meta:{changes:1}},{success:true,meta:{changes:1}},{success:true,meta:{changes:0},results:[]}]};
  assert.equal((await post(body(),DB)).status,503);
});

test("results retain a no-script recovery path",()=>{
  const result=readFileSync(new URL("../results.html",import.meta.url),"utf8");

  assert.match(result,/<noscript>[\s\S]*JavaScript is needed[\s\S]*contact Dwad/);

});
