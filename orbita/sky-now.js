// Shared optical plate for the live sky, the dated postcard and the static cover.
// Positions are computed once per minute (or for the ticket's start), not per frame.
;(()=>{
'use strict'
const sky=window.OrbitaSky
if(!sky)return
const {skyAt,shapes,lore,stars,colors}=sky
const TAU=Math.PI*2,half=Math.PI/2
const wind=['север','северо-восток','восток','юго-восток','юг','юго-запад','запад','северо-запад']
const angle=p=>Math.max(0,Math.round(p.h))+'°'
const direction=p=>wind[Math.round(p.az/45)%8]
const name=p=>lore[p.id][0]
const msk=t=>new Date(t.getTime()+10800000).toISOString()
const dayTitle=t=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(msk(t))).replace(/\s*г\.$/,'')
const period=sun=>sun>=0?'День':sun>-18?'Сумерки':'Ночь'
function snapshot(t){
  const {rotate,locate,m}=skyAt(t)
  const points=[],segments={},sun=locate('Sun').h
  for(const star of stars){
    if(star[0]*m[0][2]+star[1]*m[1][2]+star[2]*m[2][2]<0)continue
    const {x,y}=rotate(star)
    points.push({x,y,mag:star[3],color:star[4]>.9?'#ffdfbe':star[4]<.1?'#c2dbff':'#fffaff'})
  }
  for(const id in shapes)segments[id]=shapes[id].map(line=>line.map(rotate))
  // Rank nearby planets and high, complete constellations ahead of low ones.
  const visible=Object.keys(lore).map(id=>{
    const p=locate(id)
    const incomplete=segments[id]?.some(path=>path.some(s=>s.h<0))
    return {id,...p,rank:p.h+(colors[id]?22:0)-(incomplete?30:0)}
  }).filter(p=>p.h>0).sort((a,b)=>b.rank-a.rank)
  const picks=visible.filter(p=>p.h>=12).slice(0,3)
  const targets=visible.flatMap(item=>[item,...(segments[item.id]||[]).flat()].filter(p=>p.h>=0)
    .map(p=>({x:p.x,y:p.y,item})))
  return {t,sun,points,segments,visible,picks,targets}
}
function spot(c,x,y,r,fill){
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()
}
function glow(c,x,y,r,fill){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,fill);g.addColorStop(.26,fill+'66');g.addColorStop(1,fill+'00')
  spot(c,x,y,r,g)
}
function ring(c,x,y,r,stroke,width=1){
  c.strokeStyle=stroke;c.lineWidth=width;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke()
}
function segment(c,x,y,xx,yy,col,width){
  c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke()
}
function type(c,text,x,y,font,color,align='center',width=1000){
  c.font=font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(text,x,y,width)
}
function disc(c,R){
  c.beginPath();c.arc(0,0,R,0,TAU);c.clip()
}
function path(c,R,lines,active){
  for(const line of lines){
    c.beginPath()
    line.forEach((p,i)=>i?c.lineTo(p.x*R,p.y*R):c.moveTo(p.x*R,p.y*R))
    c.lineWidth=active?1.7:.95
    c.strokeStyle=active?'#ffe0aa':'#b8caff88';c.stroke()
    if(active)for(const p of line){
      glow(c,p.x*R,p.y*R,10,'#ffce8d');spot(c,p.x*R,p.y*R,2.4,'#fff7d8')
    }
  }
}
function sparkle(c,x,y,size,color){
  for(const a of [0,half]){
    const dx=size*Math.cos(a),dy=size*Math.sin(a)
    segment(c,x-dx,y-dy,x+dx,y+dy,color,.78)
  }
}
// A 600-unit drawing space keeps the same compass, scale and hit geometry
// on tiny touchscreens and the full-resolution exported artwork.
const R=259
function plate(c,size,data,{compact=false,print=false,glints=null}={}){
  c.save();c.translate(size/2,size/2);c.scale(size/600,size/600)
  if(glints){glints.save();glints.translate(size/2,size/2);glints.scale(size/600,size/600)}
  const bg=c.createRadialGradient(-35,-54,8,0,0,R)
  bg.addColorStop(0,'#070f26eb');bg.addColorStop(.72,'#111d3bed')
  bg.addColorStop(.96,'#313965e8');bg.addColorStop(1,'#565888ce')
  spot(c,0,0,R,bg)
  c.save();disc(c,R)
  c.setLineDash([1.7,5]);ring(c,0,0,R/3,'#cad9ff4a');ring(c,0,0,R*2/3,'#cad9ff4a')
  for(let n=0;n<4;n++){
    const x=R*Math.cos(n*TAU/8),y=R*Math.sin(n*TAU/8)
    segment(c,-x,-y,x,y,'#b7ceff38',.85)
  }
  c.setLineDash([])
  for(const lines of Object.values(data.segments))path(c,R,lines,false)
  for(const p of data.points){
    const x=p.x*R,y=p.y*R
    const radius=Math.max(.46,(6.65-p.mag)*.42)*(compact?1.17:1)
    if(p.mag<2.5)glow(c,x,y,radius*5,p.color)
    if(p.mag<1.75)sparkle(c,x,y,radius*3,p.color+'a3')
    c.globalAlpha=Math.min(1,.23+radius*.54);spot(c,x,y,radius,p.color)
    if(glints&&p.mag<2.7){
      glow(glints,x,y,10,p.color)
      if(p.mag<2.2)sparkle(glints,x,y,7,p.color)
    }
  }
  c.globalAlpha=1
  for(const p of data.visible){
    if(!colors[p.id])continue
    const x=p.x*R,y=p.y*R
    glow(c,x,y,19,colors[p.id]);spot(c,x,y,p.id==='Moon'?5:3.3,colors[p.id])
    ring(c,x,y,9,'#ffdfaa9c',1)
  }
  c.restore()
  ring(c,0,0,R,'#cfddffb0',1)
  ring(c,0,0,R+15,'#d0c7ff7a',.85)
  // Degree scale, instrument ticks and enlarged points at the intercardinal axes.
  for(let a=0;a<360;a+=2){
    const x=Math.sin(a*TAU/360),y=-Math.cos(a*TAU/360)
    const h=a%30===0?12:a%10===0?7:3.5
    segment(c,x*(R+2),y*(R+2),x*(R+2+h),y*(R+2+h),a%10?'#bac8ef87':'#e6deff',a%10?.8:1.2)
  }
  for(let n=0;n<4;n++){
    const a=n*half
    type(c,['С','З','Ю','В'][n],Math.sin(a)*289,-Math.cos(a)*289,'500 '+(compact?21:16)+'px G,sans-serif','#efedff')
    const x=Math.sin(a+half/2)*(R+15),y=-Math.cos(a+half/2)*(R+15)
    spot(c,x,y,3.1,'#ddc696')
  }
  const occupied=[]
  const font='400 '+(compact?20:print?15:14)+'px G,sans-serif'
  c.font=font
  const obstacles=data.visible.filter(p=>colors[p.id])
  const cap=compact?3:print?9:6
  for(const p of data.visible){
    if(occupied.length>=cap)break
    const w=c.measureText(name(p)).width+12,h=compact?28:21
    for(const dy of [-20,22,-36,38]){
      const x=p.x*R,y=p.y*R+dy
      if(Math.hypot(Math.abs(x)+w/2,Math.abs(y)+h/2)>R-6)continue
      if(occupied.some(q=>Math.abs(q.x-x)<(w+q.w)/2&&Math.abs(q.y-y)<h+8))continue
      if(obstacles.some(q=>Math.abs(q.x*R-x)<w/2&&Math.abs(q.y*R-y)<h/2+7))continue
      c.save();c.shadowColor='#000b20';c.shadowBlur=4
      c.lineWidth=3;c.strokeStyle='#101932c0';c.strokeText(name(p),x,y,w)
      type(c,name(p),x,y,font,colors[p.id]||'#dedaef')
      c.restore();occupied.push({x,y,w});break
    }
  }
  if(glints)glints.restore()
  c.restore()
}
function highlight(c,size,data,p){
  c.clearRect(0,0,size,size)
  if(!p)return
  c.save();c.translate(size/2,size/2);c.scale(size/600,size/600)
  const x=p.x*R,y=p.y*R
  if(data.segments[p.id]){
    c.save();disc(c,R);path(c,R,data.segments[p.id],true);c.restore()
  }else{
    glow(c,x,y,26,colors[p.id]);ring(c,x,y,16,'#ffe2af',1.5)
  }
  const a=p.az*TAU/360,dx=-Math.sin(a),dy=-Math.cos(a)
  const bx=dx*(R+15),by=dy*(R+15)
  c.save();c.translate(bx,by);c.rotate(-a)
  c.beginPath();c.moveTo(0,10);c.lineTo(-5,-2);c.lineTo(5,-2);c.closePath();c.fillStyle='#ffdfa0';c.fill()
  c.restore()
  c.restore()
}
function card(c,data){
  const w=1200,h=1500
  const bg=c.createLinearGradient(0,0,0,h)
  bg.addColorStop(0,'#112838');bg.addColorStop(.5,'#051325');bg.addColorStop(1,'#0d2234')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  c.lineWidth=1.5;c.strokeStyle='#bdc7fa70';c.strokeRect(32,32,w-64,h-64)
  segment(c,74,114,399,114,'#b5bef078',1.5)
  segment(c,801,114,1126,114,'#b5bef078',1.5)
  type(c,'О Р Б И Т А     /     А Р Х Ы З',600,114,'500 23px G,sans-serif','#ffb184')
  type(c,'Ваше небо',600,207,'500 98px G,sans-serif','#fffbf1')
  type(c,dayTitle(data.t)+'   ·   '+msk(data.t).slice(11,16)+' МСК',600,296,'400 36px G,sans-serif','#ebd6ad')
  c.save();c.translate(134,337);plate(c,932,data,{print:true});c.restore()
  const names=data.picks.map(p=>name(p)+' '+angle(p))
  type(c,names.join('   ·   '),600,1329,'400 30px G,sans-serif','#f6f6ff','center',1010)
  segment(c,105,1378,1095,1378,'#b5bef078',1)
  type(c,'Север сверху, в центре зенит. Указана высота над горизонтом.',600,1418,'400 22px G,sans-serif','#c3cae6')
}
function appendCard(t){
  const when=times[t.i],dt=new Date(t.d+'T'+when+':00+03:00')
  const fileName='Orbita-Sky-'+t.d+'-'+when.replace(':','')+'.png'
  const wrap=document.createElement('section')
  wrap.className='postcard'
  wrap.innerHTML='<button type="button" id="cardPreview" aria-label="Развернуть карту неба" aria-expanded="false"><canvas width="1200" height="1500"></canvas></button>'+
    '<div><h3>Ваше небо</h3><p></p><a id="saveSkyCard" download="'+fileName+'">Скачать карту · PNG</a>'+
    '<button type="button" id="shareSkyCard" hidden>Поделиться</button><small role="status"></small></div>'
  const canvas=wrap.querySelector('canvas'),data=snapshot(dt)
  const caption=dayTitle(dt)+' · '+when+' МСК'
  canvas.setAttribute('aria-label','Небо над Архызом: '+caption+'. '+data.picks.map(name).join(', '))
  wrap.querySelector('p').textContent=caption
  const save=wrap.querySelector('a')
  const preview=wrap.querySelector('#cardPreview')
  const share=wrap.querySelector('#shareSkyCard')
  const note=wrap.querySelector('small')
  preview.onclick=()=>{
    const large=wrap.classList.toggle('large')
    preview.setAttribute('aria-expanded',String(large))
    preview.setAttribute('aria-label',large?'Свернуть карту неба':'Развернуть карту неба')
    if(large)preview.scrollIntoView({block:'nearest'})
  }
  card(canvas.getContext('2d'),data)
  $('#save').before(wrap)
  const downloaded=blob=>{
    if(!wrap.isConnected)return // A different ticket/dialog may now be open.
    if(!blob){localLink(save,canvas.toDataURL('image/png'));return}
    const url=URL.createObjectURL(blob)
    save.href=url;fileUrls.add(url)
    if(!navigator.share||!navigator.canShare||typeof File==='undefined')return
    const file=new File([blob],fileName,{type:'image/png'})
    if(!navigator.canShare({files:[file]}))return
    share.hidden=false
    share.onclick=async()=>{
      try{
        await navigator.share({files:[file],title:'Небо над Архызом · '+caption})
        note.textContent=''
      }catch(e){
        if(e.name!=='AbortError')note.textContent='Сохраните карту и отправьте её как фотографию.'
      }
    }
  }
  if(canvas.toBlob)canvas.toBlob(downloaded,'image/png')
  else downloaded(null)
}
window.OrbitaPlate=Object.freeze({snapshot,plate,card,appendCard})
if(typeof document==='undefined')return

