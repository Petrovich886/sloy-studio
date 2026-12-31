"use strict";
(() => {
const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s));
const clone=o=>JSON.parse(JSON.stringify(o));
const fmt=x=>x==null||x===""?"—":typeof x==="number"?new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(x):String(x);
const mk=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const wrap=(label,node)=>{const e=mk("label",label);e.append(node);return e};
const button=(s,cls="primary")=>{const b=mk("button",s,cls);b.type="submit";return b};
const KEY="ironcar-admin-demo-v1";
const STATES={reviews:{pending:"На модерации",approved:"Одобрен",rejected:"Отклонён"},media:{hidden:"Скрыто",published:"Опубликовано"},leads:{new:"Новая",processing:"В работе",contacted:"Связались",closed:"Закрыта"}};
const kindName={reviews:"Отзыв",media:"Фотография",leads:"Заявка",settings:"Тарифы и настройки"};
const T="2026-12-31 · демо";
const seed={
 revision:1,next:10,settings:{markup:4,KR_origin:2300000,KR_clearance:22000,KR_broker:85000,CN_origin:13000,CN_clearance:15000,CN_broker:70000,CN_commission:70000,
 delivery:{"Москва":180000,"Краснодар":200000,"Ростов-на-Дону":200000,"Санкт-Петербург":190000,"Екатеринбург":170000,"Новосибирск":160000,"Красноярск":150000,"Казань":170000,"Уфа":170000},
 hero_title:"Авто из Кореи, Китая и ОАЭ под заказ",
 hero_subtitle:"Подбираем, проверяем и доставляем автомобили под ключ. Пример текста для редактирования."},
 reviews:[
 {id:"R-001",name:"Демо-автор A",rating:5,text:"Пример вымышленного отзыва о подборе автомобиля. Не отзыв реального клиента.",status:"pending",reply:"",version:1,updated:T},
 {id:"R-002",name:"Демо-автор B",rating:4,text:"Демонстрационная запись для проверки ответа менеджера.",status:"approved",reply:"Пример ответа в демоверсии.",version:1,updated:T},
 {id:"R-003",name:"Демо-автор C",rating:3,text:"Тестовая запись, исключённая из списка одобренных.",status:"rejected",reply:"",version:1,updated:T}],
 media:[
 {id:"M-001",title:"Демо: автомобиль",alt:"Схематичный силуэт автомобиля",src:"./demo-car.svg",category:"gallery",status:"published",version:1,updated:T},
 {id:"M-002",title:"Демо: доставка",alt:"Иллюстрация перевозки автомобиля",src:"./demo-delivery.svg",category:"gallery",status:"hidden",version:1,updated:T}],
 leads:[
 {id:"L-001",market:"Корея",listing:"DEMO-KR-001",status:"new",note:"",version:1,updated:T},
 {id:"L-002",market:"Китай",listing:"DEMO-CN-003",status:"processing",note:"Демо: уточнить комплектацию.",version:1,updated:T},
 {id:"L-003",market:"ОАЭ",listing:"DEMO-AE-007",status:"contacted",note:"Тестовый контакт — не существует.",version:1,updated:T}],
 audit:[]};
