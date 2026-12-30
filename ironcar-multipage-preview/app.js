(() => {
"use strict";
const core=IRONCAR;
const $=id=>document.getElementById(id);
const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=v=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(v);
const rub=v=>fmt(v)+" ₽";
const marketName=m=>({KR:"Корея",CN:"Китай",AE:"ОАЭ"}[m]||"");
const rows=core.rows;
const allowedRoutes=new Set(["index.html","catalog.html","car.html","calculator.html","directions.html","uae.html","process.html","reviews.html","contacts.html","faq.html"]);
const query=()=>new URLSearchParams(location.search);
const ntext=(v,max=1e12,allowZero=false)=>{if(v===null||v===undefined||v==="")return "";const x=Number(v);return Number.isFinite(x)&&(allowZero?x>=0:x>0)&&x<=max?String(x):""};
const cleanQuery=v=>{const s=String(v||"").trim().slice(0,100);return /@|\+|\d{7,}/.test(s)?"":s.replace(/[^\p{L}\p{N}\s\-.]/gu,"").trim()};
function validId(id){return typeof id==="string"&&core.get(id)?id:""}
function route(page,params={}){if(!allowedRoutes.has(page))page="index.html";const p=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v!==""&&v!==null&&v!==undefined&&v!==false)p.set(k,String(v))});return page+(p.size?"?"+p.toString():"")}
function catState(params=query()){
 const rawMarket=params.get("market")||"",market=["KR","CN"].includes(rawMarket)?rawMarket:"";
 const options=rows.filter(r=>!market||r.market===market);
 const make=options.some(r=>r.make===params.get("make"))?params.get("make"):"";
 const validModels=options.filter(r=>!make||r.make===make);
 const model=validModels.some(r=>r.model===params.get("model"))?params.get("model"):"";
 const body=rows.some(r=>r.body===params.get("body"))?params.get("body"):"";
 const fuel=rows.some(r=>r.fuel===params.get("fuel"))?params.get("fuel"):"";
 const sort=["price","year","mileage"].includes(params.get("sort"))?params.get("sort"):"";
 const validYears=["2022","2023","2024","2025"];
 return {market,q:cleanQuery(params.get("q")),make,model,body,fuel,year:validYears.includes(params.get("year"))?params.get("year"):"",maxyear:validYears.includes(params.get("maxyear"))?params.get("maxyear"):"",minmileage:ntext(params.get("minmileage"),1e7),mileage:ntext(params.get("mileage"),1e7),minprice:ntext(params.get("minprice"),1e12),max:ntext(params.get("max"),1e12),minpower:ntext(params.get("minpower"),1e5),maxpower:ntext(params.get("maxpower"),1e5),sort,view:params.get("view")==="list"?"list":"grid",page:Math.max(1,Math.min(100000,Math.floor(Number(params.get("page"))||1))),fav:params.get("fav")==="1"};
}
function catParams(s){return {market:s.market,q:s.q,make:s.make,model:s.model,body:s.body,fuel:s.fuel,year:s.year,maxyear:s.maxyear,minmileage:s.minmileage,mileage:s.mileage,minprice:s.minprice,max:s.max,minpower:s.minpower,maxpower:s.maxpower,sort:s.sort,view:s.view==="list"?"list":"",page:s.page>1?s.page:"",fav:s.fav?"1":""}}
function catLink(s){return route("catalog.html",catParams(s))}
function detailLink(id,s=catState(new URLSearchParams())){return route("car.html",{id:validId(id),...catParams(s)})}
const key="ironcar-demo-favorites";
let favorites=new Set();
function readFav(){try{const a=JSON.parse(localStorage.getItem(key)||"[]");favorites=new Set(Array.isArray(a)?a.filter(x=>validId(x)):[])}catch{favorites=new Set()}}
function saveFav(){try{localStorage.setItem(key,JSON.stringify([...favorites]))}catch{}}
function syncFav(){if($("fav-count"))$("fav-count").textContent=String(favorites.size);if($("fav-tab-count"))$("fav-tab-count").textContent=String(favorites.size);all("[data-fav]").forEach(b=>b.setAttribute("aria-pressed",String(favorites.has(b.dataset.fav))))}
readFav();syncFav();all('[data-demo-rate]').forEach(el=>{const m=core.config.markets[el.dataset.demoRate];if(m)el.textContent=fmt(m.demoQuote.nominal)+' = '+m.demoQuote.rub.toLocaleString('ru-RU')+' ₽'});
const heart='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 9c0 4-8 9-8 9S4 13 4 9a4.2 4.2 0 0 1 8-1.7A4.2 4.2 0 0 1 20 9Z"/></svg>';
function card(row,state){
 const m=core.config.markets[row.market],name=row.make+" "+row.model,url=detailLink(row.id,state);
 const known=core.demoEstimate(row),cc=row.cc?(row.cc/1000).toFixed(1).replace(".",",")+" л":"—";
 return '<article class="car-card"><a class="car-photo" href="'+esc(url)+'" aria-label="Пример '+esc(name)+'"><img src="'+esc(row.image)+'" width="508" height="508" alt="Иллюстрация типа кузова, не фото объявления" loading="lazy"><span class="car-country"><span class="country-dot '+row.market.toLowerCase()+'"></span>'+esc(m.name)+'</span><span class="illustration">Иллюстрация</span></a><button type="button" class="favorite" data-fav="'+esc(row.id)+'" aria-label="Избранное: '+esc(name)+'" aria-pressed="'+favorites.has(row.id)+'">'+heart+'</button><div class="car-info"><h3><a href="'+esc(url)+'">'+esc(name)+'</a></h3><div class="car-specs"><span>'+row.year+' г.</span><span>'+fmt(row.mileage)+' км</span><span>'+esc(row.fuel)+'</span><span>'+esc(row.body)+'</span><span>'+cc+'</span><span>'+(row.power?row.power+' л.с.':'—')+'</span></div><div class="car-price"><strong>'+rub(known)+'</strong><small>Пример известных расходов'+(row.market==="KR"?", без пошлины, утильсбора и комиссии":" без пошлины и утильсбора")+'</small><span>Покупка: '+fmt(row.price)+' '+m.currency+'</span></div><a class="button secondary full" href="'+esc(url)+'">Подробнее и расчёт</a></div></article>';
}
document.addEventListener("click",e=>{const b=e.target.closest("button[data-fav]");if(!b||!validId(b.dataset.fav))return;const id=b.dataset.fav;favorites.has(id)?favorites.delete(id):favorites.add(id);saveFav();syncFav();document.dispatchEvent(new CustomEvent("ironcar:favorites"))});
window.addEventListener("storage",e=>{if(e.key===key){readFav();syncFav();document.dispatchEvent(new CustomEvent("ironcar:favorites"))}});
window.addEventListener("pageshow",()=>{readFav();syncFav()});
const toggle=document.querySelector(".nav-toggle"),nav=$("main-nav");
function closeNav(){toggle.setAttribute("aria-expanded","false");nav.classList.remove("open")}
toggle.addEventListener("click",()=>{const open=toggle.getAttribute("aria-expanded")!=="true";toggle.setAttribute("aria-expanded",String(open));nav.classList.toggle("open",open)});
all("a",nav).forEach(a=>a.addEventListener("click",closeNav));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&toggle.getAttribute("aria-expanded")==="true"){closeNav();toggle.focus()}});
window.IRONCAR_UI={core,$,all,esc,fmt,rub,marketName,query,ntext,cleanQuery,validId,route,catState,catParams,catLink,detailLink,card,syncFav,getFavorites:()=>[...favorites]};
})();
