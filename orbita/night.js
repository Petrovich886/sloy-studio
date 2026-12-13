/* Plan an observing session with the same ephemeris and site as the sky dial. */
;(()=>{
'use strict'
const sky=window.OrbitaSky
if(!sky)return
const {lore,shapes,skyAt,setSky,minutes}=sky
const pad=n=>String(n).padStart(2,'0')
const time=v=>pad(Math.floor(v/60))+':'+pad(v%60)
const degree=v=>Math.round(v)+'°'
const bearing=az=>['север','северо-восток','восток','юго-восток','юг','юго-запад','запад','северо-запад'][Math.round(az/45)%8]
const fmt=d=>date(d,{day:'numeric',month:'long',year:'numeric'})
const polar=['UMa','Cas','UMi','Ori','Cyg','Lyr','Leo','Per','Gem','Tau','Aur','And']
const planets=['Jupiter','Saturn','Venus','Mars']
const visibleGuide=$('#itinerary'),seats=$('#routeSlots'),list=$('#routeSteps'),control=$('#routeDay')
const graph=$('#visCurve'),peak=$('#peak'),peakStatus=$('#visHeight')
const cache=new Map(),guideCache=new Map()
let route,curve,view=sky.current(),selectedSlot=null,objective=null
function sample(d,v){
  const key=d+'/'+v
  if(cache.has(key))return cache.get(key)
  if(cache.size>=560)cache.delete(cache.keys().next().value)
  const t=new Date(d+'T'+time(v)+':00+03:00')
  const index=skyAt(t),sun=index.locate('Sun').h,known=new Map()
  const val={t,sun,at:id=>{
    if(!known.has(id))known.set(id,index.locate(id))
    return known.get(id)
  }}
  cache.set(key,val)
  return val
}
// Sampling is intentionally explicit: an observing window, not an absolute culmination.
function profile(d,id){
  const vals=[]
  for(let v=1080;v<=1435;v+=5){
    const s=sample(d,v)
    const p=s.at(id)
    vals.push({v,h:p.h,sun:s.sun})
  }
  const readable=vals.filter(n=>n.h>=10&&n.sun<=(shapes[id]?-12:-6))
  const best=readable.reduce((a,b)=>!a||b.h>a.h?b:a,null)
  const x=v=>(v-1080)*320/355,y=h=>42-40*h/90
  const path=vals.map((p,k)=>(k?'L':'M')+x(p.v).toFixed(1)+','+y(p.h).toFixed(1)).join(' ')
  const bands=vals.map((p,k)=>p.sun>-12?'<rect x="'+x(p.v)+'" width="4.7" height="82" fill="#ffc692" opacity="'+(p.sun>-6?.11:.05)+'"/>':'').join('')
  graph.innerHTML='<defs><linearGradient id="altitude" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#bda6ff" stop-opacity=".36"/><stop offset="1" stop-color="#bda6ff" stop-opacity="0"/></linearGradient></defs>'+
    bands+'<path d="M0 42H320" stroke="#9baacf" opacity=".55" stroke-dasharray="3 5"/>'+
    '<path d="'+path+' L320,82 H0 Z" fill="url(#altitude)" stroke="none"/>'+
    '<path d="'+path+'" fill="none" stroke="#ccbeff" stroke-width="2"/>'+
    (best?'<circle cx="'+x(best.v)+'" cy="'+y(best.h)+'" r="3" fill="#ffd299" stroke="none"/>':'')+
    '<path id="nowLine" stroke="#efebff" opacity=".55"/><circle id="nowDot" r="3.5" fill="#fff" stroke="#091021"/>'
  graph.setAttribute('aria-label',lore[id][0]+'. Горизонт отмечен пунктиром. '+(best?'Наибольшая высота в выбранном вечернем интервале после сумерек: '+degree(best.h)+' в '+time(best.v):'Нет подходящего окна в выбранном интервале.'))
  peak.disabled=!best
  peak.innerHTML=best?'К лучшему времени · '+time(best.v)+' '+arrow:'Нет подходящего окна этим вечером'
  peak.title='Выше 10° над горизонтом. Высота Солнца не более −12° для созвездий, −6° для Луны и планет. Шаг 5 минут.'
  graph.setAttribute('preserveAspectRatio','none')
  $('#visibility').hidden=false
  return {d,id,x,y,best}
}
function refreshChart(s){
  if(!curve||curve.d!==s.d||curve.id!==s.id)curve=profile(s.d,s.id)
  const x=curve.x(s.minute),y=curve.y(s.h??sample(s.d,s.minute).at(s.id).h)
  $('#nowLine').setAttribute('d','M'+x+' 0 V82')
  $('#nowDot').setAttribute('cx',x);$('#nowDot').setAttribute('cy',y)
  peakStatus.textContent=degree(s.h??sample(s.d,s.minute).at(s.id).h)+' · '+time(s.minute)
}
// The range input above the chart provides identical keyboard control.
let curvePointer=null
function atPoint(e){
  const rect=graph.getBoundingClientRect()
  if(rect.width<=0)return
  const fraction=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))
  const minute=1080+5*Math.round(fraction*71)
  if(minute!==view.minute)setSky(days.indexOf(view.d),view.slot??0,view.id,minute,false,false)
}
graph.onpointerdown=e=>{
  if(e.button!==0)return
  curvePointer=e.pointerId
  graph.setPointerCapture(curvePointer)
  atPoint(e)
}
graph.onpointermove=e=>{if(e.pointerId===curvePointer)atPoint(e)}
graph.onpointerup=graph.onpointercancel=graph.onlostpointercapture=()=>{curvePointer=null}
peak.onclick=()=>{
  if(!curve.best)return
  setSky(days.indexOf(view.d),view.slot??0,view.id,curve.best.v,false,false)
  if(matchMedia('(max-width:850px)').matches)document.querySelector('.atlas').scrollIntoView({block:'center'})
}
// Each step uses the date and time on its card, not the nearest point on today's map.
// A recommendation is a real slot AND a particular stop from its printed
// programme. "Highest" compares only the three stops of like programmes.
function trackFor(id){
  if(id==='Moon')return 1
  if(planets.includes(id))return 0
  if(['Ori','And','Per','Lyr','Tau'].includes(id))return 2
  return 3
}
function stops(start,duration){
  return [start+5,start+5*Math.round(duration/10),start+duration-10]
}
function windowFor(s,id){
  if(s.m!==trackFor(id))return null
  const duration=programs[s.m][2],values=stops(minutes(s.h),duration)
  let top=null
  for(const v of values){
    const data=sample(s.d,v)
    if(data.sun>(shapes[id]?-12:-6))continue
    const p=data.at(id)
    if(p.h<12||top&&p.h<=top.alt)continue
    if(id==='Moon'&&Astronomy.Illumination('Moon',data.t).phase_fraction<.03)continue
    top={...s,id,v,alt:p.h,az:p.az,stamp:data.t}
  }
  return top
}
function recommend(id,slots,group,places){
  let top=null
  for(const s of slots){
    if(places(s.d,s.i)<group)continue
    const candidate=windowFor(s,id)
    if(candidate&&(!top||candidate.alt>top.alt))top=candidate
  }
  return top
}