let state=clone(seed), draft, descriptors=[], reviewed=null, mediaGeneration=0, pendingPhoto=null;
function safeText(v,max=2000){return typeof v==="string"?v.slice(0,max):""}
function normalize(raw){
 const fresh=clone(seed);
 if(!raw||typeof raw!=="object")return fresh;
 const n=(v,f,min=0,max=100000000)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max?v:f;
 fresh.revision=Math.floor(n(raw.revision,1,1));fresh.next=Math.floor(n(raw.next,10,10));
 if(raw.settings&&typeof raw.settings==="object"){
   for(const k of Object.keys(fresh.settings))if(typeof fresh.settings[k]==="number")fresh.settings[k]=n(raw.settings[k],fresh.settings[k],0,k==="markup"?50:100000000);
   for(const k of Object.keys(fresh.settings.delivery))fresh.settings.delivery[k]=n(raw.settings.delivery?.[k],fresh.settings.delivery[k]);
   for(const k of ["hero_title","hero_subtitle"])fresh.settings[k]=safeText(raw.settings[k],k==="hero_title"?120:400)||fresh.settings[k];
 }
 for(const k of ["reviews","media","leads"])if(Array.isArray(raw[k]))fresh[k]=raw[k].slice(0,30).filter(x=>x&&typeof x.id==="string"&&Object.hasOwn(STATES[k],x.status)).map(x=>{
   const y={id:safeText(x.id,40),status:x.status,version:n(x.version,1,1),updated:safeText(x.updated,80)||T};
   if(k==="reviews")Object.assign(y,{name:safeText(x.name,100),rating:n(x.rating,5,1,5),text:safeText(x.text),reply:safeText(x.reply,1000)});
   if(k==="leads")Object.assign(y,{market:safeText(x.market,100),listing:safeText(x.listing,100),note:safeText(x.note,500)});
   if(k==="media"){const src=safeText(x.src,600000);Object.assign(y,{title:safeText(x.title,100)||"Демо-фото",alt:safeText(x.alt,200),category:["gallery","reviews"].includes(x.category)?x.category:"gallery",src: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)||["./demo-car.svg","./demo-delivery.svg"].includes(src)?src:"./demo-car.svg"});}
   return y;
 });
 if(Array.isArray(raw.audit))fresh.audit=raw.audit.slice(0,60).filter(x=>x&&typeof x.kind==="string").map(x=>({kind:safeText(x.kind,40),id:safeText(x.id,40),time:safeText(x.time,60),action:safeText(x.action,200),reason:safeText(x.reason,240)}));
 return fresh;
}
try{const stored=localStorage.getItem(KEY);if(stored)state=normalize(JSON.parse(stored));}catch{}
function now(){return new Date().toLocaleString("ru-RU")+" · демо"}
function persist(next){try{localStorage.setItem(KEY,JSON.stringify(next));state=next;return true}catch{notice("Хранилище браузера недоступно или переполнено. Изменения не сохранены.","error");return false}}
function notice(s="",tone=""){const e=$("status");e.textContent=s;e.className="notice "+tone;}
function localFeedback(kind,s,tone=""){const e=$(kind+"-feedback");e.textContent=s;e.className="small crm-"+tone;}
function record(next,kind,id,action,reason){next.audit.unshift({kind,id,time:now(),action,reason});next.audit=next.audit.slice(0,60);}
function apply(kind,id,fields,reason){
 const next=clone(state), list=next[kind], item=list.find(x=>x.id===id);
 if(!item)return false;
 const prev=item.status;Object.assign(item,fields,{version:item.version+1,updated:now()});
 record(next,kind,id,(STATES[kind][prev]||prev)+" → "+(STATES[kind][item.status]||item.status),reason);
 if(!persist(next))return false;
 renderList(kind);dashboard();localFeedback(kind,"Сохранено только в браузере.","success");return true;
}
function dashboard(){
 const stats=$("stats");stats.replaceChildren();
 for(const [title,val] of [["Объявления · демо",12],["Активные · демо",10],["Отзывы на модерации",state.reviews.filter(x=>x.status==="pending").length],["Заявки",state.leads.length]]){const card=mk("div",undefined,"stat");card.append(mk("b",fmt(val)),mk("span",title));stats.append(card)}
 const sources=$("sources");sources.replaceChildren();
 for(const name of ["Корея","Китай"]){const card=mk("div",undefined,"stat");card.append(mk("b",name),mk("span","Тестовый источник"),mk("p","Реальная выгрузка не подключена.","small"));sources.append(card)}
 $("runs").replaceChildren(mk("p","История реальных выгрузок недоступна в демоверсии.","small"));
 $("version").textContent="Демо · версия "+state.revision;
}
function textField(form,title,value="",max=240,area=false,required=false,min=0){
 const e=mk(area?"textarea":"input");e.value=value;e.maxLength=max;e.required=required;if(min)e.minLength=min;form.append(wrap(title,e));return e}
