(() => {
"use strict";
const root=document.querySelector("[data-work-carousel]");
if(!root)return;
const cards=[...root.querySelectorAll("[data-work-card]")];
const pickers=[...root.querySelectorAll("[data-work-step]")];
const controls=[...root.querySelectorAll("[data-work-controls]")];
const cardArea=root.querySelector("#work-cards");
const status=root.querySelector("#work-status");
const progress=root.querySelector("#work-progress");
const play=root.querySelector("#work-play");
const prev=root.querySelector("#work-prev");
const next=root.querySelector("#work-next");
if(cards.length!==6||pickers.length!==6||!cardArea||!progress||!status||!play||!prev||!next)return;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const dwell=10000;
let active=0,elapsed=0,last=0,visible=false,hover=false,focused=false;
let wantsPlay=!reduced.matches,frame=0,touch=null;
const normalize=i=>(i+cards.length)%cards.length;
function running(){return wantsPlay&&!reduced.matches&&visible&&!hover&&!focused&&!document.hidden}
function playLabel(){
 play.disabled=reduced.matches;
 play.textContent=reduced.matches?"Автопрокрутка отключена":wantsPlay?"Пауза":"Автопрокрутка";
 play.setAttribute("aria-label",reduced.matches?"Автопрокрутка отключена настройками движения":wantsPlay?"Приостановить автопрокрутку":"Включить автопрокрутку");
}
function stopFrame(){if(frame){cancelAnimationFrame(frame);frame=0}last=0}
function schedule(){if(!running()){stopFrame();return}if(!frame)frame=requestAnimationFrame(tick)}
function show(index,manual=false,animate=true){
 active=normalize(index);
 if(manual){wantsPlay=false;playLabel()}
 status.setAttribute("aria-live",manual?"polite":"off");
 cards.forEach((card,i)=>{
  card.hidden=i!==active;
  card.classList.remove("is-entering");
 });
 pickers.forEach((b,i)=>{if(i===active)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current")});
 if(animate&&!reduced.matches)cards[active].classList.add("is-entering");
 status.textContent="Этап "+(active+1)+" из "+cards.length;
 elapsed=0;last=0;progress.value=0;schedule();
}
function tick(time){
 frame=0;
 if(!running()){last=0;return}
 if(last)elapsed+=Math.min(100,time-last);
 last=time;
 progress.value=Math.min(1000,Math.round(elapsed/dwell*1000));
 if(elapsed>=dwell){show(active+1,false);return}
 frame=requestAnimationFrame(tick);
}
root.dataset.enhanced="true";
root.setAttribute("role","region");
root.setAttribute("aria-roledescription","карусель");
controls.forEach(x=>x.hidden=false);
playLabel();show(0,false,false);
if("IntersectionObserver" in window){
 const io=new IntersectionObserver(entries=>{
  visible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>=.25);
  schedule();
 },{threshold:[0,.25,.5]});
 io.observe(root);
}else{visible=true;schedule()}
pickers.forEach((button,i)=>button.addEventListener("click",()=>show(i,true)));
prev.addEventListener("click",()=>show(active-1,true));
next.addEventListener("click",()=>show(active+1,true));
play.addEventListener("click",()=>{
 if(reduced.matches)return;
 wantsPlay=!wantsPlay;status.setAttribute("aria-live",wantsPlay?"off":"polite");
 playLabel();schedule();
});
root.addEventListener("focusin",()=>{focused=true;schedule()});
root.addEventListener("focusout",()=>queueMicrotask(()=>{focused=root.contains(document.activeElement);schedule()}));
root.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"){hover=true;schedule()}});
root.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"){hover=false;schedule()}});
root.addEventListener("keydown",e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
 const tag=e.target.tagName;
 if(["INPUT","TEXTAREA","SELECT"].includes(tag))return;
 e.preventDefault();
 const index=e.key==="Home"?0:e.key==="End"?cards.length-1:e.key==="ArrowLeft"?active-1:active+1;
 const isPicker=e.target.closest("[data-work-step]");
 show(index,true);
 if(isPicker)pickers[active].focus();
});
cardArea.addEventListener("pointerdown",e=>{
 if(!["touch","pen"].includes(e.pointerType)||e.target.closest("a,button"))return;
 touch={id:e.pointerId,x:e.clientX,y:e.clientY};
});
cardArea.addEventListener("pointerup",e=>{
 if(!touch||touch.id!==e.pointerId)return;
 const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
 touch=null;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)show(active+(dx<0?1:-1),true);
});
cardArea.addEventListener("pointercancel",()=>{touch=null});
document.addEventListener("visibilitychange",schedule);
reduced.addEventListener("change",()=>{
 if(reduced.matches){wantsPlay=false;cards[active].classList.remove("is-entering")}
 playLabel();schedule();
});
window.addEventListener("pagehide",stopFrame);
window.addEventListener("pageshow",schedule);
})();
