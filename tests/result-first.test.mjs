import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
import * as assessment from "../shared/gapcheck.js";
import {onRequestPost} from "../server/index.js";
import {createDatabase} from "../scripts/local-db.mjs";

const source=fs.readFileSync(new URL("../assets/gapcheck.js",import.meta.url),"utf8");
const id="11111111-1111-4111-8111-111111111111";
const profile={name:"Test Owner",email:"owner@example.com",company:"Example Co",industry:"dental",goal:"revenue",staff:"2-9",role:"decision",horizon:"90",records:"yes",budget:"1000-2500",consent:"on"};
const calendar="https://api.leadconnectorhq.com/widget/booking/AbCdEfGhIjKlMnOpQrSt";

// Minimal DOM seam: execute the real click and submit handlers without dependencies.
class Element{
  constructor(html="",dataset={}){this.innerHTML=html;this.dataset=dataset;this.listeners={};this.style={};this.classList={toggle(){}};this.value="";this.disabled=false}
  set innerHTML(html){this.html=html;this.nodes=new Map()}
  get innerHTML(){return this.html}
  addEventListener(event,fn){this.listeners[event]=fn}
  setAttribute(name,value){this[name]=value}
  focus(){this.focused=true}
  scrollIntoView(){}
  async fire(event){return this.listeners[event]?.({currentTarget:this,preventDefault(){}})}
  querySelector(selector){
    if(this.nodes.has(selector))return this.nodes.get(selector);
    let element;
    if(selector==="h2"&&this.html.includes("<h2>"))element=new Element();
    else if(selector==='[type="submit"]'&&this.html.includes('type="submit"'))element=new Element();
    else if(/^\[data-(?:fit|contact)-form\]$/.test(selector)){
      const form=this.html.match(new RegExp("<form[^>]*"+selector.slice(1,-1)+"[^>]*>([\\s\\S]*?)</form>"));
      if(form)element=new Element(form[1]);
    }else if(/^\[data-[\w-]+\]$/.test(selector)&&this.html.includes(selector.slice(1,-1)))element=new Element();
    if(element)this.nodes.set(selector,element);
    return element||null;
  }
  querySelectorAll(selector){
    const cache=`all:${selector}`;
    if(this.nodes.has(cache))return this.nodes.get(cache);
    const matches=selector==="[data-answer]"?[...this.html.matchAll(/data-answer="(\d+)"/g)]:selector==="[name]"?[...this.html.matchAll(/name="([^"]+)"/g)]:[];
    const nodes=matches.map(([,value])=>{const node=new Element("",{answer:value});node.name=value;return node});
    this.nodes.set(cache,nodes);return nodes;
  }
}

function browser({quiz=false,result=null,blocked=false,fetchImpl}={}){
  const qbox=new Element(),progress=new Element(),copy=new Element(),results=result?new Element():null;
  progress.parentElement=new Element();
  const quizShell={querySelector:selector=>({"[data-question]":qbox,"[data-progress]":progress,"[data-progress-copy]":copy})[selector]};
  const values=new Map(result?[[assessment.STORAGE_KEY,JSON.stringify(result)]]:[]),requests=[];
  const context=vm.createContext({
    ...assessment,URL,AbortSignal,crypto:{randomUUID:()=>id},location:{href:"gapcheck.html"},window:{print(){},history:{replaceState(_state,_title,url){this.url=url}}},
    sessionStorage:{getItem:key=>{if(blocked)throw Error("Storage blocked");return values.get(key)||null},setItem:(key,value)=>{if(blocked)throw Error("Storage blocked");values.set(key,value)}},
    fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});if(fetchImpl)return fetchImpl(requests.at(-1));throw Error("Network unavailable")},
    FormData:class{constructor(form){this.form=form}entries(){return Object.entries(this.form.values||{})}},
    document:{querySelector:selector=>selector==="[data-assessment]"?(quiz?quizShell:null):selector==="[data-results]"?results:null,createElement:()=>({textContent:"",get innerHTML(){return this.textContent.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}})}
  });
  vm.runInContext(source.replace(/^import[^\n]+\n/,""),context);
  return{context,qbox,progress,copy,results,values,requests};
}
function localResult(answers=Array(14).fill(2),wish="",fitChanges={},received=true){
  const clean={...profile,...fitChanges,consent:true},fit=assessment.qualify(clean);
  return {assessmentVersion:assessment.ASSESSMENT_VERSION,submissionId:id,...assessment.scoreAnswers(answers),answers,wish,profile:clean,fit,qualified:fit.qualified,reviewSubmitted:false,...(received?{submissionStatus:"received",receiptId:id}:{})};
}
async function finishQuiz(view,wish="",fitChanges={}){
  for(let index=0;index<14;index++){
    assert.doesNotMatch(view.qbox.innerHTML,/name="(?:name|email|consent)"/);
    await view.qbox.querySelectorAll("[data-answer]")[2].fire("click");
    await view.qbox.querySelector("[data-next]").fire("click");
  }
  assert.match(view.qbox.innerHTML,/What would make this worth doing/);
  const form=view.qbox.querySelector("[data-fit-form]");
  form.values={...profile,...fitChanges};view.qbox.querySelector("[data-wish]").value=wish;
  await form.fire("submit");
}
function receipt(body,extra={}){
  const fit=assessment.qualify(body.profile);
  return{ok:true,json:async()=>({ok:true,stored:true,id:body.submissionId,stage:body.stage,assessmentVersion:assessment.ASSESSMENT_VERSION,...assessment.scoreAnswers(body.answers),fit,qualified:fit.qualified,bookingUrl:body.stage==="review"&&fit.qualified?calendar:"",...extra})};
}
async function submitContact(view,changes={}){const form=view.qbox.querySelector("[data-contact-form]");form.values={...profile,...changes};await form.fire("submit")}
async function submitReview(view){await view.results.querySelector("[data-request-review]").fire("click")}

