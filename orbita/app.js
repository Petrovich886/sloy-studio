const $=s=>document.querySelector(s),modal=$('#modal'),body=$('#body')
const programs=[
['Парад планет',1800,75,'Как отличить планету от звезды и найти её спутники.','Начнём с устройства Солнечной системы, затем найдём доступные в этот вечер планеты. Астроном покажет, как отличить планету от звезды и зачем менять увеличение. Если планеты скрыты за горизонтом, изучим архивные съёмки и переключимся на двойные звёзды.'],
['Лунный вечер',1400,60,'Ищем кратеры по границе света и тени, рисуем лунные моря.','Рассмотрим рельеф на границе света и тени, найдём крупные лунные моря и нарисуем собственную карту. В безлунный вечер используем панорамы поверхности и наблюдаем яркие звёзды.'],
['Дальний космос',2200,90,'Сравниваем вид в окуляре со снимками звёздных скоплений.','Дадим глазам привыкнуть к темноте и попробуем увидеть звёздные скопления и туманности. Сравним вид в окуляре с фотографиями на длинной выдержке и обсудим, почему глаз видит меньше цвета.'],
['Под звёздами',1600,75,'Прогулка по созвездиям с астрономом на террасе.','По звёздной карте найдём север, научимся читать рисунок сезонных созвездий и заглянем в телескоп. В конце останется время для съёмки неба на свой телефон.']]
const faq=[['Что будет при облачности?','Если небо полностью закрыто, вместо наблюдений проводим экскурсию по куполу и разбираем снимки из архива. В программе всегда есть время для вопросов.'],['Можно ли приехать с детьми?','Все программы рассчитаны на гостей от 6 лет. До 18 лет необходимо сопровождение взрослого. Для первого визита рекомендуем «Лунный вечер».'],['Как одеться в горы?','Под куполом нет отопления. Возьмите тёплую куртку, закрытую обувь и шапку даже летом.'],['Можно ли фотографировать?','Да. Отключите вспышку и уменьшите яркость экрана, чтобы не мешать другим гостям.'],['Где найти оформленный билет?','В разделе «Мои билеты» в том же браузере. Скачайте PNG, если хотите сохранить копию на другом устройстве.']]
const arrow='<svg class="ne"><use href="#arrow"/></svg>',money=n=>n.toLocaleString('ru-RU')+' ₽',btn=(x,a,i='')=>'<button class="primary" data-act="'+a+'" data-i="'+i+'">'+x+arrow+'</button>'
const key='orbita-v1'
let available=true, moving=null
function read(){
  try{
    const items=JSON.parse(localStorage.getItem(key)||'[]')
    if(!Array.isArray(items))return []
    const ids=new Set()
    return items.filter(t=>{
      if(!t||typeof t.id!=='string'||!/^[A-F0-9]{8}$/.test(t.id)||ids.has(t.id))return false
      if(typeof t.d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(t.d)||!Number.isFinite(Date.parse(t.d))||new Date(t.d).toISOString().slice(0,10)!==t.d)return false
      if(!Number.isInteger(t.i)||t.i<0||t.i>2||!Number.isInteger(t.a)||!Number.isInteger(t.c)||t.a<1||t.c<0||t.a+t.c>12)return false
      ids.add(t.id)
      return true
    })
  } catch { available=false;return [] }
}
let tickets=read(),slide=0,day=0,slot=0,adult=1,child=0,current,offset=0
function saveTickets(){
  try { localStorage.setItem(key,JSON.stringify(tickets));available=true } catch { available=false }
  schedule()
  document.dispatchEvent(new Event('orbita:tickets'))
}
function freshTickets(){if(available){const next=read();if(available)tickets=next}}
window.addEventListener('storage',e=>{
  if((e.key===key||e.key===null)&&available){
    freshTickets();schedule();document.dispatchEvent(new Event('orbita:tickets'))
    if(modal.open&&$('#date'))book()
  }
})
const date=(d,opt={day:'numeric',month:'long'})=>new Date(d+'T12:00Z').toLocaleDateString('ru-RU',{...opt,timeZone:'UTC'})
const clock=()=>new Date(Date.now()+10800000).toISOString()
const times=['19:00','20:30','22:15']
const remaining=(d,i,ignoreId)=>Math.max(0,12-tickets.filter(t=>t.id!==ignoreId&&t.d===d&&t.i===i).reduce((n,t)=>n+t.a+t.c,0))
const capacity=(d,i)=>remaining(d,i,moving?.id)
const upcoming=(d,i)=>d+'T'+times[i]>clock().slice(0,16)
const start=new Date(clock().slice(0,10)+'T00:00Z').getTime()+(clock().slice(11,16)>=times[2]?86400000:0)
const days=Array.from({length:21},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10))
const program=(d,i)=>[1,0,2,3][(Math.round(Date.parse(d)/86400000)+i)%4]
const slotList=()=>days.flatMap((d,k)=>times.map((h,i)=>({d,k,i,h,m:program(d,i)}))).filter(s=>upcoming(s.d,s.i)&&remaining(s.d,s.i)>0)
$('#cards').innerHTML=programs.map(([name,price,min,desc],i)=>
  '<button class="program-line" data-act="info" data-i="'+i+'">'+
    '<span class="program-no">0'+(i+1)+'</span>'+
    '<span class="program-name">'+name+'</span>'+
    '<span class="program-cost">'+money(price)+arrow+'</span>'+
    '<span class="program-text">'+desc+'</span>'+
    '<span class="program-time">'+min+' мин</span>'+
  '</button>'
).join('')
function showProgram(e){
  const item=e.target.closest('.program-line')
  if(!item||item.classList.contains('open'))return
  $('#cards .open')?.classList.remove('open')
  item.classList.add('open')
  const index=Number(item.dataset.i)
  $('#programImage').src='p'+index+'.webp'
  $('#programCaption').textContent='0'+(index+1)+' / '+programs[index][0]
}
$('#cards').addEventListener('focusin',showProgram)
$('#cards').addEventListener('pointerover',e=>{if(e.pointerType==='mouse')showProgram(e)})
showProgram({target:$('#cards .program-line')})
$('#faq').innerHTML=faq.map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')
// A single on-page order. Ticket transfers use their own dialog counters;
// switching dates or receiving a storage event never shrinks someone's party.
const party={adults:1,children:0}
const guestWord=n=>n===1?'гость':n<5?'гостя':'гостей'
function openSlot(k,i){return upcoming(days[k],i)&&remaining(days[k],i)>0}
function selectTime(){
  if(openSlot(day,slot))return
  const first=times.findIndex((_,i)=>openSlot(day,i))
  if(first>=0)slot=first
}
function receipt(){
  const d=days[day],n=remaining(d,slot),past=!upcoming(d,slot)
  const [title,price,duration]=programs[program(d,slot)]
  const guests=party.adults+party.children
  const end=Number(times[slot].slice(0,2))*60+Number(times[slot].slice(3))+duration
  const until=String(Math.floor(end/60)%24).padStart(2,'0')+':'+String(end%60).padStart(2,'0')
  $('#orderDate').textContent=date(d,{day:'numeric',month:'long',year:'numeric'})+' · '+times[slot]+'–'+until
  $('#orderTitle').textContent=title
  $('#orderDetails').textContent=duration+' мин · '+(past?'Сеанс начался':'Осталось '+n+' из 12 мест')
  $('#unitAdult').textContent=money(price)
  $('#unitChild').textContent=money(price/2)
  $('#nAdults').textContent=party.adults
  $('#nChildren').textContent=party.children
  $('#guestTotal').textContent='Итого · '+guests+' '+guestWord(guests)
  $('#orderPrice').textContent=money(price*(party.adults+party.children/2))
  document.querySelectorAll('[data-party]').forEach(b=>{
    const person=b.dataset.party
    b.disabled=+b.dataset.delta>0?past||guests>=n:party[person]<=(person==='adults'?1:0)
  })
  $('#orderNotice').textContent=past||!n?'Выберите другой сеанс.':guests>n?'Мест для всей группы не хватает. Уменьшите число гостей или смените сеанс.':''
  $('#makeTicket').disabled=past||guests>n
}
function quickSessions(){
  const open=slotList(), d=open[0]?.d
  $('#quickDay').textContent=d?'Сеансы · '+date(d)+' · МСК':'Ближайшие сеансы'
  $('#quickSlots').innerHTML=d?open.filter(item=>item.d===d).map(({k,i,h,m})=>
    '<button data-act="quick" data-day="'+k+'" data-i="'+i+'" aria-label="Выбрать сеанс '+h+', '+programs[m][0]+', '+date(d)+'"><time>'+h+'</time><small>'+money(programs[m][1])+'</small></button>'
  ).join(''):'<span>Нет свободных мест</span>'
}
function schedule(){
  const prev=document.activeElement
  const refocus=prev&&prev.matches('#dates button,#events button')&&!modal.open
  $('#dates').innerHTML=days.slice(offset,offset+7).map((d,i)=>'<button data-act="day" data-i="'+(i+offset)+'" class="'+(day===i+offset?'chosen':'')+'" aria-pressed="'+(day===i+offset)+'" aria-label="'+date(d,{weekday:'long',day:'numeric',month:'long'})+'"><small>'+date(d,{weekday:'short'})+'</small>'+date(d,{day:'numeric'})+'<span>'+date(d,{month:'short'}).replace('.','').slice(0,3)+'</span></button>').join('')
  $('[data-act="weekback"]').disabled=!offset
  $('[data-act="week"]').disabled=offset===14
  $('#weekLabel').textContent=date(days[offset],{day:'numeric',month:'short'})+' — '+date(days[offset+6],{day:'numeric',month:'short'})
  const d=days[day]
  $('#events').innerHTML=times.map((h,i)=>{
    const [name,price,min]=programs[program(d,i)],n=remaining(d,i),past=!upcoming(d,i)
    const seats=past?'Сеанс начался':n?'Осталось '+n+' из 12':'Мест нет'
    return '<div class="slot-row"><button class="slot-select" data-act="pick" data-i="'+i+'" aria-pressed="'+(slot===i)+'" '+(past||!n?'disabled':'')+'>'+
      '<time>'+h+'</time><span class="slot-copy"><span>'+name+'</span><small>'+min+' мин · '+seats+'</small></span>'+
      '<span class="slot-price">'+money(price)+'</span><i aria-hidden="true"></i></button>'+
      '<button class="slot-atlas" data-act="sky" data-i="'+i+'" aria-label="Небо в '+h+'"><svg aria-hidden="true"><use href="#star"/></svg>Небо в '+h+'</button></div>'
  }).join('')
  receipt()
  quickSessions()
  if(refocus)document.querySelector('[data-act="'+prev.dataset.act+'"][data-i="'+prev.dataset.i+'"]:not(:disabled)')?.focus({preventScroll:true})
}
function connectPlan(){
  if(window.OrbitaFinder?.connect(day,slot))return
  window.OrbitaSky?.setSky(day,slot,null,undefined,false)
}
function goToCheckout(){
  const heading=$('#bookingTitle')
  heading.focus({preventScroll:true})
  $('#schedule').scrollIntoView({block:'start'})
}
$('#chooseEvening').addEventListener('click',e=>{
  e.preventDefault()
  freshTickets()
  if(window.OrbitaFinder?.book())return
  selectTime();schedule();connectPlan();goToCheckout()
})
$('.checkout').addEventListener('click',e=>{
  const b=e.target.closest('[data-party]')
  if(!b||b.disabled)return
  const person=b.dataset.party
  party[person]+=Number(b.dataset.delta)
  receipt()
  document.dispatchEvent(new Event('orbita:party'))
  if(b.disabled)document.querySelector('[data-party="'+person+'"]:not(:disabled)')?.focus({preventScroll:true})
})
// Refresh availability across session boundaries, even after a suspended tab.
const sessionState=()=>{const now=clock();return now.slice(0,10)+'/'+times.filter(time=>now.slice(11,16)>=time).length}
let localSession=sessionState()
function tickSlots(){
  const now=sessionState()
  if(now===localSession)return
  localSession=now
  schedule()
  if(modal.open&&$('#date'))book()
  document.dispatchEvent(new Event('orbita:tickets'))
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickSlots()})
setInterval(()=>{if(!document.hidden)tickSlots()},30000)

