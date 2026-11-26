import {deliverNotification, maintainLeads} from "./notifications.js";
import {checkContact, deliverContact} from "./contact.js";
import {ASSESSMENT_VERSION, QUESTIONS, PROFILE_OPTIONS, validAnswers, validFit, scoreAnswers, qualify, optionLabel} from "../shared/gapcheck.js";

const EVENTS=new Set(["page_view","gapcheck_start","gapcheck_complete","lead_captured","result_view","review_request","contact_click","booking_click","gapmap_view"]);
const PAGES=new Set(["index","gapcheck","results","gapmap","proof","case-studies","about","privacy","terms","call"]);
const SOURCES=new Set(["direct","linkedin","email","referral","other"]);

async function readBody(request, limit=25000) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) throw {status:415,error:"Invalid content type"};
  if (Number(request.headers.get("content-length")) > limit) throw {status:413,error:"Request too large"};
  const reader=request.body?.getReader();
  if (!reader) throw {status:400,error:"Invalid JSON"};
  const chunks=[]; let length=0;
  for (;;) {
    const {done,value}=await reader.read(); if(done)break;
    length+=value.byteLength;
    if(length>limit){await reader.cancel();throw {status:413,error:"Request too large"}}
    chunks.push(value);
  }
  const bytes=new Uint8Array(length);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  try{return JSON.parse(new TextDecoder().decode(bytes))}catch{throw {status:400,error:"Invalid JSON"}}
}
const shortText=(value,max,required=false)=>typeof value==="string"&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)&&(!required||value.trim().length>0);
function sameOrigin(request){
  const origin=request.headers.get("origin");
  return (!origin || origin===new URL(request.url).origin) && request.headers.get("sec-fetch-site")!=="cross-site";
}

