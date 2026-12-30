(() => {
"use strict";
const {core,$,all,esc,fmt,rub,marketName,query,ntext,cleanQuery,validId,route,catState,catParams,catLink,detailLink,card,syncFav,getFavorites}=IRONCAR_UI;
const page=document.body.dataset.page,rows=core.rows,unique=(list,key)=>[...new Set(list.map(r=>r[key]))].sort();
function options(id,items,allLabel,selected=""){const el=$(id);el.innerHTML='<option value="">'+esc(allLabel)+'</option>'+items.map(s=>'<option>'+esc(s)+'</option>').join("");el.value=items.includes(selected)?selected:"";return el.value}
if(page==="home"){
 $("home-cards").innerHTML=rows.slice(0,3).map(r=>card(r,catState(new URLSearchParams()))).join("");syncFav();
 const slides=["assets/hero.webp","assets/car-2.webp","assets/car-3.webp"];let active=0;
 function slide(delta){active=(active+delta+slides.length)%slides.length;$("hero-image").src=slides[active];$("hero-slide-status").textContent=(active+1)+" / "+slides.length}
 $("hero-prev").addEventListener("click",()=>slide(-1));$("hero-next").addEventListener("click",()=>slide(1));
 function quickOptions(resetMake=false){let market=$("quick-market").value;const available=rows.filter(r=>!market||r.market===market);
  const make=options("quick-make",unique(available,"make"),"Все марки",resetMake?"":$("quick-make").value);
  options("quick-model",unique(available.filter(r=>!make||r.make===make),"model"),"Все модели",$("quick-model").value);
  ["quick-make","quick-model","quick-body","quick-year"].forEach(id=>$(id).disabled=market==="AE");
 }
 $("quick-market").addEventListener("change",()=>quickOptions(true));$("quick-make").addEventListener("change",()=>quickOptions());quickOptions();
 $("quick-search").addEventListener("submit",e=>{e.preventDefault();const market=$("quick-market").value;if(market==="AE"){location.assign("uae.html");return}location.assign(route("catalog.html",{market,make:$("quick-make").value,model:$("quick-model").value,body:$("quick-body").value,year:$("quick-year").value}))});
 $("brand-chips").innerHTML=unique(rows,"make").map(m=>'<a href="'+esc(route("catalog.html",{make:m}))+'">'+esc(m)+'</a>').join("");
 return;
}
if(page==="catalog"){
 let state=catState(),lastKey=""; const filterToggle=$("filter-mobile-toggle");filterToggle.addEventListener("click",()=>{const open=filterToggle.getAttribute("aria-expanded")!=="true";filterToggle.setAttribute("aria-expanded",String(open));$("filters").classList.toggle("expanded",open)});
 // Mock-only; future implementation queries indexed server data and returns a page, not entire catalogue.
 const MockProvider={query(s){const p={...s,page:1,pageSize:36};delete p.fav;if(s.fav)p.ids=getFavorites().join(",")||"_none_";
 let items=core.list(p).items.filter(r=>(!s.model||r.model===s.model)&&(!s.fuel||r.fuel===s.fuel)&&(!s.maxyear||r.year<=Number(s.maxyear))&&(!s.minmileage||r.mileage>=Number(s.minmileage))&&(!s.mileage||r.mileage<=Number(s.mileage))&&(!s.minprice||core.demoEstimate(r)>=Number(s.minprice))&&(!s.minpower||(r.power!==null&&r.power>=Number(s.minpower)))&&(!s.maxpower||(r.power!==null&&r.power<=Number(s.maxpower))));
 const total=items.length,size=6,pages=Math.max(1,Math.ceil(total/size)),current=Math.min(pages,s.page);return {items:items.slice((current-1)*size,current*size),total,pages,page:current,pageSize:size,mode:"demo"}}};
 function makeOptions({preserve=true}={}){const avail=rows.filter(r=>!state.market||r.market===state.market);state.make=options("make",unique(avail,"make"),"Все марки",preserve?state.make:"");state.model=options("model",unique(avail.filter(r=>!state.make||r.make===state.make),"model"),"Все модели",preserve?state.model:"")}
 function modelOptions(){const avail=rows.filter(r=>(!state.market||r.market===state.market)&&(!$("make").value||r.make===$("make").value));options("model",unique(avail,"model"),"Все модели","")}
 const nums={minmileage:["minmileage",1e7],mileage:["mileage",1e7],minprice:["minprice",1e12],max:["maxprice",1e12],minpower:["minpower",1e5],maxpower:["maxpower",1e5]};
 function sync(){makeOptions();$("search").value=state.q;["bodytype","minyear","maxyear","fuel","sort"].forEach(id=>$(id).value=state[id==="bodytype"?"body":id==="minyear"?"year":id]);Object.entries(nums).forEach(([k,[id]])=>$(id).value=state[k]);
 if(state.fuel||state.mileage||state.minmileage||state.minpower||state.maxpower)$("more-filters").open=true;
 all("[data-market]").forEach(a=>{const active=a.dataset.market===state.market&&!state.fav;a.classList.toggle("active",active);if(active)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current")});
 $("fav-filter").classList.toggle("active",state.fav);state.fav?$("fav-filter").setAttribute("aria-current","true"):$("fav-filter").removeAttribute("aria-current");
 $("catalog-title").textContent=state.fav?"Избранные автомобили":state.market==="KR"?"Автомобили из Кореи":state.market==="CN"?"Автомобили из Китая":"Каталог автомобилей";
 document.title=$("catalog-title").textContent+" — IRONCAR";
 $("filter-count").textContent=String(["q","make","model","body","year","maxyear","minprice","max","fuel","minmileage","mileage","minpower","maxpower"].filter(k=>state[k]!=="").length);$("cards").classList.toggle("list-view",state.view==="list");all("[data-layout]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.layout===state.view)));
 }
 function updateURL(mode){const u=catLink(state);const absolute=new URL(u,location.href);if(absolute.href===location.href)return;try{history[mode==="replace"?"replaceState":"pushState"](null,"",absolute)}catch{location.assign(u)}}
 function pageNav(r){if(r.pages<=1){$("pager").innerHTML="";return}const nums=[];for(let i=Math.max(1,r.page-2);i<=Math.min(r.pages,r.page+2);i++)nums.push(i);
 const a=(n,label,current=false)=>n<1||n>r.pages?'<span class="page-disabled" aria-disabled="true">'+label+'</span>':'<a href="'+esc(catLink({...state,page:n}))+'" data-page="'+n+'"'+(current?' aria-current="page"':label==="‹"?' aria-label="Предыдущая страница"':label==="›"?' aria-label="Следующая страница"':"")+'>'+label+'</a>';
 $("pager").innerHTML=a(r.page-1,"‹")+nums.map(n=>a(n,String(n),n===r.page)).join("")+a(r.page+1,"›")}
 function render({historyMode=null,scroll=false}={}){sync();$("filter-error").hidden=true;try{const r=MockProvider.query(state);state.page=r.page;if(historyMode)updateURL(historyMode);$("results-count").textContent=r.total?"Примеров: "+r.total+", "+((r.page-1)*r.pageSize+1)+"–"+Math.min(r.page*r.pageSize,r.total):"Примеров не найдено";
 $("cards").innerHTML=r.items.length?r.items.map(x=>card(x,state)).join(""):'<div class="empty-state"><h2>'+(state.fav?"В избранном нет подходящих карточек":"Нет подходящих примеров")+'</h2><p>Измените параметры поиска или сбросьте фильтры.</p><button type="button" class="button secondary" data-reset>Сбросить фильтры</button></div>';pageNav(r);syncFav();if(scroll)$("catalog-title").scrollIntoView({block:"start"});lastKey=location.search
 }catch{$("results-count").textContent="Примеры недоступны";$("cards").innerHTML='<div class="empty-state"><h2>Не удалось показать примеры</h2><p>Повторите поиск или обновите страницу.</p><button type="button" class="button secondary" data-retry>Повторить</button></div>';$("pager").innerHTML=""}}
 function reset(){const view=state.view;state=catState(new URLSearchParams());state.view=view;render({historyMode:"push"})}
 function readInputs(){let next={...state,q:cleanQuery($("search").value),make:$("make").value,model:$("model").value,body:$("bodytype").value,year:$("minyear").value,maxyear:$("maxyear").value,fuel:$("fuel").value,page:1};
 let bad=false;Object.entries(nums).forEach(([k,[id,max]])=>{const raw=$(id).value;next[k]=ntext(raw,max);if(raw!==""&&next[k]===""&&Number(raw)!==0)bad=true});
 const ranges=[["year","maxyear"],["minprice","max"],["minmileage","mileage"],["minpower","maxpower"]];const reversed=ranges.some(([a,b])=>next[a]!==""&&next[b]!==""&&Number(next[a])>Number(next[b]));
 if(bad||reversed){$("filter-error").hidden=false;$("filter-error").textContent=bad?"Укажите корректные неотрицательные значения.":"Проверьте диапазоны: значение «от» не должно превышать «до».";return false}state=next;return true}
 $("make").addEventListener("change",modelOptions);
 $("filters").addEventListener("submit",e=>{e.preventDefault();if(readInputs())render({historyMode:"push"})});
 $("sort").addEventListener("change",()=>{state.sort=$("sort").value;state.page=1;render({historyMode:"push"})});$("reset").addEventListener("click",reset);
 all("[data-layout]").forEach(b=>b.addEventListener("click",()=>{state.view=b.dataset.layout==="list"?"list":"grid";render({historyMode:"push"})}));
 document.addEventListener("click",e=>{const a=e.target.closest("a");
 if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0){
 if(a.dataset.market!==undefined){e.preventDefault();const m=a.dataset.market;if(m!==state.market){state.make="";state.model=""}state.market=m;state.fav=false;state.page=1;render({historyMode:"push"})}
 else if(a.id==="fav-filter"){e.preventDefault();state.fav=!state.fav;state.page=1;render({historyMode:"push"})}
 else if(a.dataset.page){e.preventDefault();state.page=Number(a.dataset.page);render({historyMode:"push",scroll:true})}}
 if(e.target.closest("[data-reset]"))reset();if(e.target.closest("[data-retry]"))render()});
 window.addEventListener("popstate",()=>{state=catState();render()});
 window.addEventListener("pageshow",e=>{if(e.persisted||location.search!==lastKey){state=catState();render()}});
 document.addEventListener("ironcar:favorites",()=>{if(state.fav)render({historyMode:"replace"});else syncFav()});
 render();return;
}
if(page==="car"){
 const params=query(),row=core.get(validId(params.get("id"))),back=catState(params),backURL=catLink(back);$("breadcrumb-catalog").href=backURL;
 if(!row){$("detail-content").innerHTML='<div class="empty-state"><h1>Пример автомобиля не найден</h1><p>Выберите карточку в каталоге.</p><a class="button primary" href="'+esc(backURL)+'">Вернуться в каталог</a></div>';return}
 const m=core.config.markets[row.market],name=row.make+" "+row.model,mark=row.market.toLowerCase(),cities=Object.keys(core.config.delivery);
 const specs=[["Страна покупки",m.name],["Год",row.year],["Пробег",fmt(row.mileage)+" км"],["Кузов",row.body],["Топливо",row.fuel],["Объём",row.cc?fmt(row.cc)+" см³":"Не задан"],["Мощность",row.power?row.power+" л.с.":"Не задана"]];
 $("detail-crumb").textContent=name;document.title=name+" — пример IRONCAR";
 const thumb=(view,label,cls="")=>'<button data-view="'+view+'" type="button" aria-pressed="'+(view==="full")+'"><span class="thumb-preview"><img src="'+esc(row.image)+'" alt="" class="'+cls+'"></span>'+label+'</button>';
 $("detail-content").innerHTML='<div class="detail-heading"><div><a class="back-link" href="'+esc(backURL)+'">‹ Вернуться в каталог</a><h1>'+esc(name)+'</h1></div><span class="badge notice-badge">Пример карточки</span></div><div class="detail-layout"><div class="detail-left"><section class="gallery"><div class="gallery-main" id="gallery-main"><img src="'+esc(row.image)+'" width="508" height="508" alt="Синтетическое изображение автомобиля"><span id="gallery-label" class="illustration">Общий вид иллюстрации</span></div><div class="thumbs" role="group" aria-label="Фрагменты изображения">'+thumb("full","Общий вид")+thumb("front","Передняя часть","thumb-front")+thumb("side","Кузов","thumb-side")+'</div><p class="form-note">Это фрагменты одной иллюстрации, а не фотографии конкретного автомобиля.</p></section><section class="panel detail-spec-panel"><div class="detail-top"><h2>Характеристики</h2><span class="badge"><span class="country-dot '+mark+'"></span> '+esc(m.name)+'</span></div><dl class="detail-specs">'+specs.map(([k,x])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(x)+'</dd></div>').join("")+'</dl><p class="form-note">Состояние, история, комплектация и возможность ввоза будут проверяться по реальному объявлению.</p></section></div><aside class="panel detail-summary price-panel"><div class="price-heading"><span>Цена покупки в примере</span><strong>'+fmt(row.price)+' '+m.currency+'</strong></div><details id="detail-breakdown" class="detail-breakdown"><summary>Что входит в стоимость под ключ</summary><div id="detail-cost-lines"></div></details><label class="check-line"><input type="checkbox" id="detail-delivery"><span>Доставка до логистического центра</span></label><div class="fields two" id="detail-delivery-fields" hidden><div class="field"><label for="detail-city">Город</label><select id="detail-city">'+cities.map(x=>'<option>'+esc(x)+'</option>').join("")+'</select></div><div class="field"><label for="detail-transport">Тип перевозки</label><select id="detail-transport"><option value="open">Открытый</option><option value="closed">Закрытый</option></select></div></div><p class="form-note" id="detail-delivery-hint" hidden>Единые тарифы; отдельная доплата за тип перевозки не задана.</p><div class="total-block"><span>Сумма известных расходов</span><strong id="detail-known" data-value="">—</strong></div><p class="notice warning" id="detail-warning"></p><p class="rate-display" id="detail-rates"></p><a id="detail-calc-link" class="button primary full" href="calculator.html">Рассчитать стоимость</a><a id="detail-inquiry" class="button secondary full" href="contacts.html">Запросить подбор</a></aside></div><div class="notice detail-notice">Это макет карточки. Фото, цена, параметры и курс условные; реальное предложение требует отдельной проверки.</div>';
 $("detail-delivery").checked=params.get("delivery")==="1";$("detail-city").value=cities.includes(params.get("city"))?params.get("city"):"Москва";$("detail-transport").value=params.get("transport")==="closed"?"closed":"open";
 all("[data-view]").forEach(b=>b.addEventListener("click",()=>{const w=b.dataset.view,g=$("gallery-main");g.classList.remove("zoom-front","zoom-side");if(w!=="full")g.classList.add("zoom-"+w);$("gallery-label").textContent=w==="full"?"Общий вид иллюстрации":w==="front"?"Фрагмент: передняя часть":"Фрагмент: кузов";all("[data-view]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))}));
 function detailCalc(save=false){const delivery=$("detail-delivery").checked,city=$("detail-city").value,transport=$("detail-transport").value;
 $("detail-delivery-fields").hidden=!delivery;$("detail-delivery-hint").hidden=!delivery;
 const q=m.demoQuote,r=core.compute({market:row.market,price:row.price,quote:q.rub,nominal:q.nominal,duty:null,recycling:null,delivery,city,quoteMode:"demo"});
 if(!r.valid)return;
 $("detail-cost-lines").innerHTML=r.rows.filter(([k])=>k!=="Доставка"||delivery).map(([key,val])=>'<div class="sum-row '+(val===null?"missing":"")+'"><span>'+esc(key)+(key==="Доставка"?" ("+esc(city)+")":"")+'</span><strong>'+(val===null?(key==="Комиссия компании"?"3% или 80 000 ₽ — уточняется":"По ТКС"):rub(val))+'</strong></div>').join("");
 $("detail-known").textContent=rub(r.known);$("detail-known").dataset.value=String(r.known);$("detail-warning").textContent="Не окончательный итог: "+r.missing.join(", ").toLowerCase()+".";
 $("detail-rates").textContent="Условный курс: "+fmt(q.nominal)+" "+m.code+" = "+q.rub.toLocaleString("ru-RU")+" ₽; для покупки и расходов × 1,04. Расчётный курс за единицу "+r.rate.toLocaleString("ru-RU",{maximumFractionDigits:8})+" ₽.";
 const transfer={id:row.id,market:row.market,price:row.price,quote:q.rub,nominal:q.nominal,quoteMode:"demo",delivery:delivery?"1":"",city:delivery?city:"",transport:delivery?transport:""};
 $("detail-calc-link").href=route("calculator.html",{...catParams(back),...transfer});$("detail-inquiry").href=route("contacts.html",{...transfer,direction:row.market});
 if(save){try{history.replaceState(null,"",new URL(route("car.html",{id:row.id,...catParams(back),delivery:transfer.delivery,city:transfer.city,transport:transfer.transport}),location.href))}catch{}}
 }
 ["detail-delivery","detail-city","detail-transport"].forEach(id=>$(id).addEventListener("change",()=>detailCalc(true)));detailCalc();
}
})();
