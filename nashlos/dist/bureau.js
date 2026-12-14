'use strict';
(()=>{
const {zones,tones,types,seals,items,criteria,blank,matches,find,counts,other,relax}=archive;
const $=id=>document.getElementById(id),ico=s=>'<svg aria-hidden="true"><use href="#'+s+'"/></svg>';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const num=n=>n+' '+(n%10===1&&n!==11?'находку':n%10>=2&&n%10<=4&&(n<10||n>=20)?'находки':'находок');
const count=n=>n%10===1&&n!==11?n+' находка':num(n);
const sprite=i=>'--x:'+(i%4)*100/3+'%;--y:'+Math.floor(i/4)*20+'%';
const img=i=>'<span class="prop" aria-hidden="true" style="'+sprite(i)+'"></span>';
const move=(node,anchor=node)=>{node.focus({preventScroll:true});anchor.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})};
const announce=t=>{$('report').textContent=t};
const nameValue=(q,k)=>k==='where'?zones[+q[k]].name:k==='when'?q[k]+' сентября':k==='type'?types[+q[k]]:tones.find(t=>q[k]===t[0])[1];
const describe=q=>criteria.filter(k=>q[k]!=='').map(k=>nameValue(q,k)).join(' · ');
let q=blank(),matchesNow=find(q),limit=8,picked=[],sample=false,list=false,ticket=null,anchor=null;
const sheet=$('sheet'),stage=$('stage'),map=$('map'),gallery=$('items');
for(const [k,name] of types.entries())$('type').add(new Option(name,String(k)));
for(const [k,z]of zones.entries())$('where').add(new Option(z.name,String(k)));
for(let i=8;i<=14;i++)$('when').add(new Option(i+' сентября',String(i)));
for(const [key,label,co] of tones){
 const b=document.createElement('button');b.type='button';b.className='sw';b.setAttribute('aria-label',key?label:'Любой цвет');b.title=key?label:'Любой цвет';b.dataset.tone=['white','pink','yellow','orange'].includes(key)?'light':'dark';
 b.innerHTML='<i style="--colour:#'+co+'">'+ico('check')+'</i>';
 b.dataset.c=key;b.onclick=()=>{q.colour=q.colour===key?'':key;changed()};
 $('tones').append(b)
}
for(const key of ['type','where','when'])$(key).onchange=()=>{q[key]=$(key).value;changed(key==='where')};
$('search-area').onsubmit=e=>{e.preventDefault();viewResults()};
$('reset').onclick=()=>{resetSearch();announce('Поиск очищен. Видны все 24 находки.')};
function viewResults(){move($('foundTitle'),$('shelf'))}
function resetSearch(){q=blank();sample=false;limit=8;fit();sync()}
function changed(isPlace=false){
 sample=false;limit=8;if(isPlace&&zoom>1)focusZone();sync()
}
let zoom=1,cx=.5,cy=.5,pan=null,settle=0;
const pins=zones.map((z,i)=>{
 const node=document.createElement('button');node.className='pin';node.type='button';
 node.innerHTML='<span class="prop" aria-hidden="true"></span><span>'+z.name+'</span><span class="qty"></span>';
 node.onclick=()=>{q.where=q.where===String(i)?'':String(i);changed(true)};
 $('markers').append(node);return node
});
function project(z,b){
 // The city plate fills the frame without stretching: map the locations through its central crop.
 const scaleX=Math.max(1,1.5*b.height/b.width),scaleY=Math.max(1,b.width/(1.5*b.height));
 return [.5+(z.x/100-.5)*scaleX,.5+(z.y/100-.5)*scaleY]
}
function plot(animate=true){
 const b=map.getBoundingClientRect();if(!b.width)return;
 const d=1/(2*zoom);cx=clamp(cx,d,1-d);cy=clamp(cy,d,1-d);
 const x=.5-cx*zoom,y=.5-cy*zoom;
 map.classList.toggle('zoomed',zoom>1);
 map.classList.toggle('glide',animate&&!pan);clearTimeout(settle);
 if(animate)settle=setTimeout(()=>map.classList.remove('glide'),300);
 $('plane').style.transform='translate('+(x*100)+'%, '+(y*100)+'%) scale('+zoom+')';
 const whole=$('whole'),controls=map.querySelector('.scale');whole.hidden=zoom===1;
 const right=controls.offsetLeft-6,rightTop=controls.offsetTop-10,back=whole.offsetLeft+whole.offsetWidth+6,backTop=whole.offsetTop-10;
 for(const [i,z]of zones.entries()){
  const [ax,ay]=project(z,b),node=pins[i],u=x+zoom*ax,v=y+zoom*ay;
  node.hidden=zoom>1&&(u<-.008||u>1.008||v<-.005||v>1.005);
  if(node.hidden)continue;
  const w=node.offsetWidth/2,h=node.offsetHeight/2;
  const icon=node.classList.contains('has-thing')&&b.width>480;
  const left=clamp(u*b.width,w+(icon?19:9),b.width-w-9);
  let top=clamp(v*b.height,h+(icon?20:10),b.height-h-11);
  if(left+w>right&&top+h>rightTop)top=rightTop-h;
  if(zoom>1&&left-w<back&&top+h>backTop)top=backTop-h;
  node.style.left=left+'px';node.style.top=top+'px'
 }
 $('minus').disabled=zoom<=1;$('plus').disabled=zoom>=2;
 if(zoom===1)map.removeAttribute('tabindex');else map.tabIndex=0
}
function fit(){zoom=1;cx=cy=.5;plot()}
function focusZone(){
 if(q.where!==''){[cx,cy]=project(zones[+q.where],map.getBoundingClientRect())}
 else{cx=cy=.5}plot()
}
function changeZoom(dir){
 const active=document.activeElement;
 zoom=clamp(zoom+dir*.5,1,2);if(zoom===1)fit();else if(q.where!==''&&zoom===1.5)focusZone();else plot();
 if(active?.disabled&&map.contains(active))(zoom>1?map:$('plus')).focus({preventScroll:true})
}
$('plus').onclick=()=>changeZoom(1);$('minus').onclick=()=>changeZoom(-1);$('whole').onclick=()=>{fit();$('plus').focus({preventScroll:true})};
map.addEventListener('keydown',e=>{
 if(zoom<=1||e.altKey||e.metaKey||e.ctrlKey)return;
 const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
 if(!dir)return;e.preventDefault();cx+=dir[0]*.087;cy+=dir[1]*.087;if(e.target.closest('.pin'))map.focus({preventScroll:true});plot()
});
map.addEventListener('pointerdown',e=>{
 if(zoom<=1||pan||e.button!==0||e.target.closest('button'))return;
 pan={x:e.clientX,y:e.clientY,cx,cy,id:e.pointerId};map.classList.add('dragging');
 try{map.setPointerCapture(e.pointerId)}catch{}
});
map.addEventListener('pointermove',e=>{
 if(!pan||pan.id!==e.pointerId)return;
 cx=pan.cx-(e.clientX-pan.x)/map.clientWidth/zoom;cy=pan.cy-(e.clientY-pan.y)/map.clientHeight/zoom;plot(false)
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(event,e=>{
 if(pan?.id===e.pointerId){pan=null;map.classList.remove('dragging')}
});
function updateMap(){
 const n=counts(q);
 pins.forEach((p,i)=>{
  const options=items.filter(it=>it.z===i&&matches(it,q,'where'));
  const cover=options.find(a=>a.i===zones[i].cover)||options[0];
  p.classList.toggle('has-thing',!!cover);p.classList.toggle('off',!cover);
  const shot=p.querySelector('.prop');shot.hidden=!cover;if(cover)shot.style.cssText=sprite(cover.i);
  p.querySelector('.qty').textContent=n[i];p.setAttribute('aria-pressed',String(q.where===String(i)));
  p.setAttribute('aria-label',zones[i].name+': '+count(n[i]));
 });
 plot(false)
}
if('ResizeObserver'in window)new ResizeObserver(()=>plot(false)).observe(map);
else window.addEventListener('resize',()=>plot(false));
document.fonts.ready.then(()=>plot(false));
function showExample(){
 if(sample){picked=[0,1];updatePick();compare();return}
 q={where:'0',when:'12',type:'0',colour:'orange'};limit=8;sample=true;fit();sync();
 announce('Два рюкзака на вокзале. Подсказка: тёмные ремешки, а под клапаном кит. Выберите «Сравнить рюкзаки».')
}
$('try').onclick=showExample;
function sync(){
 matchesNow=find(q);
 const n=matchesNow.length,filtered=describe(q);
 for(const f of ['where','when','type']){$(f).value=q[f];$(f).parentElement.classList.toggle('selected',q[f]!=='')}
 $('colourName').textContent=nameValue(q,'colour');
 for(const b of $('tones').children)b.setAttribute('aria-pressed',String(q.colour===b.dataset.c));
 $('goText').textContent=n?'Показать '+num(n):'Расширить поиск';
 $('hint0').hidden=n!==0;$('hint0').textContent=n?'':'Совпадений нет. Ниже можно изменить условия.';
 $('caseTitle').textContent=sample?'12 сентября · Вокзал':'Два рюкзака у вокзала';
 $('caseText').textContent=sample?'Ищем рыжий рюкзак с тёмными ремешками. Под клапаном вышит кит.':'Как отличить свой? Попробуйте на примере.';
 $('try').querySelector('span').textContent=sample?'Сравнить рюкзаки':'Разобрать пример';
 $('example').classList.toggle('active',sample);
 $('foundTitle').innerHTML=(filtered?'Результаты':'Все находки')+' <span id="total">'+n+'</span>';
 const crumbs=$('crumbs');crumbs.replaceChildren();crumbs.hidden=!filtered;
 if(filtered){
  for(const key of criteria)if(q[key]!==''){
   const b=document.createElement('button');b.innerHTML=nameValue(q,key)+ico('x');b.setAttribute('aria-label','Убрать условие: '+nameValue(q,key));b.onclick=()=>{q[key]='';changed(key==='where');$('foundTitle').focus({preventScroll:true})};
   crumbs.append(b)
  }
  const b=document.createElement('button');b.textContent='Сбросить всё';b.onclick=()=>{resetSearch();$('foundTitle').focus({preventScroll:true})};crumbs.append(b)
 }
 updateMap();paintItems();updatePick();announce((filtered?filtered+'. ':'')+(n?count(n):'Нет совпадений. Можно расширить поиск.'))
}
function paintItems(){
 gallery.replaceChildren();gallery.classList.toggle('list',list);
 $('asGrid').setAttribute('aria-pressed',String(!list));$('asList').setAttribute('aria-pressed',String(list));
 const empty=$('empty');empty.hidden=!!matchesNow.length;
 if(!empty.hidden){
  const hint=relax(q);empty.innerHTML='<h3>Таких записей нет</h3><p>Если убрать '+hint.removed.map(k=>'«'+nameValue(q,k)+'»').join(' и ')+', можно увидеть '+num(hint.total)+'. Остальные условия сохранятся.</p><div class="two"><button class="primary">Показать '+num(hint.total)+'</button><button class="text">Очистить всё</button></div>';
  empty.querySelector('.primary').onclick=()=>{q=hint.q;changed(true);viewResults()};empty.querySelector('.text').onclick=()=>{resetSearch();viewResults()}
 }
 for(const it of matchesNow.slice(0,limit)){
  const li=document.createElement('li');li.className='record';li.dataset.id=it.i;
  li.innerHTML='<button class="open"><span class="shot"><span class="serial">'+it.code+'</span>'+img(it.i)+'</span><span class="blurb"><b>'+it.name+'</b><span>'+it.place+' · '+it.date+'</span><span class="feature">'+it.badge+'</span></span></button><button type="button" class="pick"></button>';
  li.querySelector('.open').setAttribute('aria-label',it.name+' '+it.code+', '+it.place+', '+it.date+'. '+it.badge+'. Открыть');
  li.querySelector('.open').onclick=()=>details(it.i);
  li.querySelector('.pick').onclick=()=>togglePick(it.i);
  gallery.append(li)
 }
 const short=matchesNow.length===1||matchesNow.length===2;
 $('guide').hidden=!short;
 $('results').className=short?'short'+(matchesNow.length===1?' single':'')+(list?' rows':''):'';
 if(short){
  const [a,b]=matchesNow,pair=!!b,twins=pair&&a.name===b.name&&a.z===b.z;
  $('guideTitle').textContent=twins?'Посмотрите на ремешки':pair?'Остались две вещи':'Осталась одна вещь';
  $('guideText').dataset.hint=twins?'У одного рюкзака они чёрные, у второго светлые. Есть и другая подсказка: знак под клапаном.':pair?'Сравните приметы рядом. Детали, которые не совпадают, выделены синим.':'Сначала проверьте место и отделку. Если вещь похожа, найдите скрытый знак по подсказке владельца.';
  $('quick').innerHTML=ico(pair?'compare':'tag')+(pair?'Сравнить эти вещи':'Открыть запись '+a.code);
  $('quick').onclick=()=>{
   if(!pair){details(a.i);return}
   picked=[a.i,b.i];updatePick();compare()
  }
 }
 const left=matchesNow.length-limit;$('more').hidden=left<=0;$('more').textContent='Показать ещё '+Math.min(8,left);
}
$('more').onclick=()=>{const old=limit;limit+=8;paintItems();updatePick();gallery.children[old]?.querySelector('.open').focus();announce('Показано '+gallery.children.length+' из '+matchesNow.length)};
$('asGrid').onclick=()=>{list=false;paintItems();updatePick()};$('asList').onclick=()=>{list=true;paintItems();updatePick()};
function updatePick(){
 const elsewhere=matchesNow.length===2&&picked.some(i=>!matchesNow.some(it=>it.i===i));
 $('guide').classList.toggle('busy',elsewhere);$('quick').hidden=elsewhere;
 if(!$('guide').hidden)$('guideText').textContent=elsewhere?'В сравнении осталась вещь из другой выдачи. Очистите сравнение, чтобы сопоставить эти две находки.':$('guideText').dataset.hint;
 for(const node of gallery.children){
  const i=+node.dataset.id,active=picked.includes(i),b=node.querySelector('.pick');
  node.classList.toggle('chosen',active);b.setAttribute('aria-pressed',String(active));
  b.title=active?'Убрать из сравнения':'Добавить к сравнению';
  b.setAttribute('aria-label',b.title+': '+items[i].code);b.innerHTML=ico(active?'check':'compare');
 }
 $('navCompare').setAttribute('aria-label','Сравнение: '+picked.length+' из 2');$('nComp').textContent=picked.length;$('navCompare').dataset.filled=String(!!picked.length);
 $('tray').hidden=!picked.length;document.body.classList.toggle('has-pick',!!picked.length);
 $('picks').innerHTML=picked.map(i=>img(i)).join('');$('compareNow').textContent=picked.length===2?'Сравнить 2 вещи':'Подобрать похожую'
}
function togglePick(i){
 if(picked.includes(i))picked=picked.filter(j=>j!==i);
 else if(picked.length<2)picked.push(i);
 else{
  pop('Заменить вещь?','<p class="context">В сравнении уже две находки. Какую заменить на '+items[i].code+'?</p><div class="swap">'+picked.map(j=>'<button class="pickrow" data-swap="'+j+'">'+img(j)+'<b>'+items[j].name+'</b><small>'+items[j].code+'</small></button>').join('')+'</div><button class="text" data-act="close">Оставить как есть</button>','Сравнение');stage.querySelectorAll('[data-swap]').forEach(b=>b.onclick=()=>{picked=picked.map(j=>j===+b.dataset.swap?i:j);updatePick();sheet.close()});return
 }
 updatePick();announce('Для сравнения выбрано: '+picked.length+' из 2.')
}
$('clearCompare').onclick=()=>{picked=[];updatePick();announce('Сравнение очищено');$('navCompare').focus({preventScroll:true})};
function navComparison(){
 if(!picked.length){pop('Выберите две вещи','<p class="context">В каталоге отметьте две находки кнопкой '+ico('compare')+' или подберите похожую вещь из подробной записи.</p><div class="two"><button class="primary" data-act="catalog">Открыть находки</button><button class="text" data-act="demo">Сравнить рюкзаки</button></div>','Сравнение');return}
 if(picked.length===1)picked.push(other(picked[0],matchesNow.map(a=>a.i)).i);
 updatePick();compare()
}
$('navCompare').onclick=navComparison;$('compareNow').onclick=navComparison;
function pop(title,html,label){
 if(!sheet.open)anchor=document.activeElement;
 $('label').textContent=label;stage.innerHTML='<h2 tabindex="-1" id="sheetTitle">'+title+'</h2>'+html;
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;$('sheetTitle').focus({preventScroll:true})
}
$('close').onclick=()=>sheet.close();
sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()});
sheet.addEventListener('close',()=>{if(anchor&&anchor.isConnected&&anchor.getClientRects().length)anchor.focus({preventScroll:true});anchor=null});
function infoRows(it){
 return [['Место',it.place],['Поступление',it.date+' · '+it.time],['Отделка',it.detail],['Примета',it.badge]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')
}
function details(i){
 const it=items[i];pop(it.name,'<div class="detail"><div class="shot">'+img(i)+'</div><dl>'+infoRows(it)+'</dl></div><p class="context">'+it.where+'</p><div class="two"><button class="primary" data-act="verify" data-id="'+i+'">'+ico('secure')+'Сверить примету</button><button class="quiet" data-act="similar" data-id="'+i+'">'+ico('compare')+'Подобрать похожую</button></div><p><a class="text" href="/claim/new?item='+i+'">Подать учебную заявку</a></p>','Учебная запись · '+it.code)
}
function compare(){
 if(picked.length!==2)return;
 const [a,b]=picked.map(i=>items[i]);
 const ex=sample&&picked.includes(0)&&picked.includes(1);
 let h=ex?'<p class="clue">У нашего рюкзака <b>тёмные ремешки</b>, а под клапаном вышит <b>кит</b>.</p>':'<p class="context">Сверьте открытые признаки, затем проверьте скрытую примету у одной вещи.</p>';
 h+='<div class="cols">'+[a,b].map(it=>'<div><div class="shot">'+img(it.i)+'</div><span class="serial">'+it.code+'</span><h3>'+it.name+'</h3></div>').join('')+'</div>';
 for(const [label,k] of [['Место','place'],['Дата','date'],['Отделка','detail'],['Примета','badge']]){
  h+='<div class="compare-line '+(a[k]!==b[k]?'diff':'')+'"><span>'+label+'</span><div><b>'+a[k]+'</b><b>'+b[k]+'</b></div></div>'
 }
 h+='<div class="cols choices">'+[a,b].map(it=>'<button class="primary" data-act="verify" data-id="'+it.i+'" data-pair="1">Сверить '+it.code+'</button>').join('')+'</div>';
 if(!matches(a,q)||!matches(b,q))h+='<p class="context small">Для сравнения показана и вещь вне текущего фильтра.</p>';
 h+='<button class="text" data-act="catalog">Вернуться к находкам</button>';
 pop('Сравнение находок',h,'Учебная сверка')
}
const icons=[
 '<path d="M7 21Q4 26 7 31C10 39 23 40 30 33L36 26Q43 26 44 18L37 21Q37 15 31 14Q29 20 33 25C29 24 27 21 23 20C18 17 10 17 7 21Z"/><path d="M14 14Q12 7 7 10M17 14Q18 7 23 8"/><circle cx="13" cy="25" r="1"/>',
 '<path d="M33 6A19 19 0 1 0 42 34C25 38 17 18 33 6Z"/>',
 '<path d="M9 35C6 12 16 12 40 7C38 29 32 42 14 37L7 42ZM13 36 32 17M21 28V19M26 23H33"/>',
 '<path d="M4 38 21 8 30 25 35 17 45 38H4ZM15 19 20 24 24 20 29 24"/>',
 '<path d="m24 5 5.6 12 13 1.7-9.6 9.6 2.3 13.1L24 35l-11.3 6.4L15 28 5.5 18.7 18.4 17Z"/>',
 '<path d="M24 42 8 26C-3 13 13 0 24 14 35 0 52 13 40 26Z"/>'
];
const stamp=k=>'<svg class="stamp" aria-hidden="true" viewBox="0 0 48 48">'+icons[k]+'</svg>';
function verify(i,pair){
 const it=items[i],target=sample&&(i===0||i===1)?items[0]:it,j=target.seal;
 let ids=[j,(j+2)%6,(j+5)%6];
 if(sample&&(i===0||i===1))ids=[4,0,1];
 else{const a=(i+2)%3;ids=ids.slice(a).concat(ids.slice(0,a))}
 const back=pair?'compare':'details';
 const h='<div class="who">'+img(i)+'<div><h3>'+it.name+' · '+it.code+'</h3><span>'+it.place+', '+it.date+'</span></div></div>'+
 '<p class="question">Какой знак '+it.hidden+'?</p><p class="context small">Выберите знак из учебной истории. Настоящие данные не нужны.</p>'+
 '<details class="memory"><summary>Прочитать подсказку</summary><p>'+seals[j][2]+' Это '+seals[j][0].toLowerCase()+'.</p></details>'+
 '<div class="stamps" role="group" aria-label="Выберите скрытый знак">'+ids.map(k=>'<button data-test="'+k+'" aria-pressed="false">'+stamp(k)+'<span>'+seals[k][0]+'</span></button>').join('')+'</div>'+
 '<div id="answer" aria-live="polite" role="status"></div><button class="text" data-act="'+back+'" data-id="'+i+'">'+(pair?'Вернуться к сравнению':'Вернуться к вещи')+'</button>';
 pop('Скрытая примета',h,'Демо · без отправки данных');
 const keys=stage.querySelectorAll('[data-test]');
 keys.forEach(b=>b.onclick=()=>{
  const k=+b.dataset.test;keys.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
  if(i===target.i&&k===it.seal){
   ticket={i,filters:describe(q),compared:pair?picked.slice():[]};$('showTicket').hidden=false;$('showTicket').setAttribute('aria-label','Лист сверки '+it.code);
   showReceipt(true);return
  }
  const mismatch=k===j&&i!==target.i;
  $('answer').innerHTML=mismatch?'<b>У этой вещи другой знак.</b> По описанию стоит проверить второй рюкзак. <button class="text" data-act="other">Сверить второй рюкзак</button>':'<b>Примета не совпала.</b> Посмотрите подсказку из учебного дела и попробуйте ещё раз.';
  $('answer').className='wrong'
 })
}
function showReceipt(fresh=false){
 if(!ticket)return;
 const it=items[ticket.i],same=ticket.compared.length===2;
 const h='<div class="receipt"><div class="punch"><b>Нашлось!</b><span>№ '+it.code+'</span></div><div class="who">'+img(it.i)+'<div><h3>'+it.name+'</h3><span>'+it.place+' · '+it.date+'</span></div></div>'+
 '<ol><li><b>Запись в каталоге</b><span>'+it.where+'</span></li><li><b>'+(same?'Сравнение '+ticket.compared.map(j=>items[j].code).join(' и '):'Внешние признаки')+'</b><span>'+it.detail+' · '+it.badge+'</span></li><li><b>Знак совпал</b>'+stamp(it.seal)+'<span>'+seals[it.seal][1]+' '+it.hidden+'.</span></li></ol></div>'+
 '<p class="context small">Учебный результат, не документ на выдачу. Никому ничего не отправлено.</p><div class="two"><button class="primary" data-act="download">'+ico('mark')+'Сохранить лист</button><button class="text" data-act="restart">Новый поиск</button></div>'+
 '<div class="local" id="downloadNote" role="status"></div>';
 pop(fresh?'Совпадение найдено!':'Лист сверки',h,'Синеречье · Демо')
}
function saveReport(){
 if(!ticket)return;
 const it=items[ticket.i],mark=seals[it.seal][1];
 const rows=['Нашлось!  /  Синеречье','ЛИСТ СВЕРКИ  ·  ДЕМО','','Вещь: '+it.name+' · '+it.code,'Запись: '+it.place+', '+it.date+' в '+it.time,it.where,
 'Условия: '+(ticket.filters||'Все находки'),'Для сравнения: '+(ticket.compared.map(k=>items[k].code).join(', ')||'одна запись'),'Приметы: '+it.detail+'; '+it.badge,'Сверка: '+mark+' '+it.hidden+'.','Итог: учебное совпадение.','','Город, находка и отметки вымышлены. Нет отправки данных, заявки или передачи вещи. Лист не даёт права на получение.'];
 const payload=rows.join('\r\n');
 if(!window.Blob||!URL.createObjectURL){$('downloadNote').textContent='Выделите и скопируйте текст листа выше.';return}
 const data=new Blob(['\uFEFF',payload],{type:'text/plain;charset=utf-8'});
 const url=URL.createObjectURL(data);
 const a=document.createElement('a');a.download='Сверка-'+it.code+'.txt';a.href=url;a.textContent='Скачать TXT повторно';a.className='text';
 $('downloadNote').replaceChildren(document.createTextNode('Лист готов. '),a);a.click();
 sheet.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),30000),{once:true});
}
$('showTicket').onclick=()=>showReceipt();
stage.addEventListener('click',e=>{
 const btn=e.target.closest('[data-act]');if(!btn)return;
 const k=btn.dataset.act,i=+btn.dataset.id;
 if(k==='close')sheet.close();
 if(k==='catalog'){anchor=null;sheet.close();viewResults()}
 if(k==='compare')compare();
 if(k==='verify')verify(i,btn.dataset.pair==='1');
 if(k==='details')details(i);
 if(k==='similar'){picked=[i,other(i,matchesNow.map(a=>a.i)).i];updatePick();compare()}
 if(k==='demo'){sample=false;showExample();showExample()}
 if(k==='download')saveReport();
 if(k==='other')verify(0,picked.includes(0)&&picked.includes(1));
 if(k==='restart'){anchor=null;sheet.close();picked=[];resetSearch();move($('type'),$('desk'))}
});
sync();
})();