export async function onRequestPost(context){
  const {request,env}=context;
  if(!sameOrigin(request))return json({ok:false,error:"Request origin is not allowed"},403);
  let body;
  try{body=await readBody(request)}catch(error){return json({ok:false,error:error.error||"Invalid request"},error.status||400)}
  const stage=body?.stage;
  if(stage!=="score"&&stage!=="review")return json({ok:false,error:"Invalid submission stage"},400);
  if(body.assessmentVersion!==ASSESSMENT_VERSION)return json({ok:false,error:"GapCheck has changed. Refresh the page and take the current check."},400);
  const profile=body?.profile;
  if(!profile||Array.isArray(profile)||typeof profile!=="object")return json({ok:false,error:"Invalid profile"},400);
  if(!shortText(profile.name,120,true)||!shortText(profile.email,200,true)||!shortText(profile.company??"",200)||!shortText(body.wish??"",600))return json({ok:false,error:"Invalid or overlong contact details"},400);
  if(profile.website)return json({ok:false,error:"Unable to accept this request"},400);
  const email=profile.email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n]/.test(profile.name+email+(profile.company||"")))return json({ok:false,error:"Invalid contact details"},400);
  if(!validFit(profile))return json({ok:false,error:"Choose your role before submitting."},400);
  if(profile.consent!==true)return json({ok:false,error:"Consent is required"},400);
  if(!validAnswers(body.answers))return json({ok:false,error:"Invalid answers"},400);
  const canonical=scoreAnswers(body.answers);
  if(!Number.isInteger(body.score)||body.score!==canonical.score)return json({ok:false,error:"Score does not match answers"},400);
  const submissionId=body.submissionId;
  if(typeof submissionId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId))return json({ok:false,error:"Invalid submission id"},400);
  const fit=qualify(profile);const qualified=fit.qualified;
  const db=env.DB||env.LEADS_DB;
  if(!db)return json({ok:false,error:"Lead storage is not configured"},503);
  const now=Date.now();const consentRecordedAt=new Date(now).toISOString();
  const cleanProfile={name:profile.name.trim(),email,company:(profile.company||"").trim(),consent:true,consentRecordedAt};
  for(const key of Object.keys(PROFILE_OPTIONS))cleanProfile[key]=profile[key];
  const answersText=QUESTIONS.map((q,i)=>`${q.q}\n${q.a[body.answers[i]]}`).join("\n\n");
  const fitText=Object.keys(PROFILE_OPTIONS).map(key=>`${key}: ${optionLabel(key,profile[key])}`).join("\n");
  const record={id:submissionId,created_at:consentRecordedAt,name:cleanProfile.name,email,company:cleanProfile.company,score:canonical.score,qualified,fitStatus:fit.status,fitReasons:fit.reasons,fitText,wish:(body.wish||"").trim(),answersText};
  const payload=JSON.stringify({assessmentVersion:ASSESSMENT_VERSION,submissionId,stage,...canonical,wish:record.wish,answers:body.answers,questionIds:QUESTIONS.map(q=>q.id),qualified,fit,profile:cleanProfile});
  let storage;
  try{
    if(!await allowRequest(request,db,now))return json({ok:false,error:"Too many requests. Please try again in a few minutes."},429,{"retry-after":"600"});
    const sql=stage==="review"?"INSERT INTO leads (id, created_at, name, email, company, score, qualified, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, email=excluded.email, company=excluded.company, score=excluded.score, qualified=excluded.qualified, payload=excluded.payload":"INSERT OR IGNORE INTO leads (id, created_at, name, email, company, score, qualified, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
    storage=await db.batch([
      db.prepare(sql).bind(record.id,record.created_at,record.name,email,record.company,record.score,qualified?1:0,payload),
      db.prepare("INSERT OR IGNORE INTO lead_notifications (id, lead_id, stage, detail, created_at) SELECT ?, ?, ?, ?, ? WHERE changes() > 0 AND json_extract((SELECT payload FROM leads WHERE id = ?), '$.stage') = ?").bind(submissionId+"/"+stage,submissionId,stage,JSON.stringify(record),now,submissionId,stage),
      db.prepare("SELECT payload FROM leads WHERE id = ?").bind(submissionId)
    ]);
    if(storage.length!==3||storage.some(result=>result?.success!==true||!Number.isInteger(result?.meta?.changes)||result.meta.changes<0))throw new Error("Storage acknowledgement missing");
    const stored=JSON.parse(storage[2].results?.[0]?.payload||"null");
    if(!stored)throw new Error("Stored lead missing");
    const matches=stored.assessmentVersion===ASSESSMENT_VERSION&&JSON.stringify(stored.answers)===JSON.stringify(body.answers)&&stored.wish===record.wish&&["name","email","company","consent",...Object.keys(PROFILE_OPTIONS)].every(key=>stored.profile?.[key]===cleanProfile[key]);
    if(!matches)return json({ok:false,error:"This reference belongs to different saved answers. Start a new GapCheck or contact Dwad."},409);
  }catch{
    console.error("gapcheck_storage_failed");
    return json({ok:false,error:"Lead storage could not be confirmed"},503);
  }
  let notification=storage[1].meta.changes?"queued":"duplicate";
  const notify=async()=>{try{return await deliverNotification(db,env,submissionId,stage,now)}catch{console.error(JSON.stringify({event:"notification_retry_pending",id:submissionId}));return "queued"}};
  if(context.waitUntil)context.waitUntil(notify());else if(storage[1].meta.changes||env.RESEND_API_KEY||env.GHL_API_TOKEN)notification=await notify();
  return json({ok:true,stored:true,id:record.id,stage,assessmentVersion:ASSESSMENT_VERSION,...canonical,qualified,fit,bookingUrl:stage==="review"&&qualified?safeCalendar(env.GHL_CALENDAR_URL):"",notification},201);
}


async function contactPost(request,env){
  if(!sameOrigin(request))return json({ok:false,error:"Request origin is not allowed"},403);
  let body;try{body=await readBody(request,8000)}catch(e){return json({ok:false,error:e.error||"Invalid request"},e.status||400)}
  const now=Date.now(),c=checkContact(body,now);
  if(c.spam)return json({ok:true});            // quietly accept bots, deliver nothing
  if(c.error)return json({ok:false,error:c.error},400);
  const db=env.DB||env.LEADS_DB;
  if(db&&!await allowRequest(request,db,now))return json({ok:false,error:"Too many requests. Please try again in a few minutes."},429,{"retry-after":"600"});
  try{await deliverContact(env,c,now)}catch{console.error(JSON.stringify({event:"contact_delivery_failed"}));return json({ok:false,error:"Your message didn't go through. Please try again, or use the Free Assessment."},502)}
  return json({ok:true});
}

