(()=>{
'use strict'
const A=Astronomy, rad=Math.PI/180, observer=new A.Observer(43.56,41.28,1650)
const lore={
UMa:['Большая Медведица','Ищите большой ковш. Продлите линию от Мерака через Дубхе примерно на пять расстояний между ними, чтобы найти Полярную звезду.'],
UMi:['Малая Медведица','На конце ручки маленького ковша сияет Полярная звезда. За вечер её положение почти не меняется.'],
Cas:['Кассиопея','Пять ярких звёзд образуют фигуру в форме буквы W. Через несколько часов фигура повернётся вокруг Полярной звезды.'],
Cep:['Цефей','Главные звёзды складываются в домик с острой крышей. Попробуйте найти его между Кассиопеей и Полярной звездой.'],
Ori:['Орион','Три звезды на одной прямой образуют пояс охотника. Под поясом ищите слабое облачко туманности Ориона.'],
Lyr:['Лира','Рядом с яркой Вегой найдите маленький параллелограмм. Между двумя его звёздами прячется туманность Кольцо.'],
Cyg:['Лебедь','Большой крест летит вдоль Млечного Пути. Денеб отмечает хвост, а двойная звезда Альбирео — голову.'],
CrB:['Северная Корона','Полукруг из семи звёзд напоминает диадему. Самая яркая из них, Альфекка, находится почти в середине дуги.'],
Gem:['Близнецы','Кастор и Поллукс — две яркие звезды рядом. От них тянутся две длинные цепочки, словно силуэты двух братьев.'],
Leo:['Лев','Узнайте голову льва по перевёрнутому вопросительному знаку. В основании этой фигуры сияет Регул.'],
Tau:['Телец','Оранжевый Альдебаран кажется частью скопления Гиады, но находится гораздо ближе к нам. Рядом ищите Плеяды.'],
Boo:['Волопас','Продолжите дугу ручки Большого Ковша до оранжевого Арктура. От него расходятся стороны большого воздушного змея.'],
Aur:['Возничий','Капелла выделяется на вершине большого пятиугольника. В бинокль здесь можно увидеть сразу несколько звёздных скоплений.'],
And:['Андромеда','От угла Большого квадрата Пегаса тянется цепочка звёзд. Над Мирахом в тёмную ночь можно заметить галактику Андромеды.'],
Peg:['Пегас','Найдите Большой квадрат. Одна из его вершин — звезда Альферац из соседнего созвездия Андромеды.'],
Aql:['Орёл','В центре почти прямой линии из трёх звёзд находится Альтаир. Вместе с Вегой и Денебом он образует Летний треугольник.'],
Del:['Дельфин','Крошечный ромб с коротким хвостом находится неподалёку от Альтаира. Рассмотрите его в бинокль на фоне Млечного Пути.'],
Tri:['Треугольник','Три главные звезды составляют узкую вытянутую фигуру. На тёмном небе неподалёку можно найти спиральную галактику M33.'],
Per:['Персей','Мирфак окружён россыпью голубоватых звёзд. Между Персеем и Кассиопеей в бинокль видно двойное скопление.'],
Moon:['Луна','Лучше всего рельеф заметен вдоль границы дня и ночи. Там даже небольшие кратеры отбрасывают длинные тени.'],
Venus:['Венера','Яркая соседка Земли меняет фазы, как Луна. В телескоп можно различить её серп или округлый диск.'],
Mars:['Марс','Красноватый оттенок планеты заметен даже без телескопа. Размер диска в окуляре сильно меняется с расстоянием до Земли.'],
Jupiter:['Юпитер','В бинокль на штативе по сторонам от планеты можно различить её крупнейшие спутники. Их расположение меняется каждую ночь.'],
Saturn:['Сатурн','Для наблюдения колец нужен телескоп. С Земли наклон колец медленно меняется, и временами они видны почти с ребра.']}
const colors={Jupiter:'#ffe3ac',Saturn:'#ffcf91',Mars:'#ff9477',Venus:'#fff6e5',Moon:'#fff8d1'}
const unit=([a,d])=>[Math.cos(a*rad)*Math.cos(d*rad),Math.sin(a*rad)*Math.cos(d*rad),Math.sin(d*rad)]
const stars=skyData[0].map(s=>[...unit(s),s[2],s[3]])
const raw=skyData[1],shapes={}
for(const id in raw)shapes[id]=(id==='UMa'?[raw[id][0]]:raw[id]).map(l=>l.map(unit))
const canvas=$('#chart'),night=$('#night'),hour=$('#hour'),target=$('#target'),play=$('#play')
let selected='Cas',timer,hit=[],nextSlot,mode=false,linkedSlot=null
// Use the very same geometry for the dial, the elevation graph and the guide.
const centres={}
for(const [id,lines] of Object.entries(shapes)){
  const sum=lines.flat().reduce((a,p)=>a.map((v,i)=>v+p[i]),[0,0,0])
  const length=Math.hypot(...sum)
  centres[id]=sum.map(v=>v/length)
}
function skyAt(t){
  const m=A.Rotation_EQJ_HOR(t,observer).rot
  const rotate=([a,b,u])=>project(...[0,1,2].map(j=>a*m[0][j]+b*m[1][j]+u*m[2][j]))
  function locate(id){
    if(centres[id])return rotate(centres[id])
    const eq=A.Equator(id,t,observer,true,true)
    const p=A.Horizon(t,observer,eq.ra,eq.dec)
    return point(p.altitude,p.azimuth)
  }
  return {m,rotate,locate}
}
function project(x,y,z){let h=Math.asin(Math.min(1,Math.max(-1,z)))/rad,az=(Math.atan2(-y,x)/rad+360)%360;return point(h,az)}
function point(h,az){let r=1-h/90;return {x:-Math.sin(az*rad)*r,y:-Math.cos(az*rad)*r,h,az}}
function frame(el){
const w=el.clientWidth,h=el.clientHeight,p=Math.min(devicePixelRatio,2),c=el.getContext('2d')
if(el.width!==Math.round(w*p)||el.height!==Math.round(h*p)){el.width=Math.round(w*p);el.height=Math.round(h*p)}
c.setTransform(p,0,0,p,w*p/2,h*p/2);c.clearRect(-w/2,-h/2,w,h);return {c,w,h}
}
function spot(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
function glow(c,x,y,r,col){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col+'93');g.addColorStop(1,col+'00');spot(c,x,y,r,g)}
function ring(c,r,col){c.strokeStyle=col;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()}
function line(c,x,y,u,v,col){c.strokeStyle=col;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
function lunar(t){
const phase=A.MoonPhase(t),percent=Math.round(A.Illumination('Moon',t).phase_fraction*100)
$('#phase').textContent=['Новолуние','Растущий серп','Первая четверть','Растущая Луна','Полнолуние','Убывающая Луна','Последняя четверть','Убывающий серп'][Math.round(phase/45)%8]
const c=$('#moon').getContext('2d'),im=c.createImageData(128,128)
for(let i=0;i<16384;i++){
const x=((i%128)-63.5)/62,y=(Math.floor(i/128)-63.5)/62,z=Math.sqrt(1-x*x-y*y)
if(!Number.isFinite(z))continue
let q=Math.max(0,x*Math.sin(phase*rad)-z*Math.cos(phase*rad)),v=.14+.86*Math.pow(q,.28)
im.data.set([235*v,222*v+5,212*v+30,255],i*4)}
c.putImageData(im,0,0);return percent
}
function draw(viewOnly){
const {c,w,h}=frame(canvas)
if(w<50||h<50)return
camera.w=w;camera.h=h;camera.r=Math.min(w,h)/2-24
clampView()
const R=camera.r*camera.z,small=w<440&&camera.z<1.35
c.translate(camera.x,camera.y)
if(R<=0)return
const v=+hour.value,hh=String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0'),d=night.value,t=new Date(d+'T'+hh+':00+03:00')
$('#when').textContent=hh;hour.setAttribute('aria-valuetext',hh)
const {m,rotate,locate}=skyAt(t)
const solar=locate('Sun').h,twilight=solar>0?'Солнце над горизонтом':solar>-18?'Сумерки':'Тёмное небо'
const pts={},paths={}
for(const id in shapes){
const ls=paths[id]=shapes[id].map(l=>l.map(rotate)),arr=ls.flat()
pts[id]=locate(id)
pts[id].partial=arr.some(p=>p.h<0)
}
for(const id in colors)pts[id]=locate(id)
if(viewOnly!==true)$('#light').textContent='Освещено '+lunar(t)+'% · '+(pts.Moon.h<0?'под горизонтом':'над горизонтом')
const bg=c.createRadialGradient(0,-R*.25,0,0,0,R)
bg.addColorStop(0,'#050b20');bg.addColorStop(.78,'#111e41');bg.addColorStop(1,solar>-6?'#755078':'#263558')
spot(c,0,0,R,bg);ring(c,R,'#a6b4f694')
c.save();c.beginPath();c.arc(0,0,R,0,Math.PI*2);c.clip()
c.setLineDash([2,6]);for(let i=1;i<=2;i++)ring(c,R*i/3,'#c1bffc48')
for(let i=0;i<4;i++){const x=R*Math.cos(i*Math.PI/4),y=R*Math.sin(i*Math.PI/4);line(c,-x,-y,x,y,'#c1bffc35')}c.setLineDash([])
for(const s of stars){
const z=s[0]*m[0][2]+s[1]*m[1][2]+s[2]*m[2][2]
if(z<0)continue
const p=rotate(s),x=p.x*R,y=p.y*R,r=Math.max(.35,(6.8-s[3])*.35)*(small?.78:1),color=s[4]>.9?'#ffdfb4':s[4]<.1?'#c4d7ff':'#f2efff'
if(r>1.6)glow(c,x,y,r*4,color)
c.globalAlpha=Math.min(1,.36+r*.47);spot(c,x,y,r,color)
}
c.globalAlpha=1;hit=[]
for(const id of [...Object.keys(paths).filter(id=>id!==selected),selected]){
if(!paths[id])continue
const active=id===selected
if(!active&&$('#lines').ariaPressed!=='true')continue
for(const l of paths[id]){
for(let j=1;j<l.length;j++){
let a=l[j-1],b=l[j];if(a.h<0&&b.h<0)continue
c.lineWidth=active?1.5:.8;line(c,a.x*R,a.y*R,b.x*R,b.y*R,active?'#dbbdff':'#a5baff82')
}
for(const p of l)if(p.h>=0){let x=p.x*R,y=p.y*R;hit.push([id,x,y,13]);if(active){glow(c,x,y,12,'#c7adff');spot(c,x,y,2.4,'#fff')}}}}
c.lineWidth=1
for(const id in colors){const p=pts[id];if(p.h<0)continue;glow(c,p.x*R,p.y*R,16,colors[id]);spot(c,p.x*R,p.y*R,id==='Moon'?5:3,colors[id]);hit.push([id,p.x*R,p.y*R,16])}
c.restore()
c.font='500 12px G';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#cbbcff'
;['С','З','Ю','В'].forEach((l,i)=>c.fillText(l,(R+14)*Math.sin(i*Math.PI/2),-(R+14)*Math.cos(i*Math.PI/2)))
let labels=[];const obstacles=Object.keys(colors).filter(k=>pts[k].h>=0).map(k=>[pts[k].x*R,pts[k].y*R]);if(pts[selected].h>=0)obstacles.push([pts[selected].x*R,pts[selected].y*R])
const order=[selected,...Object.keys(colors),...Object.keys(paths).sort((a,b)=>pts[b].h-pts[a].h)]
for(const id of new Set(order)){
let p=pts[id],x=p.x*R,y=p.y*R
if(p.h<0||Math.abs(x+camera.x)>w/2||Math.abs(y+camera.y)>h/2)continue
const active=id===selected
if(active){c.save();c.translate(x,y);ring(c,colors[id]?10:16,'#dacaff9c');c.restore()}
if(!active&&($('#names').ariaPressed!=='true'||labels.length>=(small?5:11)))continue
let name=lore[id][0];c.font=(active?'500 ':'400 ')+(small?10:12)+'px G'
let width=c.measureText(name).width+10,xx=Math.max(-R+width/2,Math.min(R-width/2,x)),yy=y+(y>R*.65?-1:1)*(active?27:18)
if(camera.z>1){
 const edge=w/2-width/2-3
 if(!active&&(Math.abs(xx+camera.x)>edge||Math.abs(yy+camera.y)>h/2-11))continue
 xx=Math.max(-edge-camera.x,Math.min(edge-camera.x,xx))
 yy=Math.max(-h/2+11-camera.y,Math.min(h/2-11-camera.y,yy))
}
if(!active&&obstacles.some(([u,v])=>Math.abs(yy-v)<18&&Math.abs(xx-u)<width/2+9))continue
if(labels.some(([u,v,b])=>Math.abs(yy-v)<21&&Math.abs(xx-u)<(width+b)/2+3))continue
labels.push([xx,yy,width]);c.lineWidth=3;c.strokeStyle='#08132f';c.strokeText(name,xx,yy);c.fillStyle=active?'#f2d9ff':colors[id]||'#b0bfe5';c.fillText(name,xx,yy);hit.push([id,xx,yy,11,width/2])
}
if(viewOnly===true)return
const p=pts[selected],az=['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'][Math.round(p.az/45)%8]
const state=p.h<0?'Под горизонтом':p.h<10?'У горизонта':p.partial?'Видно частично':'Над горизонтом'
$('#story').innerHTML='<div class="skyinfo"><span>'+state+'</span><span>'+az+' · '+Math.round(p.h)+'°</span></div><p>'+lore[selected][1]+'</p><small>'+twilight+(solar>-12?' · слабые звёзды могут быть не видны':'')+'</small>'
for(const opt of target.options){const title=lore[opt.value][0]+(pts[opt.value].h<0?' · ниже горизонта':'');if(opt.text!==title)opt.text=title}
const timeslots=slotList().filter(s=>s.d===d).sort((a,b)=>Math.abs(minutes(a.h)-v)-Math.abs(minutes(b.h)-v))
nextSlot=timeslots.find(s=>s.i===linkedSlot)??timeslots[0]
$('#activeSky').textContent=lore[selected][0]+' · '+state;$('#pickSky').disabled=!nextSlot
$('#pickSky').innerHTML=nextSlot?'Сеанс в '+nextSlot.h+arrow:'Нет свободных сеансов'
$('#sessionLabel').textContent=nextSlot?programs[nextSlot.m][0]+' · '+date(d):'Выберите другой день'
document.dispatchEvent(new CustomEvent('orbita:sky',{detail:{d,minute:v,id:selected,h:p.h,slot:linkedSlot??nextSlot?.i}}))
}
function minutes(h){return +h.slice(0,2)*60 + +h.slice(3)}
function stop(){clearInterval(timer);timer=null;play.classList.remove('playing');play.setAttribute('aria-label','Запустить ход времени')}
night.innerHTML=days.map(d=>'<option value="'+d+'">'+date(d,{weekday:'short',month:'long',day:'numeric'})+'</option>').join('')
target.innerHTML=[['Созвездия',Object.keys(shapes)],['Луна и планеты',Object.keys(colors)]].map(([n,ids])=>'<optgroup label="'+n+'">'+ids.sort((a,b)=>lore[a][0].localeCompare(lore[b][0],'ru')).map(k=>'<option value="'+k+'">'+lore[k][0]+'</option>').join('')+'</optgroup>').join('')
if(firstSession){night.value=firstSession.d;hour.value=minutes(firstSession.h);linkedSlot=firstSession.i}
target.value=selected
target.onchange=()=>{selected=target.value;draw()}
night.onchange=hour.oninput=()=>{linkedSlot=null;stop();draw()}
play.onclick=()=>{linkedSlot=null;if(timer){stop();return}play.classList.add('playing');play.setAttribute('aria-label','Пауза');timer=setInterval(()=>{hour.value=+hour.value>=1435?1080:+hour.value+5;draw()},240)}
for(const id of ['lines','names'])$('#'+id).onclick=e=>{let b=e.currentTarget;b.ariaPressed=String(b.ariaPressed!=='true');draw()}
// The sky and all hit targets share one view transform. Only the view changes
// during a gesture; ephemeris, time and the chosen session stay untouched.
const camera={z:1,x:0,y:0,w:0,h:0,r:0}
const touches=new Map()
let gestureMoved=false,moveFrame=0,tracking=null
function clampView(){
  const {z,w,h,r}=camera
  const cap=(s,v)=>Math.max(-s,Math.min(s,v))
  camera.x=cap(Math.max(0,r*z-w/2+24),camera.x)
  camera.y=cap(Math.max(0,r*z-h/2+24),camera.y)
}
function refreshView(){
  if(moveFrame)return
  moveFrame=requestAnimationFrame(()=>{moveFrame=0;draw(true)})
}
function setZoom(value,x=0,y=0){
  const z=Math.max(1,Math.min(4,value)),ratio=z/camera.z
  camera.x=x-(x-camera.x)*ratio
  camera.y=y-(y-camera.y)*ratio
  camera.z=z
  if(z===1){camera.x=0;camera.y=0}
  clampView()
  $('#zoomOut').disabled=z<=1
  $('#zoomIn').disabled=z>=4
  $('#resetZoom').textContent=Math.round(z*100)+'%'
  $('#resetZoom').setAttribute('aria-label','Масштаб '+Math.round(z*100)+'%. Сбросить масштаб')
  canvas.style.cursor=z>1?'grab':'default'
  refreshView()
}
$('#zoomIn').onclick=()=>setZoom(camera.z+.5)
$('#zoomOut').onclick=()=>setZoom(camera.z-.5)
$('#resetZoom').onclick=()=>setZoom(1)
function pan(x,y){
  camera.x+=x;camera.y+=y;clampView();refreshView()
}
canvas.onkeydown=e=>{
  if(!mode)return
  const commands={
    '+':()=>setZoom(camera.z+.5),'=':()=>setZoom(camera.z+.5),'-':()=>setZoom(camera.z-.5),
    '0':()=>setZoom(1),Home:()=>setZoom(1),
    ArrowLeft:()=>pan(38,0),ArrowRight:()=>pan(-38,0),ArrowUp:()=>pan(0,38),ArrowDown:()=>pan(0,-38)
  }
  if(Object.hasOwn(commands,e.key)){e.preventDefault();commands[e.key]()}
}
function finger(e){
  const b=canvas.getBoundingClientRect()
  return {x:e.clientX-b.left-b.width/2,y:e.clientY-b.top-b.height/2}
}
function measure(){
  const [a,b]=touches.values()
  if(!a)return null
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:{...a,d:0}
}
function find(e){
  const point=finger(e),x=point.x-camera.x,y=point.y-camera.y
  return hit.filter(([,u,v,r,w])=>w?Math.abs(x-u)<w&&Math.abs(y-v)<r:Math.hypot(x-u,y-v)<r)
    .sort((a,b)=>Math.hypot(x-a[1],y-a[2])-Math.hypot(x-b[1],y-b[2]))[0]
}
canvas.onpointerdown=e=>{
  gestureMoved=touches.size>0
  if(!mode||e.button!==0||touches.size===2)return
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,finger(e))
  tracking=measure()
}
canvas.onpointermove=e=>{
  if(!mode||!touches.has(e.pointerId)){
    canvas.style.cursor=find(e)?'pointer':camera.z>1?'grab':'default'
    return
  }
  touches.set(e.pointerId,finger(e))
  const point=measure(),dx=point.x-tracking.x,dy=point.y-tracking.y
  if(!gestureMoved&&Math.hypot(dx,dy)<5)return
  gestureMoved=true
  if(point.d>0&&tracking.d>4)setZoom(camera.z*point.d/tracking.d,tracking.x,tracking.y)
  if(camera.z>1){canvas.style.cursor='grabbing';pan(dx,dy)}
  tracking=point
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!touches.delete(e.pointerId))return
  tracking=measure()
  canvas.style.cursor=camera.z>1?'grab':'default'
}
canvas.onclick=e=>{
  if(gestureMoved)return
  const found=find(e)
  if(found){selected=target.value=found[0];draw()}
}
$('#expand').onclick=()=>{
  mode=!mode
  touches.clear();tracking=null;gestureMoved=false;canvas.style.cursor='default'
  setZoom(1)
  if(mode){canvas.tabIndex=0;canvas.setAttribute('aria-describedby','zoomHint')}
  else{canvas.removeAttribute('tabindex');canvas.removeAttribute('aria-describedby')}
  const box=$('.atlas')
  box.classList.toggle('wide',mode)
  $('#expand').setAttribute('aria-label',mode?'Свернуть карту':'Раскрыть карту')
  $('#expand').setAttribute('aria-expanded',String(mode))
  // Do not send keyboard focus to controls hidden behind the expanded chart.
  for(const el of document.querySelectorAll('main > section:not(#sky), footer, #sky > :not(.skybox), .skyform, .jump-sky'))el.inert=mode
  if(mode){box.setAttribute('role','dialog');box.setAttribute('aria-label','Карта неба');box.setAttribute('aria-modal','true')}
  else {box.removeAttribute('role');box.removeAttribute('aria-label');box.removeAttribute('aria-modal')}
  $('#expand').focus({preventScroll:true})
  draw()
}
document.addEventListener('keydown',e=>{
  if(!mode)return
  if(e.key==='Escape')$('#expand').click()
  if(e.key==='Tab'&&e.shiftKey&&document.activeElement===$('#lines')){e.preventDefault();hour.focus()}
  else if(e.key==='Tab'&&!e.shiftKey&&document.activeElement===hour){e.preventDefault();$('#lines').focus()}
})
$('#pickSky').onclick=()=>{stop();if(nextSlot)choose(nextSlot.k,nextSlot.i)}
function setSky(k,i,id,at,scroll=true,lockSession=true){
  stop();linkedSlot=lockSession?i:null
  if(days[k])night.value=days[k]
  if(lore[id])selected=target.value=id
  hour.value=Number.isFinite(at)?at:minutes(times[i])
  draw()
  if(scroll) {
    document.querySelector('.atlas').scrollIntoView({block:'center'})
    target.focus({preventScroll:true})
  }
}
window.openSky=setSky
window.OrbitaSky=Object.freeze({
  lore,shapes,stars,colors,skyAt,setSky,minutes,
  current:()=>({d:night.value,minute:+hour.value,id:selected,slot:linkedSlot??nextSlot?.i})
})
$('#helpSky').onclick=()=>{stop();show('Как читать карту','<p>Представьте, что держите карту над головой. Поверните её северной отметкой к северу. Центр окажется прямо над вами, а внешний круг — на линии горизонта.</p><p>Высота 0° соответствует горизонту, 90° — зениту. Для созвездий указано примерное направление на центр рисунка. Отдельные звёзды могут быть ниже горизонта.</p><p>Нажмите на яркую точку рисунка или выберите объект из списка. Кнопка ▶ ускоряет движение неба за вечер. Размеры планет и Луны на карте увеличены.</p><p>Архыз · 43,56° с. ш. · 41,28° в. д. Карта показывает геометрические положения для ясного неба. Цвет фона и фаза Луны схематичны.</p><p class="note">Расчёт: Astronomy Engine, Don Cross. Звёзды: XHIP, Anderson & Francis (2012). Данные и линии: <a href="celestial-license.txt">D3-Celestial, Olaf Frohn ↗</a>.</p>')}
modal.addEventListener('close',draw)
document.addEventListener('orbita:tickets',draw)
document.addEventListener('orbita:dialog-open',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
new IntersectionObserver(entries=>{if(!entries[0].isIntersecting)stop()}).observe(canvas)
new ResizeObserver(draw).observe(canvas)
draw()
const hints={UMa:'Рисунок напоминает ковш с изогнутой ручкой.',Cas:'У этой фигуры пять главных звёзд, а очертания похожи на букву W.',Ori:'Ищите три звезды пояса небесного охотника.',CrB:'Эту полукруглую диадему носила Ариадна.',Cyg:'Крылья и вытянутая шея птицы складываются в крест.',Del:'Небольшой ромб с хвостом напоминает морского обитателя.',Lyr:'Старинный музыкальный инструмент, рядом с которым сияет Вега.',Leo:'Серп из звёзд напоминает гриву хищника.',Cep:'Небесный царь, чей силуэт похож на дом с крышей.'}
const shuffle=arr=>{let a=arr.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
let deck,index,score,answered,done
function puzzle(){
const {c,w,h}=frame($('#drawing')),id=deck[index],lines=shapes[id],flat=lines.flat()
let seed=453,random=()=>((seed=seed*16807%2147483647)/2147483647)
for(let j=0;j<380;j++){c.globalAlpha=random()*.8;spot(c,(random()-.5)*w,(random()-.5)*h,random()*1.05,'#dce6ff')}
c.globalAlpha=1
const sum=[0,1,2].map(k=>flat.reduce((s,a)=>s+a[k],0)),ra=Math.atan2(sum[1],sum[0]),dec=Math.atan2(sum[2],Math.hypot(sum[0],sum[1]))
function project([x,y,z]){return [x*Math.sin(ra)-y*Math.cos(ra),Math.sin(dec)*(x*Math.cos(ra)+y*Math.sin(ra))-z*Math.cos(dec)]}
const all=flat.map(project),bbox=[0,1].map(k=>{let v=all.map(a=>a[k]),l=Math.min(...v),r=Math.max(...v);return [(l+r)/2,r-l]})
const scale=Math.min(w*.69/bbox[0][1],h*.65/bbox[1][1])
for(const l of lines){const points=l.map(v=>project(v).map((n,k)=>(n-bbox[k][0])*scale))
c.lineWidth=1.2
for(let j=1;j<points.length;j++)line(c,...points[j-1],...points[j],'#baa4feaa')
for(let [x,y] of points){glow(c,x,y,18,'#a3bbff');spot(c,x,y,3.1,'#f6f5ff')}}
}
function question(){
const id=deck[index];answered=done=false;$('#qindex').textContent='0'+(index+1)+' / 05'
$('#prompt').textContent=index?'Выберите название по рисунку звёзд.':'Узнаете рисунок по ярким звёздам? Пять коротких заданий с подсказками астронома.'
$('#result').textContent='';$('#advance').textContent='Подсказка'
$('#answers').innerHTML=shuffle([id,...shuffle(Object.keys(hints).filter(x=>x!==id)).slice(0,2)]).map(x=>'<button data-code="'+x+'">'+lore[x][0]+'</button>').join('')
puzzle()
}
function restart(){deck=shuffle(Object.keys(hints)).slice(0,5);index=score=0;question()}
$('#answers').onclick=e=>{
if(answered||!e.target.dataset.code)return
answered=true
const id=deck[index],ok=e.target.dataset.code===id
if(ok)score++
for(const b of $('#answers').children){b.disabled=true;if(b.dataset.code===id)b.className='correct';else if(b===e.target)b.className='miss'}
$('#result').innerHTML='<strong>'+(ok?'Верно! ':'Ответ: ')+lore[id][0]+'</strong><p>'+lore[id][1]+'</p><a href="#sky">Показать на карте ↑</a>'
$('#result a').onclick=()=>{stop();selected=target.value=id;draw()}
$('#advance').textContent=index===4?'Посмотреть результат':'Следующий вопрос →'
}
$('#advance').onclick=()=>{
if(done)return restart()
if(!answered){$('#prompt').textContent=hints[deck[index]];return}
if(index<4){index++;question();return}
done=true;$('#qindex').textContent='Итог · '+score+' / 5';$('#prompt').textContent='Правильных ответов: '+score+' из 5. '+(score===5?'Вы уверенно узнаёте созвездия!':'Попробуйте ещё раз с другими рисунками.')
$('#answers').textContent='';$('#result').textContent='';$('#advance').textContent='Сыграть снова'
}
restart();new ResizeObserver(puzzle).observe($('#drawing'))
})()
