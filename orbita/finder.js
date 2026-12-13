/* One instrument. The large image is an illustration, never an assertion of
   apparent size, lunar phase or sky conditions. Both dials are computed. */
;(()=>{
'use strict'
const sky=window.OrbitaSky,guide=window.OrbitaNights,glass=window.OrbitaPlate
if(!sky||!guide||!glass)return
const {lore,shapes,skyAt}=sky,{recommend,windowFor,trackFor,time,bearing,focus,sketch}=guide
const root=$('#home'),viewer=$('.ocular'),mount=$('#specimen'),lens=$('.loupe')
const chart=$('#livePlate'),target=$('#liveSelect'),field=$('#starField')
const short={Saturn:'Взгляните на кольца. Видите тёмную полосу, которая делит их надвое? Это щель Кассини.',
 Moon:'Посмотрите на границу света и тени. Здесь даже маленькие кратеры отбрасывают длинные тени.',
 Ori:'Найдите три звезды пояса. Чуть ниже прячется туманность, в которой рождаются звёзды.',
 Cas:'Пять ярких звёзд складываются в букву W. За ночь она поворачивается вокруг Полярной звезды.'}
const photos={Saturn:'p0.webp',Moon:'p1.webp',Ori:'p2.webp'}
const kinds={Saturn:'Планета',Moon:'Спутник Земли',Ori:'Созвездие',Cas:'Созвездие'}
const scale=['Saturn','Moon','Ori','Cas']
let id='Saturn',mode='detail',model,best,live,stamp='',dragging=null,active=true,frame=0
const group=()=>party.adults+party.children
const find=()=>recommend(id,slotList(),group(),remaining)
const label=v=>date(v.d)+' · '+v.h
const degrees=v=>Math.round(v)+'°'
const noun=()=>lore[id][0]
const value=(selector,s)=>{const el=$(selector);if(el.textContent!==s)el.textContent=s}
const buttons=Array.from(document.querySelectorAll('[data-subject]'))
const switches=Array.from(document.querySelectorAll('[data-glass]'))
const shade=alt=>alt>=0?'день':alt>-18?'сумерки':'ночь'
$('#casShape').innerHTML=sketch('Cas')

// The starfield is an enlarged all-sky plate of the local zenith. Its
// orientation is exactly the same as the dial, not a random particle effect.
function background(){
  const w=root.clientWidth,h=root.clientHeight
  if(!live||!w||!h)return
  const dpr=Math.min(1.5,devicePixelRatio||1)
  field.width=Math.round(w*dpr);field.height=Math.round(h*dpr)
  const c=field.getContext('2d')
  c.scale(dpr,dpr);c.translate(w/2,h/2)
  const r=Math.hypot(w,h)*.5
  c.lineWidth=.65;c.strokeStyle='#c3daff2c'
  for(const paths of Object.values(live.segments)){
    for(const chain of paths){
      c.beginPath()
      let first=true
      for(const point of chain){
        if(point.h<0){first=true;continue}
        if(first)c.moveTo(point.x*r,point.y*r)
        else c.lineTo(point.x*r,point.y*r)
        first=false
      }
      c.stroke()
    }
  }
  for(const p of live.points){
    const radius=Math.max(.42,1.85-p.mag*.235)
    c.globalAlpha=Math.min(.93,.13+radius*.42);c.fillStyle=p.color
    c.beginPath();c.arc(p.x*r,p.y*r,radius,0,Math.PI*2);c.fill()
  }
}
function locate(){
  const position=skyAt(live.t).locate(id)
  const state=position.h<0?'Под горизонтом':degrees(position.h)+' · '+bearing(position.az)
  const s=mode==='now'?state:best?degrees(best.alt)+' · '+bearing(best.az):state
  const when=mode==='now'||!best?'Сейчас':date(best.d)+' · '+time(best.v)
  const text=best||mode==='now'?s:'Нет подходящего окна'
  const coords=$('#coordinates')
  coords.replaceChildren()
  const small=document.createElement('span'),strong=document.createElement('strong')
  small.textContent=when+' · МСК'
  strong.textContent=text
  coords.append(small,strong)
  $('#inspectObject').firstChild.nodeValue=mode==='detail'?'Показать на карте ':'Вернуть крупный план '
}
function readout(){
  value('#bestVisit',best?label(best):'Все сеансы')
  value('#priceInfo',best?money(programs[best.m][1])+' · '+programs[best.m][2]+' мин':'Выберите другую цель')
  $('#explainChoice').firstChild.nodeValue=best?'Подходящий сеанс ':'Нет окна в эти три недели '
  const hints={detail:photos[id]?'Ведите лупой по иллюстрации':'Контур на карте звёзд',
    now:clock().slice(11,16)+' МСК · '+shade(live.sun)+' · ведите прицел',
    plan:best?date(best.d)+' · '+time(best.v)+' МСК · ведите прицел':'Нет подходящего сеанса'}
  value('#opticHint',hints[mode])
  locate()
}
function refreshClock(force=false){
  const now=clock(),key=now.slice(0,16)
  if(!force&&key===stamp)return
  stamp=key;live=glass.snapshot(new Date())
  value('#localTime',now.slice(11,16)+' МСК')
  value('#stationNote',(live.sun>=0?'День. ':'')+'Над горизонтом: '+live.picks.slice(0,2).map(p=>lore[p.id][0]).join(', '))
  background()
  if(mode==='now'){drawMap();readout()}
  else locate()
}
function drawMap(){
  if(mode==='detail'||!live)return
  model=mode==='plan'&&best?glass.snapshot(best.stamp):live
  const side=Math.round(chart.clientWidth*Math.min(2,devicePixelRatio||1))
  if(!side)return
  chart.width=chart.height=target.width=target.height=side
  glass.plate(chart.getContext('2d'),side,model,{compact:chart.clientWidth<400})
  selectMarker()
}
function selectMarker(){
  const point=model.visible.find(p=>p.id===id)
  glass.highlight(target.getContext('2d'),target.width,model,point)
  if(!point)return
  const c=target.getContext('2d')
  c.save();c.scale(target.width/600,target.width/600)
  c.translate(300+259*point.x,300+259*point.y)
  c.strokeStyle='#ceff8b';c.lineWidth=2;c.shadowColor='#08131a';c.shadowBlur=6
  c.beginPath();c.arc(0,0,23,0,Math.PI*2)
  for(let i=0;i<4;i++){c.moveTo(17,0);c.lineTo(31,0);c.rotate(Math.PI/2)}
  c.stroke();c.restore()
}
function renderMode(next){
  mode=next==='plan'&&!best?'now':next
  root.dataset.glass=mode
  switches.forEach(b=>{b.setAttribute('aria-pressed',b.dataset.glass===mode);b.disabled=b.dataset.glass==='plan'&&!best})
  $('#detailView').hidden=mode!=='detail'
  $('#finderMap').hidden=mode==='detail'
  viewer.tabIndex=mode!=='detail'||photos[id]?0:-1
  viewer.setAttribute('aria-label',mode==='detail'?'Крупный план: '+noun()+'. Стрелки перемещают лупу.':'Карта: '+noun()+'. Стрелки выбирают объект на карте, Enter открывает подробности.')
  lens.classList.remove('on')
  if(mode!=='detail')drawMap()
  readout()
}
function updateGoal(next,changeView=true){
  id=next
  best=find()
  if(changeView){
    root.dataset.object=id
    buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.subject===id))
    value('#objectName',noun())
    $('#objectName').classList.toggle('wide',noun().length>=9)
    $('#objectName').classList.toggle('long',noun().length>=12)
    value('#objectStory',short[id]||lore[id][1])
    value('#objectType',kinds[id]||(shapes[id]?'Созвездие':'Планета'))
    $('#closeUp').hidden=!photos[id]
    $('#tracing').innerHTML=photos[id]?'':sketch(id)
    if(photos[id]){
      $('#closeUp').src=photos[id]
      lens.style.backgroundImage='url('+photos[id]+')'
    }
  }
  if(changeView&&best&&!moving){
    day=best.k;slot=best.i;offset=Math.floor(day/7)*7
    schedule()
  }
  if(changeView)focus(best)
  renderMode(mode)
  checkSchedule()
}
function checkSchedule(){
  const current=windowFor({d:days[day],i:slot,k:day,h:times[slot],m:program(days[day],slot)},id)
  const line=$('#focusBooking')
  line.hidden=!current
  if(current)line.textContent=noun()+' в '+time(current.v)+' · '+degrees(current.alt)+' над горизонтом · '+bearing(current.az)
}
function pickObject(next){
  mode='detail'
  updateGoal(next)
}
buttons.forEach((b,j)=>{
  b.onclick=()=>pickObject(b.dataset.subject)
  b.onkeydown=e=>{
    const k=['ArrowLeft','ArrowUp'].includes(e.key)?-1:['ArrowRight','ArrowDown'].includes(e.key)?1:0
    if(k){e.preventDefault();const dest=buttons[(j+k+buttons.length)%buttons.length];dest.focus();dest.click()}
  }
})
switches.forEach(b=>b.onclick=()=>renderMode(b.dataset.glass))
$('#inspectObject').onclick=()=>{
  renderMode(mode==='detail'?(best?'plan':'now'):'detail')
  if(viewer.tabIndex===0)viewer.focus({preventScroll:true})
}
$('#explainChoice').onclick=()=>show('Почему этот вечер?', '<p>'+(best?'<strong>'+noun()+' · '+label(best)+'</strong><br>В '+time(best.v)+' ориентир окажется на высоте '+degrees(best.alt)+' над горизонтом. Направление: '+bearing(best.az)+'.':'В расписании нет подходящего сеанса для вашей группы. Попробуйте другую цель.')+'</p><p>Сравниваем высоту в три момента каждой программы «'+programs[trackFor(id)][0]+'» за три недели. Выбираем наибольшую из подходящих: от 12° над горизонтом, для созвездия берём центр его рисунка.</p><p>Солнце должно опуститься за горизонт как минимум на '+(shapes[id]?'12':'6')+'°.'+(id==='Moon'?' Освещено хотя бы 3% лунного диска.':'')+' Облака, засветка и горы не учтены. Положение рассчитано для Архыза, это не прогноз погоды.</p><p class="note">Время московское. Крупные планы — иллюстрации, не текущая съёмка. Сеансы и места пробные.</p>')
// Coordinates on the true sky, with a single commit on pointer-up. Otherwise
// moving the cursor would change the date and rotate the whole map midway.
let cursor=[.5,.5],aim=null
function zoom(x,y){
  if(!photos[id])return
  cursor=[x,y].map(z=>Math.max(.1,Math.min(.9,z)))
  const n=3,side=mount.clientWidth,diam=lens.offsetWidth
  const box=mount.getBoundingClientRect(),base=viewer.getBoundingClientRect()
  lens.style.left=(box.left-base.left+cursor[0]*side)+'px'
  lens.style.top=(box.top-base.top+cursor[1]*side)+'px'
  lens.style.backgroundSize=(side*n)+'px auto'
  lens.style.backgroundPosition=(diam/2-cursor[0]*side*n)+'px '+(diam/2-cursor[1]*side*n)+'px'
  lens.classList.add('on')
}
function track(e){
  const box=(mode==='detail'?mount:chart).getBoundingClientRect()
  const x=(e.clientX-box.x)/box.width,y=(e.clientY-box.y)/box.height
  if(mode==='detail'){zoom(x,y);return}
  let closest=Infinity
  const u=(x-.5)*600/259,v=(y-.5)*600/259
  for(const p of model.targets){
    const distance=(p.x-u)**2+(p.y-v)**2
    if(distance<closest){closest=distance;aim=p.item}
  }
  if(!aim)return
  const prior=id;id=aim.id;selectMarker();id=prior
  value('#opticHint',lore[aim.id][0]+' · '+degrees(aim.h)+' · '+bearing(aim.az))
}
viewer.onpointerdown=e=>{
  if(e.button!==0||dragging!==null)return
  dragging=e.pointerId;viewer.setPointerCapture(dragging);track(e)
}
viewer.onpointermove=e=>{
  if(e.pointerId===dragging||(mode==='detail'&&e.pointerType==='mouse'))track(e)
}
viewer.onpointerleave=()=>{if(dragging===null)lens.classList.remove('on')}
viewer.onpointerup=e=>{
  if(e.pointerId!==dragging)return
  dragging=null
  if(mode==='detail'){if(e.pointerType!=='mouse')lens.classList.remove('on');return}
  if(aim){const end=aim.id;aim=null;updateGoal(end)}
}
viewer.onpointercancel=viewer.onlostpointercapture=e=>{
  if(e.pointerId!==dragging)return
  aim=null;dragging=null;lens.classList.remove('on');renderMode(mode)
}
viewer.onblur=()=>lens.classList.remove('on')
viewer.onkeydown=e=>{
  if(e.key==='Escape'){lens.classList.remove('on');renderMode('detail');return}
  if(e.key==='Enter'){renderMode(mode==='detail'?'now':'detail');return}
  const dx=+(e.key==='ArrowRight')-+(e.key==='ArrowLeft'),dy=+(e.key==='ArrowDown')-+(e.key==='ArrowUp')
  if(!dx&&!dy)return
  e.preventDefault()
  if(mode==='detail'){zoom(cursor[0]+dx*.04,cursor[1]+dy*.04);return}
  const ids=model.visible.map(p=>p.id)
  const next=ids[(Math.max(0,ids.indexOf(id))+dx+dy+ids.length)%ids.length]
  updateGoal(next)
}
// A saved preference is not a guarantee: always recompute for the new date.
// Transfer never infers a target from a later visitor's view of the homepage.
function savedWindow(d,i,key){
  return typeof key==='string'&&Object.hasOwn(lore,key)
    ?windowFor({d,i,k:days.indexOf(d),h:times[i],m:program(d,i)},key):null
}
function goalText(d,i,key){
  if(typeof key!=='string'||!Object.hasOwn(lore,key))return ''
  const s=savedWindow(d,i,key)
  return s?lore[key][0]+' · '+time(s.v)+' МСК · '+degrees(s.alt)+' · '+bearing(s.az):
    lore[key][0]+' — для этой цели нет подходящего окна в выбранной программе.'
}
window.OrbitaFinder=Object.freeze({
  selected:(d,i)=>savedWindow(d,i,id)?.id,
  goalText,
  restore(t){
    const saved=savedWindow(t.d,t.i,t.goal)
    if(!saved||saved.k<0)return
    focus(saved)
  },
  book(){
    const s=find()
    if(!s){updateGoal(id,false);return false}
    if(s.d!==best?.d||s.i!==best?.i)updateGoal(id,false)
    choose(s.k,s.i)
    return true
  },
  connect(k,i){
    checkSchedule()
    const s=windowFor({d:days[k],i,k,h:times[i],m:program(days[k],i)},id)
    focus(s)
    return !!s
  }
})
document.addEventListener('orbita:tickets',()=>updateGoal(id,false))
document.addEventListener('orbita:party',()=>updateGoal(id,false))
document.addEventListener('orbita:sky',checkSchedule)
new IntersectionObserver(([entry])=>{active=entry.isIntersecting;if(active)refreshClock()}).observe(root)
new ResizeObserver(()=>{
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{background();drawMap();lens.classList.remove('on')})
}).observe(viewer)
setInterval(()=>{if(active&&!document.hidden)refreshClock()},15000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshClock()})
refreshClock(true)
pickObject(scale.find(key=>recommend(key,slotList(),group(),remaining))||id)
})()
