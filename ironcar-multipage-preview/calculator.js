(() => {
"use strict";
const {core,$,all,esc,fmt,rub,marketName,query,ntext,validId,route,catState,catParams,detailLink}=IRONCAR_UI;
const page=document.body.dataset.page,config=core.config,markets=config.markets,cities=Object.keys(config.delivery);
const validMarket=m=>["KR","CN"].includes(m)?m:"KR";
const cityValue=x=>cities.includes(x)?x:"Москва";
const transportValue=x=>x==="closed"?"closed":"open";
function num(v,max=1e12,zero=false){const s=ntext(v,max,zero);return s===""?null:Number(s)}
function defaultPrice(m){return m==="KR"?20700000:145000}
function selectCities(id){$(id).innerHTML=cities.map(x=>'<option>'+esc(x)+'</option>').join("")}
function initial(p,lot=null){
 const market=lot?lot.market:validMarket(p.get("market")||p.get("direction")),m=markets[market],dq=m.demoQuote;
 const x={market,price:num(p.get("price"))??(lot?lot.price:defaultPrice(market)),quote:num(p.get("quote"),1e8)??dq.rub,nominal:num(p.get("nominal"),1e8)??dq.nominal,duty:num(p.get("duty"),1e12,true),recycling:num(p.get("recycle"),1e12,true),delivery:p.get("delivery")==="1",city:cityValue(p.get("city")),transport:transportValue(p.get("transport"))};
 x.quoteMode=p.get("quoteMode")==="manual"||x.quote!==dq.rub||x.nominal!==dq.nominal?"manual":"demo";
 return x;
}
function calcParams(s,lot){return {id:lot?lot.id:"",market:s.market,price:s.price,quote:s.quote,nominal:s.nominal,duty:s.duty===null?"":s.duty,recycle:s.recycling===null?"":s.recycling,delivery:s.delivery?"1":"",city:s.delivery?s.city:"",transport:s.delivery?s.transport:"",quoteMode:s.quoteMode}}
function safeCalculate(s){if(!Number.isInteger(s.nominal)||s.nominal<=0)return {valid:false};const r=core.compute(s);return r.valid&&Number.isFinite(r.known)?r:{valid:false}}
function replaceRoute(page,params){const u=new URL(route(page,params),location.href);try{if(u.href!==location.href)history.replaceState(null,"",u)}catch{}}
if(page==="calculator"){
 let p=query(),lot=core.get(validId(p.get("id")))||null,back=catState(p),state=initial(p,lot),currentValid=null;
 selectCities("calc-city");
 function lotContext(){
  const el=$("calc-lot");if(!lot){el.hidden=true;el.innerHTML="";return}
  el.hidden=false;el.innerHTML='<div><strong>'+esc(lot.make+" "+lot.model)+'</strong><span>Пример карточки, '+lot.year+' г., '+esc(lot.fuel)+', '+(lot.cc?fmt(lot.cc)+" см³":"объём не задан")+'</span></div><a class="button secondary small" href="'+esc(detailLink(lot.id,back))+'">К карточке</a>';
 }
 function fill(){ $("calc-market").value=state.market;$("calc-price").value=state.price;$("calc-quote").value=state.quote;$("calc-nominal").value=state.nominal;$("calc-duty").value=state.duty??"";$("calc-recycle").value=state.recycling??"";$("calc-delivery").checked=state.delivery;$("calc-city").value=state.city;$("calc-transport").value=state.transport;lotContext()}
 function collect(){
  state.market=validMarket($("calc-market").value);state.price=num($("calc-price").value);state.quote=num($("calc-quote").value,1e8);state.nominal=num($("calc-nominal").value,1e8);state.duty=num($("calc-duty").value,1e12,true);state.recycling=num($("calc-recycle").value,1e12,true);state.delivery=$("calc-delivery").checked;state.city=cityValue($("calc-city").value);state.transport=transportValue($("calc-transport").value);
  return !($("calc-duty").value!==""&&state.duty===null||$("calc-recycle").value!==""&&state.recycling===null||state.price===null||state.quote===null||state.nominal===null);
 }
 function render({save=true}={}){
  const acceptable=collect(),m=markets[state.market];
  $("price-label").textContent="Цена автомобиля, "+m.currency;
  $("delivery-fields").hidden=!state.delivery;$("delivery-hint").hidden=!state.delivery;
  $("rate-note").textContent=(state.quoteMode==="manual"?"Введённый вручную курс, дата и актуальность не подтверждены.":"Условный курс для примера.")+" Оплата через ВТБ: курс ЦБ / номинал × 1,04.";
  const r=acceptable?safeCalculate(state):{valid:false};currentValid=r.valid?r:null;
  if(!r.valid){$("calc-result").innerHTML='<h2>Стоимость под ключ</h2><p class="notice error">Укажите положительную стоимость, курс, целый номинал и неотрицательные платежи ТКС (или оставьте их пустыми).</p>';$("calc-inquiry").href=route("contacts.html",{direction:state.market});return}
  const sumrows=r.rows.filter(([k])=>k!=="Доставка"||state.delivery).map(([k,val])=>'<div class="sum-row '+(val===null?"missing":"")+'"><span>'+esc(k)+(k==="Доставка"?" ("+esc(state.city)+")":"")+'</span><strong>'+(val===null?(k==="Комиссия компании"?"3% или 80 000 ₽ — уточняется":"По ТКС"):rub(val))+'</strong></div>').join("");
  const warning=r.complete?"Сумма по введённым значениям. Это не актуальное коммерческое предложение.":"Итог под ключ пока неизвестен: "+r.missing.join(", ").toLowerCase()+".";
  $("calc-result").innerHTML='<div class="summary-head"><h2>Стоимость под ключ</h2><span class="badge notice-badge">Пример</span></div>'+sumrows+'<div class="total-block"><span>'+(r.complete?"Сумма по введённым данным":"Сумма известных расходов")+'</span><strong id="total-known" data-value="'+r.known+'">'+rub(r.known)+'</strong></div><p class="notice warning">'+esc(warning)+'</p><p class="rate-display">Расчётный курс за 1 '+m.code+': '+r.rate.toLocaleString("ru-RU",{maximumFractionDigits:8})+' ₽. Надбавка 4% действует на покупку и внутренние расходы, не на платежи ТКС.</p>';
  const params=calcParams(state,lot);$("calc-inquiry").href=route("contacts.html",{...params,direction:state.market});
  if(save){replaceRoute("calculator.html",{...(lot?catParams(back):{}),...params})}
 }
 fill();
 $("calc-market").addEventListener("change",()=>{const m=validMarket($("calc-market").value),d=markets[m].demoQuote;lot=null;back=catState(new URLSearchParams());state={market:m,price:defaultPrice(m),quote:d.rub,nominal:d.nominal,duty:null,recycling:null,delivery:$("calc-delivery").checked,city:cityValue($("calc-city").value),transport:transportValue($("calc-transport").value),quoteMode:"demo"};fill();render()});
 ["calc-quote","calc-nominal"].forEach(id=>$(id).addEventListener("input",()=>{state.quoteMode="manual";render()}));
 ["calc-price","calc-duty","calc-recycle"].forEach(id=>$(id).addEventListener("input",()=>render()));
 ["calc-delivery","calc-city","calc-transport"].forEach(id=>$(id).addEventListener("change",()=>render()));
 $("calc-form").addEventListener("submit",e=>{e.preventDefault();render()});
 window.addEventListener("popstate",()=>{p=query();lot=core.get(validId(p.get("id")))||null;back=catState(p);state=initial(p,lot);fill();render({save:false})});
 render({save:false});
 return;
}
if(page==="directions"){
 selectCities("delivery-city");
 $("delivery-rates").innerHTML=cities.map(city=>'<tr><th scope="row">'+esc(city)+'</th><td>'+rub(config.delivery[city])+'</td></tr>').join("");
 function deliveryUpdate(){const city=cityValue($("delivery-city").value),market=validMarket($("delivery-market").value),transport=transportValue($("delivery-transport").value);$("delivery-amount").textContent=rub(config.delivery[city]);$("delivery-calc-link").href=route("calculator.html",{market,delivery:"1",city,transport})}
 ["delivery-city","delivery-market","delivery-transport"].forEach(id=>$(id).addEventListener("change",deliveryUpdate));$("delivery-form").addEventListener("submit",e=>e.preventDefault());deliveryUpdate();return;
}
if(page==="contacts"){
 const p=query(),lot=core.get(validId(p.get("id")))||null;
 let direction=lot?lot.market:(["KR","CN","AE"].includes(p.get("direction"))?p.get("direction"):"");
 if(!direction&&["KR","CN"].includes(p.get("market")))direction=p.get("market");
 $("lead-market").value=direction;
 let ctxText="";
 const hasCalc=num(p.get("price"))!==null&&num(p.get("quote"),1e8)!==null&&Number.isInteger(num(p.get("nominal"),1e8))&&["KR","CN"].includes(lot?lot.market:p.get("market"));
 const input=initial(p,lot),result=hasCalc?safeCalculate(input):null;
 if(lot||result?.valid||direction){
  const el=$("lead-context");el.hidden=false;
  const title=lot?lot.make+" "+lot.model:direction==="AE"?"Подбор из ОАЭ":"Параметры подбора";
  ctxText=title;
  const bits=[];
  if(lot)bits.push(lot.year+" г., "+lot.fuel+", "+fmt(lot.mileage)+" км");
  if(result?.valid){bits.push("Известные расходы: "+rub(result.known));ctxText+="\nИзвестные расходы: "+rub(result.known);if(!result.complete){bits.push("Итог под ключ требует уточнения");ctxText+="\nИтог требует уточнения"}if(input.delivery){bits.push("Доставка: "+input.city+" ("+rub(config.delivery[input.city])+")");ctxText+="\nДоставка: "+input.city}}
  else if(lot)bits.push("Цена покупки в примере: "+fmt(lot.price)+" "+markets[lot.market].currency);
  const returnLink=result?.valid?route("calculator.html",calcParams(input,lot)):lot?detailLink(lot.id):"catalog.html";
  el.innerHTML='<h3>'+esc(title)+'</h3>'+bits.map(s=>'<p>'+esc(s)+'</p>').join("")+'<a class="text-link" href="'+esc(returnLink)+'">'+(result?.valid?"Вернуться к расчёту":lot?"К карточке":"Открыть каталог")+'</a>';
 }
 function clearPrivate(){ $("lead-name").value="";$("lead-contact").value="";$("lead-message").value="";$("lead-result").hidden=true;$("lead-result").textContent="" }
 window.addEventListener("pageshow",e=>{if(e.persisted)clearPrivate()});
 $("lead-form").addEventListener("submit",e=>{e.preventDefault();const name=$("lead-name").value.trim(),contact=$("lead-contact").value.trim(),message=$("lead-message").value.trim(),el=$("lead-result");el.hidden=false;if(!name||!contact){el.textContent="Укажите имя и контакт.";return}const dest=marketName($("lead-market").value)||"Не выбрано";el.textContent=["Предпросмотр заявки. Не отправлено.\n","Имя: "+name,"Контакт: "+contact,"Направление: "+dest,ctxText,message?"Пожелания: "+message:"Без дополнительных пожеланий"].filter(Boolean).join("\n")});
}
})();
