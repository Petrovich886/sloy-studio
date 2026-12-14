'use strict';
(function(){
const $=id=>document.getElementById(id),many=selector=>Array.from(document.querySelectorAll(selector)),txt=(id,text)=>$(id).textContent=text;
const {H,locations,classTitle}=Polar;
const state={kp:null,ov:null,fl:null};
let current=0,now=Date.now(),saved=0,archive=null,series=[],period=0,column=0,flareLimit=4,flareLevel="all",pending=true,base=now;
try{const last=Number(localStorage.getItem('polyus.location.1'));if(locations[last]&&aperture.includes(last))current=last}catch(e){}
let city=locations[current];
const locale=new Map();
function fmt(t,opts,loc=city){
 if(!Number.isFinite(t))return 'нет данных';
 // NWT stopped the autumn rollback in 2026. Older browser zone databases
 // can still compute UTC−7 for Yellowknife in winter.
 const zone=loc.tz==='America/Yellowknife'&&t>=Date.UTC(2026,10,1)?'Etc/GMT+6':loc.tz;
 const key=zone+JSON.stringify(opts);
 if(!locale.has(key))locale.set(key,new Intl.DateTimeFormat('ru-RU',{timeZone:zone,...opts}));
 return locale.get(key).format(t).replace(/\u00a0/g,' ').replace(/ г\.$/,'');
}
const hm=(t,loc=city)=>fmt(t,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'},loc);
const day=t=>fmt(t,{day:'numeric',month:'short'});
const yearDay=t=>fmt(t,{day:'numeric',month:'short',year:'numeric'});
const when=t=>day(t)+', '+hm(t);
const periodTime=t=>hm(t)+'–'+hm(t+3*H);
const kpNumber=v=>v===null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:2});
const degree=v=>Math.round(v).toLocaleString('ru-RU')+'°';
const tz=(t=now)=>fmt(t,{timeZoneName:'shortOffset',hour:'numeric'}).split(' ').at(-1).replace('GMT','UTC');
const cityPoint=(p)=>p.lat.toFixed(2).replace('.',',')+'° с. ш. · '+Math.abs(p.lon).toFixed(2).replace('.',',')+(p.lon<0?'° з. д.':'° в. д.');
const qIcon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const atlas=new ArcticAtlas($('map'),$('map-tooltip'),changeCity);


function presentImage(blob,filename,alt,title,note){
 const url=URL.createObjectURL(blob),a=$('card-save'),img=$('card-image'),dialog=$('card-dialog');
 a.href=url;a.download=filename;img.src=url;img.alt=alt;
 dialog.classList.toggle("wide",title==="Ваш кадр");txt('card-title',title);txt('card-caption',note);
 dialog.addEventListener('close',()=>{img.removeAttribute('src');a.removeAttribute('href');setTimeout(()=>URL.revokeObjectURL(url),5000)},{once:true});
 if(!dialog.open)dialog.showModal()
}
const finder=new PhotoLab({hm,day,yearDay,tz,fmt,choose:changeCity,notify:message,presentImage});

function renderLocal(){
 const key=['teriberka','murmansk','arkhangelsk','petrozavodsk','salekhard','norilsk','yakutsk','anadyr','tromso','reykjavik','yellowknife','fairbanks'][city.id];
 const planLink=$('pl-home-place');
 if(planLink && key){planLink.href='/windows?place='+key;planLink.textContent='Учебные окна: '+city.name}

 finder.updatePlace(city);
 const t=$( 'local-time' );t.textContent=day(now)+' · '+hm(now);t.dateTime=new Date(now).toISOString();
 many('[data-place]').forEach(e=>e.textContent=city.name);
 $('cities').innerHTML=locations.filter(p=>aperture.includes(p.id)).map(p=>'<button data-city="'+p.id+'" aria-pressed="'+(p.id===city.id)+'"><b>'+p.name+'</b><small>'+p.region+' · '+hm(now,p)+'</small></button>').join('');
 const dark=Polar.night(now,city);
 txt('m-dark',dark.kind==='range'?hm(dark.start)+'–'+hm(dark.end):dark.kind==='long'?'Все сутки':'Нет темноты');
 txt('m-dark-sub',dark.kind==='range'?(day(dark.start)===day(dark.end)?day(dark.start):(fmt(dark.start,{month:'numeric'})===fmt(dark.end,{month:'numeric'})?fmt(dark.start,{day:'numeric'})+'–'+day(dark.end):day(dark.start)+' — '+day(dark.end)))+' · '+tz(dark.start):'Ближайшие 24 часа');
 txt('zone',city.name+' · '+tz()+' · местное время');
}
function changeCity(id){
 if(!locations[id]||!aperture.includes(id))return;city=locations[id];try{localStorage.setItem('polyus.location.1',id)}catch(e){}
 if($('places').open)$('places').close();
 period=0;column=-1;atlas.pick(city);render(true);
}
$('cities').onclick=e=>{let b=e.target.closest('[data-city]');if(b)changeCity(+b.dataset.city)};
$('navButton').onclick=()=>nav(!$('navigation').classList.contains('on'));
function nav(open){
 $('navButton').setAttribute('aria-expanded',String(open));$('navButton').querySelector('use').setAttribute('href',open?'#close':'#menu');$('navigation').classList.toggle('on',open);
}
document.addEventListener('click',e=>{
 const opener=e.target.closest('[data-open]');
 if(opener){
  if(opener.dataset.open==='places')many('#cities button small').forEach((el,i)=>el.textContent=locations[aperture[i]].region+' · '+hm(Date.now(),locations[aperture[i]]));
  if(opener.dataset.open==='alerts'){alertCount();$('test-alert').hidden=true}
  $(opener.dataset.open).showModal()
 }
 if(e.target.closest('[data-close]'))e.target.closest('dialog').close();
 if(!e.target.closest('#navButton'))nav(false);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')nav(false)});
for(const el of many('dialog'))el.addEventListener('click',e=>{
 if(e.target!==el)return;const r=el.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close();
});
function titleForOv(v){return v===0?'Нет сигнала':v<10?'Слабый':v<30?'Умеренный':v<60?'Сильный':'Высокий'}
function stamps(){
 const list=[state.kp,state.ov,state.fl],filled=list.filter(Boolean),archived=filled.filter(k=>k.old);
 const live=filled.length-archived.length;
 let line='Читаем архив NOAA…';
 if(!pending){
  if(live===3)line='NOAA · проверено в '+hm(Math.max(...filled.map(k=>k.checked)))+' · '+tz();
  else if(live>0)line='NOAA · свежих источников: '+live+' из 3. Подробности';
  else if(archived.length)line='Архив NOAA · не текущий прогноз';
  else line='Нет локального архива · доступен расчёт темноты';
 }
 txt('network',line);$('network').parentElement.dataset.archive=String(!pending&&live!==3);
 $('source-details').innerHTML=Object.entries(Polar.sources).map(([key,u])=>{
  const feed=state[key],tag={kp:'Kp · NOAA',ov:'OVATION',fl:'GOES XRS'}[key];
  let value='Нет данных';
  if(feed){
   const stamp=(feed.old?'Архив от '+yearDay(feed.checked):'Проверено '+when(feed.checked));
   const addition=key==='kp'?'Данные до '+when(feed.data.at(-1).t+3*H)+'.':key==='ov'?'Наблюдение '+when(feed.data.obs)+', модель на '+when(feed.data.valid)+'.':feed.data.length?'Последний пик '+when(feed.data[0].t)+'.':'Список пуст.';
   value=stamp+'. '+addition;
  }
  return '<p><a href="'+u+'" target="_blank" rel="noopener noreferrer">'+tag+'</a><br>'+value+'</p>'
 }).join('')+'<p>Все отметки времени на странице: '+city.name+', '+tz()+'.</p>';
}
function renderOv(){
 const feed=state.ov;atlas.setGrid(feed?.data||null);
 if(!feed){
  txt('m-oval','—');txt('m-oval-sub','Нет данных');txt('ov-value','Слой недоступен');txt('ov-text',cityPoint(city));txt('ov-time','Нужны данные модели OVATION.');return
 }
 const v=Polar.ovCell(feed.data,city),title=titleForOv(v);
 txt('m-oval',feed.old?'Архив':title);
 txt('m-oval-sub',feed.old?'OVATION · '+yearDay(feed.data.valid):'Сигнал на '+hm(feed.data.valid));
 txt('ov-value',(feed.old?'Архив · ':'')+'Сигнал: '+v+' из 100');
 txt('ov-text',cityPoint(city));
 txt('ov-time',(feed.old?'Архив, '+yearDay(feed.data.valid)+'. ':'')+'Модель на '+when(feed.data.valid)+' · '+tz(feed.data.valid)+'. Наблюдение: '+when(feed.data.obs)+'. Это не шанс в процентах.');
}
function makePeriods(reset){
 const feed=state.kp;
 base=feed&&feed.old?feed.checked:now;
 series=Polar.periods(feed?.data,base,city);
 if(reset||!series[period])period=0;
 const n=Polar.night(now,city),current=series[0]?.[0],isLive=feed&&!feed.old;
 const best=series[0]?.[Polar.suggested(series[0],base,city)];
 if(!feed){
  txt('m-kp','—');txt('m-kp-sub','Нет данных Kp');txt('m-kp-title','Индекс Kp')
 }else if(feed.old){
  txt('m-kp','Архив');txt('m-kp-sub',yearDay(feed.checked));txt('m-kp-title','Индекс Kp')
 }else{
  txt('m-kp-title','Индекс Kp · '+(classTitle[current?.type]?.toLowerCase()??'нет данных'));
  txt('m-kp',kpNumber(current?.value??null)+(current?.value!=null?' из 9':''));
  txt('m-kp-sub',current?periodTime(current.t)+' · '+tz(current.t):'Планетарный индекс')
 }
 let words='';
 if(n.kind==='light')words='Ближайшие сутки без тёмного неба. Светлые сумерки помешают наблюдению.';
 else if(!isLive)words=(n.nowDark?'Сейчас достаточно темно. ':'Темнота начнётся около '+hm(n.start)+'. ')+(pending?'Читаем архив NOAA.':'В этой версии доступны только архивные данные Kp.');
 else if(best){
  const prefix=n.nowDark?'Уже темно. ':'Стемнеет к '+hm(n.start)+'. ';
  const date=day(best.t)===day(now)?'':day(best.t)+', ';
  words=prefix+'Наибольший Kp ночью: '+kpNumber(best.value)+' ('+date+periodTime(best.t)+').';
 }else words=n.nowDark?'Уже темно. Для ближайших тёмных часов нет оценки Kp.':'Стемнеет около '+hm(n.start)+'. Посмотрите условия в ближайшие часы.';
 txt('verdict',words);
 $('dates').innerHTML=series.map((slots,i)=>{
  const hourStart=(i*24),hourEnd=hourStart+slots.length*3;
  const label=i===0?(feed.old?'0–24 ч':'24 часа'):hourStart+'–'+hourEnd+' ч';
  return '<button data-period="'+i+'" aria-pressed="'+(i===period)+'" aria-label="'+label+' · '+day(slots[0].t)+'">'+label+'</button>';
 }).join('');
 if(reset||!series[period]?.[column])column=Math.max(0,Polar.suggested(series[period]||[],base,city));
 drawSlots();
}
function drawSlots(){
 const slots=series[period]||[],feed=state.kp;
 const range=slots.length?day(slots[0].t)+' — '+day(slots.at(-1).t+3*H):'';
 txt('kp-stamp',feed?(feed.old?'Архив · '+yearDay(feed.checked):range):'Нет данных');
 $('bins').innerHTML=slots.map((s,j)=>{
  const empty=s.value===null;
  const text=empty?'нет данных':kpNumber(s.value),kind={mint:'темно',dawn:'сумерки',day:'светло'}[s.kind];
  return '<button data-slot="'+j+'" aria-pressed="'+(j===column)+'" aria-label="'+when(s.t)+', '+(empty?'нет данных':'Kp '+text)+', '+kind+'" title="'+when(s.t)+' · '+kind+'"><b class="'+s.kind+'" style="--height:'+(empty?0:100*s.value/9)+'%;'+(empty?'background:none':'')+'"><i>'+(empty?'—':text)+'</i></b><time>'+hm(s.t).slice(0,2)+'</time></button>'
 }).join('');
 $('download').disabled=!slots.length;
 if(!slots.length){txt('slot-time','Прогноз недоступен');txt('slot-text','Проверьте соединение и обновите данные.');return}
 chooseSlot(column);
}
function chooseSlot(j){
 column=j;const slot=series[period]?.[column];if(!slot)return;
 many('[data-slot]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.slot===column)));
 txt('slot-time',day(slot.t)+' · '+periodTime(slot.t));
 const light={mint:'Темно',dawn:'Сумерки',day:'Светлое небо'}[slot.kind];
 const kind=slot.value===null?'Значения Kp нет':classTitle[slot.type]+' Kp: '+kpNumber(slot.value);
 $('slot-text').innerHTML='<b>'+kind+'. '+light+'.</b> В '+hm(slot.t+1.5*H)+' Солнце '+(slot.alt>0?'над горизонтом':'под горизонтом')+' на '+degree(Math.abs(slot.alt))+'.'+(slot.value>=5?' Ожидается геомагнитная буря.':'');
 $('download').disabled=slot.value===null;
}
$('dates').onclick=e=>{
 let b=e.target.closest('[data-period]');if(!b)return;
 period=+b.dataset.period;many('[data-period]').forEach(el=>el.setAttribute('aria-pressed',String(b===el)));
 column=Math.max(0,Polar.suggested(series[period],base,city));drawSlots();
};
$('bins').onclick=e=>{const b=e.target.closest('[data-slot]');if(b)chooseSlot(+b.dataset.slot)};
$('bins').onkeydown=e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const ix=Polar.bound(column+(e.key==='ArrowRight'?1:-1),0,series[period].length-1);chooseSlot(ix);$('bins').children[ix].focus()};
function renderFlares(){
 const feed=state.fl,list=feed?.data||[],top=list[0];
 txt('m-flare',feed?.old?'Архив':top?.peak??'—');txt('m-flare-sub',top?(feed.old?top.peak+' · '+yearDay(top.t):'Пик · '+when(top.t)):feed?'В журнале нет вспышек':pending?'Загрузка…':'Журнал недоступен');
 txt('flare-zone',city.name+' · '+tz());
 const rows=list.filter(f=>flareLevel==='all'||'ABCMX'.indexOf(f.peak[0])>='ABCMX'.indexOf(flareLevel));
 $('flare-rows').innerHTML=rows.slice(0,flareLimit).map((f,i)=>{
  const id='event-'+i;
  const details=(Number.isFinite(f.start)?'Начало: '+when(f.start)+'. ':'')+'Пик: '+when(f.t)+'. '+(Number.isFinite(f.end)?'Завершение: '+when(f.end)+'.':'Момент окончания не указан.');
  return '<button class="flare-row" aria-expanded="false" aria-controls="'+id+'"><strong class="'+f.peak[0]+'">'+f.peak+'</strong><span>'+when(f.t)+'</span><small>GOES'+(f.satellite?'-'+f.satellite:'')+'</small>'+qIcon('chev')+'</button><div hidden id="'+id+'" class="flare-detail">'+details+'</div>'
 }).join('')||'<p>'+(feed?'За эти 7 дней вспышек выбранного класса нет.':'Журнал спутников временно недоступен.')+'</p>';
 $('more-flares').hidden=flareLimit>=rows.length;
 txt('flare-stamp',feed?(feed.old?'Архив NOAA от '+yearDay(feed.checked)+'. ':'NOAA · проверено в '+hm(feed.checked)+'. ')+'Время пиков за 7 дней. Событий по фильтру: '+rows.length+'.':'Нет данных.');
}
$('levels').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;flareLimit=4;flareLevel=b.dataset.filter;many('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));renderFlares()};
$('more-flares').onclick=()=>{const prev=flareLimit;flareLimit+=8;renderFlares();$('flare-rows').querySelectorAll('button')[prev]?.focus({preventScroll:true})};
$('flare-rows').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=$(b.getAttribute('aria-controls'));d.hidden=!d.hidden;b.setAttribute('aria-expanded',String(!d.hidden))};
function alertCount(){
 const limit=document.querySelector('[name=limit]:checked').value,list=state.fl?.data;
 const count=list?.filter(x=>'ABCMX'.indexOf(x.peak[0])>='ABCMX'.indexOf(limit)).length;
 txt('alert-count',list?(state.fl.old?'Архив за 7 дней до '+yearDay(state.fl.checked):'За последние 7 дней')+': '+count+' '+(count%10===1&&count%100!==11?'событие':count%10>=2&&count%10<=4&&(count%100<12||count%100>14)?'события':'событий')+' класса '+limit+' и выше.':'Архивный журнал недоступен.');return limit;
}
$('threshold').onchange=()=>{alertCount();$('test-alert').hidden=true};
$('try-alert').onclick=()=>{
 const limit=alertCount(),sample={M:'M2.4',C:'C4.6',X:'X1.1'}[limit];
 const out=$('test-alert');out.innerHTML='<small>Тест · вымышленное событие · '+hm(Date.now())+'</small><strong>Полюс · Солнечная вспышка '+sample+'</strong><p>Порог '+limit+'1.0 превышен. Проверьте полярный овал для точки «'+city.name+'». Вспышка не гарантирует сияния.</p>';out.hidden=false;out.scrollIntoView({block:'nearest'})
};
function render(reset=false){now=Date.now();renderLocal();makePeriods(reset);renderOv();renderFlares();stamps();if($('alerts').open)alertCount()}
async function request(url,ms){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 try{const r=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);
  const x=await r.json();return x
 }finally{clearTimeout(timer)}
}
async function refresh(){
 pending=true;$('reload').disabled=true;stamps();
 const source=archive||await saved;
 const loaded=['kp','ov','fl'].map(key=>{
  try{return [key,{data:Polar.parse[key](source[key]),checked:Date.parse(source.saved),old:true}]}
  catch(e){return [key,null]}
 });
 loaded.forEach(([k,v])=>state[k]=v);pending=false;$('reload').disabled=false;period=0;column=-1;render(true);
}
$('reload').onclick=()=>{if(!pending)refresh()};
function checkAge(){
 const t=Date.now(),prev=now;now=t;
 let changed=Math.floor(t/(3*H))!==Math.floor(prev/(3*H))||day(t)!==day(prev)||Math.sign(Polar.sun(t,city)+12)!==Math.sign(Polar.sun(prev,city)+12);
 for(const [k,v] of Object.entries(state)){
  if(!v||v.old)continue;
  if(!Polar.fresh(k,v.data,t)||(t-v.checked)>(k==='ov'?45*60000:3*H)){v.old=true;changed=true}
 }
 if(changed){render(true)}else{txt('local-time',day(now)+' · '+hm(now));$('local-time').dateTime=new Date(now).toISOString()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAge()});
setInterval(checkAge,60000);
let closeMsg;
function message(s){clearTimeout(closeMsg);txt('message',s);$('message').hidden=false;closeMsg=setTimeout(()=>$('message').hidden=true,3000)}
$('download').onclick=async()=>{
 const slot=series[period]?.[column];if(!slot||slot.value===null||$('download').disabled)return;
 $('download').disabled=true;
 const c=document.createElement('canvas');c.width=1200;c.height=1450;const ctx=c.getContext('2d'),chosen=city;
 try{
 await document.fonts.ready;const pic=await finder.fetchScene(chosen);if(city!==chosen){$('download').disabled=false;return}
 ctx.fillStyle='#06121f';ctx.fillRect(0,0,1200,1450);
 const scale=980/pic.naturalHeight;ctx.drawImage(pic,Math.min(0,Math.max(1200-pic.naturalWidth*scale,600-pic.naturalWidth*scale*plates[city.id].x)),0,pic.naturalWidth*scale,980);
 const g=ctx.createLinearGradient(0,530,0,978);g.addColorStop(0,'#06121f00');g.addColorStop(1,'#06121f');ctx.fillStyle=g;ctx.fillRect(0,520,1200,465);
 function print(s,y,size=42,color='#ffffff',bold=600){ctx.fillStyle=color;ctx.font=bold+' '+size+'px Manrope, sans-serif';ctx.fillText(s,72,y,1056)}
 print('П О Л Ю С       /       С Е В Е Р Н О Е   С И Я Н И Е',100,30);
 print(city.name,837,103,'#ffffff',550);
 print(yearDay(slot.t)+' · '+periodTime(slot.t)+' · '+tz(slot.t),922,47,'#89f6c5');
 print(classTitle[slot.type]+' Kp: '+kpNumber(slot.value)+' из 9',1040,60);
 print('Высота Солнца в '+hm(slot.t+1.5*H)+': '+degree(slot.alt),1112,39,'#d8e6ec');
 print('Проверьте облачность. Сияние не гарантировано.',1210,34,'#d8e6ec');
 print((state.kp.old?'АРХИВ · ':'')+'NOAA SWPC · '+yearDay(state.kp.checked)+', '+hm(state.kp.checked),1340,31,'#a2bdcb');
 print('Панорама: художественная иллюстрация',1387,27,'#a2bdcb');
 c.toBlob(blob=>{$('download').disabled=false;if(!blob){message('Не удалось сохранить изображение.');return}
 presentImage(blob,'Полюс-'+chosen.name+'-'+slot.t+'.png',chosen.name+', '+when(slot.t)+', Kp '+kpNumber(slot.value)+(state.kp.old?', архив':''),'Карточка прогноза',state.kp.old?'Архивные данные NOAA':'Данные NOAA · '+chosen.name)},'image/png');
 }catch(error){$('download').disabled=false;message('Не удалось собрать карточку. Обновите страницу.')}
};
atlas.pick(city);render();
saved=request('media/snapshot.json',6000).then(snapshot=>archive=snapshot).catch(()=>null);
refresh();
})();
