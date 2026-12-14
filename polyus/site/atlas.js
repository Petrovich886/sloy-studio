'use strict';
/* North-polar azimuthal equidistant drawing. The coast is preprojected from
   Natural Earth 1:50m; heat and station positions use the identical transform. */
function ArcticAtlas(canvas,tooltip,onChoose){
 const {DEG,bound,locations}=Polar,ctx=canvas.getContext('2d'),layer=document.createElement('canvas'),sea=layer.getContext('2d');
 const side=1300,half=side/2;layer.width=layer.height=side;
 let place=locations[0],angle=place.lon*DEG,zoom=1,coast=null,oval=null,screen=[],frame=0,live=null;
 let W=0,center=0,R=0,camera={x:0,y:0,z:1};
 const css='#95fdcf';
 function makeLayer(){
  sea.clearRect(0,0,side,side);
  sea.save();sea.translate(half,half);
  sea.beginPath();sea.arc(0,0,half-1,0,Math.PI*2);sea.clip();
  const ocean=sea.createRadialGradient(0,-120,0,0,0,half);
  ocean.addColorStop(0,'#164157');ocean.addColorStop(.75,'#0d2c43');ocean.addColorStop(1,'#0a2136');sea.fillStyle=ocean;sea.fillRect(-half,-half,side,side);
  if(coast){
   sea.fillStyle='#245065';sea.strokeStyle='#7396a8ae';sea.lineWidth=1.3;
   sea.beginPath();for(const ring of coast){ring.forEach(([x,y],i)=>i?sea.lineTo(x*half/10000,y*half/10000):sea.moveTo(x*half/10000,y*half/10000));sea.closePath()}
   sea.fill('evenodd');sea.stroke();
  }
  for(let i=1;i<10;i++){
   sea.beginPath();sea.arc(0,0,half*i/10,0,2*Math.PI);sea.strokeStyle=i%2?'#a7ced814':'#bce3e735';sea.lineWidth=1.5;sea.stroke();
  }
  for(let i=0;i<24;i++){
   sea.rotate(Math.PI/12);sea.beginPath();sea.moveTo(0,11);sea.lineTo(0,half);sea.strokeStyle=i%2?'#a6c6df1d':'#bce3e735';sea.stroke();
  }
  sea.restore();
  if(oval){
   const {grid}=oval;
   const im=sea.getImageData(0,0,side,side),b=im.data;
   const stops=[[23,58,88],[38,127,134],[47,228,144],[229,247,113],[252,130,80]],ramp=[];
   for(let k=0;k<=1000;k++){
    const v=k/10,s=4*Math.log1p(v)/Math.log(101),i=Math.min(Math.floor(s),3);
    ramp.push(stops[i].map((x,j)=>x+(stops[i+1][j]-x)*(s-i)).concat(.95*(1-Math.exp(-v*.47))));
   }
   for(let y=0,i=0;y<side;y++)for(let x=0;x<side;x++,i+=4){
    const X=x-half+.5,Y=y-half+.5,r=Math.sqrt(X*X+Y*Y);
    if(r>half-1)continue;
    const lo=(Math.atan2(X,Y)/DEG+360)%360,la=50*(1-r/half);
    const x0=Math.floor(lo),x1=(x0+1)%360,y0=Math.floor(la)*360,y1=Math.min(y0+360,18000),tx=lo-x0,ty=la%1;
    const v=(grid[y0+x0]*(1-tx)+grid[y0+x1]*tx)*(1-ty)+(grid[y1+x0]*(1-tx)+grid[y1+x1]*tx)*ty;
    if(v<.05)continue;const c=ramp[Math.round(v*10)],a=c[3];b[i]=b[i]*(1-a)+c[0]*a;b[i+1]=b[i+1]*(1-a)+c[1]*a;b[i+2]=b[i+2]*(1-a)+c[2]*a;
   }
   sea.putImageData(im,0,0);
  }
  queue();
 }
 const pos=p=>{const d=(90-p.lat)/50*R*zoom,a=p.lon*DEG-angle;return {x:center+camera.x+Math.sin(a)*d,y:center+camera.y+Math.cos(a)*d}};
 function draw(){
  frame=0;W=canvas.clientWidth;if(W<20)return;center=W/2;R=W*.447;
  const pixel=Math.min(2.4,Math.max(1.5,window.devicePixelRatio||1)),n=Math.round(W*pixel);
  if(canvas.width!==n){canvas.width=n;canvas.height=n}
  ctx.setTransform(n/W,0,0,n/W,0,0);ctx.clearRect(0,0,W,W);
  const phase=place.lon*DEG-angle,offset=-R*(zoom-1)*(90-place.lat)/50;
  camera.x=Math.sin(phase)*offset;camera.y=Math.cos(phase)*offset;
  function circ(x,y,r,fill,stroke,w=1){
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}
  }
  ctx.save();ctx.translate(center,center);
  const halo=ctx.createRadialGradient(0,0,R*.79,0,0,R*1.11);
  halo.addColorStop(0,'#07182618');halo.addColorStop(.77,'#68dcdb1a');halo.addColorStop(1,'#69dbd500');
  circ(0,0,R*1.11,halo);circ(0,0,R+.5,'#102941','#85bed566');
  ctx.clip();ctx.translate(camera.x,camera.y);ctx.rotate(angle);ctx.drawImage(layer,-R*zoom,-R*zoom,R*zoom*2,R*zoom*2);ctx.restore();
  ctx.save();ctx.translate(center,center);ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<120;i++){
   const a=i*3*DEG-angle,m=i%10===0;
   ctx.save();ctx.rotate(-a);ctx.beginPath();ctx.moveTo(0,R+3);ctx.lineTo(0,R+(m?10:5));ctx.strokeStyle=m?'#a3c0d0ab':'#a3c0d060';ctx.lineWidth=m?1.3:.8;ctx.stroke();ctx.restore();
   if(i%20===0&&W>405){
    const label=i*3>180?(360-i*3)+'°З':i===0?'0°':i*3===180?'180°':i*3+'°В';
    ctx.fillStyle='#97b3c5';ctx.font='500 12px Manrope,sans-serif';ctx.fillText(label,Math.sin(a)*(R+19),Math.cos(a)*(R+19));
   }
  }
  if(Math.hypot(camera.x,camera.y)<R-12){
   ctx.strokeStyle='#d3e7eaa8';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(camera.x-5,camera.y);ctx.lineTo(camera.x+5,camera.y);ctx.moveTo(camera.x,camera.y-5);ctx.lineTo(camera.x,camera.y+5);ctx.stroke();
  }
  ctx.restore();screen=[];const anchor=pos(place);
  ctx.save();ctx.beginPath();ctx.arc(center,center,R,0,2*Math.PI);ctx.clip();
  const size=W<400?12:13;
  ctx.font='650 '+size+'px Manrope, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  function tag(p,a,highlight){
   const text=p.name,w=ctx.measureText(text).width+20,h=highlight?size+15:size+8;
   const x=bound(a.x,w/2+5,W-w/2-5),y=a.y+(a.y>center+.55*R?-1:1)*(highlight?31:21);
   const x0=x-w/2-4,x1=x+w/2+4,y0=y-h/2-4,y1=y+h/2+4;
   return {p,text,w,h,x,y,x0,x1,y0,y1,highlight};
  }
  const main=tag(place,anchor,true),labels=[main];
  function overlaps(t,u){return t.x0<u.x1&&t.x1>u.x0&&t.y0<u.y1&&t.y1>u.y0}
  for(const p of locations){
   const a=pos(p),active=p===place;if(Math.hypot(a.x-center,a.y-center)>R-5||active)continue;
   if(Math.hypot(a.x-anchor.x,a.y-anchor.y)<15)continue;
   if(Math.abs(a.y-main.y)<main.h/2+4&&Math.abs(a.x-main.x)<main.w/2+4)continue;
   if(screen.some(u=>Math.hypot(a.x-u.x,a.y-u.y)<14))continue;
   screen.push({...a,p});circ(a.x,a.y,4,'#f0fbff','#092a3f',1.5);
   const label=tag(p,a,false);
   if(W<370&&![4,7,9,10,11].includes(p.id))continue;
   if(Math.hypot(Math.abs(label.x-center)+label.w/2,Math.abs(label.y-center)+label.h/2)<R-7&&labels.every(t=>!overlaps(t,label)))labels.push(label);
  }
  for(const t of labels.slice(1)){
   if(screen.some(p=>p.x>t.x0&&p.x<t.x1&&p.y>t.y0&&p.y<t.y1))continue;
   ctx.lineWidth=3;ctx.strokeStyle='#071323b3';ctx.strokeText(t.text,t.x,t.y);ctx.fillStyle='#e0ebf6';ctx.fillText(t.text,t.x,t.y);
  }
  ctx.restore();
  circ(anchor.x,anchor.y,12,'#99f9ca37','#bdf8db90');circ(anchor.x,anchor.y,6.5,'#9cfccb','#071a2a',2);
  screen.unshift({...anchor,p:place});
  ctx.save();ctx.fillStyle=css;ctx.beginPath();ctx.roundRect(main.x-main.w/2,main.y-main.h/2,main.w,main.h,8);ctx.fill();
  ctx.fillStyle='#071c22';ctx.font='750 '+size+'px Manrope,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(main.text,main.x,main.y+.5);ctx.restore();
 }
 function queue(){if(!frame)frame=requestAnimationFrame(draw)}
 function pick(p){place=p;angle=p.lon*DEG;zoom=1;clear();sync()}
 function sync(){
  document.getElementById('z-size').textContent=String(zoom).replace('.',',')+'×';
  document.getElementById('z-in').disabled=zoom>=2;document.getElementById('z-out').disabled=zoom<=1;queue()
 }
 function step(n){zoom=bound(zoom+n,1,2);sync();clear()}
 function clear(){tooltip.hidden=true}
 function cursor(e){
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const near=screen.find(p=>Math.hypot(x-p.x,y-p.y)<14);
  return {x,y,near};
 }
 canvas.addEventListener('pointerdown',e=>{if(e.button||live)return;
  clear();live={id:e.pointerId,x:e.clientX,y:e.clientY,angle,dragged:false};canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
  if(live&&e.pointerId===live.id){
   let dx=e.clientX-live.x;if(Math.abs(dx)>4)live.dragged=true;
   if(live.dragged){angle=live.angle-dx/W*Math.PI*1.9;queue()}return;
  }
  if(e.pointerType==='touch')return;
  const {x,y,near}=cursor(e);canvas.style.cursor=near?'pointer':'grab';
  const X=x-center-camera.x,Y=y-center-camera.y;
  if(Math.hypot(x-center,y-center)>=R-1){clear();return}
  const lat=90-Math.hypot(X,Y)/(R*zoom)*50,lon=((Math.atan2(X,Y)+angle)/DEG+5400+180)%360-180;
  const label=near?near.p.name:Math.round(lat)+'° с. ш. · '+Math.round(Math.abs(lon))+(lon<0?'° з. д.':'° в. д.');
  tooltip.textContent=label+(oval?' · '+Polar.ovCell(oval,near?near.p:{lat,lon}):'');tooltip.hidden=false;
  tooltip.style.left=bound(x+17,0,W-tooltip.offsetWidth)+'px';tooltip.style.top=Math.max(0,y-44)+'px';
 });
 canvas.addEventListener('pointerup',e=>{
  if(!live||e.pointerId!==live.id)return;
  const point=!live.dragged&&Math.hypot(live.x-e.clientX,live.y-e.clientY)<7&&cursor(e).near;live=null;if(point)onChoose(point.p.id);
 });
 canvas.addEventListener('pointerleave',clear);canvas.addEventListener('pointercancel',()=>{live=null});canvas.addEventListener('lostpointercapture',()=>{live=null});
 canvas.addEventListener('keydown',e=>{
  switch(e.key){
  case 'ArrowLeft':angle-=Math.PI/9;queue();break;case 'ArrowRight':angle+=Math.PI/9;queue();break;
  case '+':case '=':step(.5);break;case '-':case '_':step(-.5);break;case 'Home':pick(place);break;default:return
  }e.preventDefault();
 });
 document.getElementById('z-in').onclick=()=>step(.5);document.getElementById('z-out').onclick=()=>step(-.5);document.getElementById('z-reset').onclick=()=>pick(place);
 new ResizeObserver(queue).observe(canvas);document.fonts.ready.then(queue);
 fetch('media/coast.json').then(r=>r.json()).then(d=>{coast=d;makeLayer()}).catch(()=>{canvas.setAttribute('aria-label','Слой береговой линии недоступен. Сетка широт и долготы.');});
 makeLayer();sync();return {pick,setGrid(v){if(oval===v)return;oval=v;makeLayer()}};
}
