import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
import {onRequestPost} from "../functions/api/lead.js";
import {createDatabase} from "../scripts/local-db.mjs";
import * as assessment from "../shared/gapcheck.js";
import {gzipSync} from "node:zlib";

const root=path.resolve(import.meta.dirname,"..");
const pages=["index.html","gapcheck.html","results.html","gapmap.html","case-studies.html","about.html","privacy.html","terms.html","call.html","theme-lab.html"];
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const sources=Object.fromEntries(pages.map(page=>[page,read(page)]));
const home=sources["index.html"];
const gapmap=sources["gapmap.html"];
const proof=sources["case-studies.html"];
const about=sources["about.html"];
const themeLab=sources["theme-lab.html"];
const js=read("assets/gapcheck.js");
const css=read("assets/site.css");
const siteJs=read("assets/site.js");
const dimensions=Object.keys(assessment.LABELS);
const calendarUrl="https://api.leadconnectorhq.com/widget/group/AbCdEfGhIjKlMnOpQrSt";

function browserContext(fetch=async()=>{throw new Error("Unexpected network request")}){
  const context=vm.createContext({
    ...assessment,URL,AbortSignal,fetch,
    document:{querySelector:()=>null,createElement:()=>({textContent:"",get innerHTML(){return this.textContent.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}})}
  });
  vm.runInContext(js.replace(/^import[^\n]+\n/,""),context,{filename:"assets/gapcheck.js"});
  return context;
}

function scoreBody(overrides={}){
  const body={
    assessmentVersion:assessment.ASSESSMENT_VERSION,
    submissionId:"11111111-1111-4111-8111-111111111111",
    stage:"score",score:67,answers:Array(14).fill(2),wish:"Stop rebuilding reports by hand",
    profile:{name:"Test Owner",email:"owner@example.com",company:"Example Co",industry:"dental",goal:"revenue",staff:"2-9",role:"decision",horizon:"90",records:"yes",budget:"1000-2500",consent:true}
  };
  return{...body,...overrides,profile:{...body.profile,...overrides.profile}};
}

function reviewBody(overrides={}){
  const body=scoreBody({stage:"review",profile:{company:"Example Co",staff:"2-9",role:"decision",horizon:"90",records:"yes",budget:"1000-2500"}});
  return{...body,...overrides,profile:{...body.profile,...overrides.profile}};
}

function post(body,env={},headers={}){
  return onRequestPost({request:new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)}),env});
}