async function allowRequest(request,db,now){
  // Cloudflare supplies this trusted header; local development never invents it.
  const ip=request.headers.get("cf-connecting-ip");if(!ip)return true;
  const bucket=Math.floor(now/600000);
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(bucket+":"+ip));
  const key=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  const row=await db.prepare("INSERT INTO request_limits (id, count, expires_at) VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET count = count + 1 RETURNING count").bind(key,now+1200000).first();
  return row.count<=12;
}
function safeCalendar(value){try{const url=new URL(value);return url.protocol==="https:"&&url.hostname==="api.leadconnectorhq.com"&&!url.username&&!url.password&&!url.port&&/^\/widget\/(booking|group)\/[A-Za-z0-9]{20}$/.test(url.pathname)?url.href:""}catch{return ""}}
function json(value,status=200,extra={}){return new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff",...extra}})}

function protectAsset(response,bookingFrame=false){
  const secured=new Response(response.body,response);
  secured.headers.set("content-security-policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"+(bookingFrame?"; frame-src https://api.leadconnectorhq.com":""));
  secured.headers.set("x-content-type-options","nosniff");
  secured.headers.set("referrer-policy","strict-origin-when-cross-origin");
  secured.headers.set("permissions-policy","camera=(), microphone=(), geolocation=()");
  // Unversioned modules must revalidate together with the current question schema.
  if(/text\/html|javascript/.test(secured.headers.get("content-type")||""))secured.headers.set("cache-control","no-store");
  return secured;
}

async function recordEvent(request,env){
  if(!sameOrigin(request))return json({ok:false},403);
  let body;try{body=await readBody(request,512)}catch{return json({ok:false},400)}
  if(!EVENTS.has(body?.event)||!PAGES.has(body?.page)||!SOURCES.has(body?.source))return json({ok:false},400);
  const db=env.DB||env.LEADS_DB;if(!db)return json({ok:false},503);
  // Aggregate counts only. Never store request headers, full URLs, IDs or PII.
  await db.prepare("INSERT INTO event_counts (day, event, page, source, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT(day, event, page, source) DO UPDATE SET count = count + 1").bind(new Date().toISOString().slice(0,10),body.event,body.page,body.source).run();
  return json({ok:true});
}
export default {
  async fetch(request,env,context){
    const url=new URL(request.url);
    if(["gaps2gains.com","www.gaps2gains.com"].includes(url.hostname)&&(url.protocol!=="https:"||url.hostname.startsWith("www."))){url.protocol="https:";url.hostname="gaps2gains.com";return Response.redirect(url.href,308)}
    if(url.pathname.startsWith("/api/")){
      if(request.method!=="POST")return json({ok:false,error:"Method not allowed"},405,{allow:"POST"});
      try{
        if(url.pathname==="/api/lead")return await onRequestPost({request,env,waitUntil:context?.waitUntil?promise=>context.waitUntil(promise):undefined});
        if(url.pathname==="/api/event")return await recordEvent(request,env);
        if(url.pathname==="/api/contact")return await contactPost(request,env);
        return json({ok:false,error:"Not found"},404);
      }catch{console.error(JSON.stringify({event:"api_unavailable"}));return json({ok:false,error:"Service temporarily unavailable"},503)}
    }
    const routes={"/":"index.html","/free-assessment":"gapcheck.html","/gapmap":"gapmap.html","/case-studies":"case-studies.html","/about":"about.html","/call":"call.html","/results":"results.html","/privacy":"privacy.html","/terms":"terms.html"};
    const legacy={"/index.html":"/","/index":"/","/gapcheck":"/free-assessment","/gapcheck/":"/free-assessment","/proof":"/case-studies","/proof.html":"/case-studies","/proof/":"/case-studies"};
    for(const [route,file] of Object.entries(routes)){
      if(route!=="/"){legacy["/"+file]=route;legacy[route+"/"]=route}
    }
    if(legacy[url.pathname]){url.pathname=legacy[url.pathname];return Response.redirect(url.href,308)}
    const asset=routes[url.pathname];
    if(asset){url.pathname="/"+asset;request=new Request(url,request)}
    return protectAsset(await env.ASSETS.fetch(request),asset==="call.html");
  },
  async scheduled(_controller,env){await maintainLeads(env)}
};
