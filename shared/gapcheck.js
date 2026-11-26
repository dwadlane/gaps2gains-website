// Outcome-led GapCheck. Keep browser and server scoring/qualification identical.
export const ASSESSMENT_VERSION = "outcomes-v2";
export const STORAGE_KEY = "g2g-result-v2";
export const QUESTIONS = [
  {id:"R1",d:"response",q:"When a new inquiry comes in, how reliably does someone respond?",a:["We lose track of some, or I'm honestly not sure what happens","It depends on who sees it and how busy they are","Most get a prompt reply, but we don't check consistently","We have a response standard and check that it is met"]},
  {id:"R2",d:"response",q:"What happens to inquiries that arrive when nobody is available?",a:["Some probably go unanswered, or I'm honestly not sure","Someone checks messages when they have time","They are captured, but the next step can be delayed","They are captured, assigned and followed through"]},
  {id:"F1",d:"followup",q:"After a quote, consultation or first conversation, what happens next?",a:["Follow-up is mostly left to memory","People keep their own reminders","There is a shared process, but some follow-ups are missed","Every open opportunity has an owner and a dated next step"]},
  {id:"F2",d:"followup",q:"Can you see where inquiries stop becoming paying customers?",a:["We don't track that","We know the total sales, but not where people drop out","We can see some stages, with gaps in the records","We track the stages and review where people drop out"]},
  {id:"A1",d:"admin",q:"How much of the team's week goes into repetitive admin?",a:["A large share, but we haven't measured it","Several recurring tasks take longer than they should","Some repeated work remains, and we know where","Very little avoidable admin remains; we review it regularly"]},
  {id:"A2",d:"admin",q:"How often does someone copy the same information between systems?",a:["It is part of almost every job","It happens several times a day","Only a few steps still need it","Key information moves without repeated manual entry"]},
  {id:"D1",d:"visibility",q:"Where do you look for the current status of a customer or piece of work?",a:["We ask around or search through messages","We check several places and piece it together","There is a main record, but it isn't always current","There is a reliable shared record with a clear owner"]},
  {id:"D2",d:"visibility",q:"How often do wrong or missing figures delay a decision?",a:["Regularly, or we can't tell which figures to trust","Sometimes; someone has to reconcile the figures first","Occasionally; most important figures have checks","Rarely; the figures are checked and kept current"]},
  {id:"P1",d:"ownership",q:"If you or a key person took a week off, what would happen to the work?",a:["Important work would stop or wait for us","The team would need to contact us frequently","Most work would continue, with a few exceptions","The team could carry on with clear responsibilities"]},
  {id:"P2",d:"ownership",q:"When work passes between people, how clear is the next step?",a:["It is often unclear who is responsible","People usually work it out, with some chasing","Responsibilities are written down but not always followed","The next step, owner and deadline are clear and checked"]},
  {id:"L1",d:"adoption",q:"When you introduce a better way of working, what usually happens?",a:["It rarely sticks, or we haven't tried","A few people adopt it; others return to the old way","Most use it, but some need more support","The team is supported and we check whether the change sticks"]},
  {id:"L2",d:"adoption",q:"How does the team learn to use the systems their work depends on?",a:["They mostly have to figure it out themselves","They ask whoever knows, when that person is available","They get an introduction and some written guidance","They practise real tasks, have guidance and can get help"]},
  {id:"V1",d:"measurement",q:"Before changing a process, do you measure what it costs in time or money?",a:["No; we mainly work from impressions","We make rough estimates, but keep little evidence","We have records for some important processes","We record a starting point and how we will measure improvement"]},
  {id:"V2",d:"measurement",q:"When you spend money on a new tool or process, how do you check it helped?",a:["We don't usually check","We ask whether it feels better","We compare some results, but not consistently","We compare results with the starting point and review the cost"]}
];
export const LABELS = {response:"Inquiry response",followup:"Sales follow-through",admin:"Admin workload",visibility:"Business visibility",ownership:"Ownership and handoffs",adoption:"Team adoption",measurement:"Measuring the return"};
export const MOVES = {
  response:"Trace a recent week's inquiries. Check when each arrived, when someone replied and whether a next step was agreed.",
  followup:"Review recent open quotes or opportunities. Check whether each has an owner, a next step and a reason if it stalled.",
  admin:"Pick one task the team repeats every week. Measure the time, the re-entry and the corrections before choosing what to change.",
  visibility:"Choose one decision that takes too much searching. Identify the records it needs and who is responsible for keeping them current.",
  ownership:"Follow one job from start to finish. Mark where it waits for a person, a decision or a missing handoff.",
  adoption:"Choose one task the team struggles with. Check whether the issue is the process, the tool or the support people need to use it.",
  measurement:"Choose one improvement you are considering. Record today's time, cost or conversion rate and how you would check the difference."
};
export const PROFILE_OPTIONS = {
  industry:[["moving","Moving, relocation or storage"],["clinic","Clinic or healthcare practice"],["dental","Dental practice"],["property","Real estate or property"],["services","Other service business"],["other","Another industry"]],
  staff:[["solo","Just me"],["2-9","2 to 9 people"],["10-30","10 to 30 people"],["31-100","31 to 100 people"],["101+","More than 100 people"]],
  goal:[["revenue","Convert more inquiries into revenue"],["capacity","Reduce admin and give the team time back"],["visibility","Reduce errors, delays and owner dependence"],["team","Help the team adopt better ways of working"]],
  role:[["decision","I can approve the work and budget"],["sponsor","I can involve the person who approves it"],["research","I am researching without an internal sponsor yet"]],
  horizon:[["30","Within 30 days"],["90","Within 90 days"],["later","Later this year"],["none","Exploring, with no date in mind"]],
  records:[["yes","Yes, we have usable records"],["partial","Some, but there are gaps"],["no","Not yet, or I am unsure"]],
  budget:[["under-1000","Less than US$1,000"],["1000-2500","US$1,000 to US$2,500"],["2500-5000","US$2,500 to US$5,000"],["5000-plus","US$5,000 or more"],["unsure","Not set yet; I need to understand the value"]]
};
export function validAnswers(answers){return Array.isArray(answers)&&answers.length===QUESTIONS.length&&answers.every(value=>Number.isInteger(value)&&value>=0&&value<=3)}
export function validFit(profile){return !!profile&&Object.entries(PROFILE_OPTIONS).every(([key,options])=>(key!=="role"&&profile[key]===undefined)||options.some(([value])=>value===profile[key]))}
export function scoreAnswers(answers){
  if(!validAnswers(answers))throw new Error("Invalid answers");
  const values=[0,33,67,100];
  const dimensions=Object.fromEntries(Object.keys(LABELS).map(d=>[d,Math.round(QUESTIONS.reduce((sum,q,i)=>sum+(q.d===d?values[answers[i]]:0),0)/2)]));
  return {score:Math.round(Object.values(dimensions).reduce((a,b)=>a+b,0)/7),dimensions};
}
export function qualify(profile){
  // These are self-reported scoping signals, never an acceptance or a price quote.
  const reasons=[];
  for(const key of ["budget","horizon","role","records"])if(profile[key]===undefined)reasons.push(`${key}_not_supplied`);
  if(profile.budget==="under-1000")reasons.push("budget_below_range");
  if(["later","none"].includes(profile.horizon))reasons.push("timing_later");
  if(profile.budget==="unsure")reasons.push("budget_to_clarify");
  if(profile.role==="research")reasons.push("decision_maker_needed");
  if(profile.records==="no")reasons.push("records_to_clarify");
  const status=reasons.some(r=>["budget_below_range","timing_later"].includes(r))?"later":reasons.length?"clarify":"ready";
  return {status,reasons,qualified:status==="ready"};
}
export function optionLabel(key,value){return PROFILE_OPTIONS[key]?.find(([id])=>id===value)?.[1]||"Not supplied"}