function selectField(form,title,values,current){
 const e=mk("select");for(const [v,n] of Object.entries(values)){const o=mk("option",n);o.value=v;e.append(o)}e.value=current;form.append(wrap(title,e));return e;
}
function reasonField(form){return textField(form,"Причина изменения (для журнала)","",240,false,true,4)}
function detail(box,heading,v){const d=mk("div");d.append(mk("small",heading),mk("b",fmt(v)));box.append(d)}
function card(kind,item,title){
 const e=mk("article",undefined,"crm-entry");e.dataset.id=item.id;
 const h=mk("header"),chip=mk("span",STATES[kind][item.status],"crm-chip");chip.dataset.state=item.status;
 h.append(mk("h3",title),chip);e.append(h,mk("p","Тестовая запись · "+item.id+" · Версия "+item.version,"small crm-warning"),mk("p",item.updated,"small"));return e;
}
function reviewCard(item){
 const e=card("reviews",item,item.name+" · "+item.rating+"/5");e.append(mk("p",item.text));
 const f=mk("form",undefined,"crm-form"),st=selectField(f,"Модерация",STATES.reviews,item.status),reply=textField(f,"Ответ компании",item.reply,1000,true),reason=reasonField(f);f.append(button("Сохранить решение"));
 f.addEventListener("submit",ev=>{ev.preventDefault();if(reason.value.trim().length>=4)apply("reviews",item.id,{status:st.value,reply:reply.value.trim()},reason.value.trim())});e.append(f);return e;
}
function mediaCard(item){
 const e=card("media",item,item.title),img=mk("img");img.alt=item.alt;img.src=item.src;e.append(img);
 const f=mk("form",undefined,"crm-form"),st=selectField(f,"Видимость",STATES.media,item.status),title=textField(f,"Название",item.title,100,false,true),alt=textField(f,"Описание (alt)",item.alt,200,false,true),cat=selectField(f,"Раздел",{gallery:"Галерея",reviews:"Отзывы"},item.category),reason=reasonField(f);
 f.append(mk("p","Скрытие меняет только состояние в этой демоверсии.","small"),button("Сохранить фотографию"));
 f.addEventListener("submit",ev=>{ev.preventDefault();if(reason.value.trim().length>=4&&title.value.trim()&&alt.value.trim())apply("media",item.id,{status:st.value,title:title.value.trim(),alt:alt.value.trim(),category:cat.value},reason.value.trim())});e.append(f);return e;
}
function leadCard(item){
 const e=card("leads",item,"Заявка № "+item.id),d=mk("div",undefined,"crm-details");detail(d,"Направление",item.market);detail(d,"Автомобиль",item.listing);detail(d,"Контакт","Не существует · демо");detail(d,"Уведомления","Не отправляются");e.append(d);
 const f=mk("form",undefined,"crm-form"),st=selectField(f,"Статус обработки",STATES.leads,item.status),note=textField(f,"Внутренняя заметка (без персональных данных)",item.note,500,true),reason=reasonField(f);f.append(button("Сохранить статус"));
 f.addEventListener("submit",ev=>{ev.preventDefault();if(reason.value.trim().length>=4)apply("leads",item.id,{status:st.value,note:note.value.trim()},reason.value.trim())});e.append(f);return e;
}
function auditCard(item){const e=mk("article",undefined,"crm-entry");e.append(mk("h3",kindName[item.kind]||"Изменение"),mk("p",item.id+" · "+item.time,"small"),mk("p",item.action),mk("p","Причина: "+item.reason,"crm-audit"));return e}
function renderList(kind){
 const list=$(kind+"-items"), filter=$(kind+"-filter").value;
 const a=state[kind].filter(x=>!filter||(kind==="audit"?x.kind===({review:"reviews",media:"media",lead:"leads",settings:"settings"}[filter]||filter):x.status===filter));
 list.replaceChildren(...a.map(({reviews:reviewCard,media:mediaCard,leads:leadCard,audit:auditCard})[kind]));
 if(!a.length)list.append(mk("p","Нет записей с выбранным фильтром.","small"));
 $(kind+"-pager").replaceChildren();localFeedback(kind,"Всего записей: "+a.length);
}
for(const k of ["reviews","media","leads","audit"]){$(k+"-filter").addEventListener("change",()=>renderList(k));}
all("[data-reload]").forEach(b=>b.addEventListener("click",()=>renderList(b.dataset.reload)));
$("review-create").addEventListener("submit",ev=>{
 ev.preventDefault();if(!$("review-consent").checked||$("review-reason").value.trim().length<4||!$("review-name").value.trim()||$("review-text").value.trim().length<2)return;
 const next=clone(state);if(next.reviews.length>=30)return notice("Лимит демо: 30 отзывов.","warning");
 const id="R-DEMO-"+next.next++,item={id,name:$("review-name").value.trim(),rating:Number($("review-rating").value),text:$("review-text").value.trim(),reply:"",status:"pending",version:1,updated:now()};next.reviews.unshift(item);record(next,"reviews",id,"Создан тестовый отзыв",$("review-reason").value.trim());
 if(persist(next)){ev.target.reset();$("reviews-filter").value="";renderList("reviews");dashboard();localFeedback("reviews","Тестовый отзыв добавлен только в браузер.","success")}
});
function clearPhoto(){pendingPhoto=null;const c=$("media-preview");c.hidden=true;c.width=c.height=1}
$("media-file").addEventListener("change",async()=>{
 clearPhoto();const ticket=++mediaGeneration,file=$("media-file").files[0];if(!file)return;
 try{if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>4*1024*1024||file.size<1)throw Error("type");
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer()),png=[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,webp=String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
 if(!(file.type==="image/png"&&png||file.type==="image/jpeg"&&jpeg||file.type==="image/webp"&&webp))throw Error("magic");
 const bitmap=await createImageBitmap(file);if(ticket!==mediaGeneration){bitmap.close();return}
 if(bitmap.width*bitmap.height>12000000||Math.max(bitmap.width,bitmap.height)>8000){bitmap.close();throw Error("size")}
 const canvas=$("media-preview"),scale=Math.min(1,600/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const local=canvas.toDataURL("image/jpeg",.68);if(local.length>600000)throw Error("storage");
 pendingPhoto=local;canvas.hidden=false;localFeedback("media","Предпросмотр готов. Файл не отправляется в сеть.","success");
 }catch{if(ticket===mediaGeneration){clearPhoto();$("media-file").value="";localFeedback("media","Выберите корректный JPEG, PNG или WebP до 4 МБ.","warning")}}
});
$("media-upload").addEventListener("submit",ev=>{
 ev.preventDefault();if(!pendingPhoto||!$("media-rights").checked||$("media-reason").value.trim().length<4||!$("media-alt").value.trim())return;
 const next=clone(state);if(next.media.length>=12)return notice("Лимит демо: 12 фотографий.","warning");
 const id="M-DEMO-"+next.next++,alt=$("media-alt").value.trim();next.media.unshift({id,title:alt.slice(0,100),alt,src:pendingPhoto,category:$("media-category").value,status:"hidden",version:1,updated:now()});record(next,"media",id,"Добавлена локальная демо-фотография",$("media-reason").value.trim());
 if(persist(next)){ev.target.reset();clearPhoto();$("media-filter").value="";renderList("media");localFeedback("media","Фотография сохранена локально. Отправки нет.","success")}
});
const values=(obj,path)=>path.reduce((o,k)=>o?.[k],obj);
function setValue(obj,path,v){let o=obj;for(const k of path.slice(0,-1))o=o[k];o[path.at(-1)]=v}
function field(id,path,title,opts={}){
 const holder=$(id);if(!holder)return;const e=mk(opts.area?"textarea":"input");
 if(!opts.area)e.type=opts.text?"text":"number";e.required=true;
 if(!opts.text&&!opts.area){e.min=0;e.max=opts.max||100000000;e.step=opts.step||1;}else e.maxLength=opts.max||400;
 e.value=values(draft,path);e.dataset.path=path.join(".");holder.append(wrap(title,e));
 descriptors.push({e,path,title,numeric:!opts.text&&!opts.area});e.addEventListener("input",()=>{readDraft();reviewed=null;$("review").hidden=true;dirty()});
}
function renderFields(){
 descriptors=[];draft=clone(state.settings);
 for(const id of ["fx-fields","kr-fields","cn-fields","city-fields","hero-fields"])$(id).replaceChildren();
 field("fx-fields",["markup"],"Наценка к курсу ЦБ, %",{max:50,step:.01});
 for(const [key,title] of [["origin","Расходы в стране"],["clearance","Таможенное оформление, ₽"],["broker","Брокер, ₽"]]){
 field("kr-fields",["KR_"+key],title+(key==="origin"?", KRW":""));field("cn-fields",["CN_"+key],title+(key==="origin"?", CNY":""))}
 field("cn-fields",["CN_commission"],"Комиссия, ₽");
 $("kr-pending").textContent="Комиссия Кореи: 3% или 80 000 ₽. Правило выбора и база расчёта пока не согласованы; демо не рассчитывает её автоматически.";
 for(const city of Object.keys(draft.delivery))field("city-fields",["delivery",city],city+", ₽");
 field("hero-fields",["hero_title"],"Заголовок",{text:true,max:120});field("hero-fields",["hero_subtitle"],"Подзаголовок",{area:true,max:400});
 dirty();
}
function readDraft(){for(const {e,path,numeric} of descriptors)setValue(draft,path,numeric?(e.value===""?null:Number(e.value)):e.value.trim())}
function diff(){return descriptors.map(({path,title})=>({title,before:values(state.settings,path),after:values(draft,path),path})).filter(x=>x.before!==x.after)}
function dirty(){const n=diff().length;$("dirty-text").textContent=n?"Изменено полей: "+n:"Изменений нет.";$("preview").disabled=n===0;$("reset").disabled=n===0;}
$("settings-form").addEventListener("submit",e=>e.preventDefault());
$("reason").addEventListener("input",()=>{reviewed=null;$("review").hidden=true});
$("reset").addEventListener("click",()=>{renderFields();$("reason").value="";$("review").hidden=true;reviewed=null;notice("Черновик отменён.","success")});
$("preview").addEventListener("click",()=>{
 readDraft();for(const {e} of descriptors)if(!e.checkValidity()){const tab=e.closest(".tab");if(tab)activate(tab.id);e.reportValidity();return}
 const r=$("reason").value.trim();if(r.length<4)return notice("Укажите причину изменения (не менее 4 символов).","warning");const d=diff();if(!d.length)return;
 const el=$("diff");el.replaceChildren();for(const x of d){const row=mk("div",undefined,"diff-row");row.append(mk("span",x.title),mk("span",fmt(x.before)),mk("span",fmt(x.after)));el.append(row)}
 const show=d.some(x=>String(x.path[0]).startsWith("hero_"));$("hero-preview").hidden=!show;$("preview-title").textContent=draft.hero_title;$("preview-subtitle").textContent=draft.hero_subtitle;
 reviewed={settings:clone(draft),reason:r};$("review").hidden=false;$("review").scrollIntoView({block:"nearest"});$("commit").focus();
});
$("close-review").addEventListener("click",()=>{$("review").hidden=true;reviewed=null;$("preview").focus()});
$("commit").addEventListener("click",()=>{if(!reviewed)return;const next=clone(state);next.settings=reviewed.settings;next.revision++;record(next,"settings","DEMO-"+next.revision,"Изменено полей: "+diff().length,reviewed.reason);if(persist(next)){reviewed=null;$("review").hidden=true;$("reason").value="";renderFields();dashboard();notice("Настройки сохранены только в браузере.","success")}});
function activate(id){all(".tab").forEach(x=>x.hidden=x.id!==id);all("[data-tab]").forEach(x=>x.dataset.tab===id?x.setAttribute("aria-current","page"):x.removeAttribute("aria-current"));$("save-panel").hidden=!["tariff","delivery","content"].includes(id);$("review").hidden=true;reviewed=null;if(["reviews","media","leads","audit"].includes(id))renderList(id)}
all("[data-tab]").forEach(b=>b.addEventListener("click",()=>activate(b.dataset.tab)));
const f=$("audit-filter"),o=mk("option","Тарифы и настройки");o.value="settings";f.append(o);
$("reset-demo").addEventListener("click",()=>{if(!confirm("Сбросить все демонстрационные изменения в этом браузере?"))return;if(persist(clone(seed))){mediaGeneration++;clearPhoto();$("media-upload").reset();$("review-create").reset();for(const k of ["reviews","media","leads","audit"])$(k+"-filter").value="";$("reason").value="";renderFields();dashboard();activate("overview");notice("Демо сброшено. Рабочий сайт не изменился.","success")}});
renderFields();dashboard();activate("overview");
})();