function storedPayload(db,id){return JSON.parse(db.records.get(id)[7])}
function formNames(source){return [...source.matchAll(/\bname="([^"]+)"/g)].map(match=>match[1])}
function luminance(hex){const rgb=hex.match(/[a-f\d]{2}/gi).map(value=>parseInt(value,16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
function contrast(a,b){const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);return(values[0]+.05)/(values[1]+.05)}

await test("brand font files and their licenses ship locally, including the alternate theme",()=>{
  for(const font of ["archivo","jetbrains-mono"]){
    const binary=fs.readFileSync(path.join(root,"assets/fonts",font+"-latin.woff2"));
    assert.equal(binary.subarray(0,4).toString(),"wOF2");
    assert.match(read("assets/fonts/"+font+"-OFL.txt"),/SIL OPEN FONT LICENSE/);
  }
  assert.equal((css.match(/@font-face/g)||[]).length,2);
  assert.doesNotMatch(css,/--sans:Inter/);
  assert.doesNotMatch(css,/fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

await test.skip("[superseded by 2026-10-04 comic site] revised homepage keeps proof and method alongside broader outcome-led services",()=>{
  assert.match(home.replace(/<[^>]*>/g," ").replace(/\s+/g," "),/Asian Tigers Lane Moving &amp; Storage/);
  assert.match(home,/href="\/about"/);
  assert.doesNotMatch(proof,/id="background"|Woosa Media|Bond University/);
  for(const text of ["training","GapCheck","GapMap","digital marketing"])assert.ok(home.includes(text),text);
  assert.doesNotMatch(home,/AgenticOS/);
});

await test("unapproved identity study is excluded from the production build",()=>{
  assert.doesNotMatch(read("scripts/build.mjs"),/"theme-lab\.html"/);
  assert.match(themeLab,/not an approved identity/);
});

await test.skip("[superseded by 2026-10-04 comic site] all pages retain shared controls, local links, and public proof boundaries",()=>{
  for(const [page,source] of Object.entries(sources)){
    assert.match(source,/<meta name="viewport"/,page);
    assert.match(source,/assets\/site.css/,page);
    assert.match(source,/data-theme-toggle/,page);
    assert.match(source,/font-fab/,page);
    assert.doesNotMatch(source,/PLACEHOLDER|\[X\]|first documented|only documented|\u2014|\u2013/,page);
    for(const match of source.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)){
      const target=match[1];
      if(!/^(https?:|mailto:)/.test(target))assert.ok(fs.existsSync(path.join(root,target==="/"?"index.html":target.startsWith("/")&&!path.extname(target)?target.slice(1)+".html":target)),`${page} links to missing ${target}`);
    }
  }
  assert.doesNotMatch(home,/Theme Lab|Sample GapScore display|Client review pending/);
  assert.doesNotMatch(proof,/Theme Lab|Under client review/);
  for(const source of [home,gapmap,proof])assert.doesNotMatch(source,/Mark Kashef|Early AI-dopters|Prompt Advisers/);
});

await test.skip("[superseded by 2026-10-04 comic site] outcome-led copy keeps the owner audience and makes lead capture explicit",()=>{
  assert.match(home.replace(/<[^>]*>/g,""),/non-techie owners of established businesses/);
  assert.match(home.replace(/<[^>]*>/g,""),/Find what breaks\. Fix what matters\./);
  assert.match(home,/Missed inquiries\. Slow follow-up\./);
  for(const [page,source] of Object.entries(sources))if(page!=="theme-lab.html")assert.doesNotMatch(source,/no email required|result appears before any request for contact details|10-100 people|\$1,500/i);
  const links=[...home.matchAll(/<a class="button button-primary" href="([^"]+)">([^<]+)<\/a>/g)];
  assert.ok(links.length>=2);for(const [,href,label] of links){assert.equal(href,"/gapcheck");assert.equal(label,"Take the free GapCheck")}
  assert.doesNotMatch(home,/Work email required/);
  assert.equal(home.match(/<h1>[\s\S]*?<\/h1>/)[0].replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim(),"I help non-techie owners of established businesses go from losing time and money in the gaps to a more profitable business that’s easier to run.");
});

await test.skip("[superseded by 2026-10-04 comic site] scoped paid diagnosis, optional solutions and proof remain distinct",()=>{
  assert.match(home,/Measure before you automate\./);
  for(const source of [home,gapmap,sources["terms.html"]])assert.match(source,/US\$1,000 to US\$5,000/);
  for(const phrase of ["90-day plan","60-minute walkthrough","within 90 days","There is no obligation to hire me for implementation."])assert.ok(gapmap.includes(phrase),phrase);
  assert.doesNotMatch(gapmap,/AgenticOS/);assert.match(gapmap,/company knowledge/);assert.match(gapmap,/training/);
  assert.match(gapmap,/Start with the free GapCheck/);
  assert.match(proof,/not claims of measured revenue results/);
  assert.doesNotMatch(proof,/Client identity withheld|Anonymous summary/);
  assert.match(proof,/including planned channels/);
});

await test.skip('[superseded by 2026-10-04 comic site] GainPlan is the keepable roadmap included in GapMap, not a separate upsell',()=>{
 for(const page of ['index.html','gapmap.html','gapcheck.html','case-studies.html','results.html'])assert.match(sources[page],/GainPlan/,page);
 assert.match(gapmap,/roadmap produced by GapMap, not an extra purchase/);
 assert.match(gapmap,/yours to keep and use with your team or another provider/);
 assert.match(js,/Includes your GainPlan, a practical roadmap that is yours to keep/);
});

await test.skip('[superseded by 2026-10-04 comic site] original industry-neutral illustrations ship with responsive derivatives and descriptions',()=>{
 for(const slug of ['find-the-gap','gainplan-roadmap','follow-through','work-in-sync','sales-hub']){
  for(const suffix of ['','-600']){
   const image=fs.readFileSync(path.join(root,'assets/illustrations',slug+suffix+'.jpg'));
   assert.equal(image.subarray(0,2).toString('hex'),'ffd8');
   assert.ok(image.length<450*1024,'Keep each responsive illustration under 450 KiB');
  }
 }
 for(const page of ['index.html','gapcheck.html','about.html'])assert.match(sources[page],/<img[^>]+srcset=[^>]+width=[^>]+height=[^>]+alt="[^"]+"/,page);
 assert.doesNotMatch(home,/sales-hub.jpg|gainplan-roadmap.jpg/);
 assert.doesNotMatch(home+gapmap+proof,/GoHighLevel|\bGHL\b|RE\/MAX|Ronny|Juan Rodrigo/);
});

await test.skip('[superseded by 2026-10-04 comic site] founder portrait loads responsively without cropping on the homepage and about page',()=>{
 for(const source of [home,about]){
  assert.match(source,/<figure class="founder-portrait">/);
  assert.match(source,/<img[^>]+src="assets\/portraits\/dwad-lane.jpg"[^>]+srcset="[^"]+600w, [^"]+1024w"[^>]+width="1024" height="1024"[^>]+alt="Dwad Lane[^\"]+"/);
 }
 for(const name of ['dwad-lane.jpg','dwad-lane-600.jpg']){
  const image=fs.readFileSync(path.join(root,'assets/portraits',name));
  assert.equal(image.subarray(0,2).toString('hex'),'ffd8');
  assert.ok(image.length<250*1024,'Keep founder portraits under 250 KiB');
 }
 assert.match(read('assets/launch.css'),/\.founder-portrait img\{[^}]*aspect-ratio:1;object-fit:contain/);
});

await test('favicon is a crisp G squared with no font dependency',()=>{
 const icon=read('assets/favicon.svg');assert.match(icon,/aria-label="G squared"/);
 assert.match(icon,/viewBox="0 0 64 64"/);assert.equal((icon.match(/<path /g)||[]).length,2);
 assert.doesNotMatch(icon,/<text|<image|font-family|https?:\/\/(?!www.w3.org)/);
});

await test.skip("[superseded by 2026-10-04 comic site] public copy removes condescension, defensive trust claims and borrowed positioning",()=>{
  const rejected=/look lost|feel that in your chest|being stupid|humiliating|Nobody is grading you|rooms that hurt|ridiculous eye|I am that person|fake quotes?|fake quote|data theatre|procurement theatre|make your team dangerous|company second brain/i;
  for(const [page,source] of Object.entries(sources)){
    if(page!=="theme-lab.html")assert.doesNotMatch(source,rejected,page);
  }
  assert.doesNotMatch(js,/Your next step is preparation, not a sales call|That is usually an operating gap/);
  for(const fact of ["12+","7 years","President of Storage Company","Digital Marketing","two Six Sigma Black Belts","Bond University","INSEAD"])assert.ok(about.includes(fact),fact);
});

await test("results distinguish process scores, self-report and unverified business impact",()=>{
  assert.match(js,/self-reported snapshot, not a revenue estimate, benchmark or independent diagnosis/);
  assert.match(js,/Equal scores appear in question order/);
  assert.match(js,/Budget and company size do not affect it/);
});

await test("theme lab offers exactly two cool directions and no editorial theme",()=>{
  const choices=[...themeLab.matchAll(/data-style-choice="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(choices,["default","context"]);
  assert.match(css,/data-style="context"/);
  assert.doesNotMatch(css,/data-style="editorial"|#f6f0e6|#eee5d7|#fffaf2/i);
  assert.doesNotMatch(themeLab,/editorial|three visual|three themes/i);
  assert.doesNotMatch(siteJs,/dataset\.style\s*=\s*["']editorial["']/);
  assert.match(css,/data-theme="dark"/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/@media print/);
});

await test.skip("[superseded by 2026-10-04 comic site] identity studies show three literal G2G candidates with honest small-size checks",()=>{
  for(const name of ["G2G Monogram","G2G Stencil","G2G Type Plate"])assert.ok(themeLab.includes(name));
  assert.equal((themeLab.match(/class="logo-study"/g)||[]).length,3);
  assert.equal((themeLab.match(/class="logo-sample light"/g)||[]).length,3);
  assert.equal((themeLab.match(/class="logo-sample dark"/g)||[]).length,3);
  assert.match(themeLab,/candidates, not an approved identity/);
  assert.match(themeLab,/16px are a severe test/);
  assert.match(home,/<svg class="brand-mark"/);
  assert.doesNotMatch(siteJs,/g2g-lockup|localStorage\.setItem\([^)]*lockup/);
});

await test.skip("[superseded by 2026-10-04 comic site] custom illustration and connected-work graphic have bounded motion and reduced-motion parity",()=>{
  const launchCss=read('assets/launch.css'),launchJs=read('assets/launch.js');
  assert.match(home,/assets\/illustrations\/business-tangle\.jpg/);
  assert.doesNotMatch(home,/class="connection-art sales-hub-art"/);
  for(const name of ['ink-arrive','connect-pulse','connect-line'])assert.match(launchCss,new RegExp('@keyframes '+name));
  assert.match(launchCss,/@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(launchCss,/animation:[^;}]*infinite/i);
  assert.doesNotMatch(launchJs,/setInterval|requestAnimationFrame/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(css,/animation:[^;}]*infinite/i);
  assert.doesNotMatch(siteJs,/setInterval|requestAnimationFrame/);
  assert.doesNotMatch(css,/\.hero h1\s*\{[^}]*animation:/);
  for(const phrase of ["Measure before you automate.","The calendar handoff is still being built.","Quotes"])assert.ok(home.includes(phrase),phrase);
  const compressed=[home,css,siteJs].reduce((sum,value)=>sum+gzipSync(value).byteLength,0);
  assert.ok(compressed<16*1024,"Homepage HTML, CSS and shared JS exceed 16 KiB compressed: "+compressed);
  assert.ok(gzipSync(launchCss).byteLength+gzipSync(launchJs).byteLength<4*1024,'The requested illustration/motion layer must stay below 4 KiB compressed');
});

await test.skip("[superseded by 2026-10-04 comic site] the first action precedes the detail and mobile does not hide the revised copy",()=>{
  assert.ok(home.indexOf('class="button button-primary"')<home.indexOf('class="section case-preview-section"'));
  assert.doesNotMatch(home,/class="section owner-letter"|class="section before-hire"/);
  const mainWords=home.match(/<main[\s\S]*?<\/main>/)[0].replace(/<svg[\s\S]*?<\/svg>/g," ").replace(/<[^>]*>/g," ").trim().split(/\s+/).length;
  assert.ok(mainWords<1050,"Keep the homepage concise, including the approved technical background");
  assert.doesNotMatch(css,/\.hero \.sub[^{}]*\{[^}]*display:none/);
  assert.doesNotMatch(css,/\.hero-story[^{}]*\{[^}]*display:none/);
  assert.match(css,/\.question h2\{scroll-margin-top:100px\}/);
  assert.match(js,/heading\.scrollIntoView/);
});

function sharedControls(preferences={},blocked=false){
  const handlers={};
  const root={dataset:{},style:{setProperty:(key,value)=>{root[key]=value}}};
  const button=(key,dataset)=>({dataset,addEventListener:(_,fn)=>{handlers[key]=fn},hasAttribute:()=>true});
  const theme=button("theme",{}),grow=button("grow",{scale:".1"});
  const link={getAttribute:()=>"/gapmap",setAttribute:(key,value)=>{link[key]=value}};
  const nav={querySelectorAll:()=>[link]};
  const writes=[];
  const context=vm.createContext({
    document:{documentElement:root,querySelector:selector=>selector==='[data-nav-links]'?nav:null,querySelectorAll:selector=>selector==='[data-theme-toggle]'?[theme]:selector==='[data-scale]'?[grow]:[]},
    location:{pathname:"/gapmap"},matchMedia:()=>({matches:false}),
    localStorage:{getItem:key=>{if(blocked)throw new Error("Storage disabled");return preferences[key]??null},setItem:(...args)=>{if(blocked)throw new Error("Storage disabled");writes.push(args)}}
  });
  vm.runInContext(siteJs,context);
  return{root,handlers,link,writes};
}

await test("shared controls work without storage or IntersectionObserver",()=>{
  const view=sharedControls({},true);
  assert.equal(view.root["--text-scale"],"1.1");
  view.handlers.theme();
  assert.equal(view.root.dataset.theme,"dark");
  view.handlers.grow();
  assert.equal(view.root["--text-scale"],"1.2");
  assert.equal(view.link["aria-current"],"page");
});

await test("saved display preferences are bounded and invalid themes are ignored",()=>{
  const view=sharedControls({"g2g-scale":"500","g2g-theme":"invalid","g2g-style":"old-style"});
  assert.equal(view.root["--text-scale"],"1.5");
  assert.equal(view.root.dataset.theme,undefined);
  assert.equal(view.root.dataset.style,"default");
  view.handlers.grow();
  assert.equal(view.root["--text-scale"],"1.5");
  assert.equal(sharedControls({"g2g-scale":"-2"}).root["--text-scale"],"0.9");
});

await test("brand orange actions use charcoal text and pass normal-text contrast",()=>{
  assert.match(css,/--orange:\s*#c2410c\b/i);
  assert.match(css,/--action-bg:\s*#f97316\b/i);
  assert.match(css,/--action-fg:\s*#16181d\b/i);
  assert.match(css,/\.button-primary\s*\{[^}]*background:var\(--action-bg\)[^}]*color:var\(--action-fg\)/);
  for(const [foreground,background] of [["16181d","f97316"],["ffffff","9a3412"],["0284c7","101318"],["075985","f4f5f7"],["646b76","e9ebee"]])assert.ok(contrast(foreground,background)>=4.5,`Contrast failed: ${foreground} on ${background}`);
});

await test("assessment has fourteen questions across seven outcome-oriented areas",()=>{
  assert.equal(assessment.QUESTIONS.length,14);
  assert.equal(new Set(assessment.QUESTIONS.map(q=>q.id)).size,14);
  for(const d of dimensions)assert.equal(assessment.QUESTIONS.filter(q=>q.d===d).length,2);
  assert.equal(assessment.scoreAnswers([3,3,...Array(12).fill(0)]).score,14);
  for(const token of ["aria-pressed","aria-valuenow","data-print","heading.scrollIntoView"])assert.ok(js.includes(token));
});

await test("full result is gated on required contact, fit and a durable receipt",()=>{
  const browser=browserContext();
  assert.deepEqual(formNames(browser.contactForm()),["name","email","company","consent"]);
  assert.match(js,/if\(data.submissionStatus!=="received"\)/);
  assert.match(js,/receipt.assessmentVersion!==ASSESSMENT_VERSION/);
  assert.match(js,/consent:fields.consent==="on"/);
});

await test("required fit check collects context and budget without affecting the process score",()=>{
  const browser=browserContext(),html=browser.fitForm();
  assert.deepEqual(formNames(html),["goal","industry","staff","role","horizon","records","budget"]);
  assert.match(html,/These answers do not change your process score/);
  for(const budget of ["under-1000","1000-2500","2500-5000","5000-plus","unsure"])assert.ok(html.includes(budget));
  assert.match(html,/not implementation/);
  assert.match(js,/data-request-review/);assert.match(js,/data-retry/);
});

await test("paid GapMap requests never render receipt-provided calendars and URL validation stays strict",()=>{
  const browser=browserContext();
  const booked=browser.reviewBlock({reviewSubmitted:true,reviewStatus:"received",qualified:true},calendarUrl);
  assert.match(booked,/Your GapMap request is saved/);
  for(const state of [
    {reviewSubmitted:true,reviewStatus:"not-received",qualified:true},
    {reviewSubmitted:true,qualified:true},
    {reviewSubmitted:true,reviewStatus:"received",qualified:false}
  ])assert.doesNotMatch(browser.reviewBlock(state,calendarUrl),/href="https:\/\/api\.leadconnectorhq\.com/,JSON.stringify(state));
  assert.doesNotMatch(browser.reviewBlock({reviewSubmitted:true,reviewStatus:"received",qualified:true},""),/Book my 15-minute/);
  assert.match(browser.reviewBlock({reviewSubmitted:true,reviewStatus:"not-received",qualified:true},calendarUrl),/We could not confirm your GapMap request/);
  assert.equal(browser.safeCalendarUrl(calendarUrl),calendarUrl);
  const directCalendar=calendarUrl.replace('/group/','/booking/');
  assert.equal(browser.safeCalendarUrl(directCalendar),directCalendar);
  for(const unsafe of ["","http://api.leadconnectorhq.com/widget/booking/AbCdEfGhIjKlMnOpQrSt","https://api.leadconnectorhq.com.evil.test/widget/booking/AbCdEfGhIjKlMnOpQrSt","https://evil.test/book","javascript:alert(1)"])assert.equal(browser.safeCalendarUrl(unsafe),"");
});

await test("client delivery keeps the full result and clears booking on failure",async()=>{
  const sent=[];
  const browser=browserContext(async(_url,options)=>{sent.push(JSON.parse(options.body));return new Response(JSON.stringify({ok:true,stored:true,assessmentVersion:assessment.ASSESSMENT_VERSION,fit:{status:"ready",reasons:[]},id:scoreBody().submissionId,stage:"score",score:67,dimensions:Object.fromEntries(dimensions.map(key=>[key,67])),qualified:false,bookingUrl:""}),{status:201})});
  const result={...scoreBody(),qualified:false,bookingUrl:""};
  await browser.sendLead(result,"score");
  assert.equal(sent[0].stage,"score");
  assert.equal(result.submissionStatus,"received");
  assert.equal(result.score,67);
  assert.equal(result.qualified,false);
  assert.equal(result.bookingUrl,"");
  browser.fetch=async()=>{throw new Error("Offline")};
  result.bookingUrl=calendarUrl;
  await browser.sendLead(result,"review");
  assert.equal(result.reviewStatus,"not-received");
  assert.equal(result.bookingUrl,"");
  assert.equal(result.score,67);
  assert.deepEqual(result.answers,Array(14).fill(2));
});

await test("successful review recovery clears stale score failure and score retry preserves booking",async()=>{
  let stage="review";
  const browser=browserContext(async()=>new Response(JSON.stringify(stage==="review"?{
    ok:true,stored:true,assessmentVersion:assessment.ASSESSMENT_VERSION,fit:{status:"ready",reasons:[]},id:scoreBody().submissionId,stage:"review",score:67,dimensions:Object.fromEntries(dimensions.map(key=>[key,67])),qualified:true,bookingUrl:calendarUrl
  }:{
    ok:true,stored:true,assessmentVersion:assessment.ASSESSMENT_VERSION,fit:{status:"ready",reasons:[]},id:scoreBody().submissionId,stage:"score",score:67,dimensions:Object.fromEntries(dimensions.map(key=>[key,67])),qualified:true,bookingUrl:"",notification:"duplicate"
  }),{status:201}));
  const result={...reviewBody(),submissionStatus:"not-received",reviewSubmitted:true,reviewStatus:"",qualified:false,bookingUrl:""};
  await browser.sendLead(result,"review");
  assert.equal(result.submissionStatus,"received","review upsert proves the contact record was received");
  assert.equal(result.reviewStatus,"received");
  assert.equal(result.qualified,true);
  assert.equal(result.bookingUrl,calendarUrl);
  stage="score";
  await browser.sendLead(result,"score");
  assert.equal(result.submissionStatus,"received");
  assert.equal(result.reviewStatus,"received");
  assert.equal(result.qualified,true,"late score retry must not erase review qualification");
  assert.equal(result.bookingUrl,calendarUrl,"late score retry must not erase review booking");
});

await test("unconfigured score and review submissions return 503 without a booking",async()=>{
  for(const body of [scoreBody(),reviewBody()]){
    const response=await post(body);
    assert.equal(response.status,503);
    assert.equal((await response.json()).bookingUrl,undefined);
  }
});

await test("email configuration alone can never acknowledge a durable lead",async()=>{
  const originalFetch=globalThis.fetch;
  let sends=0;
  try{
    globalThis.fetch=async()=>{sends++;return new Response(JSON.stringify({id:"test-email-receipt"}),{status:200})};
    for(const body of [scoreBody(),reviewBody()]){
      const response=await post(body,{RESEND_API_KEY:"test-only",LEAD_TO_EMAIL:"operator@example.com",LEAD_FROM_EMAIL:"Gaps2Gains <notify@example.com>",GHL_CALENDAR_URL:calendarUrl});
      assert.equal(response.status,503);
      const receipt=await response.json();
      assert.equal(receipt.ok,false);
      assert.equal(receipt.bookingUrl,undefined);
    }
    assert.equal(sends,0);
  }finally{globalThis.fetch=originalFetch}
});

await test("unconfirmed database writes fail closed without leaking error details",async()=>{
  const originalError=console.error;
  const errors=[];
  console.error=(...args)=>errors.push(args);
  try{
    for(const result of [undefined,{success:false},{success:true},{success:true,meta:{changes:-1}},new Error("private backend details")]){
      const db={prepare:()=>({bind:()=>({})}),batch:async()=>{if(result instanceof Error)throw result;return [result,result]}};
      const response=await post(reviewBody(),{LEADS_DB:db,GHL_CALENDAR_URL:calendarUrl});
      assert.equal(response.status,503);
      const receipt=await response.json();
      assert.equal(receipt.ok,false);
      assert.equal(receipt.bookingUrl,undefined);
      assert.ok(!JSON.stringify(receipt).includes("private backend details"));
    }
    assert.deepEqual(errors,Array(5).fill(["gapcheck_storage_failed"]));
  }finally{console.error=originalError}
});

await test("notification errors cannot discard an already stored lead",async()=>{
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const errors=[];
  console.error=(...args)=>errors.push(args);
  try{
    for(const failure of ["http","network"]){
      globalThis.fetch=async()=>{if(failure==="network")throw new Error("private provider details");return new Response("{}",{status:503})};
      const db=createDatabase();
      const response=await post(scoreBody(),{LEADS_DB:db,RESEND_API_KEY:"test-only",LEAD_TO_EMAIL:"operator@example.com",LEAD_FROM_EMAIL:"Gaps2Gains <notify@example.com>"});
      assert.equal(response.status,201);
      const receipt=await response.json();
      assert.equal(receipt.stored,true);
      assert.equal(receipt.notification,"failed");
      assert.equal(db.records.size,1);
      assert.equal(receipt.bookingUrl,"");
    }
    assert.equal(errors.length,2);for(const [event] of errors)assert.equal(JSON.parse(event).event,"gapcheck_notification_failed");
  }finally{globalThis.fetch=originalFetch;console.error=originalError}
});

await test("a successful HTTP response without the matching durable receipt remains a visible failure",async()=>{
  for(const receipt of [{},{ok:false},{ok:true,stored:false},{ok:true,stored:true,id:"another-lead",stage:"review"},{ok:true,stored:true,assessmentVersion:assessment.ASSESSMENT_VERSION,fit:{status:"ready",reasons:[]},id:scoreBody().submissionId,stage:"score"}]){
    const browser=browserContext(async()=>new Response(JSON.stringify(receipt),{status:201}));
    const result={...reviewBody(),bookingUrl:calendarUrl};
    await browser.sendLead(result,"review");
    assert.equal(result.reviewStatus,"not-received");
    assert.equal(result.bookingUrl,"");
    assert.equal(result.score,67);
    assert.deepEqual(result.answers,Array(14).fill(2));
  }
});

await test("score stage stores contact, fit and canonical score but never exposes booking",async()=>{
  const db=createDatabase();
  const body=scoreBody({profile:{email:" OWNER@EXAMPLE.COM "}});
  const response=await post(body,{LEADS_DB:db,GHL_CALENDAR_URL:calendarUrl});
  assert.equal(response.status,201);
  const receipt=await response.json();
  assert.equal(receipt.stage,"score");
  assert.equal(receipt.qualified,true);
  assert.equal(receipt.bookingUrl,"");
  assert.equal(receipt.score,67);
  assert.deepEqual(receipt.dimensions,Object.fromEntries(dimensions.map(key=>[key,67])));
  const stored=db.records.get(body.submissionId);
  assert.equal(stored[3],"owner@example.com");
  assert.equal(stored[4],"Example Co");
  assert.equal(stored[6],1);
  const payload=storedPayload(db,body.submissionId);
  assert.equal(payload.stage,"score");
  assert.equal(payload.profile.consent,true);
  assert.ok(!Number.isNaN(Date.parse(payload.profile.consentRecordedAt)));
});

await test("review upserts the same lead and a late score retry cannot overwrite it",async()=>{
  const db=createDatabase();
  const env={DB:db,GHL_CALENDAR_URL:calendarUrl};
  const score=scoreBody();
  await post(score,env);
  const duplicate=await post(score,env);
  assert.equal((await duplicate.json()).notification,"duplicate");
  const response=await post(reviewBody(),env);
  assert.equal(response.status,201);
  const receipt=await response.json();
  assert.equal(receipt.stage,"review");
  assert.equal(receipt.qualified,true);
  assert.equal(receipt.bookingUrl,calendarUrl);
  assert.equal(db.records.size,1);
  assert.equal(db.records.get(score.submissionId)[4],"Example Co");
  assert.equal(db.records.get(score.submissionId)[6],1);
  assert.equal(storedPayload(db,score.submissionId).stage,"review");
  assert.match(db.statements.filter(sql=>sql.startsWith("INSERT INTO leads")).at(-1),/ON CONFLICT\(id\) DO UPDATE/);
  await post(score,env);
  assert.equal(db.records.size,1);
  assert.equal(storedPayload(db,score.submissionId).stage,"review");
  assert.equal(db.records.get(score.submissionId)[6],1);
});

await test("a review can recover a missed score submission and revise fit in place",async()=>{
  const db=createDatabase();
  const env={LEADS_DB:db,GHL_CALENDAR_URL:calendarUrl};
  assert.equal((await post(reviewBody(),env)).status,201);
  const response=await post(reviewBody({profile:{budget:"under-1000"}}),env);
  const receipt=await response.json();
  assert.equal(receipt.qualified,false);
  assert.equal(receipt.bookingUrl,"");
  assert.equal(db.records.size,1);
  assert.equal(storedPayload(db,scoreBody().submissionId).profile.budget,"under-1000");
  assert.equal(db.records.get(scoreBody().submissionId)[6],0);
});

await test("every failed fit gate preserves the score and withholds booking",async()=>{
  const cases=[{role:"research"},{horizon:"later"},{horizon:"none"},{records:"no"},{budget:"under-1000"},{budget:"unsure"}];
  for(const profile of cases){
    const response=await post(reviewBody({profile}),{LEADS_DB:createDatabase(),GHL_CALENDAR_URL:calendarUrl});
    assert.equal(response.status,201,JSON.stringify(profile));
    const receipt=await response.json();
    assert.equal(receipt.score,67);
    assert.equal(receipt.qualified,false,JSON.stringify(profile));
    assert.equal(receipt.bookingUrl,"",JSON.stringify(profile));
  }
  const sponsor=await post(reviewBody({profile:{role:"sponsor",records:"partial"}}),{LEADS_DB:createDatabase(),GHL_CALENDAR_URL:calendarUrl});
  assert.equal((await sponsor.json()).qualified,true);
  const noCalendar=await post(reviewBody(),{LEADS_DB:createDatabase()});
  assert.equal((await noCalendar.json()).bookingUrl,"");
});

await test("both submission stages require name, email, role and consent",async()=>{
  for(const stage of ["score","review"])for(const field of ["name","email","role","consent"]){
    const body=reviewBody({stage});delete body.profile[field];const db=createDatabase();
    assert.equal((await post(body,{LEADS_DB:db})).status,400,stage+":"+field);
    assert.equal(db.records.size,0);db.close();
  }
});

await test("server rejects invalid stages, identity, consent, answers, score, and ids",async()=>{
  const invalid=[
    {stage:undefined},{stage:"booking"},{profile:{name:" "}},{profile:{email:"not-an-email"}},
    {profile:{consent:false}},{profile:{consent:"true"}},{answers:Array(13).fill(2)},
    {answers:[4,...Array(13).fill(2)]},{score:58},{score:67.5},{submissionId:"not-a-uuid"}
  ];
  for(const overrides of invalid){
    const response=await post(scoreBody(overrides),{LEADS_DB:createDatabase()});
    assert.equal(response.status,400,JSON.stringify(overrides));
  }
  assert.equal((await post(scoreBody(),{LEADS_DB:createDatabase()},{"content-type":"text/plain"})).status,415);
  assert.equal((await post(scoreBody(),{LEADS_DB:createDatabase()},{"content-length":"25001"})).status,413);
  const malformed=await onRequestPost({request:new Request("https://example.com/api/lead",{method:"POST",headers:{"content-type":"application/json"},body:"{"}),env:{LEADS_DB:createDatabase()}});
  assert.equal(malformed.status,400);
});

await test("server derives dimension scores instead of trusting submitted dimensions",async()=>{
  const response=await post(scoreBody({answers:[3,3,...Array(12).fill(0)],score:14,dimensions:{response:0,visibility:100}}),{LEADS_DB:createDatabase()});
  assert.equal(response.status,201);
  const receipt=await response.json();
  assert.equal(receipt.score,14);
  assert.equal(receipt.dimensions.response,100);
  for(const dimension of dimensions.slice(1))assert.equal(receipt.dimensions[dimension],0);
});

await test("notification failure without storage fails closed and duplicate scores do not notify twice",async()=>{
  const originalFetch=globalThis.fetch;
  const deliveries=[];
  try{
    globalThis.fetch=async(url,options)=>{deliveries.push({url,payload:JSON.parse(options.body)});return new Response(JSON.stringify({id:"test-email-receipt"}),{status:200})};
    const db=createDatabase();
    const env={LEADS_DB:db,RESEND_API_KEY:"test-only",LEAD_TO_EMAIL:"operator@example.com",LEAD_FROM_EMAIL:"Gaps2Gains <notify@example.com>",GHL_CALENDAR_URL:calendarUrl};
    await post(scoreBody(),env);
    await post(scoreBody(),env);
    assert.equal(deliveries.length,1);
    await post(reviewBody(),env);
    assert.equal(deliveries.length,2);
    assert.match(deliveries[0].payload.subject,/GapCheck lead/);
    assert.match(deliveries[1].payload.subject,/GapCheck scoping request/);
    globalThis.fetch=async()=>new Response("{}",{status:503});
    const failed=await post(reviewBody(),{RESEND_API_KEY:"test-only",LEAD_TO_EMAIL:"operator@example.com",LEAD_FROM_EMAIL:"Gaps2Gains <notify@example.com>",GHL_CALENDAR_URL:calendarUrl});
    assert.equal(failed.status,503);
    assert.equal((await failed.json()).bookingUrl,undefined);
  }finally{globalThis.fetch=originalFetch}
});
