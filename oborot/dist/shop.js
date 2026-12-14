'use strict';
(() => {
const $=id=>document.getElementById(id), all=(s,e=document)=>Array.from(e.querySelectorAll(s));
const panel=$('panel'),content=$('content'),audio=$('audio'),progress=$('progress'),status=$('status'),surface=$('surface');
const num=n=>String(n).padStart(2,'0'),money=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
const icon=n=>'<svg class="ico" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const time=n=>{n=Math.max(0,Math.floor(n)||0);return Math.floor(n/60)+':'+num(n%60)};
const pic=a=>'covers/'+num(a.id)+'.webp',clip=(a,k)=>'sound/'+num(a.id)+'-'+(k+1)+'.mp3';
const text=(e,v)=>{if(e.textContent!==v)e.textContent=v};
const letter=(a)=>'<span class="letter l'+a.id+'" aria-hidden="true"><b>'+a.artist+'</b><i>'+a.name+'</i><small>ОБ–'+num(a.id)+'</small></span>';
const art=a=>'<img width="620" height="620" src="'+pic(a)+'" alt="'+a.alt+'" loading="lazy" draggable="false">'+letter(a);
let index=0, track=0, eng=false,loaded='',serial=0,priorPos=0,mode='',genre='Все',volume=.78,mute=false,rate=33,pitch=1,toastTimer=null,raf=0;
let selected=()=>records[index];
let bag={},saved=true;
const snapshot='oborot.catalogue.v1';
try{
 const values=JSON.parse(localStorage.getItem(snapshot)||'{}');
 for(const a of records){const n=values?.[a.id];if(Number.isInteger(n)&&n>0&&n<=9)bag[a.id]=n}
}catch{saved=false}
let deck=turntable({
  title:k=>selected().tracks[k],play:k=>cue(k),toggle:()=>toggle(),pause:()=>pause(),eject:()=>eject(),
  state:where=>{surface.setAttribute('aria-description',where==='sleeve'?'Пластинка в конверте':where==='out'?'Пластинка вынута':'Пластинка на диске')},
  drop:()=>say('Пластинка на месте. Коснитесь нужной дорожки или нажмите «Слушать».'),
  rate:(r,p)=>setSpeed(r,p),mute:()=>setVolume(volume,!mute),volume:v=>setVolume(v,v===0)
});
function say(t){text($('announce'),t)}
function toast(t){
 const box=$('toast');clearTimeout(toastTimer);
 if(panel.open){say(t);return}
 box.hidden=false;text(box,t);toastTimer=setTimeout(()=>box.hidden=true,2500)
}
function meta(){
 const a=selected();
 $('meta').textContent=a.style+' · 12″ · '+(rate===33?'33⅓':'45')+' об/мин'+(pitch!==1?' · '+(pitch>1?'+':'')+Math.round((pitch-1)*100)+'%':'')
}
function setSpeed(r,p,announce=true){
 rate=r;pitch=p;
 const multiplier=(r===45?1.35:1)*pitch;
 audio.defaultPlaybackRate=multiplier;audio.playbackRate=multiplier;
 if('preservesPitch'in audio)audio.preservesPitch=false;
 const rotor=document.querySelector('.rotor').getAnimations?.()?.[0];
 if(rotor&&rotor.updatePlaybackRate)rotor.updatePlaybackRate(multiplier);
 else document.documentElement.style.setProperty('--rpm',1.8/multiplier+'s');
 meta();if(announce)say($('meta').textContent);
}
function setVolume(v,m){
 mute=m;volume=Math.max(0,Math.min(1,v));
 if(!volume&&!mute)volume=.65;
 audio.volume=volume;audio.muted=mute;
 deck.sonic(volume,mute);
 const b=$('mute');b.title=mute?'Включить звук':'Выключить звук';
 b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(mute));
 b.innerHTML=icon(mute?'silent':'sound');
 document.body.classList.toggle('running',eng&&!mute);renderStatus()
}
function renderStatus(){
 text(status,(mute?'Без звука · ':'')+'А'+(track+1)+' · '+selected().tracks[track]);
}
function meter(){
 const d=selected().lengths[track],duration=Number.isFinite(audio.duration)&&loaded===clip(selected(),track)?audio.duration:d;
 const at=loaded===clip(selected(),track)&&Number.isFinite(audio.currentTime)?audio.currentTime:priorPos*duration;
 const p=Math.min(1,Math.max(0,at/duration||0));
 progress.value=Math.round(1000*p);
 progress.style.setProperty('--pos',p*100+'%');
 progress.setAttribute('aria-valuetext',time(at)+' из '+time(Math.round(duration)));
 text($('from'),time(at));text($('to'),time(Math.round(duration)));
 deck.time(p)
}
function clock(){
 cancelAnimationFrame(raf);meter();
 if(eng&&!document.hidden)raf=requestAnimationFrame(clock)
}
function position(p){
 p=Math.max(0,Math.min(.9999,p));priorPos=p;
 if(loaded===clip(selected(),track)&&Number.isFinite(audio.duration))audio.currentTime=p*audio.duration;
 meter()
}
progress.addEventListener('input',()=>position(+progress.value/1000));
function update(){
 const b=$('listen-button'),name=eng?'Пауза':loaded&&audio.currentTime>.05&&!audio.ended?'Продолжить':'Слушать';
 b.innerHTML=icon(eng?'pause':'play')+'<span>'+name+'</span>';
 b.setAttribute('aria-label',name+' · '+selected().tracks[track]);
 document.body.classList.toggle('running',eng&&!mute);
 all('.track').forEach(t=>{
  const same=Number(t.dataset.track)===track;
  t.classList.toggle('chosen',same&&!!loaded);
  t.setAttribute('aria-pressed',String(same&&eng));
  t.querySelector('.no').innerHTML=same&&eng?icon('pause'):'А'+(Number(t.dataset.track)+1);
 });
 all('.release').forEach(r=>{
  const a=records[Number(r.dataset.id)-1],now=a.id===selected().id&&eng;
  r.classList.toggle('playing-card',now);
  const q=r.querySelector('.quick');
  q.setAttribute('aria-label',(now?'Пауза':'Слушать')+': '+a.artist+' — '+a.name);
  q.innerHTML=icon(now?'pause':'play')
 });
 renderStatus();clock()
}
function stopSound(){
 ++serial;eng=false;cancelAnimationFrame(raf);audio.pause();loaded='';audio.removeAttribute('src');audio.load();priorPos=0;
}
function pause(){
 ++serial;audio.pause();eng=false;
 if(loaded)deck.set(track,progress.value/1000,false);
 update()
}
function eject(quick=false){
 stopSound();track=0;deck.reset(quick);update();say('Пластинка возвращена в конверт')
}
function error(token){
 if(token!==serial||!loaded)return;
 eng=false;deck.set(track,0,false);update();text(status,'Не удалось включить. Нажмите «Слушать» ещё раз.');say(status.textContent);loaded=''
}
function cue(k,resume=false){
 const a=selected(),url=clip(a,k),token=++serial;
 if(!resume||k!==track)priorPos=0;
 track=k;
 if(loaded!==url){
  audio.src=url;loaded=url;
 }else if(!resume||audio.ended){audio.currentTime=0;priorPos=0}
 audio.muted=mute;audio.volume=volume;
 const play=audio.play(); // inside the initiating gesture; never wait for the flight animation
 eng=true;deck.set(track,resume?priorPos:0,true);update();
 play?.catch(()=>error(token));
 say('А'+(track+1)+'. '+a.tracks[k]+(mute?'. Звук отключён':''));
}
function toggle(){if(eng)pause();else cue(track,true)}
audio.addEventListener('loadedmetadata',()=>{
 if(!loaded)return;setSpeed(rate,pitch,false);
 if(priorPos>0&&Number.isFinite(audio.duration)){audio.currentTime=priorPos*audio.duration;priorPos=0}
 meter()
});
audio.addEventListener('ended',()=>{
 if(!eng||!audio.ended)return;
 if(track<2)cue(track+1);else{
   stopSound();deck.finish();track=0;update();
   say('Сторона А закончилась');text(status,'Сторона А закончилась')
 }
});
audio.addEventListener('pause',()=>{if(eng&&audio.paused&&!audio.ended&&audio.readyState>=2)pause()});
audio.addEventListener('timeupdate',()=>{if(eng)meter()});
document.addEventListener('visibilitychange',clock);
addEventListener('pagehide',()=>{if(eng)pause()});
function trackRows(a){
 return a.tracks.map((n,i)=>'<li><button class="track" data-track="'+i+'" aria-label="А'+(i+1)+'. '+n+', '+time(Math.round(a.lengths[i]))+'"><span class="no">А'+(i+1)+'</span>'+n+'<span class="time">'+time(Math.round(a.lengths[i]))+'</span></button></li>').join('')
}
function select(i,{jump=false,start=false,keep=false}={}){
 const next=(i+records.length)%records.length;
 if(index!==next||!keep){
  stopSound();index=next;track=0;deck.reset(true);
  const a=selected();
  $('front').src=pic(a);$('front').alt=a.alt;
  $('sleeve').querySelector('.letter')?.remove();
  $('sleeve').insertAdjacentHTML('beforeend',letter(a));
  $('sleeve').setAttribute('aria-label','Рассмотреть обложку: '+a.name);
  text($('album'),a.name);text($('artist'),a.artist);meta();
  text($('number'),num(index+1)+' / '+num(records.length));
  document.documentElement.style.setProperty('--wall',a.wall);
  document.documentElement.style.setProperty('--label',a.color);
  text($('label-name'),'ОБОРОТ');text($('disc-name'),a.name.toUpperCase());
  $('tracks').innerHTML=trackRows(a);cartUI();update();say(a.artist+', '+a.name);
 }
 if(jump){$('listen').focus({preventScroll:true});$('listen').scrollIntoView({block:'start'})}
 if(start)cue(track,false)
}
function change(delta){select(index+delta)}
$('back').onclick=()=>change(-1);$('forward').onclick=()=>change(1);
$('sleeve').onclick=()=>open('album');
$('listen-button').onclick=toggle;$('eject').onclick=()=>eject();
$('mute').onclick=()=>setVolume(volume,!mute);
$('about').onclick=()=>open('album');
$('buy').onclick=()=>add(selected().id);
function cartUI(){
 const n=Object.values(bag).reduce((a,b)=>a+b,0);
 text($('bag-count'),String(n));const tag=$('bag-count').parentNode;
 tag.classList.toggle('full',n>0);tag.setAttribute('aria-label','Корзина. Выбрано: '+n);
 for(const b of all('[data-add],#buy')){
  const a=b.id==='buy'?selected():records[+b.dataset.add-1];
  const has=!!bag[a.id];b.classList.toggle('added',has);
  if(b.classList.contains('buy'))b.innerHTML=icon(has?'check':'plus')+(has?'В корзине':'В корзину')+' · '+money(a.price);
  else b.innerHTML=icon(has?'check':'plus');
  b.setAttribute('aria-label',(has?'Посмотреть в корзине: ':'Добавить в корзину: ')+a.name+', '+money(a.price));
 }
}
function save(){
 try{localStorage.setItem(snapshot,JSON.stringify(bag));saved=true}catch{saved=false}
 cartUI()
}
function add(id){
 if(bag[id]){open('bag');return}
 bag[id]=1;save();toast('«'+records[id-1].name+'» в корзине')
}
function showCart(){
 const list=records.filter(a=>bag[a.id]);
 const total=list.reduce((t,a)=>t+a.price*bag[a.id],0);
 return !list.length?'<h3>Здесь пока тихо</h3><p>Кладите в корзину пластинки, к которым хочется вернуться.</p><button class="action" data-open="catalog">Смотреть каталог</button>':
 list.map(a=>'<div class="row"><img width="83" height="83" alt="" src="'+pic(a)+'"><div><div class="item-name">'+a.name+'</div><small>'+a.artist+'</small><div class="counter"><button data-id="'+a.id+'" data-adjust="-1" aria-label="Уменьшить количество: '+a.name+'" '+(bag[a.id]<=1?'disabled':'')+'>−</button><span>'+bag[a.id]+'</span><button data-id="'+a.id+'" data-adjust="1" aria-label="Добавить экземпляр: '+a.name+'" '+(bag[a.id]>=9?'disabled':'')+'>+</button><button data-id="'+a.id+'" data-adjust="0" class="del" aria-label="Убрать: '+a.name+'">Убрать</button></div></div><strong class="costs">'+money(a.price*bag[a.id])+'</strong></div>').join('')+
 '<div class="total">Итого <b>'+money(total)+'</b></div><button class="action wide" id="export">Скачать список</button><p class="tiny">Демонстрационная корзина. Цены условные, оформить заказ и оплатить здесь нельзя. '+(saved?'Выбор хранится в этом браузере.':'Браузер не сохраняет выбор между сеансами.')+'</p><button class="link" data-open="catalog">Вернуться к пластинкам</button>'
}
function download(){
 let s='ОБОРОТ · Моя подборка\n\n',sum=0;
 for(const a of records)if(bag[a.id]){
   s+=a.artist+' — '+a.name+' / '+a.style+' / '+bag[a.id]+' × '+money(a.price)+'\n';
   sum+=a.price*bag[a.id]
 }
 s+='\nИтого: '+money(sum)+'\nДемонстрационный список. Не заказ. Цены условные.\n';
 const a=document.createElement('a');a.download='Оборот — подборка.txt';
 a.href=URL.createObjectURL(new Blob(['\uFEFF',s],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000)
}
const help='<h3>Если хочется сразу музыку</h3><p>Нажмите «Слушать» или выберите название дорожки. Пластинка сама переедет на диск. До первого нажатия звука нет.</p>'+
 '<h3>Если хочется руками</h3><ol><li><b>Потяните за чёрный край.</b> Достаньте пластинку из конверта и перенесите на круглый диск. Или нажмите на край дважды: первый раз, чтобы вынуть, второй, чтобы положить.</li>'+
 '<li><b>Возьмитесь за красную головку.</b> Перенесите её на одно из трёх колец винила. Можно просто коснуться кольца. Снаружи звучит А1, посередине А2, ближе к этикетке А3.</li>'+
 '<li><b>Поиграйте со звуком.</b> Кнопки 33 и 45 меняют скорость. Вертикальный ползунок справа уточняет высоту тона, касание без движения возвращает его в центр. Нижняя ручка меняет громкость, нажатие отключает звук.</li></ol>'+
 '<h3>Клавиатура</h3><p>Клавишей Tab выберите винил или проигрыватель. Ввод или пробел выполняют действие. Цифры 1, 2, 3 и стрелки влево и вправо выбирают дорожку. Вверх и вниз регулируют громкость. Home ставит 33⅓ оборота, End — 45. Плюс и минус меняют скорость на один процент. Escape возвращает винил в конверт.</p>'+
 '<p class="tiny">Все фрагменты заканчиваются после третьей дорожки. Скорость по умолчанию 33⅓ оборота в минуту.</p><button data-open="listen" class="action">К проигрывателю</button>';
const story='<h3>Сначала послушать</h3><p>В привычной лавке можно перебрать конверты, задержаться у одной обложки, а потом попросить поставить пластинку. Именно этот момент мы и перенесли на экран.</p>'+
 '<h3>Кто здесь играет</h3><p>Восемь вымышленных артистов, у каждого свой маленький мир. Для проекта написаны 24 миниатюры. Бас, партии клавиш, ударные, шорох винила и имитации акустических инструментов собраны синтезом, без чужих треков и сэмплов.</p>'+
 '<h3>Как устроена лавка</h3><p>Для конвертов созданы цифровые иллюстрации с помощью генеративной графики и авторской типографики. Корпус проигрывателя смоделирован в Blender. Винил, шарнир и игла двигаются по координатам этой модели прямо в браузере.</p>'+
 '<p class="tiny">«Оборот» — проект для портфолио. Лавка и выпуски вымышлены. Цены для примера, оформить или оплатить заказ нельзя. Корзина сохраняется только на этом устройстве. Шрифты Inter, Oswald и Cormorant Garamond распространяются по лицензии SIL OFL.</p><button data-open="catalog" class="action">Выбрать пластинку</button>';
function open(key){
 if(['listen','catalog'].includes(key)){
  if(panel.open)panel.close();
  $(key).focus({preventScroll:true});$(key).scrollIntoView({block:'start'});return
 }
 mode=key;const a=selected();
 text($('heading'),({help:'Как слушать',story:'О лавке и музыке',bag:'Корзина',album:a.name})[key]);
 content.innerHTML=key==='bag'?showCart():key==='help'?help:key==='story'?story:
 '<div class="artbox poster">'+art(a)+'</div><h3>'+a.artist+' · '+a.style+'</h3><p>'+a.about+'</p><p>'+a.tip+'</p><p class="tiny">'+a.edition+' · 12″ · 33⅓ об/мин</p><button data-add="'+a.id+'" class="buy wide"></button><p class="tiny">Демонстрационная цена. Пластинка не продаётся. <a class="reserve-link" href="cabinet.html?record='+a.id+'">Забронировать в демо</a></p><button data-open="listen" class="link">К проигрывателю</button>';
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;panel.querySelector('.close').focus({preventScroll:true});cartUI()
}
panel.querySelector('.close').onclick=()=>panel.close();
panel.addEventListener('click',e=>{if(e.target===panel&&e.clientX<panel.getBoundingClientRect().left)panel.close()});
panel.addEventListener('close',()=>{mode='';content.replaceChildren()});
function filter(){
 const norm=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
 const q=norm($('query').value);
 const list=records.filter(a=>(genre==='Все'||genre===a.genre)&&norm([a.name,a.artist,a.style,a.genre,...a.tracks].join(' ')).includes(q));
 const order=$('sort').value;
 if(order==='title')list.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 if(order==='cheap'||order==='expensive')list.sort((a,b)=>(a.price-b.price)*(order==='cheap'?1:-1));
 $('releases').innerHTML=list.map(a=>'<article class="release" data-id="'+a.id+'"><div class="artbox"><button class="record-art" data-select="'+a.id+'" aria-label="Выбрать пластинку: '+a.artist+' — '+a.name+'">'+art(a)+'</button><button class="quick" data-quick="'+a.id+'">'+icon('play')+'</button></div><h3><button class="cardtitle" data-select="'+a.id+'">'+a.name+'</button></h3><p class="cardnote">'+a.artist+' · '+a.style+'</p><div class="cardbar"><b>'+money(a.price)+'</b><button data-add="'+a.id+'"></button></div><a class="reserve-link" href="cabinet.html?record='+a.id+'">Демо-бронь</a></article>').join('');
 $('empty').hidden=!!list.length;text($('count'),String(list.length));
 all('button',$('genres')).forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===genre)));
 cartUI();update()
}
$('query').oninput=filter;$('sort').onchange=filter;
$('clear').onclick=()=>{$('query').value='';genre='Все';filter();$('query').focus()};
$('genres').onclick=e=>{if(e.target.tagName==='BUTTON'){genre=e.target.textContent;filter()}};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.open)open(d.open);
 else if(d.track!==undefined){if(+d.track===track&&eng)pause();else cue(+d.track,true)}
 else if(d.select)select(+d.select-1,{jump:true,keep:true});
 else if(d.quick){
  if(+d.quick===index+1)toggle();else select(+d.quick-1,{start:true});
  if(eng){$('listen').focus({preventScroll:true});$('listen').scrollIntoView({block:'start'})}
 }
 else if(d.add)add(+d.add);
 else if(b.id==='export')download();
 else if(d.adjust!==undefined&&mode==='bag'){
   const id=+d.id,n=+d.adjust;
   if(n===0)delete bag[id];else bag[id]=Math.max(1,Math.min(9,(bag[id]||0)+n));
   const y=panel.scrollTop;content.innerHTML=showCart();save();panel.scrollTop=y;
   const same=all('[data-adjust]',content).find(c=>+c.dataset.id===id&&+c.dataset.adjust===n&&!c.disabled);
   (same||content.querySelector('button:not(:disabled)')||panel.querySelector('.close')).focus({preventScroll:true});
   say(n?'Количество изменено':'Пластинка убрана')
 }
});
setVolume(volume,false);select(0);filter()
})();
