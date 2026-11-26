// Keep the selected role in reach on narrow screens without auto-cycling.
document.querySelectorAll('.gb-tabs [role=tab]').forEach(tab=>{
 const reveal=()=>{if(matchMedia('(max-width:860px)').matches){const list=tab.parentElement;list.scrollTo({left:tab.offsetLeft-list.offsetLeft-14,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}};
 tab.addEventListener('click',reveal);
 tab.addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){const selected=tab.parentElement.querySelector('[aria-selected=true]');selected?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}});
});
// Jessica's spoken introduction. Plays only when asked.
const intro=document.getElementById('jessica-intro'),play=document.querySelector('.gb-play');
if(intro&&play){
 const label=play.querySelector('span'),time=play.querySelector('.gb-play-time');
 const set=on=>{play.setAttribute('aria-pressed',String(on));label.textContent=on?'Pause Jessica':'Hear Jessica Introduce The Team'};
 play.addEventListener('click',()=>intro.paused?intro.play().catch(()=>set(false)):intro.pause());
 intro.addEventListener('play',()=>set(true));intro.addEventListener('pause',()=>set(false));
 intro.addEventListener('ended',()=>{intro.currentTime=0;time.textContent='1 min'});
 intro.addEventListener('timeupdate',()=>{const left=Math.round(intro.duration-intro.currentTime);if(isFinite(left))time.textContent=`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`});
 intro.addEventListener('error',()=>{play.hidden=true});
}
