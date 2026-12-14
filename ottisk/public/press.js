"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const swatches=[['#ff4523','#123ab1','Алая и синяя'],['#ffd531','#006543','Лимонная и хвойная'],['#ff699e','#5b1cb1','Розовая и фиолетовая'],['#ff6425','#1b1723','Мандариновая и чёрная'],['#31bfbb','#66265c','Бирюзовая и сливовая']];
const stage=$('#poster'),roller=$('#roller'),statusText=$('#status'),clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
let id=0, ink=0,swap=false,busy=false,raf,grab,shift,customInk=false,manual=false;
let x=$('#x'),y=$('#y');
const colors=()=>swatches[ink].slice(0,2).map((_,i)=>swatches[ink][swap?1-i:i]);
$('#prints').innerHTML=designs.map((d,k)=>`<button class="pick" aria-pressed="${k===0}" aria-label="${d.title}">${art(k,swatches[[0,2,1][k]],3,-2,'thumb'+k)}${d.title}</button>`).join('');
$('#pairs').innerHTML=swatches.map((p,k)=>`<button class="pair" title="${p[2]}" aria-label="${p[2]}" aria-pressed="${k===0}"><i style="background:${p[0]}"></i><i style="background:${p[1]}"></i></button>`).join('');
function offset() {
  stage.querySelector('[data-layer="1"]').setAttribute('transform',`translate(${x.value},${y.value})`);
  for(let input of [x,y]) $('#'+input.id+'v').textContent=(Number(input.value)/4).toLocaleString('ru',{maximumFractionDigits:2})+' мм';
}
function render(){
  stage.innerHTML=art(id,colors(),x.value,y.value,'master');offset();
  $$('.pick').forEach((b,i)=>b.setAttribute('aria-pressed',i===id));
  $$('.pair').forEach((b,i)=>b.setAttribute('aria-pressed',i===ink));
  statusText.textContent='Потяните за валик';
}
$$('.pick').forEach((b,i)=>b.onclick=()=>{id=i;if(!customInk)ink=[0,2,1][i];render()});$$('.pair').forEach((b,i)=>b.onclick=()=>{ink=i;customInk=true;render()});
$('#swap').onclick=()=>{swap=!swap;customInk=true;render();$('#pairs').style.setProperty('--rev',swap?'row-reverse':'row'); $$('.pair').forEach(el=>el.style.transform=swap?'scaleX(-1)':'')};
$('#reset').onclick=()=>{x.value=0;y.value=0;offset()};x.oninput=y.oninput=offset;
stage.onpointerdown=e=>{
 if(busy||e.button!==0)return;
 const svg=stage.firstElementChild;
 shift={p:new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()),x:+x.value,y:+y.value,i:e.pointerId};
 stage.setPointerCapture(e.pointerId)
};
stage.onpointermove=e=>{
 if(!shift||shift.i!==e.pointerId)return;
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(stage.firstElementChild.getScreenCTM().inverse());
 x.value=Math.round(shift.x+p.x-shift.p.x);y.value=Math.round(shift.y+p.y-shift.p.y);offset()
};
stage.onlostpointercapture=()=>shift=null;
const disable=b=>{$$('.controls button, .controls input,#save').forEach(el=>el.disabled=b);busy=b;$('#print span').textContent=b?'Печатаем…':'Прокатать лист'};
function pass(progress){
 const a=stage.querySelector('[data-crop="a"]'),b=stage.querySelector('[data-crop="b"]');
 const up=progress<=1,y=up?1-progress:progress-1;
 a.setAttribute('y',up?y*810:0);b.setAttribute('height',up?0:y*810);roller.style.top=y*100+'%';
 statusText.textContent=up?'Первый слой · 1/2':'Второй слой · 2/2';
}
function finish(){
 pass(2);roller.removeAttribute('style');roller.className='';disable(false);busy=false;statusText.textContent='Оттиск готов';grab=null;manual=false;
}
function run(from=0){
 disable(true);roller.className='run';let t=performance.now();
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return finish();
 function animate(now){
  const f=from+(now-t)/960;
  if(f>=2)return finish();
  pass(Math.max(f,0));raf=requestAnimationFrame(animate)
 }
 raf=requestAnimationFrame(animate)
}
roller.onpointerdown=e=>{if(busy||e.button!==0)return;grab={y:e.clientY,i:e.pointerId,from:0};roller.setPointerCapture(e.pointerId)};
roller.onpointermove=e=>{
 if(!grab||grab.i!==e.pointerId)return;
 let d=grab.y-e.clientY;if(!manual&&Math.abs(d)<6)return;
 if(!manual){disable(true);manual=true;roller.className='run manual'}
 grab.from=clamp(Math.abs(d)/(stage.offsetHeight*.72),0,1);pass(grab.from)
};
roller.onlostpointercapture=()=>{if(!grab)return;const f=grab.from;grab=null;if(manual)run(f)};
$('#print').onclick=roller.onclick=()=>{if(!busy)run()};
$('#help').onclick=()=>$('#how').showModal();
$('#save').onclick=async()=>{
 const button=$('#save');button.disabled=true;
 try{
 const model=stage.firstElementChild.cloneNode(true),name='ottisk-'+designs[id].slug;
 model.setAttribute('width','2400');model.setAttribute('height','3240');
 const bytes=await(await fetch('Oswald_700Bold.woff')).arrayBuffer();
 const style=document.createElementNS('http://www.w3.org/2000/svg','style');
 style.textContent='@font-face{font-family:Poster;font-weight:700;src:url(data:font/woff;base64,'+btoa(Array.from(new Uint8Array(bytes),n=>String.fromCharCode(n)).join(''))+') format("woff")}';
 model.prepend(style);
 const blob=new Blob([new XMLSerializer().serializeToString(model)],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob);
 const source=new Image();source.src=url;await source.decode();
 const surface=document.createElement('canvas');surface.width=2400;surface.height=3240;surface.getContext('2d').drawImage(source,0,0,2400,3240);URL.revokeObjectURL(url);
 const out=await new Promise(res=>surface.toBlob(res,'image/png'));if(!out)throw Error('export');
 const a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=name+'.png';document.body.appendChild(a);a.click();a.remove();statusText.textContent='PNG готов · 2400 × 3240';setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch(err){statusText.textContent='PNG не сохранён. Повторите попытку.'}
 finally{button.disabled=busy}
};
render();
