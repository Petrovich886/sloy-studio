const $=s=>document.querySelector(s),modal=$('#modal'),body=$('#body')
const programs=[
['Парад планет',1800,75,'Планеты и их спутники в большой телескоп.','Начнём с устройства Солнечной системы, затем найдём доступные в этот вечер планеты. Астроном покажет, как отличить планету от звезды и зачем менять увеличение. Если планеты скрыты за горизонтом, изучим архивные съёмки и переключимся на двойные звёзды.'],
['Лунный вечер',1400,60,'Кратеры, горные цепи и моря Луны для всей семьи.','Рассмотрим рельеф на границе света и тени, найдём крупные лунные моря и нарисуем собственную карту. В безлунный вечер используем панорамы поверхности и наблюдаем яркие звёзды.'],
['Дальний космос',2200,90,'Слабый свет туманностей и далёких галактик.','Дадим глазам привыкнуть к темноте и попробуем увидеть звёздные скопления и туманности. Сравним вид в окуляре с фотографиями на длинной выдержке и обсудим, почему глаз видит меньше цвета.'],
['Под звёздами',1600,75,'Прогулка по созвездиям с астрономом на террасе.','По звёздной карте найдём север, научимся читать рисунок сезонных созвездий и заглянем в телескоп. В конце останется время для съёмки неба на свой телефон.']]
const faq=[['Что будет при облачности?','Если небо полностью закрыто, вместо наблюдений проводим экскурсию по куполу и разбираем снимки из архива. В программе всегда есть время для вопросов.'],['Можно ли приехать с детьми?','Все программы рассчитаны на гостей от 6 лет. До 18 лет необходимо сопровождение взрослого. Для первого визита рекомендуем «Лунный вечер».'],['Как одеться в горы?','Под куполом нет отопления. Возьмите тёплую куртку, закрытую обувь и шапку даже летом.'],['Можно ли фотографировать?','Да. Отключите вспышку и уменьшите яркость экрана, чтобы не мешать другим гостям.'],['Где найти оформленный билет?','В разделе «Мои билеты» в том же браузере. Скачайте PNG, если хотите сохранить копию на другом устройстве.']]
const arrow='<svg class="ne"><use href="#arrow"/></svg>',money=n=>n.toLocaleString('ru-RU')+' ₽',btn=(x,a,i='')=>'<button class="primary" data-act="'+a+'" data-i="'+i+'">'+x+arrow+'</button>'
const key='orbita-v1',read=()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
let tickets=read(),slide=0,day=0,slot=0,adult=1,child=0,current,offset=0,available=true
const date=(d,opt={day:'numeric',month:'long'})=>new Date(d+'T12:00Z').toLocaleDateString('ru-RU',{...opt,timeZone:'UTC'})
const clock=()=>new Date(Date.now()+10800000).toISOString()
const times=['19:00','20:30','22:15']
const remaining=(d,i)=>12-tickets.filter(t=>t.d===d&&t.i===i).reduce((n,t)=>n+t.a+t.c,0)
const upcoming=(d,i)=>d+'T'+times[i]>clock().slice(0,16)
const start=new Date(clock().slice(0,10)+'T00:00Z').getTime()+(clock().slice(11,16)>=times[2]?86400000:0)
const days=Array.from({length:21},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10))
const program=(d,i)=>[1,0,2,3][(Math.round(Date.parse(d)/86400000)+i)%4]
const slotList=()=>days.flatMap((d,k)=>times.map((h,i)=>({d,k,i,h,m:program(d,i)}))).filter(s=>upcoming(s.d,s.i)&&remaining(s.d,s.i)>0)
$('#cards').innerHTML=programs.map(([name,price,min,desc],i)=>'<button class="card" data-act="info" data-i="'+i+'"><img loading="lazy" src="p'+i+'.webp" alt=""><small>'+min+' мин · 6+</small><h3>'+name+'</h3><p>'+desc+'</p><div class="row">'+money(price)+arrow+'</div></button>').join('')
$('#faq').innerHTML=faq.map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')
function schedule(){
$('#dates').innerHTML=days.slice(offset,offset+7).map((d,i)=>'<button data-act="day" data-i="'+(i+offset)+'" class="'+(day===i+offset?'chosen':'')+'" aria-label="'+date(d)+'"><small>'+date(d,{weekday:'short'})+'</small>'+date(d,{day:'numeric'})+'<span>'+date(d,{month:'short'}).replace('.','').slice(0,3)+'</span>'+'</button>').join('')
$('[data-act="weekback"]').disabled=!offset;$('[data-act="week"]').disabled=offset===14
let d=days[day]
$('#events').innerHTML=times.map((h,i)=>{let [name,price,min]=programs[program(d,i)],n=remaining(d,i),past=!upcoming(d,i)
return '<div class="event"><time>'+h+'</time><div><h3>'+name+'</h3><small>'+min+' мин · '+(past?'Сеанс начался':'Мест: '+n+' из 12')+'</small><button class="peek" data-act="sky" data-i="'+i+'">Небо в '+h+' ↗</button></div><span>'+money(price)+'</span><button class="outline" data-act="choose" data-i="'+i+'" '+(past||!n?'disabled':'')+'>'+(past?'Прошёл':n?'Выбрать':'Мест нет')+'</button></div>'}).join('')
}
function show(title,html){body.innerHTML='<h2 id="title">'+title+'</h2>'+html;if(!modal.open)modal.showModal();modal.scrollTop=0}
function choose(k,i){day=k;slot=i;offset=Math.floor(day/7)*7;adult=1;child=0;schedule();book()}
function book(){
const d=days[day],i=slot,m=program(d,i),[name,price,min]=programs[m],n=remaining(d,i)
const counter=(s,x,z,l)=>'<div class="row counter"><div>'+s+'<small>'+money(x)+'</small></div><div class="count"><button class="circle" data-act="'+z+'-" aria-label="Уменьшить '+s+'" '+(l===(z==='a'?1:0)?'disabled':'')+'>−</button>'+l+'<button aria-label="Увеличить '+s+'" class="circle" data-act="'+z+'+" '+(adult+child>=n?'disabled':'')+'>+</button></div></div>'
show('Выбор билетов','<select id="date" aria-label="Дата">'+days.map((v,k)=>'<option value="'+k+'" '+(k===day?'selected':'')+(times.some((_,j)=>upcoming(v,j)&&remaining(v,j)>0)?'':' disabled')+'>'+date(v,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</option>').join('')+'</select><h3>Сеансы · МСК</h3><div class="times">'+times.map((h,j)=>'<button class="'+(i===j?'chosen':'')+'" data-act="choose" data-i="'+j+'" '+(!upcoming(d,j)||!remaining(d,j)?'disabled':'')+'>'+h+'<small>'+programs[program(d,j)][0]+'</small></button>').join('')+'</div><h3>'+name+' · '+min+' мин</h3><p class="note">Свободных мест: '+n+' · Дети до 18 лет со взрослым</p>'+counter('Взрослый',price,'a',adult)+counter('Детский · 6–17 лет',price/2,'c',child)+'<div class="row total">Итого <b>'+money(price*(adult+child/2))+'</b></div><p class="note">Пробное оформление без оплаты. Билет не даёт права на вход и не резервирует места в реальной обсерватории.</p>'+btn('Оформить билет','issue'))
$('#date').onchange=e=>{let k=+e.target.value;choose(k,times.findIndex((_,j)=>upcoming(days[k],j)&&remaining(days[k],j)>0))}
}
function mine(){show('Мои билеты',tickets.length?tickets.map((t,i)=>'<button class="row saved" data-act="view" data-i="'+i+'"><div>'+programs[program(t.d,t.i)][0]+'<small>'+date(t.d,{day:'numeric',month:'long',year:'numeric'})+' · '+times[t.i]+' · '+(t.a+t.c)+' чел.'+(!upcoming(t.d,t.i)?' · Прошёл':'')+'</small></div>'+arrow+'</button>').join('')+'<p class="note">Билеты доступны только в этом браузере.</p>':'<p>Здесь появятся билеты, оформленные на этом устройстве.</p>'+btn('Выбрать сеанс','buy'))}
function ticket(t){
current=t
show('Электронный билет','<canvas width="1000" height="660" aria-label="'+programs[program(t.d,t.i)][0]+' '+date(t.d)+' '+times[t.i]+'"></canvas>'+'<a id="save" class="primary" download="Orbita-'+t.id+'.png">Скачать билет · PNG'+arrow+'</a>'+'<button class="plain" data-act="mine">Мои билеты</button><p class="note">'+(available?'Билет сохранён в этом браузере.':'Сохранение в браузере недоступно. Скачайте билет.')+' QR-код содержит данные сеанса. Билет пробный.</p>')
const c=$('canvas').getContext('2d'),m=program(t.d,t.i),qr=QR.create('ORBITA | SAMPLE | '+t.id+' | '+t.d+' '+times[t.i]+' MSK | P'+m+' | A'+t.a+' C'+t.c)
function line(s,x,y,size,col='#111932'){c.fillStyle=col;c.font='500 '+size+'px G, sans-serif';c.fillText(s,x,y)}
c.fillStyle='#e5ddff';c.fillRect(0,0,1000,660);c.fillStyle='#151f3d';c.fillRect(0,0,1000,122);line('ОРБИТА     /     АРХЫЗ',46,77,34,'#fff');line('№ '+t.id,699,77,27,'#fff')
line(programs[m][0],45,218,60);line(date(t.d,{day:'numeric',month:'long',year:'numeric'}),48,299,37);line(times[t.i]+' МСК   ·   '+programs[m][2]+' мин',48,363,32);line('Взрослых: '+t.a+'     Детей: '+t.c,48,435,30);line(money(programs[m][1]*(t.a+t.c/2)),48,516,40)
const n=qr.modules.size,u=Math.floor(310/(n+8));c.fillStyle='white';c.fillRect(645,192,310,310);c.fillStyle='#111932';for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(qr.modules.get(a,b))c.fillRect(800-Math.floor(n*u/2)+b*u,347-Math.floor(n*u/2)+a*u,u,u)
c.fillRect(45,561,910,1);line('ПРОБНЫЙ БИЛЕТ     /     НЕДЕЙСТВИТЕЛЕН ДЛЯ ВХОДА',45,623,24)
const src=c.canvas.toDataURL('image/png');$('#save').href=src;const pic=new Image();pic.src=src;pic.alt=c.canvas.getAttribute('aria-label');pic.className='ticketpic';c.canvas.replaceWith(pic)
}
document.addEventListener('click',e=>{
if(e.target===modal)modal.close()
const b=e.target.closest('[data-act]'),act=b?.dataset.act,i=Number(b?.dataset.i)
const open=act==='menu'&&!$('#nav').classList.contains('open')
$('#nav').classList.toggle('open',open);$('.menu').setAttribute('aria-expanded',open)
if(!b)return
switch(act){
case 'close':modal.close();break
case 'prev':case 'next':slide=(slide+(act==='next'?1:2))%3;$('#back').style.backgroundImage='url('+['dome','inside','p3'][slide]+'.webp)';$('#back').animate([{opacity:.3},{opacity:1}],{duration:420});$('#number').textContent='0'+(slide+1);$('.track i').style.left=slide*100/3+'%';$('#caption').textContent=['Архыз, Карачаево-Черкесия','Главный телескоп','Смотровая терраса'][slide];break
case 'week':case 'weekback':offset+=act==='week'?7:-7;day=offset;schedule();break
case 'day':day=i;schedule();break
case 'sky':window.openSky(day,i);break
case 'choose':choose(day,i);break
case 'info':{let p=programs[i];show(p[0],'<img src="p'+i+'.webp" alt=""><p>'+p[4]+'</p><p>'+p[2]+' минут · 6+ · '+money(p[1])+'</p>'+btn('Ближайший сеанс','buy',i));break}
case 'buy':{let s=slotList().find(x=>!Number.isInteger(i)||i===x.m);if(s)choose(s.k,s.i);else show('Нет свободных мест','<p>Выберите другую программу в расписании.</p>');break}
case 'a+':adult++;book();break
case 'a-':adult--;book();break
case 'c+':child++;book();break
case 'c-':child--;book();break
case 'issue':{
let d=days[day];if(available)tickets=read()
if(!upcoming(d,slot)||remaining(d,slot)<adult+child){schedule();show('Сеанс недоступен','<p>Выберите другое время.</p>'+btn('К расписанию','buy'));break}
let t={d,i:slot,a:adult,c:child,id:crypto.randomUUID().slice(0,8).toUpperCase()};tickets.unshift(t);try{localStorage.setItem(key,JSON.stringify(tickets))}catch{available=false}schedule();ticket(t);break}
case 'view':ticket(tickets[i]);break
case 'mine':mine();break
case 'tour':show('Вечер в «Орбите»','<img src="inside.webp" alt=""><ol class="steps"><li>Встречаемся на площадке и знакомимся с астрономом.</li><li>На открытой террасе учимся ориентироваться по звёздам.</li><li>Под куполом по очереди наблюдаем объекты в телескоп и сравниваем впечатления.</li><li>Завершаем вечер вопросами и фотографиями на память.</li></ol>'+btn('Выбрать сеанс','buy'));break
case 'terms':show('Условия посещения','<p>«Орбита» — концепт частной обсерватории. Расписание, программы и цены созданы для портфолио.</p><p>Деньги не списываются. Оформление билета не создаёт реальную бронь. Данные о выбранных сеансах хранятся только в этом браузере. Для удаления очистите данные сайта.</p>');break
}
})
schedule()
