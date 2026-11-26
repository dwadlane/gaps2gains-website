import {ASSESSMENT_VERSION, STORAGE_KEY, QUESTIONS, LABELS, MOVES, PROFILE_OPTIONS, validAnswers, validFit, scoreAnswers, optionLabel} from "../shared/gapcheck.js";

const DISCOVERY_URL="/call";

const state={i:0,answers:Array(QUESTIONS.length).fill(null),wish:"",profile:{}};
const shell=document.querySelector("[data-assessment]");
let editCapture=null;
function focusHeading(root){const heading=root.querySelector("h2");if(!heading)return;heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start",behavior:"instant"})}
if(shell){
  const qbox=shell.querySelector("[data-question]"),progress=shell.querySelector("[data-progress]"),copy=shell.querySelector("[data-progress-copy]");
  function render(focus=false){
    const total=QUESTIONS.length+2,q=QUESTIONS[state.i];
    const percentage=Math.round(state.i/total*100);progress.style.width=percentage+"%";progress.parentElement.setAttribute("aria-valuenow",String(percentage));
    copy.textContent=q?"Business question "+(state.i+1)+" of "+QUESTIONS.length:state.i===QUESTIONS.length?"Business context and fit":"Your details and result";
    if(q){
      qbox.innerHTML='<div class="question active"><span class="eyebrow">'+LABELS[q.d]+'</span><h2>'+q.q+'</h2><div class="options" role="group" aria-label="Choose one answer">'+q.a.map((text,j)=>'<button class="option '+(state.answers[state.i]===j?'selected':'')+'" data-answer="'+j+'" aria-pressed="'+(state.answers[state.i]===j)+'">'+text+'</button>').join("")+'</div><div class="question-controls"><button class="button button-secondary" data-back '+(state.i===0?'disabled':'')+'>Back</button><button class="button button-primary" data-next '+(state.answers[state.i]===null?'disabled':'')+'>Continue</button></div></div>';
      qbox.querySelectorAll("[data-answer]").forEach(button=>button.addEventListener("click",()=>{
        if(state.i===0&&state.answers[0]===null)track("gapcheck_start");state.answers[state.i]=Number(button.dataset.answer);
        qbox.querySelectorAll("[data-answer]").forEach(option=>{const selected=option===button;option.classList.toggle("selected",selected);option.setAttribute("aria-pressed",String(selected))});qbox.querySelector("[data-next]").disabled=false;
      }));
      qbox.querySelector("[data-next]").addEventListener("click",()=>{if(state.answers[state.i]!==null){state.i++;render(true)}});
    }else if(state.i===QUESTIONS.length){
      qbox.innerHTML=fitForm();restoreFields(qbox.querySelector("[data-fit-form]"),state.profile);qbox.querySelector("[data-wish]").value=state.wish;
      qbox.querySelectorAll("select").forEach(field=>{const show=()=>{const text=field.nextElementSibling;text.textContent=optionLabel(field.name,field.value);text.hidden=!field.value};show();field.addEventListener("change",show)});
      qbox.querySelector("[data-fit-form]").addEventListener("submit",event=>{event.preventDefault();state.profile={...state.profile,...Object.fromEntries(new FormData(event.currentTarget).entries())};state.wish=qbox.querySelector("[data-wish]").value.trim();if(!validFit(state.profile))return;state.i++;render(true)});
    }else{
      qbox.innerHTML=contactForm();restoreFields(qbox.querySelector("[data-contact-form]"),state.profile);
      qbox.querySelector("[data-contact-form]").addEventListener("submit",async event=>{
        event.preventDefault();const button=event.currentTarget.querySelector('[type="submit"]');if(button.disabled)return;button.disabled=true;
        const fields=Object.fromEntries(new FormData(event.currentTarget).entries());state.profile={...state.profile,name:fields.name?.trim(),email:fields.email?.trim(),company:fields.company?.trim(),consent:fields.consent==="on"};
        if(!validContact(state.profile)){button.disabled=false;qbox.querySelector("[data-contact-error]").textContent="Enter your name, company and a valid work email, and agree to the privacy notice before continuing.";return}
        const data=createLocalResult(state.answers,state.wish,state.profile);track("gapcheck_complete");saveResult(data);
        await capture(data,qbox);
        if(data.submissionStatus==="received"){progress.style.width="100%";progress.parentElement.setAttribute("aria-valuenow","100");copy.textContent="Your GapCheck result"}
      });
    }
    qbox.querySelector("[data-back]")?.addEventListener("click",()=>{
      if(state.i===0)return;
      const form=qbox.querySelector("[data-fit-form]")||qbox.querySelector("[data-contact-form]");
      if(form){const fields=Object.fromEntries(new FormData(form).entries());state.profile={...state.profile,...fields};if(state.i===QUESTIONS.length)state.wish=qbox.querySelector("[data-wish]").value.trim()}
      state.i--;render(true);
    });
    if(focus)focusHeading(qbox);
  }
  editCapture=data=>{state.answers=[...data.answers];state.wish=data.wish;state.profile={...data.profile};state.i=QUESTIONS.length;render(true)};
  let pending=null;try{pending=JSON.parse(sessionStorage.getItem(STORAGE_KEY)||"null")}catch{}
  if(validSavedResult(pending)&&pending.submissionStatus!=="received")renderCaptureFailure(pending,qbox);else render();
}
const resultRoot=document.querySelector("[data-results]");
if(resultRoot){
  let data=null;try{data=JSON.parse(sessionStorage.getItem(STORAGE_KEY)||"null")}catch{}
  if(!validSavedResult(data))resultRoot.innerHTML='<div class="panel"><h2>Take the current GapCheck to see your result.</h2><p class="sub">There is no current result in this browser session. Older AI-readiness results use different questions and cannot be compared with this check.</p><div class="actions"><a class="button button-primary" href="/gapcheck">Start the free GapCheck</a></div></div>';
  else if(data.submissionStatus!=="received")renderCaptureFailure(data,resultRoot);
  else{renderResult(data,resultRoot);track("result_view")}
}
function selectField(key,label,help=""){
  return '<div class="field"><label for="'+key+'">'+label+'</label>'+(help?'<p class="fine" id="'+key+'-help">'+help+'</p>':'')+'<select id="'+key+'" name="'+key+'" required'+(help?' aria-describedby="'+key+'-help"':'')+'><option value="">Choose an answer</option>'+PROFILE_OPTIONS[key].map(([value,text])=>'<option value="'+value+'">'+text+'</option>').join("")+'</select><p class="fine selected-choice" aria-hidden="true" hidden></p></div>';
}
function fitForm(){
  return '<div class="question active"><h2>What would make this worth doing?</h2><p class="sub">A few details help me understand your priorities and whether a paid GapMap could be a fit. These answers do not change your process score. All selections are required.</p><form class="lead-form" data-fit-form>'+
    selectField("goal","Your main priority")+selectField("industry","Your industry")+selectField("staff","How many people work in the business?")+selectField("role","Your part in the decision")+selectField("horizon","When would you want to act?")+selectField("records","Are there records we could use to check the problem?","For example, inquiry logs, job records or time spent. Do not upload records here.")+
    '<div class="field full">'+selectField("budget","What budget could you consider for the paid GapMap?","GapMap is US$1,000 to US$5,000, depending on scope. This is the diagnosis and plan, not implementation. Your answer is not a commitment.")+'</div>'+
    '<div class="field full"><label for="wish">If you could fix one thing about how the business runs, what would it be? <span class="fine">Optional</span></label><p class="fine" id="wish-help">Think about the result, not the software. What would change, and what would that be worth in time or money? Do not include customer, patient or confidential records.</p><textarea id="wish" data-wish maxlength="600" aria-describedby="wish-help"></textarea></div>'+
    '<div class="field full question-controls"><button type="button" class="button button-secondary" data-back>Back</button><button class="button button-primary" type="submit">Continue to my details</button></div></form></div>';
}
function contactForm(){
  return '<div class="question active"><h2>Your details, then your result.</h2><p class="sub">Enter your name, work email and company to see your full GapCheck. I will receive your answers and may contact you about the problem you want to solve. No purchase or newsletter subscription.</p><form class="lead-form" data-contact-form>'+
    '<div class="field"><label for="name">Name</label><input id="name" name="name" autocomplete="name" maxlength="120" required></div><div class="field"><label for="email">Work email</label><input id="email" name="email" type="email" autocomplete="email" maxlength="200" required></div><div class="field full"><label for="company">Company</label><input id="company" name="company" autocomplete="organization" maxlength="200" required></div>'+
    '<div class="field full"><label class="checkbox-label"><input type="checkbox" name="consent" required><span>I agree to the <a href="/privacy" target="_blank" rel="noopener">Privacy Notice</a> and to Gaps2Gains using these details to assess fit and contact me about my inquiry.</span></label><p class="fine">Identifiable responses are retained for up to 12 months. You can request deletion. Your result appears here after your details are saved; it is not sent by email.</p></div>'+
    '<p class="field full fine" data-contact-error role="alert"></p><div class="field full question-controls"><button type="button" class="button button-secondary" data-back>Back</button><button class="button button-primary" type="submit">Get my GapCheck result</button></div></form></div>';
}
function restoreFields(form,profile){form?.querySelectorAll("[name]").forEach(field=>{if(field.name==="consent")field.checked=profile.consent===true||profile.consent==="on";else field.value=profile[field.name]||""})}
function validContact(profile){return typeof profile?.name==="string"&&!!profile.name.trim()&&typeof profile.company==="string"&&!!profile.company.trim()&&typeof profile.email==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)&&profile.consent===true&&validFit(profile)}
function createLocalResult(answers,wish="",profile={}){return {assessmentVersion:ASSESSMENT_VERSION,submissionId:crypto.randomUUID(),...scoreAnswers(answers),answers:[...answers],wish,profile,qualified:false,reviewSubmitted:false,createdAt:new Date().toISOString()}}
function saveResult(data){try{data.storageUnavailable=false;sessionStorage.setItem(STORAGE_KEY,JSON.stringify(data));return true}catch{data.storageUnavailable=true;return false}}
async function capture(data,root){
  root.innerHTML='<div class="question" aria-busy="true"><h2>Saving your GapCheck...</h2><p class="sub">Your result will appear here once your answers and contact details are saved.</p></div>';
  await sendLead(data,"score");const saved=saveResult(data);
  if(data.submissionStatus!=="received"){renderCaptureFailure(data,root);return}
  if(shell){const progress=shell.querySelector("[data-progress]");progress.style.width="100%";progress.parentElement.setAttribute("aria-valuenow","100");shell.querySelector("[data-progress-copy]").textContent="Your GapCheck result"}
  if(saved)try{window.history.replaceState(null,"","/results")}catch{}
  document.title="Your GapScore | Gaps2Gains";root.setAttribute("data-results","");renderResult(data,root);track("result_view");focusHeading(root);
}
function renderCaptureFailure(data,root){
  const rejected=data.deliveryStatus===400,conflict=data.deliveryStatus===409;
  const action=rejected&&editCapture?'<button class="button button-primary" data-edit-capture>Review my details</button>':conflict?'<button class="button button-primary" data-new-check>Start a new GapCheck</button>':'<button class="button button-primary" data-retry>Retry and get my result</button>';
  const explanation=rejected?"The service did not accept these details. Your answers are still here; review the details before sending again.":conflict?"This reference already has different saved answers. That record has not been changed. Start a new check or contact Dwad for help.":"Your answers are still here. Check your connection and retry the same submission. A retry will not create a second lead.";
  root.innerHTML='<div class="question delivery-alert" role="alert"><h2>We could not confirm that your GapCheck was saved.</h2><p>'+explanation+'</p><p class="fine">'+escapeText(data.deliveryError||"No result or booking has been confirmed.")+'</p><div class="actions">'+action+'</div><p class="fine">Still stuck? <a href="mailto:dwad@gaps2gains.com?subject=GapCheck%20submission%20help">Contact Dwad</a>.</p></div>';
  root.querySelector("[data-edit-capture]")?.addEventListener("click",()=>editCapture(data));
  root.querySelector("[data-new-check]")?.addEventListener("click",()=>{try{sessionStorage.removeItem(STORAGE_KEY)}catch{}location.href="/gapcheck"});
  root.querySelector("[data-retry]")?.addEventListener("click",async event=>{if(event.currentTarget.disabled)return;event.currentTarget.disabled=true;await capture(data,root)});focusHeading(root);
}
function renderResult(data,root=resultRoot){
  if(data.submissionStatus!=="received"){renderCaptureFailure(data,root);return}
  const sorted=Object.entries(data.dimensions).sort((a,b)=>a[1]-b[1]);
  const bands=data.score<40?["Work depends on workarounds","Your answers point to several places where clearer ownership, records or follow-through could help. Check the underlying work before choosing a solution."]:data.score<70?["Some gaps to investigate","Parts of the business run consistently. The areas below are useful places to check for lost opportunities, repeated work or delays."]:["More consistent foundations","Your answers suggest many basics are in place. Look for a specific bottleneck worth improving rather than assuming you need more software."];
  const preferred={revenue:["response","followup"],capacity:["admin","ownership"],visibility:["visibility","ownership"],team:["adoption","ownership"]}[data.profile.goal];
  const first=sorted.find(([dimension])=>preferred.includes(dimension))[0];
  const priority=data.wish?'<blockquote class="priority-quote">'+escapeText(data.wish)+'</blockquote>':"";
  root.innerHTML='<div class="panel result-priority"><h2>What you want to improve</h2><p class="section-lead">'+optionLabel("goal",data.profile.goal)+'</p>'+priority+'<p><strong>A useful first check:</strong> '+MOVES[first]+'</p></div>'+
    '<div class="result-grid"><div class="result-score"><h2>Your GapScore</h2><b>'+data.score+'</b><div class="band">out of 100 · '+bands[0]+'</div><p class="sub">'+bands[1]+'</p><p class="fine">Higher scores mean more consistent processes across these seven areas. This is a self-reported snapshot, not a revenue estimate, benchmark or independent diagnosis. Budget and company size do not affect it.</p></div><div class="panel"><h2>Seven areas of your business</h2><div class="bars">'+Object.entries(data.dimensions).map(([key,value])=>'<div class="bar"><label>'+LABELS[key]+'</label><i style="--v:'+value+'%" aria-hidden="true"></i><span>'+value+'</span></div>').join("")+'</div></div></div>'+
    '<div class="panel"><h2>'+(data.score===100?"Checks to keep in place":"Two areas to investigate")+'</h2><div class="constraint-grid">'+sorted.slice(0,2).map(([dimension])=>'<div class="constraint"><h3>'+LABELS[dimension]+'</h3><p>'+MOVES[dimension]+'</p>'+signalEvidence(dimension,data)+'</div>').join("")+'</div><p class="fine">These are the two lowest scores in your answers, not proof of the biggest financial opportunity. Equal scores appear in question order. GapMap checks what is true and worth acting on.</p></div>'+
    discoveryBlock()+'<div class="result-art-strip"><img src="assets/illustrations/find-the-gap-600.jpg" width="600" height="400" alt="Illustration of a missing handoff being brought into focus." loading="lazy" decoding="async"><p>A starting point, not the whole picture.<br><strong>GapMap turns the investigation into your GainPlan.</strong><br>Your roadmap. Yours to keep.</p></div><div class="result-actions">'+reviewBlock(data,safeCalendarUrl(data.bookingUrl))+'<div class="actions"><button class="button button-secondary" data-print>Save or print result</button><a class="button button-secondary" href="/gapmap">Explore the paid GapMap</a></div><p class="fine">'+(data.storageUnavailable?"This browser cannot keep your result. Save or print it before leaving this page.":"This result stays in this browser session. Save a copy before closing it.")+'</p></div>';
  root.querySelector("[data-print]").addEventListener("click",()=>window.print());
  root.querySelector("[data-discovery-link]")?.addEventListener("click",()=>track("booking_click"));
  root.querySelector("[data-booking-link]")?.addEventListener("click",()=>track("booking_click"));
  root.querySelector("[data-contact-link]")?.addEventListener("click",()=>track("contact_click"));
  root.querySelector("[data-request-review]")?.addEventListener("click",async event=>{if(event.currentTarget.disabled)return;event.currentTarget.disabled=true;event.currentTarget.textContent="Saving your request...";data.reviewSubmitted=true;await sendLead(data,"review");saveResult(data);renderResult(data,root);focusHeading(root)});
}
function discoveryBlock(){
  return '<div class="panel included-discovery"><h2>Your discovery call is included.</h2><p>Book 15 minutes with Dwad to go over your GapCheck results, talk through what stands out and discuss your next step. Free, with no obligation to buy.</p><div class="actions"><a class="button button-primary" href="'+DISCOVERY_URL+'" target="_blank" rel="noopener noreferrer" data-discovery-link>Book my 15-minute discovery call</a></div><p class="fine">Use the same email as your GapCheck so we can find your results. Your appointment is confirmed when you complete the calendar booking.</p></div>';
}
function reviewBlock(data,calendar){
  const status=data.fit?.status||"clarify";
  if(data.reviewStatus==="not-received")return '<div class="callout" role="alert"><h2>We could not confirm your GapMap request.</h2><p>Your GapCheck is saved. No booking has been made here. Retry to check the same request.</p><button class="button button-secondary" data-request-review>Retry GapMap request</button></div>';
  if(data.reviewStatus==="received"){
    return '<div class="callout"><h2>Your GapMap request is saved.</h2><p>I’ll review your answers and the fit for paid work. Your included discovery call is available above. No booking has been created by this request.</p></div>';
  }
  const copy=status==="ready"?["Want to explore a paid GapMap?","We can discuss the problem, scope and fit in your included discovery call."]:status==="later"?["A paid GapMap may be a later step.","Your current budget or timing may not suit paid work yet. Your free discovery call is still included."]:["A few details need a closer look.","An undecided budget, missing records or an internal approval may affect paid work. We can discuss them in your included discovery call."];
  return '<div class="panel review-panel"><h2>'+copy[0]+'</h2><p class="sub">'+copy[1]+'</p><p><strong>GapMap: US$1,000 to US$5,000.</strong> Includes your GainPlan, a practical roadmap that is yours to keep and use with your team or another provider. Scope and fee agreed before paid work. Implementation and training are separate.</p><div class="actions"><button class="button button-secondary" data-request-review>Ask Dwad about a paid GapMap</button></div><p class="fine">Optional. This sends your request; it does not book a call or commit you to paid work.</p></div>';
}
async function sendLead(result,stage){
  const payload={assessmentVersion:ASSESSMENT_VERSION,submissionId:result.submissionId,stage,score:result.score,answers:result.answers,wish:result.wish,profile:result.profile};
  result.deliveryStatus=0;result.deliveryError="";
  try{
    const response=await fetch("/api/lead",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
    result.deliveryStatus=response.status;
    if(!response.ok){result.deliveryError=response.status===429?"Please wait a few minutes before trying again.":response.status===400?"Check the contact and business details. If the check has been updated, reload this page to get the current questions.":response.status===409?"Start again with a new reference; the saved lead will stay unchanged.":"The service may be temporarily unavailable. Please try again.";throw new Error("Not confirmed")}
    const receipt=await response.json(),canonical=scoreAnswers(result.answers);
    if(receipt.ok!==true||receipt.stored!==true||receipt.id!==result.submissionId||receipt.stage!==stage||receipt.assessmentVersion!==ASSESSMENT_VERSION||receipt.score!==canonical.score||!Object.entries(canonical.dimensions).every(([key,value])=>receipt.dimensions?.[key]===value)||!["ready","clarify","later"].includes(receipt.fit?.status))throw new Error("Receipt not confirmed");
    result.receiptId=receipt.id;result.fit=receipt.fit;result.qualified=receipt.qualified===true&&receipt.fit.status==="ready";result.submissionStatus="received";result.deliveryError="";
    if(stage==="review"){result.reviewStatus="received";result.bookingUrl=result.qualified?safeCalendarUrl(receipt.bookingUrl):"";track("review_request")}else track("lead_captured");
    return true;
  }catch{}
  result.bookingUrl="";if(stage==="review")result.reviewStatus="not-received";else result.submissionStatus="not-received";
  return false;
}
function signalEvidence(dimension,data){return '<ul class="answer-evidence">'+QUESTIONS.map((question,index)=>({question,index})).filter(({question})=>question.d===dimension).map(({question,index})=>'<li><span>'+question.q+'</span><strong>'+question.a[data.answers[index]]+'</strong></li>').join("")+'</ul>'}
function safeCalendarUrl(value){try{const url=new URL(value);return url.protocol==="https:"&&url.hostname==="api.leadconnectorhq.com"&&!url.username&&!url.password&&!url.port&&/^\/widget\/(booking|group)\/[A-Za-z0-9]{20}$/.test(url.pathname)?url.href:""}catch{return ""}}
function escapeText(value){const element=document.createElement("div");element.textContent=String(value);return element.innerHTML}
function track(event){if(typeof window!=="undefined")window.G2G?.track(event)}
function validSavedResult(data){
  if(!data||data.assessmentVersion!==ASSESSMENT_VERSION||!validAnswers(data.answers)||!validContact(data.profile)||typeof data.submissionId!=="string"||typeof data.wish!=="string"||data.wish.length>600)return false;
  if(data.submissionStatus==="received"&&(data.receiptId!==data.submissionId||!["ready","clarify","later"].includes(data.fit?.status)))return false;
  Object.assign(data,scoreAnswers(data.answers));return true;
}
