'use strict';
function PhotoLab({hm,day,yearDay,tz,fmt,choose,notify,presentImage}){
 const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s));
 const {locations,day:unused,bound,DEG}=Polar,{frame,home,goal,describe,session,Q}=Lens;
 const stage=$('finder'),cv=$('scene'),c=cv.getContext('2d',{alpha:false}),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const time=$('night-control'),az=$('bearing'),albumKey='polyus.cameras.3';
 let place=null,epoch=0,ready=false,layer=null,clock=null,view=null,w=0,h=0,zoom=1,angle=0,moving=!reduce.matches,visible=true,raf=0,stopAt=0,last=0,anim=2;
 let sessionNo=0,activePointer=null,first=true,panorama=false,grid=false,complete=false,album={},saved=true,saving=false;
 const icon=i=>'<svg aria-hidden="true"><use href="#'+i+'"/></svg>';
 const cover=p=>'media/pano/'+p.id+'.webp',small=p=>'media/thumb/'+p.id+'.webp';
 const count=()=>Object.keys(album).length;
 function fetchScene(p){
  const image=new Image();image.decoding='async';image.fetchPriority='high';image.src=cover(p);
  return image.decode().then(()=>image);
 }
 function tick(angle){return String(((angle%360)+360)%360).padStart(3,'0')+'°'}
 try{
  const found=JSON.parse(localStorage.getItem(albumKey)||'{}');
  for(const p of locations){
   const a=found?.[p.id];
   if(a&&typeof a.preview==='string'&&/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]{40,350000}$/.test(a.preview)&&Number.isFinite(a.r)&&a.r>.1&&a.r<10&&Number.isFinite(a.anim)&&Number.isFinite(a.phase)&&Number.isFinite(a.t)&&Math.abs(a.t)<8e15&&Number.isFinite(a.angle)&&Math.abs(a.angle)<=50&&[1,1.5,2].includes(a.zoom))album[p.id]=a;
  }
 }catch(e){}
 function showHint(value){$('camera-hint').textContent=value;$('camera-hint').hidden=!value}
 const ratio=()=>w/Math.max(h,1)||1.6;
 function draw(ms){
  raf=0;if(!ready||!visible||document.hidden||!view)return;
  if(!last||ms-last>55||stopAt){
   if(moving&&last)anim+=bound((ms-last)/1000,0,.11);
   Exposure.expose(c,layer,view,anim,+time.value/5+place.id);
   last=ms;stopAt=0
  }
  if(moving&&view.alt< -3)raf=requestAnimationFrame(draw)
 }
 function queue(force=true){if(force)stopAt=1;if(!raf&&visible&&ready&&!document.hidden)raf=requestAnimationFrame(draw)}
 function renew(){
  if(!place||!clock)return;
  angle=+az.value;
  const step=+time.value,alt=clock.values[step];
  epoch=clock.base+step*Q;
  view={...frame(ratio(),place.id,zoom,angle),alt};
  stage.style.setProperty('--target-y',bound(view.ry*100,30,76)+'%');
  const good=view.on&&alt< -12;
  stage.classList.toggle('focused',good);
  const desc=describe(Lens.bearing(view));$('azimuth').textContent=desc;
  $('cinema-label').textContent=place.name+' · '+hm(epoch)+' · '+desc;az.setAttribute('aria-valuetext',desc);
  $('ruler').style.transform='translateX('+(-angle*2.35)+'px)';
  const light=alt< -12?'Темно':alt<-.833?'Сумерки':'Светло';
  const info=light+' · Солнце '+(alt>0?'+':'')+String(Math.round(alt)).replace('-','−')+'°';
  const date=yearDay(epoch);$('cam-time').textContent=hm(epoch);
  $('cam-date').textContent=(clock.winter?'Зимний этюд · ':'')+date;
  $('cam-state').textContent=info;
  time.setAttribute('aria-valuetext',date+', '+hm(epoch)+'. '+info);
  let note=view.on?alt< -12?'В рамке. Снимайте!':'В рамке. Выберите ночь':(view.rx>.5?'Тяните пейзаж влево':'Тяните пейзаж вправо');
  $('task-hint').textContent=ready?note:'';
  const label=plates[place.id].goal;
  $('land-goal').textContent=label;
  $('land-goal').parentElement.title='Как поймать кадр: '+label;
  $('shoot').classList.toggle('aligned',good);
  cv.setAttribute('aria-label',place.name+'. '+label+'. '+note+'. '+desc+'. Стрелки поворачивают камеру и меняют время. Пробел для снимка.');
  all('[data-zoom]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.zoom===zoom)));
  queue();
 }
 function resize(){
  const zBefore=view&&view.left+view.vw/2;
  const d=Math.min(2,devicePixelRatio||1,2100/Math.max(1,cv.clientWidth));
  w=Math.max(1,Math.round(cv.clientWidth*d));h=Math.max(1,Math.round(cv.clientHeight*d));
  if(cv.width===w&&cv.height===h)return;
  cv.width=w;cv.height=h;
  if(place&&first)az.value=home(place.id,ratio(),zoom);
  else if(place&&zBefore)az.value=bound(100*(zBefore-.5)/(1-frame(ratio(),place.id,zoom,0).vw),-50,50);
  renew();if(ready&&view&&layer)Exposure.expose(c,layer,view,anim,+time.value/5+place.id)
 }
 function timeline(p){
  clock=session(p,Date.now(),ms=>hm(ms,p).slice(0,2));
  const pref=48+[0,-6,-4,-9,6,11,-1,3,-3,1,-8,7][p.id];
  clock.composition=clock.values[pref]<-15?pref:clock.best;
  time.value=clock.composition;
  const col=alt=>alt< -16?'#4889a1':alt< -12?'#4987a5':alt< -6?'#897bbc':alt<-.833?'#ce99a5':'#f3bd77';
  $('sky-hours').style.background='linear-gradient(90deg,'+clock.values.filter((_,i)=>i%2===0).map(col).join(',')+')';
  $('hour-ticks').innerHTML=Array.from({length:9},(_,i)=>'<span>'+hm(clock.base+i*Q*12,p).slice(0,2)+'</span>').join('')
 }
 function track(){
  $('collected').textContent=count()+'/12';$('album-show').setAttribute('aria-label','Мой альбом, собрано '+count()+' из 12');
  all('#film button').forEach(b=>{
    const active=+b.dataset.land===place.id;
    b.setAttribute('aria-pressed',String(active));b.classList.toggle('in-film',!!album[b.dataset.land]);
    if(active){const parent=$('film');const left=b.getBoundingClientRect().left-parent.getBoundingClientRect().left+parent.scrollLeft;
     if(left<parent.scrollLeft||left+b.clientWidth>parent.scrollLeft+parent.clientWidth)parent.scrollLeft=Math.max(0,left-(parent.clientWidth-b.clientWidth)/2)}
  })
 }
 function restore(){
  zoom=1;first=true;az.value=home(place.id,ratio());time.value=clock.composition;renew()
 }
 function updatePlace(p){
  if(place===p&&ready)return;
  place=p;const id=p.id,ref=++sessionNo,land=plates[id];
  ready=false;layer=null;$('shoot').disabled=true;stage.setAttribute('aria-busy','true');
  stage.classList.add('waiting');showHint('Открываем панораму…');
  $('finder-back').style.backgroundImage='url('+small(p)+')';
  $('land-name').textContent=land.name;$('land-where').textContent=p.name;$('land-what').textContent=land.goal;
  $('land-source').href=land.url;$('land-source').textContent=land.source;$('land-story').textContent=land.story;
  $('land-cover').src=small(p);$('land-title').setAttribute('aria-label',p.name+'. Выбрать место');
  $('land-title').querySelector('span').toggleAttribute('data-long',p.name.length>10);timeline(p);restore();track();
  fetchScene(p).then(img=>{
   if(ref!==sessionNo)return;
   try{layer=Exposure.lighting(img,id)}catch(e){layer={original:img}}
   ready=true;stage.setAttribute('aria-busy','false');stage.classList.remove('waiting');
   $('shoot').disabled=false;showHint('');renew();if(raf)cancelAnimationFrame(raf);raf=0;Exposure.expose(c,layer,view,anim,+time.value/5+place.id);queue()
  }).catch(()=>{if(ref===sessionNo){showHint('Вид недоступен. Нажмите, чтобы повторить');stage.setAttribute('aria-busy','false')}})
 }
 $('camera-hint').onclick=()=>{if(!ready&&stage.getAttribute('aria-busy')==='false')updatePlace(place)};
 function fine(max){return bound(view.vw*4/(1-view.vw),.1,max)}
 function setAngle(a){first=false;az.value=bound(a,-50,50);renew()}
 function setZoom(n){
  const v=frame(ratio(),place.id,n,0);
  const center=view.left+view.vw/2;zoom=n;setAngle(100*(center-.5)/(1-v.vw))
 }
 function animate(){
  const text=moving?'Остановить движение неба':'Включить движение неба';
  $('toggleMotion').title=text;$('toggleMotion').setAttribute('aria-label',text);
  $('toggleMotion').querySelector('use').setAttribute('href',moving?'#pause':'#play');queue();
 }
 function cinema(b){
  panorama=b;document.body.classList.toggle('hold',b);stage.classList.toggle('cinema',b);
  for(const n of all('main,footer,.skip,.camera-deck,#film,.cam-note'))n.inert=b;
  resize();if(b)cv.focus({preventScroll:true});else $('openSky').focus({preventScroll:true})
 }
 function init(){
  $('film').innerHTML=aperture.map(id=>{const p=locations[id];return '<button data-land="'+p.id+'" aria-pressed="false"><span><img alt="" src="'+small(p)+'">'+icon('tick')+'</span>'+p.name+'</button>'}).join('');
  $('film').onclick=e=>{const b=e.target.closest('[data-land]');if(b){choose(+b.dataset.land);if(stage.getBoundingClientRect().top< -20)stage.scrollIntoView({block:'start',behavior:'instant'})}};
  $('film').onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
   e.preventDefault();const a=all('#film button'),index=e.key==='Home'?0:e.key==='End'?a.length-1:bound(a.indexOf(e.target)+(e.key==='ArrowLeft'?-1:1),0,a.length-1);
   a[index].focus();a[index].click();
  };
  $('cinema-shoot').onclick=shot;
  $('openSky').onclick=()=>cinema(true);$('closeSky').onclick=()=>cinema(false);
  $('toggleMotion').onclick=()=>{moving=!moving;animate()};
  $('grid-show').onclick=()=>{grid=!grid;stage.classList.toggle('gridded',grid);$('grid-show').setAttribute('aria-pressed',String(grid))};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panorama&&!document.querySelector('dialog[open]'))cinema(false)});
  all('[data-zoom]').forEach(b=>b.onclick=()=>setZoom(+b.dataset.zoom));
  $('recenter').onclick=restore;
  $('set-night').onclick=()=>{time.value=clock.best;renew()};
  time.oninput=renew;az.oninput=()=>setAngle(+az.value);
  az.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setAngle(angle+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:fine(1)))}};
  cv.addEventListener('pointerdown',e=>{if(e.button||activePointer||!ready)return;activePointer={id:e.pointerId,x:e.clientX,angle};cv.setPointerCapture(e.pointerId)});
  cv.addEventListener('pointermove',e=>{
   if(!activePointer||activePointer.id!==e.pointerId)return;
   const dx=e.clientX-activePointer.x,frac=view.vw/(1-view.vw);
   setAngle(activePointer.angle-(dx/cv.clientWidth)*100*frac);
  });
  for(const action of ['pointercancel','pointerup','lostpointercapture'])cv.addEventListener(action,()=>activePointer=null);
  cv.onkeydown=e=>{
   if(!ready)return;const key=e.key;
   if(key==='ArrowLeft'||key==='ArrowRight')setAngle(angle+(key==='ArrowLeft'?-1:1)*(e.shiftKey?10:fine(2)));
   else if(key==='ArrowUp'||key==='ArrowDown'){time.value=bound(+time.value+(key==='ArrowUp'?1:-1),0,96);renew()}
   else if(key==='+'||key==='='||key==='-')setZoom(bound(zoom+(key==='-'?-.5:.5),1,2));
   else if(key===' '||key==='Enter'){if(!e.repeat)shot()}
   else if(key==='Home')restore();
   else return;
   e.preventDefault()
  };
  reduce.addEventListener('change',e=>{if(e.matches){moving=false;animate()}});
  new ResizeObserver(resize).observe(cv);resize();
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting||panorama;if(visible)queue()}).observe(cv);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue()});
  animate()
 }
 function remember(s,thumb){
  const p=place.id;
  album[p]={...s,preview:thumb};
  try{localStorage.setItem(albumKey,JSON.stringify(album));saved=true}catch(e){saved=false}
  track()
 }
 function gallery(){
  $('contact').hidden=count()<2;
  $('album-stat').textContent='Собрано '+count()+' из 12. '+(count()===12?'Все пейзажи севера в одном альбоме.':'Откройте снимок или выберите место, которое ещё не сняли.');
  $('collection').innerHTML='';
  for(const id of aperture){
   const p=locations[id],a=album[id],item=document.createElement('button');
   const img=new Image();img.alt='';img.src=a?.preview||small(p);item.dataset.shot=String(id);
   item.append(img);const caption=document.createElement('span');caption.textContent=p.name;item.append(caption);
   const note=document.createElement('small');note.textContent=a?'Открыть снимок':'К камере';item.append(note);
   item.classList.toggle('owned',!!a);$('collection').append(item)
  }
  if(!saved)$('album-privacy').textContent='Постоянное хранилище недоступно. Перед выходом скачайте снимки.';
 }
 function makePhoto(s,l,p){
  const r=s.r,wide=r>1.2;
  const W=Math.round(1700*Math.min(1,r)),H=Math.round(W/r);
  const F=wide?176:Math.round(W*.235);
  const ctx=Exposure.paper(W,H+F,false),image=Exposure.paper(W,H,false);
  const frameData=frame(r,p.id,s.zoom,s.angle);
  Exposure.expose(image,l,{...frameData,alt:Polar.sun(s.t,p)},s.anim,s.phase);
  ctx.drawImage(image.canvas,0,0);image.canvas.width=1;
  ctx.fillStyle='#061723';ctx.fillRect(0,H,W,F);
  function print(str,x,y,size,color='#fff',weight=600,align='left',max=W*.75){
   ctx.textAlign=align;ctx.fillStyle=color;ctx.font=weight+' '+size+'px Manrope, sans-serif';ctx.fillText(str,x,y,max)
  }
  const m=W*.043,format=fmt(s.t,{day:'numeric',month:'long',year:'numeric'},p);
  const date=format+' · '+hm(s.t,p)+' · '+describe(Lens.bearing(frame(s.r,p.id,s.zoom,s.angle)));
  print(p.name,m,H+F*.43,F*.32,'#fff',580,'left',W*.63);
  print(date,m,H+F*.765,F*.174,'#b6d0d7',500,'left',W*.64);
  print('П О Л Ю С',W-m,H+F*.395,F*.205,'#90f1c9',700,'right',W*.25);
  print('Виртуальная съёмка',W-m,H+F*.687,F*.135,'#b6d0d7',500,'right',W*.26);
  return ctx.canvas
 }
 function present(s,canvas,p,caption){
  const desc=p.name+' · '+hm(s.t,p)+' · '+describe(Lens.bearing(frame(s.r,p.id,s.zoom,s.angle)));
  canvas.toBlob(blob=>{
   saving=false;$('shoot').disabled=!ready;
   if(!blob){notify('Не удалось сохранить кадр');return}
   const date=fmt(s.t,{year:'numeric',month:'2-digit',day:'2-digit'},p).split('.').reverse().join('')+'-'+hm(s.t,p).replace(':','');
   presentImage(blob,'Полюс-'+p.name+'-'+date+'-'+tick(Lens.bearing(frame(s.r,p.id,s.zoom,s.angle)))+'.png',desc,'Ваш кадр',caption)
  },'image/png');
 }
 function shot(){
  if(!ready||saving)return;
  saving=true;$('shoot').disabled=true;
  try{
   const s={t:epoch,angle,zoom,anim,phase:+time.value/5+place.id,r:ratio()};
   const canvas=makePhoto(s,layer,place),won=view.on&&view.alt< -12;
   let label='Художественная реконструкция. ';
   if(won){
    const mw=Math.round(Math.min(516,1050*canvas.width/canvas.height));const mini=Exposure.paper(mw,Math.round(mw*canvas.height/canvas.width));
    mini.drawImage(canvas,0,0,mini.canvas.width,mini.canvas.height);
    remember(s,mini.canvas.toDataURL('image/webp',.8));label=(!saved?'Только до закрытия страницы. ':'')+'В альбоме: '+count()+' из 12. В кадре: '+plates[place.id].goal.toLowerCase()+'.'
   }else label+=view.on?'Для альбома выберите тёмное время.':'Для альбома совместите ориентир с рамкой.';
   if(!reduce.matches&&typeof $('glint').animate==='function')$('glint').animate([{opacity:.27},{opacity:0}],{duration:255,easing:'ease-out'});
   present(s,canvas,place,label)
  }catch(e){saving=false;$('shoot').disabled=false;notify('Не удалось собрать изображение. Попробуйте снова.')}
 }
 $('shoot').onclick=shot;
 $('album-show').onclick=gallery;
 $('collection').onclick=async e=>{
  const b=e.target.closest('[data-shot]');if(!b||saving)return;
  const id=+b.dataset.shot,p=locations[id],a=album[id];
  if(!a||!Number.isFinite(a.r)||a.r<.1||a.r>10||!Number.isFinite(a.anim)||!Number.isFinite(a.phase)){
   $('album').close();choose(id);stage.scrollIntoView({block:'start',behavior:'instant'});cv.focus({preventScroll:true});return
  }
  try{
   b.disabled=true;saving=true;
   const l=id===place.id&&ready?layer:Exposure.lighting(await fetchScene(p),id);
   if(!$('album').open){saving=false;return}
   const canvas=makePhoto(a,l,p);present(a,canvas,p,'Из альбома · '+plates[id].goal+'. Художественная реконструкция.')
  }catch(e){saving=false;$('album-stat').textContent='Этот кадр временно недоступен. Попробуйте ещё раз.'}finally{b.disabled=false}
 };
 // Local keepsake: each cell uses only the user's completed frames.
 $('contact').onclick=async()=>{
  if(saving||count()<2)return;
  const btn=$('contact');btn.disabled=true;saving=true;
  const normal=btn.textContent;btn.textContent='Собираем открытку…';
  try{
   await document.fonts.ready;
   const ids=aperture.filter(i=>album[i]),cols=ids.length<5?2:3;
   const cw=508,ch=312,rh=ch+91,gap=22,pad=42,head=166;
   const W=pad*2+cols*cw+(cols-1)*gap,H=head+Math.ceil(ids.length/cols)*rh+61;
   const ctx=Exposure.paper(W,H,false);
   ctx.fillStyle='#06131e';ctx.fillRect(0,0,W,H);
   const write=(s,x,y,n,colour='#f0fbff',align='left',max=W-2*pad)=>{
    ctx.fillStyle=colour;ctx.textAlign=align;ctx.font='560 '+n+'px Manrope, sans-serif';ctx.fillText(s,x,y,max)
   };
   write('П О Л Ю С    /    Ф О Т О О Х О Т А',pad,55,20,'#8ff3c9');
   write('Мой север',pad,125,60);write(ids.length+' / 12',W-pad,119,35,'#a8eace','right');
   for(const [j,id] of ids.entries()){
    if(!$('album').open)return;
    const x=pad+(j%cols)*(cw+gap),y=head+Math.floor(j/cols)*rh,s=album[id],p=locations[id];
    const pic=new Image();pic.src=s.preview;await pic.decode();
    const ih=pic.width/s.r-1,iw=pic.width;
    const crop=Math.max(cw/iw,ch/ih),sw=cw/crop,sh=ch/crop;
    const pf=frame(s.r,id,s.zoom,s.angle);
    ctx.drawImage(pic,bound(iw*pf.rx-sw*.5,0,iw-sw),bound(ih*pf.ry-sh*.64,0,ih-sh),sw,sh,x,y,cw,ch);
    write(p.name,x,y+ch+34,23);
    write(hm(s.t,p)+' · '+describe(Lens.bearing(pf)),x+cw,y+ch+33,19,'#b1d6df','right');
    write(fmt(s.t,{day:'numeric',month:'short',year:'numeric'},p),x,y+ch+61,17,'#a0bac9')
   }
   write('Виртуальная съёмка  /  Художественные реконструкции',pad,H-37,19,'#b6d3df');
   const file=await new Promise(ok=>ctx.canvas.toBlob(ok,'image/png'));if(!file)throw new Error('PNG');
   if($('album').open)presentImage(file,'Полюс-Мой-север-'+ids.length+'.png','Виртуальный фотоальбом','Мой север','Ваши снимки из фотоигры. Время указано для каждого места.');
  }catch(err){$('album-stat').textContent='Не удалось собрать открытку. Сохраните нужный кадр отдельно.'}
  finally{saving=false;btn.disabled=false;btn.textContent=normal}
 };
 init();return {updatePlace,fetchScene};
}