// A live finder in front of the ridge. Use a crop of the same local projection,
// never a canned constellation drawing. Open the instrument to see the whole sky.
function finder(c,w,h,data,p,layer){
  const lines=data.segments[p.id]||[]
  const marks=lines.flat().filter(q=>q.h>=0)
  const bounds=(key)=>[Math.min(p[key],...marks.map(q=>q[key])),Math.max(p[key],...marks.map(q=>q[key]))]
  const [left,right]=bounds('x'),[top,bottom]=bounds('y')
  const scale=Math.min(w*.68/Math.max(.22,right-left),h*.69/Math.max(.14,bottom-top))
  const X=x=>w*.5+(x-(left+right)/2)*scale,Y=y=>h*.5+(y-(top+bottom)/2)*scale
  const factor=w/350
  c.clearRect(0,0,w,h);layer?.clearRect(0,0,w,h)
  for(const q of data.points){
    const x=X(q.x),y=Y(q.y),d=Math.hypot(x/w-.5,y/h-.5)
    if(d>.5)continue
    const r=Math.max(.48,(6.65-q.mag)*.38)*factor
    c.globalAlpha=Math.min(.92,(.5-d)*6)*Math.min(1,1.1-q.mag*.11)
    if(q.mag<2.6)glow(c,x,y,r*4,q.color)
    spot(c,x,y,r,q.color)
  }
  c.globalAlpha=1
  for(const line of lines){
    for(let n=1;n<line.length;n++){
      const a=line[n-1],b=line[n]
      if(a.h>=0&&b.h>=0)segment(c,X(a.x),Y(a.y),X(b.x),Y(b.y),'#fff1d5cd',1.1*factor)
    }
  }
  for(const q of marks.length?marks:[p]){
    const x=X(q.x),y=Y(q.y),tint=colors[p.id]||'#a6ccff'
    glow(c,x,y,(marks.length?8:25)*factor,tint)
    spot(c,x,y,(marks.length?2.2:4.5)*factor,'#fff')
    if(layer){glow(layer,x,y,7*factor,tint);sparkle(layer,x,y,5*factor,tint)}
  }
  if(!marks.length)ring(c,X(p.x),Y(p.y),15*factor,'#ffc18b',1.2*factor)
  const ink='#e5e6da96'
  for(const a of [0,1])for(const b of [0,1]){
    const x=(.045+.91*a)*w,y=(.04+.92*b)*h
    segment(c,x,y,x+10*factor*(a?-1:1),y,ink,factor)
    segment(c,x,y,x,y+10*factor*(b?-1:1),ink,factor)
  }
}
const face=$('.live-face'),marker=$('#liveFocus'),hero=$('#home')
const chart=$('#liveChart'),glint=$('#liveGlint'),dial=$('#nowDial')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let model,current,minute,size,height,frame=0,latest=null,onscreen=true,alarm=0
let expanded=false,selectedMinute=null,seek=0,panoramaObject
const preferred=()=>model.visible.find(p=>shapes[p.id]&&p.h>15&&model.segments[p.id].flat().every(q=>q.h>=0))||model.visible[0]
function focus(p){
  if(!p||!size)return
  current=p.id
  if(expanded)highlight(marker.getContext('2d'),size,model,p)
  else finder(chart.getContext('2d'),size,height,model,p,motion.matches?null:glint.getContext('2d'))
  $('#liveName').textContent=name(p)
  $('#liveBearing').textContent=direction(p)+' · '+angle(p)
  $('#skyStory').textContent=lore[p.id][1]
  marker.setAttribute('aria-label',name(p)+'. Стрелки переключают объекты. '+(expanded?'Нажмите Escape, чтобы вернуться к панораме.':'Enter открывает всё небо.'))
  chart.setAttribute('aria-label',expanded?'Карта неба над Архызом. Север сверху, восток слева.':'Фрагмент карты неба: '+name(p)+', '+direction(p)+', '+angle(p))
}
function advance(n){
  if(!model)return
  const list=model.visible
  const idx=list.findIndex(p=>p.id===current)
  focus(list[(idx+n+list.length)%list.length])
}
function refresh(force=false){
  if((!onscreen&&!force)||document.hidden)return
  const actual=new Date(),today=msk(actual).slice(0,10)
  const now=selectedMinute===null?actual:new Date(Date.parse(today+'T00:00:00+03:00')+selectedMinute*60000)
  const stamp=Math.floor(now.getTime()/60000)
  const css=face.clientWidth
  if(!css)return
  const pixelSize=Math.min(1400,Math.ceil(css*Math.min(2.25,window.devicePixelRatio||1)))
  const high=expanded?pixelSize:Math.round(face.clientHeight*pixelSize/css)
  if(!force&&minute===stamp&&pixelSize===size&&high===height)return
  if(minute!==stamp||force){
    if(minute!==stamp)model=snapshot(now)
    minute=stamp
    const local=msk(now),when=local.slice(11,16)
    $('#liveTime').dateTime=now.toISOString()
    $('#liveTime').title=dayTitle(now)+', местное время'
    $('#liveTime').textContent='Архыз · '+when+' МСК'
    $('#livePeriod').textContent=period(model.sun)
    $('#whenHorizon').textContent=selectedMinute===null?'Сейчас над горизонтом':'Сегодня в '+when+' МСК'
    $('#nowObjects').textContent=model.picks.map(name).join(', ')
    $('#nowCaveat').textContent=model.sun>=0?'Днём звёзды не видны. На карте их расчётное положение.':
      model.sun>-18?'В сумерках слабые звёзды могут быть не видны.':
      'Видимость зависит от облаков, засветки и рельефа гор.'
    if(selectedMinute===null)dial.value=+when.slice(0,2)*60+Number(when.slice(3))
    dial.setAttribute('aria-valuetext',when+' МСК')
    $('#dialTime').textContent=when+' МСК'
    $('#backNow').setAttribute('aria-pressed',String(selectedMinute===null))
    $('#timeNight').setAttribute('aria-pressed',String(selectedMinute===1335))
  }
  size=pixelSize;height=high
  for(const canvas of [chart,glint,marker]){canvas.width=size;canvas.height=height}
  if(expanded)plate(chart.getContext('2d'),size,model,{compact:css<390,glints:motion.matches?null:glint.getContext('2d')})
  focus(model.visible.find(p=>p.id===current)||preferred())
}
function queue(){
  clearTimeout(alarm)
  if(!onscreen||document.hidden)return
  refresh();alarm=setTimeout(queue,60100-Date.now()%60000)
}
function pick(e){
  if(!expanded||!model)return
  const box=marker.getBoundingClientRect()
  const x=((e.clientX-box.left)/box.width-.5)*600/R
  const y=((e.clientY-box.top)/box.height-.5)*600/R
  if(Math.hypot(x,y)>1.045)return
  latest={x,y}
  if(frame)return
  frame=requestAnimationFrame(()=>{
    frame=0
    if(!expanded)return
    let nearest=Infinity,choice
    for(const hit of model.targets){
      const d=(latest.x-hit.x)**2+(latest.y-hit.y)**2
      if(d<nearest){nearest=d;choice=hit.item}
    }
    if(choice&&choice.id!==current)focus(choice)
  })
}
function toggle(){
  expanded=!expanded
  if(expanded)panoramaObject=current
  else {selectedMinute=null;current=panoramaObject}
  hero.classList.toggle('looking',expanded)
  $('.intro').hidden=expanded
  $('#chartControls').hidden=!expanded
  $('#lookUp').setAttribute('aria-expanded',String(expanded))
  $('#lookUp span').textContent=expanded?'К панораме':'Всё небо'
  refresh(true)
  const next=expanded?dial:$('#lookUp')
  next.focus({preventScroll:true})
  if(hero.getBoundingClientRect().top<0)hero.scrollIntoView({block:'start'})
}
function seekTime(value){
  selectedMinute=value
  if(seek)return
  seek=requestAnimationFrame(()=>{seek=0;refresh(true)})
}
dial.oninput=()=>seekTime(Number(dial.value))
$('#backNow').onclick=()=>seekTime(null)
$('#timeNight').onclick=()=>{dial.value=1335;seekTime(1335)}
$('#lookUp').onclick=toggle
document.addEventListener('keydown',e=>{
  if(expanded&&e.key==='Escape'&&!modal.open&&hero.contains(document.activeElement))toggle()
})
marker.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return
  if(expanded){pick(e);return}
  const box=marker.getBoundingClientRect()
  const c=marker.getContext('2d'),x=(e.clientX-box.left)*size/box.width,y=(e.clientY-box.top)*height/box.height
  c.clearRect(0,0,size,height)
  ring(c,x,y,size*.085,'#ffb17ccc',size/420)
  sparkle(c,x,y,size*.022,'#ffe5ca')
},{passive:true})
marker.onpointerleave=()=>{if(!expanded)marker.getContext('2d').clearRect(0,0,size,height)}
marker.addEventListener('click',e=>expanded?pick(e):toggle())
marker.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!expanded){e.preventDefault();toggle();return}
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)||!model)return
  e.preventDefault()
  if(e.key==='Home'||e.key==='End')focus(model.visible.at(e.key==='Home'?0:-1))
  else advance(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)
})
$('#livePrev').onclick=()=>advance(-1)
$('#liveNext').onclick=()=>advance(1)
$('.sky-live').hidden=false
$('.now-copy').hidden=false
new ResizeObserver(()=>refresh()).observe(face)
new IntersectionObserver(entries=>{
  onscreen=entries[0].isIntersecting;glint.classList.toggle('still',!onscreen);queue()
}).observe(hero)
document.addEventListener('visibilitychange',queue)
motion.addEventListener?.('change',()=>refresh(true))
document.fonts?.ready.then(()=>refresh(true))
queue()
})()
