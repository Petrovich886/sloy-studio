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
  type(c,'О Р Б И Т А     /     А Р Х Ы З',600,114,'500 23px G,sans-serif','#c5ff89')
  type(c,'Ваше небо',600,207,'500 98px G,sans-serif','#fffbf1')
  type(c,dayTitle(data.t)+'   ·   '+msk(data.t).slice(11,16)+' МСК',600,296,'400 36px G,sans-serif','#deebed')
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
  // This postcard is strictly for the start, not the later guide step.
  // Promote the chosen object only when above the start-time horizon.
  const goal=data.visible.find(p=>p.id===t.goal)
  if(goal)data.picks=[goal,...data.picks.filter(p=>p.id!==goal.id)].slice(0,3)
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
window.OrbitaPlate=Object.freeze({snapshot,plate,highlight,card,appendCard})
})()