await test("business questions and fit check do not reveal results or send personal data before contact",async()=>{
  const view=browser({quiz:true});await finishQuiz(view);
  assert.equal(view.requests.length,0);assert.doesNotMatch(view.qbox.innerHTML,/<b>67<\/b>|Your GapScore/);
  assert.match(view.qbox.innerHTML,/name="email"/);assert.match(view.qbox.innerHTML,/name="consent"/);
  await submitContact(view,{email:"",consent:""});
  assert.equal(view.requests.length,0);
});

await test("matching durable capture reveals the result and survives reload",async()=>{
  const view=browser({quiz:true,fetchImpl:({body})=>receipt(body)});await finishQuiz(view,"Less chasing");await submitContact(view);
  assert.equal(view.requests.length,1);const sent=view.requests[0].body;
  assert.equal(sent.stage,"score");assert.equal(sent.profile.email,profile.email);assert.equal(sent.profile.budget,"1000-2500");assert.equal(sent.profile.consent,true);
  assert.equal(view.context.window.history.url,"/results");assert.match(view.qbox.innerHTML,/<b>67<\/b>/);
  assert.equal(view.progress.parentElement["aria-valuenow"],"100");
  const saved=JSON.parse(view.values.get(assessment.STORAGE_KEY));
  assert.equal(saved.submissionStatus,"received");assert.equal(saved.fit.status,"ready");
  const page=browser({result:saved});assert.match(page.results.innerHTML,/<b>67<\/b>/);assert.equal(page.requests.length,0);
});

await test("all dimensions use equal weights and contact context never alters score",()=>{
  assert.equal(localResult(Array(14).fill(0)).score,0);assert.equal(localResult(Array(14).fill(3)).score,100);
  assert.equal(localResult([3,3,...Array(12).fill(0)]).score,14);
  assert.equal(localResult(undefined,"",{budget:"under-1000",staff:"solo"}).score,67);
});

await test("blocked storage still permits captured results inline with a save warning",async()=>{
  const view=browser({quiz:true,blocked:true,fetchImpl:({body})=>receipt(body)});await finishQuiz(view);await submitContact(view);
  assert.equal(view.context.window.history.url,undefined);assert.equal(view.requests.length,1);
  assert.match(view.qbox.innerHTML,/<b>67<\/b>/);assert.match(view.qbox.innerHTML,/This browser cannot keep your result/);
  assert.equal(view.qbox.querySelector("h2").focused,true);
});

await test("uncertain capture is visibly gated and retries the same lead id",async()=>{
  let attempts=0;
  const view=browser({quiz:true,fetchImpl:({body})=>{if(++attempts===1)throw Error("Timeout after possible write");return receipt(body)}});
  await finishQuiz(view);await submitContact(view);
  assert.match(view.qbox.innerHTML,/could not confirm that your GapCheck was saved/);assert.doesNotMatch(view.qbox.innerHTML,/Your GapScore|data-booking-link|data-discovery-link/);
  await view.qbox.querySelector("[data-retry]").fire("click");
  assert.deepEqual(view.requests.map(r=>r.body.submissionId),[id,id]);
  assert.match(view.qbox.innerHTML,/<b>67<\/b>/);assert.equal(view.progress.parentElement["aria-valuenow"],"100");
});