function observe(d,i,focus=null){
  const key=d+'/'+i+'/'+(focus?.id||'')
  if(guideCache.has(key))return guideCache.get(key)
  const m=program(d,i),start=minutes(times[i]),duration=programs[m][2]
  const used=new Set()
  const targetTimes=stops(start,duration)
  const steps=targetTimes.map((v,k)=>{
    const p=sample(d,v)
    const light=Astronomy.Illumination('Moon',p.t).phase_fraction
    const matches=Object.keys(lore).map(id=>{
      const pos=p.at(id)
      const visible=pos.h>=12&&p.sun<=(shapes[id]?-12:-6)&&(id!=='Moon'||light>=.03)
      const useful=(m===0&&planets.includes(id))||(m===1&&id==='Moon')||(m===2&&['And','Ori','Per','Lyr','Tau'].includes(id))
      const rank=Math.min(pos.h,68)+(useful?100:0)+(polar.includes(id)?9:0)+(planets.includes(id)&&m!==3?14:0)+(id==='Moon'&&m===1?65:0)
      return {...pos,id,visible,rank}
    }).filter(x=>x.visible&&!used.has(x.id)&&(!focus||(x.id===focus.id)===(v===focus.v))).sort((a,b)=>b.rank-a.rank)
    if(!matches.length)return {v,id:null,twilight:p.sun>-12}
    const pick=matches[0]
    used.add(pick.id)
    return {...pick,v}
  })
  const result={d,i,m,steps,duration}
  guideCache.set(key,result)
  return result
}
function name(t){return t.id?lore[t.id][0]:t.twilight?'Сумерки':'Знакомство с картой'}
function description(t){
  return t.id?lore[t.id][1]:t.twilight?'Небо ещё светлое. Найдите стороны света и дайте глазам привыкнуть к темноте.':'Сверьте карту со сторонами света. На этой отметке подходящий ориентир не найден.'
}
// A tangent-plane line drawing made from the atlas data, not a generic decoration.
function sketch(id){
  if(!id)return '<svg viewBox="0 0 180 100" aria-hidden="true"><path d="M20 67H160M63 67a27 27 0 0154 0M90 15v13M49 35l10 10M131 35l-10 10M44 80h92"/></svg>'
  if(!shapes[id]){
    const tilt=id==='Saturn'?'rotate(-20 90 50)':''
    return '<svg viewBox="0 0 180 100" aria-hidden="true"><g transform="'+tilt+'"><circle cx="90" cy="50" r="31" fill="#9582cd" fill-opacity=".25"/>'+
      (id==='Saturn'?'<ellipse cx="90" cy="50" rx="65" ry="10"/><ellipse opacity=".5" cx="90" cy="50" rx="58" ry="7"/>':
        id==='Jupiter'?'<path d="M64 34q26 5 52 0M61 43q29 5 58 0M60 53q30 5 60 0M65 68q25 5 50 0"/><ellipse cx="104" cy="62" rx="6" ry="2.8"/>':
        '<path d="M90 19a31 31 0 0 0 0 62c24-9 24-53 0-62" fill="#e8dfff" fill-opacity=".52" stroke="none"/>')+
      '</g></svg>'
  }
  const paths=shapes[id],flat=paths.flat()
  const sum=[0,1,2].map(k=>flat.reduce((s,a)=>s+a[k],0))
  const ra=Math.atan2(sum[1],sum[0]),dec=Math.atan2(sum[2],Math.hypot(sum[0],sum[1]))
  const plot=([x,y,z])=>[x*Math.sin(ra)-y*Math.cos(ra),Math.sin(dec)*(x*Math.cos(ra)+y*Math.sin(ra))-z*Math.cos(dec)]
  const pts=flat.map(plot)
  const bounds=[0,1].map(i=>[Math.min(...pts.map(a=>a[i])),Math.max(...pts.map(a=>a[i]))])
  const scale=Math.min(130/(bounds[0][1]-bounds[0][0]),74/(bounds[1][1]-bounds[1][0]))
  const xy=p=>plot(p).map((v,i)=>((v-(bounds[i][0]+bounds[i][1])/2)*scale+(i?50:90)).toFixed(1))
  return '<svg viewBox="0 0 180 100" aria-hidden="true">'+paths.map(path=>'<polyline points="'+path.map(p=>xy(p).join(',')).join(' ')+'"/>').join('')+
    flat.map(p=>{const [x,y]=xy(p);return '<circle cx="'+x+'" cy="'+y+'" r="2.3" fill="#f3f0ff" stroke="none"/>'}).join('')+'</svg>'
}
function renderPlan(d,i,force=false){
  if(!force&&route&&route.d===d&&route.i===i)return
  const preferred=objective&&objective.d===d&&objective.i===i?objective:null
  route=observe(d,i,preferred)
  const k=days.indexOf(d)
  control.value=d
  $('#nightPrev').disabled=k===0
  $('#nightNext').disabled=k===days.length-1
  const keep=seats.contains(document.activeElement)
  seats.innerHTML=times.map((h,j)=>'<button data-session="'+j+'" aria-pressed="'+(j===i)+'">'+h+'</button>').join('')
  if(keep)seats.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
  const [n,price,duration]=programs[route.m]
  const count=remaining(d,i),past=!upcoming(d,i)
  $('#routeTitle').textContent=n
  $('#routeMeta').textContent=duration+' мин · '+money(price)+' · '+(past?'Сеанс начался':count?'Пробных мест: '+count+' из 12':'Свободных мест нет')
  list.innerHTML=route.steps.map((t,j)=>'<article class="waypoint'+(t.id===preferred?.id?' goal-stop':'')+'">'+
    '<div class="waypoint-sky"><time>'+time(t.v)+'</time>'+sketch(t.id)+'</div>'+
    '<h3>'+name(t)+'</h3><p class="direction">'+(t.id?bearing(t.az)+' · '+degree(t.h):'Подготовка к наблюдению')+'</p>'+
    '<p>'+description(t)+'</p><button class="waypoint-link" data-step="'+j+'">'+(t.id?'Найти на карте':'К карте неба')+' <svg class="ne"><use href="#arrow"/></svg></button></article>').join('')
  $('#routeNote').textContent='Архыз · МСК. Ориентиры рассчитаны по времени сеанса, без учёта рельефа и погоды. Это подсказки для наблюдения, не гарантия видимости.'
  $('#routeBook').textContent=past?'Сеанс начался':count?'Билеты на '+times[i]:'Мест нет'
  $('#routeBook').disabled=past||!count
  $('#routeStatus').textContent=''
}
function go(d,i){
  selectedSlot=i
  renderPlan(d,i)
  setSky(days.indexOf(d),i,null,minutes(times[i]),false)
}
function onMap(s,force=false){
  view=s
  refreshChart(s)
  if(selectedSlot!==null){
    if(route.d===s.d&&s.minute===minutes(times[selectedSlot])){if(force)renderPlan(s.d,selectedSlot,true);return}
    selectedSlot=null
  }
  renderPlan(s.d,s.slot??times.reduce((a,t,k)=>Math.abs(minutes(t)-s.minute)<Math.abs(minutes(times[a])-s.minute)?k:a,0),force)
}
control.innerHTML=days.map(d=>'<option value="'+d+'">'+date(d,{weekday:'short',day:'numeric',month:'long'})+'</option>').join('')
control.onchange=()=>go(control.value,route.i)
$('#nightPrev').onclick=()=>go(days[days.indexOf(route.d)-1],route.i)
$('#nightNext').onclick=()=>go(days[days.indexOf(route.d)+1],route.i)
seats.onclick=e=>{const b=e.target.closest('[data-session]');if(b)go(route.d,+b.dataset.session)}
list.onclick=e=>{
  const b=e.target.closest('[data-step]')
  if(!b)return
  const step=route.steps[+b.dataset.step]
  const {d,i}=route
  selectedSlot=null
  setSky(days.indexOf(d),i,step.id,step.v)
  // The sky dial keeps the session while the observer explores its three markers.
}
$('#routeBook').onclick=()=>choose(days.indexOf(route.d),route.i)
document.addEventListener('orbita:sky',e=>onMap(e.detail))
document.addEventListener('orbita:tickets',()=>onMap(sky.current(),true))
window.OrbitaNights=Object.freeze({
  recommend,windowFor,trackFor,time,bearing,sketch,
  focus(next){
    objective=next
    if(!next){renderPlan(route.d,route.i,true);return}
    selectedSlot=null
    setSky(next.k,next.i,next.id,next.v,false,true)
    renderPlan(next.d,next.i,true)
  }
})
visibleGuide.hidden=false
onMap(view)
$('#saveRoute').onclick=async()=>{
  const plan=route
  try {
    await document.fonts.ready
    const page=document.createElement('canvas')
    page.width=1320;page.height=1660
    const ctx=page.getContext('2d')
    const grad=ctx.createLinearGradient(0,0,1320,1660)
    grad.addColorStop(0,'#213463');grad.addColorStop(.55,'#0b1430');grad.addColorStop(1,'#14142b')
    ctx.fillStyle=grad;ctx.fillRect(0,0,1320,1660)
    let seed=718
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let j=0;j<1700;j++){ctx.fillStyle='rgba(220,225,255,'+random()*.36+')';ctx.beginPath();ctx.arc(random()*1320,random()*1660,random()*1.6,0,Math.PI*2);ctx.fill()}
    const draw=(text,x,y,font,color,max=1130)=>{ctx.fillStyle=color||'#f6f2ff';ctx.font=font;ctx.fillText(text,x,y,max)}
    const wrap=(str,x,y,width)=>{
      let line=''
      ctx.font='30px G, sans-serif'
      for(const word of str.split(' ')){
        if(ctx.measureText(line+word).width>width){draw(line,x,y,ctx.font,'#d8dcf2',width);line='';y+=42}
        line+=word+' '
      }
      draw(line,x,y,ctx.font,'#d8dcf2',width)
    }
    draw('ОРБИТА     /     АРХЫЗ                                   ПЛАН НАБЛЮДЕНИЙ',80,106,'500 28px G, sans-serif','#d9cfff')
    draw(programs[plan.m][0],78,247,'500 103px C, serif')
    draw(fmt(plan.d)+'  ·  '+times[plan.i]+' МСК  ·  '+plan.duration+' мин',82,316,'36px G, sans-serif','#d8ceff')
    plan.steps.forEach((s,j)=>{
      const y=413+j*322
      ctx.fillStyle='#7e86a566';ctx.fillRect(80,y-23,1150,2)
      draw(time(s.v),80,y+64,'500 45px G, sans-serif','#cebcff')
      draw(name(s),296,y+63,'500 65px C, serif','#fff',920)
      draw(s.id?bearing(s.az)+' · '+degree(s.h)+' над горизонтом':'Подготовка',300,y+117,'500 28px G, sans-serif','#c6b5f4')
      wrap(description(s),300,y+176,907)
    })
    draw('План не является билетом. Погода и рельеф не учтены.',82,1474,'29px G, sans-serif','#d7d9ee')
    draw('Пробное расписание · Архыз · московское время',82,1546,'27px G, sans-serif','#bbbde5')
    const link=document.createElement('a')
    link.download='Orbita-plan-'+plan.d+'-'+times[plan.i].replace(':','')+'.png'
    const src=page.toDataURL('image/png')
    const heading=programs[plan.m][0]+' · '+fmt(plan.d)+' · '+times[plan.i]+' МСК'
    show('План наблюдений','<img class="ticketpic" id="routeImage" alt="'+heading+'"><div id="planFile"></div><p class="note">Можно сохранить изображение на телефоне. План не является билетом.</p>')
    $('#routeImage').src=src
    link.className='primary'
    link.innerHTML='Скачать план · PNG '+arrow
    localLink(link,src)
    $('#planFile').appendChild(link)
    link.click()
    $('#routeStatus').textContent='План подготовлен в формате PNG.'
  }catch{$('#routeStatus').textContent='Не удалось подготовить PNG. Сохраните снимок плана с экрана.'}
}
})()
