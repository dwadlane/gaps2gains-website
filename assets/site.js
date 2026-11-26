// Keep older biography bookmarks useful after separating About from Case Studies.
if(typeof window!=="undefined" && location.pathname==="/case-studies" && location.hash==="#background"){
  location.replace("/about"+location.search+"#background");
}
(function(){
  const root=document.documentElement;
  const readPreference=key=>{try{return localStorage.getItem(key)}catch{return null}};
  const savePreference=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
  const theme=readPreference("g2g-theme");
  const savedTheme=["light","dark"].includes(theme)?theme:null;
  if(savedTheme)root.dataset.theme=savedTheme;
  const storedStyle=readPreference("g2g-style");
  const savedStyle=["default","context"].includes(storedStyle)?storedStyle:"default";
  if(storedStyle!==savedStyle)savePreference("g2g-style",savedStyle);
  if(savedStyle)root.dataset.style=savedStyle;
  let scale=Math.min(1.5,Math.max(.9,parseFloat(readPreference("g2g-scale"))||1.1));
  const applyScale=()=>root.style.setProperty("--text-scale",String(scale));
  applyScale();
  document.querySelectorAll("[data-theme-toggle]").forEach(b=>b.addEventListener("click",()=>{
    const current=root.dataset.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
    root.dataset.theme=current==="dark"?"light":"dark";
    savePreference("g2g-theme",root.dataset.theme);
  }));
  document.querySelectorAll("[data-scale]").forEach(b=>b.addEventListener("click",()=>{
    scale=Math.min(1.5,Math.max(.9,Math.round((scale+Number(b.dataset.scale))*10)/10));
    savePreference("g2g-scale",String(scale));applyScale();
  }));
  const menu=document.querySelector("[data-menu]");
  const links=document.querySelector("[data-nav-links]");
  const currentPage=location.pathname.replace(/\.html$/, "").replace(/\/$/, "")||"/";
  links?.querySelectorAll("a").forEach(link=>{if(link.getAttribute("href").replace(/\.html$/, "")===currentPage)link.setAttribute("aria-current","page")});
  if(menu&&links){
    links.id=links.id||"primary-links";menu.setAttribute("aria-controls",links.id);
    const setMenu=open=>{links.classList.toggle("open",open);menu.setAttribute("aria-expanded",String(open));menu.setAttribute("aria-label",open?"Close menu":"Open menu")};
    menu.addEventListener("click",()=>setMenu(!links.classList.contains("open")));
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&links.classList.contains("open")){setMenu(false);menu.focus()}});
    document.addEventListener("click",event=>{if(!links.contains(event.target)&&!menu.contains(event.target))setMenu(false)});
    links.querySelectorAll("a").forEach(link=>link.addEventListener("click",()=>setMenu(false)));
  }
  document.querySelectorAll("[data-scale]").forEach(button=>{if(!button.hasAttribute("aria-label"))button.setAttribute("aria-label",Number(button.dataset.scale)>0?"Increase text size":"Decrease text size")});
  const markStyle=style=>document.querySelectorAll("[data-style-choice]").forEach(button=>{const active=button.dataset.styleChoice===style;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active))});
  markStyle(savedStyle||"default");
  document.querySelectorAll("[data-style-choice]").forEach(b=>b.addEventListener("click",()=>{
    root.dataset.style=b.dataset.styleChoice;
    savePreference("g2g-style",b.dataset.styleChoice);
    markStyle(b.dataset.styleChoice);
  }));
  document.querySelectorAll("[data-year]").forEach(x=>x.textContent=String(new Date().getFullYear()));
})();

// Anonymous, same-origin counters. Fixed categories only, no cookies or visitor ID.
if(typeof window!=="undefined" && typeof fetch==="function"){
  const page=location.pathname.split("/").pop().replace(".html","")||"index";
  const allowed=new Set(["page_view","gapcheck_start","gapcheck_complete","lead_captured","result_view","review_request","contact_click","booking_click","gapmap_view"]);
  let source="direct";
  try{
    const incoming=new URLSearchParams(location.search).get("utm_source");
    const saved=sessionStorage.getItem("g2g-source");
    if(incoming)source=/linkedin/i.test(incoming)?"linkedin":/email|newsletter/i.test(incoming)?"email":"other";
    else if(["direct","linkedin","email","referral","other"].includes(saved))source=saved;
    else if(document.referrer){const from=new URL(document.referrer);if(from.origin!==location.origin)source=from.hostname.endsWith("linkedin.com")?"linkedin":"referral"}
    sessionStorage.setItem("g2g-source",source);
  }catch{}
  window.G2G={track(event){
    if(!allowed.has(event)||!["index","gapcheck","gapmap","proof","case-studies","about","results","privacy","terms","call"].includes(page))return;
    fetch("/api/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({event,page,source}),keepalive:true}).catch(()=>{});
  }};
  window.G2G.track("page_view");
  if(page==="gapmap")window.G2G.track("gapmap_view");
  document.querySelectorAll("[data-track]").forEach(link=>link.addEventListener("click",()=>window.G2G.track(link.dataset.track)));
}