await test("pending captured state can retry on the results route without exposing score",async()=>{
  const view=browser({result:localResult(undefined,"",{},false),fetchImpl:({body})=>receipt(body)});
  assert.doesNotMatch(view.results.innerHTML,/Your GapScore/);
  await view.results.querySelector("[data-retry]").fire("click");assert.match(view.results.innerHTML,/<b>67<\/b>/);
});

await test("pending capture survives reload on the quiz route and incomplete emails get visible feedback",async()=>{
  const pending=browser({quiz:true,result:localResult(undefined,"",{},false),fetchImpl:({body})=>receipt(body)});
  assert.doesNotMatch(pending.qbox.innerHTML,/Your GapScore/);
  await pending.qbox.querySelector("[data-retry]").fire("click");assert.match(pending.qbox.innerHTML,/<b>67<\/b>/);
  const view=browser({quiz:true});await finishQuiz(view);await submitContact(view,{email:"owner@company"});
  assert.match(view.qbox.querySelector("[data-contact-error]").textContent,/valid work email/);assert.equal(view.requests.length,0);
});

await test("missing or mismatched capture receipts never expose full results",async()=>{
  for(const extra of [{stored:false},{id:"wrong"},{stage:"review"},{assessmentVersion:"old"},{score:100},{dimensions:{}},{fit:{status:"unknown"}}]){
    const view=browser({quiz:true,fetchImpl:({body})=>receipt(body,extra)});await finishQuiz(view);await submitContact(view);
    assert.doesNotMatch(view.qbox.innerHTML,/Your GapScore|data-booking-link|data-discovery-link/,JSON.stringify(extra));
    assert.match(view.qbox.innerHTML,/data-retry/);
  }
});

await test("rejected details can be reviewed and corrected without repeating the questions",async()=>{
  let attempts=0;const view=browser({quiz:true,fetchImpl:({body})=>++attempts===1?{ok:false,status:400}:receipt(body)});
  await finishQuiz(view,"My priority");await submitContact(view);
  assert.match(view.qbox.innerHTML,/Review my details/);assert.doesNotMatch(view.qbox.innerHTML,/Your GapScore/);
  await view.qbox.querySelector("[data-edit-capture]").fire("click");
  assert.match(view.qbox.innerHTML,/What would make this worth doing/);assert.equal(view.qbox.querySelector("[data-wish]").value,"My priority");
  const form=view.qbox.querySelector("[data-fit-form]");form.values=profile;await form.fire("submit");await submitContact(view);
  assert.match(view.qbox.innerHTML,/<b>67<\/b>/);assert.equal(view.requests.length,2);
});

await test("conflicting capture ids show a new-check path instead of an endless retry",async()=>{
  const view=browser({quiz:true,fetchImpl:()=>({ok:false,status:409})});await finishQuiz(view);await submitContact(view);
  assert.match(view.qbox.innerHTML,/That record has not been changed/);assert.match(view.qbox.innerHTML,/data-new-check/);
  assert.doesNotMatch(view.qbox.innerHTML,/data-retry|Your GapScore/);
});

await test("paid GapMap interest is an optional second request; discovery is already included",async()=>{
  const view=browser({result:localResult(),fetchImpl:({body})=>receipt(body)});
  assert.equal(view.requests.length,0);assert.match(view.results.innerHTML,/data-discovery-link/);
  await submitReview(view);assert.equal(view.requests[0].body.stage,"review");
  assert.match(view.results.innerHTML,/Book my 15-minute discovery call/);
});

await test("failed paid GapMap request preserves results and the included discovery call",async()=>{
  let attempts=0;const view=browser({result:localResult(),fetchImpl:({body})=>++attempts===1?{ok:false}:receipt(body)});
  await submitReview(view);assert.match(view.results.innerHTML,/No booking has been made here/);assert.match(view.results.innerHTML,/<b>67<\/b>/);
  await submitReview(view);assert.deepEqual(view.requests.map(r=>r.body.submissionId),[id,id]);assert.match(view.results.innerHTML,/data-discovery-link/);
});