let modalOpener
// Keep local files attached to the dialog only until it closes. An in-flight
// download gets a grace period; the next ticket never reuses the previous URL.
const fileUrls=new Set()
function localLink(anchor,data){
  anchor.href=data
  try{
    const cut=data.indexOf(','),header=data.slice(5,cut),content=data.slice(cut+1)
    const bytes=header.includes(';base64')?Uint8Array.from(atob(content),c=>c.charCodeAt(0)):decodeURIComponent(content)
    const url=URL.createObjectURL(new Blob([bytes],{type:header.replace(';base64','')}))
    fileUrls.add(url);anchor.href=url
  }catch{/* A standard data link remains available in older browsers. */}
}
function clearFiles(){
  for(const url of fileUrls)setTimeout(()=>URL.revokeObjectURL(url),60000)
  fileUrls.clear()
}
modal.addEventListener('close',clearFiles)
function show(title,html,keepFocus=false){
  clearFiles()
  const last=document.activeElement, previousY=modal.scrollTop
  if(!modal.open&&last!==document.body)modalOpener=last
  body.innerHTML='<h2 id="title" tabindex="-1">'+title+'</h2>'+html
  if(!modal.open){modal.showModal();document.dispatchEvent(new Event('orbita:dialog-open'))}
  let next
  if(keepFocus&&last){
    next=last.id?document.getElementById(last.id):Array.from(body.querySelectorAll('[data-act]')).find(el=>el.dataset.act===last.dataset.act&&el.dataset.i===last.dataset.i)
    if(next?.disabled)next=next.closest('.count')?.querySelector('button:not(:disabled)')
  }
  ;(next||$('#title')).focus({preventScroll:true})
  modal.scrollTop=next?previousY:0
}
modal.addEventListener('close',()=>{
  moving=null
  if(modalOpener?.isConnected&&!modalOpener.disabled)modalOpener.focus({preventScroll:true})
  else if(modalOpener?.id==='makeTicket')($('#events [data-act="pick"]:not(:disabled)')||$('#dates .chosen'))?.focus({preventScroll:true})
})
function choose(k,i){
  if(!days[k]||!times[i]||!upcoming(days[k],i)||!capacity(days[k],i)){
    show('Сеанс недоступен','<p>Проверьте расписание и выберите другое время.</p>'+btn('Выбрать сеанс','buy'))
    return
  }
  day=k;slot=i;offset=Math.floor(day/7)*7
  if(!moving){
    if(modal.open){modalOpener=null;modal.close()}
    schedule();connectPlan();goToCheckout()
    return
  }
  const n=capacity(days[k],i),adjusted=adult+child>n
  if(adjusted){adult=Math.min(adult,n);child=Math.min(child,n-adult)}
  if(!modal.open)modalOpener=document.activeElement
  schedule();book(adjusted)
}
function book(adjusted=false){
const d=days[day],i=slot,m=program(d,i),[name,price,min]=programs[m],n=capacity(d,i)
const counter=(s,x,z,l)=>'<div class="row counter"><div>'+s+'<small>'+money(x)+'</small></div><div class="count"><button class="circle" data-act="'+z+'-" aria-label="Уменьшить '+s+'" '+(l===(z==='a'?1:0)?'disabled':'')+'>−</button>'+l+'<button aria-label="Увеличить '+s+'" class="circle" data-act="'+z+'+" '+(adult+child>=n?'disabled':'')+'>+</button></div></div>'
show(moving?'Перенос билета':'Выбор билетов','<select id="date" aria-label="Дата">'+days.map((v,k)=>'<option value="'+k+'" '+(k===day?'selected':'')+(times.some((_,j)=>upcoming(v,j)&&capacity(v,j)>0)?'':' disabled')+'>'+date(v,{weekday:'short',day:'numeric',month:'long',year:'numeric'})+'</option>').join('')+'</select><h3>Сеансы · МСК</h3><div class="times">'+times.map((h,j)=>'<button class="'+(i===j?'chosen':'')+'" aria-pressed="'+(i===j)+'" data-act="choose" data-i="'+j+'" '+(!upcoming(d,j)||!capacity(d,j)?'disabled':'')+'>'+h+'<small>'+programs[program(d,j)][0]+'</small></button>').join('')+'</div><h3>'+name+' · '+min+' мин</h3><p class="note">Свободных мест: '+n+' · Дети до 18 лет со взрослым</p>'+(adjusted?'<p role="status" class="availability-info">Число гостей уменьшено до доступных мест. Проверьте состав группы.</p>':'')+counter('Взрослый',price,'a',adult)+counter('Детский · 6–17 лет',price/2,'c',child)+'<div class="row total">Итого <b>'+money(price*(adult+child/2))+'</b></div><p class="note">Пробное оформление без оплаты. Билет не даёт права на вход и не резервирует места в реальной обсерватории.</p>'+btn(moving?'Подтвердить перенос':'Оформить билет','issue'),true)
const preview=window.OrbitaFinder?.goalText(d,i,moving?.goal)
if(preview){
 const note=document.createElement('p');note.className='saved-goal';note.textContent=preview
 $('.times').after(note)
}
body.querySelector('[data-act="issue"]').disabled=!upcoming(d,i)||n<adult+child
$('.total').setAttribute('aria-live','polite')
$('#date').onchange=e=>{
  const k=Number(e.target.value),free=j=>upcoming(days[k],j)&&capacity(days[k],j)>0
  choose(k,free(slot)?slot:times.findIndex((_,j)=>free(j)))
}
}
function mine(){show('Мои билеты',tickets.length?tickets.map((t,i)=>'<button class="row saved" data-act="view" data-ticket="'+t.id+'" data-i="'+i+'"><div>'+programs[program(t.d,t.i)][0]+'<small>'+date(t.d,{day:'numeric',month:'long',year:'numeric'})+' · '+times[t.i]+' · '+(t.a+t.c)+' чел.'+(!upcoming(t.d,t.i)?' · Прошёл':'')+'</small></div>'+arrow+'</button>').join('')+'<p class="note">Билеты доступны только в этом браузере.</p>':'<p>Здесь появятся билеты, оформленные на этом устройстве.</p>'+btn('Выбрать сеанс','buy'))}
function sequence(t){return Number.isSafeInteger(t.seq)&&t.seq>=0&&t.seq<2147483646?t.seq:0}
// RFC 5545: fold at 75 octets, without splitting a Cyrillic character.
function calendarLine(line){
  let column=0,out=''
  const encoder=new TextEncoder()
  for(const letter of line){
    const length=encoder.encode(letter).length
    if(column+length>75){out+='\r\n ';column=1}
    out+=letter;column+=length
  }
  return out
}
function calendarLink(t,m){
  const start=Date.parse(t.d+'T'+times[t.i]+':00+03:00')
  const stamp=n=>new Date(n).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  const aim=window.OrbitaFinder?.goalText(t.d,t.i,t.goal)
  const cal=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Orbita//Visit Plan//RU','BEGIN:VEVENT','UID:'+t.id+'@orbita.invalid',
    'SEQUENCE:'+sequence(t),'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(start),'DTEND:'+stamp(start+programs[m][2]*60000),'SUMMARY:Орбита · '+programs[m][0]+' (пробный сеанс)',
    'DESCRIPTION:План наблюдений. Билет не даёт права на вход.'+(aim?' '+aim:''),'END:VEVENT','END:VCALENDAR',''].map(calendarLine).join('\r\n')
  return 'data:text/calendar;charset=utf-8,'+encodeURIComponent(cal)
}
function ticket(t){
current=t
show('Пробный билет','<canvas width="1000" height="660" aria-label="'+programs[program(t.d,t.i)][0]+' '+date(t.d)+' '+times[t.i]+'"></canvas>'+'<a id="save" class="primary" download="Orbita-'+t.id+'.png">Скачать билет · PNG'+arrow+'</a>'+'<button class="plain" data-act="mine">Мои билеты</button><p class="note">'+(available?'Билет сохранён в этом браузере.':'Сохранение в браузере недоступно. Скачайте билет.')+' QR-код содержит данные сеанса. Билет пробный.</p>')
const c=body.querySelector('canvas').getContext('2d'),m=program(t.d,t.i),qr=QR.create('ORBITA | SAMPLE | '+t.id+' | '+t.d+' '+times[t.i]+' MSK | P'+m+' | A'+t.a+' C'+t.c)
function line(s,x,y,size,col='#111932'){c.fillStyle=col;c.font='500 '+size+'px G, sans-serif';c.fillText(s,x,y)}
c.fillStyle='#f8efdc';c.fillRect(0,0,1000,660);c.fillStyle='#0b2131';c.fillRect(0,0,1000,122);line('ОРБИТА     /     АРХЫЗ',46,77,34,'#ffad80');line('№ '+t.id,699,77,27,'#fff')
line(programs[m][0],45,218,60);line(date(t.d,{day:'numeric',month:'long',year:'numeric'}),48,299,37);line(times[t.i]+' МСК   ·   '+programs[m][2]+' мин',48,363,32);line('Взрослых: '+t.a+'     Детей: '+t.c,48,435,30);line(money(programs[m][1]*(t.a+t.c/2)),48,516,40)
const n=qr.modules.size,u=Math.floor(310/(n+8));c.fillStyle='white';c.fillRect(645,192,310,310);c.fillStyle='#111932';for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(qr.modules.get(a,b))c.fillRect(800-Math.floor(n*u/2)+b*u,347-Math.floor(n*u/2)+a*u,u,u)
c.fillRect(45,561,910,1);line('ПРОБНЫЙ БИЛЕТ     /     НЕДЕЙСТВИТЕЛЕН ДЛЯ ВХОДА',45,623,24)
const src=c.canvas.toDataURL('image/png');localLink($('#save'),src);const pic=new Image();pic.src=src;pic.alt=c.canvas.getAttribute('aria-label')+' МСК. Пробный билет № '+t.id+'. Взрослых: '+t.a+', детей: '+t.c+'. '+money(programs[m][1]*(t.a+t.c/2))+'. Недействителен для входа.';pic.className='ticketpic';c.canvas.replaceWith(pic)
const preference=window.OrbitaFinder?.goalText(t.d,t.i,t.goal)
if(preference){
  const note=document.createElement('p')
  note.className='saved-goal';note.textContent=preference
  pic.after(note)
}
const active=upcoming(t.d,t.i)
const tools=document.createElement('div')
tools.className='ticket-tools'
tools.innerHTML=(active?'<a class="outline" download="Orbita-'+t.id+'.ics" id="saveCal">В календарь</a>':'')+
  (active&&days.includes(t.d)?'<button class="outline" data-act="move">Перенести</button>':'')+
  '<button class="plain" data-act="remove">Удалить билет</button>'
$('#save').after(tools)
if(active)localLink($('#saveCal'),calendarLink(t,m))
window.OrbitaPlate?.appendCard(t)
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#nav').classList.contains('open')){$('#nav').classList.remove('open');$('.menu').setAttribute('aria-expanded','false');$('.menu').focus()}
})
document.addEventListener('click',e=>{
if(e.target===modal)modal.close()
const b=e.target.closest('[data-act]'),act=b?.dataset.act,i=Number(b?.dataset.i)
const open=act==='menu'&&!$('#nav').classList.contains('open')
$('#nav').classList.toggle('open',open);$('.menu').setAttribute('aria-expanded',open)
if(!b)return
switch(act){
case 'close':modal.close();break
case 'prev':case 'next':slide=(slide+(act==='next'?1:2))%3;$('#back').style.backgroundImage='url('+['dome','inside','p3'][slide]+'.webp)';$('#number').textContent='0'+(slide+1);$('.track i').style.left=slide*100/3+'%';$('#caption').textContent=['Архыз, Карачаево-Черкесия','Главный телескоп','Смотровая терраса'][slide];break
case 'week':case 'weekback':offset+=act==='week'?7:-7;day=offset;selectTime();schedule();connectPlan();if(b.disabled)$('#dates .chosen')?.focus({preventScroll:true});break
case 'quick':moving=null;freshTickets();choose(Number(b.dataset.day),i);break
case 'pick':slot=i;schedule();connectPlan();break
case 'day':day=i;selectTime();schedule();connectPlan();$('#dates .chosen')?.focus({preventScroll:true});break
case 'sky':if(openSlot(day,i)){slot=i;schedule()}window.openSky(day,i);break
case 'choose':choose(day,i);break
case 'info':{let p=programs[i];show(p[0],'<img src="p'+i+'.webp" alt=""><p>'+p[4]+'</p><p>'+p[2]+' минут · 6+ · '+money(p[1])+'</p>'+btn('Ближайший сеанс','buy',i));break}
case 'buy':{moving=null;freshTickets();let s=slotList().find(x=>!b.dataset.i||!Number.isInteger(i)||i===x.m);if(s)choose(s.k,s.i);else show('Нет свободных мест','<p>Выберите другую программу в расписании.</p>');break}
case 'a+':adult++;book();break
case 'a-':adult--;book();break
case 'c+':child++;book();break
case 'c-':child--;book();break
case 'issue':{
if(!modal.open){moving=null;adult=party.adults;child=party.children}
let d=days[day];freshTickets()
if(moving&&!tickets.some(t=>t.id===moving.id&&t.i===moving.i&&t.d===moving.d&&t.a===moving.a&&t.c===moving.c&&sequence(t)===sequence(moving))){
  moving=null;show('Билет изменился','<p>Откройте актуальный список в этом браузере.</p>'+btn('Мои билеты','mine'));break
}
if(!upcoming(d,slot)||capacity(d,slot)<adult+child){schedule();show('Сеанс недоступен','<p>Выберите другое время.</p>'+btn('К расписанию','buy'));break}
let id=moving?.id
if(!id)do{id=Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}while(tickets.some(t=>t.id===id))
let t={d,i:slot,a:adult,c:child,id,seq:moving?sequence(moving)+1:0}
const goal=moving?moving.goal:window.OrbitaFinder?.selected(d,slot)
if(typeof goal==='string'&&window.OrbitaFinder?.goalText(d,slot,goal))t.goal=goal
if(moving)tickets=tickets.filter(item=>item.id!==id)
moving=null;tickets.unshift(t);saveTickets();window.OrbitaFinder?.restore(t);ticket(t);break}
case 'view':{const id=b.dataset.ticket;freshTickets();const t=tickets.find(item=>item.id===id);if(t)ticket(t);else mine();break}
case 'mine':moving=null;freshTickets();mine();break
case 'move':{
  freshTickets()
  const valid=tickets.find(t=>t.id===current.id)
  if(!valid||!upcoming(valid.d,valid.i)||!days.includes(valid.d)){mine();break}
  moving=valid;adult=valid.a;child=valid.c;choose(days.indexOf(valid.d),valid.i);break
}
case 'remove':show('Удалить пробный билет?', '<p>Билет № '+current.id+' на '+date(current.d)+' в '+times[current.i]+' исчезнет из этого браузера. Деньги не списывались.</p><div class="ticket-tools"><button class="outline" data-act="keep">Оставить</button><button class="outline" data-act="remove-confirm">Удалить</button></div>');break
case 'keep':ticket(current);break
case 'remove-confirm':{
  freshTickets()
  const previous=tickets.length
  tickets=tickets.filter(t=>!(t.id===current.id&&t.d===current.d&&t.i===current.i&&t.a===current.a&&t.c===current.c))
  if(tickets.length!==previous)saveTickets()
  mine();break
}
case 'tour':show('Вечер в «Орбите»','<img src="inside.webp" alt=""><ol class="steps"><li>Встречаемся на площадке и знакомимся с астрономом.</li><li>На открытой террасе учимся ориентироваться по звёздам.</li><li>Под куполом по очереди наблюдаем объекты в телескоп и сравниваем впечатления.</li><li>Завершаем вечер вопросами и фотографиями на память.</li></ol>'+btn('Выбрать сеанс','buy'));break
case 'terms':show('Условия посещения','<p>«Орбита» — концепт частной обсерватории. Расписание, программы и цены созданы для портфолио.</p><p>Деньги не списываются. Оформление билета не создаёт реальную бронь. Данные о выбранных сеансах хранятся только в этом браузере. Удалить или перенести пробный билет можно в разделе «Мои билеты».</p>');break
}
})
const firstSession=slotList()[0]
if(firstSession){day=firstSession.k;slot=firstSession.i;offset=Math.floor(day/7)*7}
schedule()