await test("optional review receipts cannot substitute an unsafe calendar URL",async()=>{
  for(const extra of [{stored:false},{id:"wrong-id"},{stage:"score"},{qualified:false},{bookingUrl:"https://evil.test/book"},{bookingUrl:"https://api.leadconnectorhq.com"},{bookingUrl:""}]){
    const view=browser({result:localResult(),fetchImpl:({body})=>receipt(body,extra)});await submitReview(view);
    assert.doesNotMatch(view.results.innerHTML,/data-booking-link/,JSON.stringify(extra));
  }
});

await test("below-range and undecided budgets still receive results and an included discovery call",async()=>{
  for(const [budget,status] of [["under-1000","later"],["unsure","clarify"]]){
    const view=browser({quiz:true,fetchImpl:({body})=>receipt(body)});await finishQuiz(view,"",{budget});await submitContact(view);
    const saved=JSON.parse(view.values.get(assessment.STORAGE_KEY));
    assert.equal(saved.fit.status,status);assert.match(view.qbox.innerHTML,/<b>67<\/b>/);
    const resultView=browser({result:saved,fetchImpl:({body})=>receipt(body)});await submitReview(resultView);
    assert.match(resultView.results.innerHTML,/data-discovery-link/);assert.match(resultView.results.innerHTML,/No booking has been created/);
  }
});

await test("stale assessment versions are rejected and altered local scores are recalculated",()=>{
  const old=browser({result:{...localResult(),assessmentVersion:"old"}});
  assert.match(old.results.innerHTML,/Take the current GapCheck/);assert.doesNotMatch(old.results.innerHTML,/Your GapScore/);
  const edited=browser({result:{...localResult(),score:999,dimensions:{response:999}}});
  assert.match(edited.results.innerHTML,/<b>67<\/b>/);assert.doesNotMatch(edited.results.innerHTML,/999/);
});

await test("priority text is escaped and result heading hierarchy remains semantic",()=>{
  const view=browser({result:localResult(undefined,'<img src=x onerror="alert(1)">')});
  assert.match(view.results.innerHTML,/&lt;img/);assert.doesNotMatch(view.results.innerHTML,/<img src=x/);
  for(const title of ["What you want to improve","Your GapScore","Seven areas of your business","Two areas to investigate"])assert.ok(view.results.innerHTML.includes("<h2>"+title+"</h2>"));
  const perfect=browser({result:localResult(Array(14).fill(3))});assert.match(perfect.results.innerHTML,/Checks to keep in place/);
});

await test("joined browser capture and review persist one lead, fit reasons and two durable notifications",async()=>{
  const DB=createDatabase();
  try{
    const fetchImpl=({body})=>onRequestPost({request:new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}),env:{DB,GHL_CALENDAR_URL:calendar}});
    const view=browser({quiz:true,fetchImpl});await finishQuiz(view,"Reduce admin",{budget:"unsure"});await submitContact(view);
    assert.match(view.qbox.innerHTML,/<b>67<\/b>/);assert.equal(DB.records.size,1);
    const page=browser({result:JSON.parse(view.values.get(assessment.STORAGE_KEY)),fetchImpl});await submitReview(page);
    assert.equal(DB.records.size,1);
    const payload=JSON.parse(DB.records.get(id)[7]);assert.equal(payload.profile.email,profile.email);assert.equal(payload.fit.status,"clarify");
    assert.ok(payload.fit.reasons.includes("budget_to_clarify"));assert.equal(payload.profile.budget,"unsure");assert.equal(payload.answers.length,14);
    assert.equal(DB.sqlite.prepare("SELECT COUNT(*) AS n FROM lead_notifications").get().n,2);
    assert.doesNotMatch(page.results.innerHTML,/data-booking-link/);
  }finally{DB.close()}
});

await test("included discovery uses the approved public GHL calendar for every saved fit status",()=>{
  for(const fit of [{budget:"under-1000"},{budget:"unsure"},{budget:"1000-2500"}]){
    const view=browser({result:localResult(Array(14).fill(2),"",fit)});
    assert.match(view.results.innerHTML,/href="\/call"[^>]*data-discovery-link/);
    assert.match(view.results.innerHTML,/Your discovery call is included/);
    assert.equal(view.requests.length,0,"Rendering results must not send a review request or create a booking");
  }
  const failed=browser({result:localResult(Array(14).fill(2),"",{},false)});
  assert.doesNotMatch(failed.results.innerHTML,/data-discovery-link/);
});
