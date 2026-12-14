/* OB–33 | Physical arm, cue and record. Same world coordinates as source/deck.py.
   Camera: orthographic; Y is depth, Z points up. Arm rotates at a fixed radius
   about the bearing, not about the platter. No network or GPU requirements. */
function turntable(callbacks) {
  'use strict';
  const id=n=>document.getElementById(n), surface=id('surface'), sleeve=id('sleeve'), unit=id('unit'), machine=id('machine'), disc=id('vinyl'), canvas=id('arm'), ctx=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const {PI,cos,sin,acos,atan2,hypot,max,min}=Math, W=13.9,H=W*23/30,C=cos(23*PI/180),S=sin(23*PI/180);
  const plate=[-1.48,.22,.632],pivot=[4.25,2.48,1.04],L=6.27,DX=pivot[0]-plate[0],DY=pivot[1]-plate[1],D=hypot(DX,DY);
  const lim=(a,m=0,M=1)=>max(m,min(M,a)), ease=t=>(t=lim(t))*t*(3-2*t);
  const screen=([x,y,z])=>[x+W/2,H/2-y*C-(z-.45)*S];
  const angle=r=>atan2(DX,DY)-acos(lim((D*D+L*L-r*r)/(2*D*L),-1,1));
  const ringAt=(t,pos=0)=>3.835-t*.82-lim(pos)*.594;
  const where=r=>min(2,max(0,Math.floor((3.997-r)/.82)));
  function eventPt(e){
    const a=unit.getBoundingClientRect(),x=W*(e.clientX-a.left)/a.width,y=H*(e.clientY-a.top)/a.height;
    const cyl=(z)=>(H/2-y-(z-.45)*S)/C;
    return {x:x-W/2,y:cyl(0),r:hypot(x-W/2-plate[0],cyl(plate[2])-plate[1]),sx:x,sy:y};
  }
  let hover=-1,location='sleeve',armed=false,running=false,track=0,part=0,armAngle=0,raise=.12,pose=null,held=null,drag=null,moving=null,frame=0,cur=null,needle=[0,0],scale=1,lastPhase=-1,speed=33,pitch=1,volume=.8,muted=false;
  function geom(){
    const u=surface.getBoundingClientRect(),b=unit.getBoundingClientRect(),c=sleeve.getBoundingClientRect();
    const sc=b.width/W,[x,y]=screen(plate);
    const sx=c.left-u.left+c.width/2,sy=c.top-u.top+c.height/2,sw=sleeve.clientWidth;
    const maxX=b.left-u.left;
    const phone=window.innerWidth<=540;
    const edge=phone?sw*.38:Math.min(sw*.37,maxX-sx-sw*.5);
    return {
      deck:{x:b.left-u.left+x*sc,y:b.top-u.top+y*sc,d:8.006*sc,r:23,z:1},
      sleeve:{x:sx+edge,y:sy-.018*sw,d:sw*.957,r:0,z:0},
      out:phone?{x:u.width*.714,y:sy+sw*.26,d:sw*.943,r:12,z:1}:{x:u.width*.423,y:sy*.91,d:sw*.94,r:15,z:1}
    }
  }
  function place(q){
    cur=q;disc.style.transformOrigin='0 0';disc.style.width=disc.style.height='400px';
    disc.style.transform='translate3d('+q.x+'px,'+q.y+'px,0) rotateX('+q.r+'deg) scale('+(q.d/400)+') translate(-50%,-50%)';
  }
  function request(){if(!frame)frame=requestAnimationFrame(loop)}
  function attributes(){
    const pos=moving?'held':location;
    surface.dataset.position=pos;
    const down=pos==='deck';
    disc.tabIndex=down?-1:0;
    disc.setAttribute('aria-label',pos==='sleeve'?'Вынуть пластинку из конверта':'Положить пластинку на проигрыватель');
    machine.setAttribute('aria-label',!down?'Проигрыватель. Положить пластинку':running?'Проигрыватель. Пауза или выбор дорожки':'Проигрыватель. Опустить иглу');
    surface.classList.toggle('playing',running&&down);
    id('eject').disabled=location==='sleeve';
    const hint=id('hint');hover=-1;hint.classList.remove('preview');
    hint.textContent=location==='sleeve'?'Перетащите винил на проигрыватель':location==='out'?'Нажмите на диск проигрывателя':!armed?'Поставьте иглу на одну из трёх дорожек':'Перенесите иглу или нажмите на дорожку';
    callbacks.state(location);
  }
  function travel(to,instant=false,from=null){
    const prev=location, points=geom(),a=from||cur||points[prev],target=points[to];
    if(drag)drag=null;
    surface.classList.remove('over');
    location=to;
    if(!instant&&!reduced.matches&&hypot(target.x-a.x,target.y-a.y)>5){
      moving={a,target,to,prev,ts:performance.now(),ms:from?244:prev==='sleeve'&&to==='deck'?658:436};
      request()
    }else{moving=null;place(target);disc.style.clipPath=''}
    attributes();request()
  }
  function advance(t){
    if(!moving)return;
    const {a,target,prev,to,ts,ms}=moving,k=lim((t-ts)/ms),v=ease(k),h=sin(PI*k),mix=(a,b)=>a+(b-a)*v;
    let p={x:mix(a.x,target.x),y:mix(a.y,target.y)-h*a.d*.095,d:mix(a.d,target.d)*(1+.076*h),r:mix(a.r,target.r)+11*h};
    if(prev==='sleeve'||to==='sleeve'){
      const reveal=prev==='sleeve'?k:1-k;
      disc.style.clipPath=reveal<.28?'inset(0 0 0 '+(62*max(0,1-reveal/.28))+'%)':'';
    }
    place(p);
    if(k>=1){moving=null;disc.style.clipPath='';attributes()}
  }
  function pointTarget(){return held!==null?angle(held):armed&&location==='deck'?angle(ringAt(track,part)):0}
  function transition(ms=336){
    pose={t:performance.now(),from:armAngle,h:raise,ms:reduced.matches?0:ms};
    request()
  }
  function loop(t){
    frame=0;advance(t);
    const target=pointTarget(),base=held!==null?.38:armed&&location==='deck'?(running?0:.145):.19;
    if(pose){
      const v=pose.ms?lim((t-pose.t)/pose.ms):1;
      armAngle=pose.from+(target-pose.from)*ease(v);
      raise=pose.h+(base-pose.h)*v+sin(PI*v)*.35;
      if(v===1)pose=null
    }else{armAngle=target;raise=base}
    if(moving&&moving.to==='deck'){armAngle=target*ease((t-moving.ts)/moving.ms*1.67-.67);raise=max(raise,.42)}
    draw();
    if(pose||moving)request()
  }
  function draw(){
    const a=armAngle,ca=cos(a),sa=sin(a);
    const obj=(t,u=0,h=0)=>[pivot[0]-sa*t+ca*u,pivot[1]-ca*t-sa*u,pivot[2]+h+raise*(t/L)];
    const xy=(t,u=0,h=0)=>screen(obj(t,u,h));
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);
    const grad=(start,end,col)=>{const g=ctx.createLinearGradient(...start,...end);col.forEach((q,i)=>g.addColorStop(i/(col.length-1),q));return g};
    function path(ps,col,line=false,lw=.017){
      ctx.beginPath();for(let i=0;i<ps.length;i++)ctx[i?'lineTo':'moveTo'](...ps[i]);
      if(line){ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke()}
      else{ctx.closePath();ctx.fillStyle=col;ctx.fill()}
    }
    function disk(c,r,c0,spin=0,ratio=C){
      ctx.beginPath();ctx.ellipse(...c,r,r*ratio,spin,0,PI*2);ctx.fillStyle=c0;ctx.fill()
    }
    const satin=['#131514','#6a6b66','#dbd9ce','#fffef7','#a8a59e','#4a4a45','#ddd9d3','#3a3b38'];
    const black=['#121413','#292b2a','#494b47','#333534','#171918','#090a0a','#444641','#121312'];
    const chrome=['#494946','#efefea','#fff','#888a87','#272825','#55564f','#e9ecdf','#333431'];
    const mid=screen(plate);
    if(held!==null||hover>=0){
      const j=held===null?hover:where(held);
      ctx.strokeStyle=held===null?'#fff5bf75':'#fff5bfae';ctx.lineWidth=held===null?.029:.054;
      for(const r of [3.934-.82*j,3.16-.82*j]){
        ctx.beginPath();ctx.ellipse(...mid,r,r*C,0,0,PI*2);ctx.stroke()
      }
      if(held!==null){const focus=xy(L,0,-.41);
      ctx.beginPath();ctx.ellipse(...focus,.22,.22,0,0,PI*2);ctx.stroke()}
    }
    if(location==='deck'&&armed&&!moving&&held===null){
      // Lit index is engraved on the groove, so a changed track is visible even with sound off.
      const r=ringAt(track,part);
      ctx.beginPath();ctx.ellipse(...mid,r,r*C,0,-2.56,-1.99);ctx.lineWidth=.031;ctx.strokeStyle='#f7e5c5bd';ctx.stroke()
    }
    // Cast the raised arm on the base plane; height changes the shadow.
    function shadow(t,u=0){
      const [x,y,z]=obj(t,u);return screen([x+.121*z,y-.09*z,.08])
    }
    ctx.save();ctx.shadowBlur=scale*.093;ctx.shadowColor='#0009';ctx.shadowOffsetX=.042*scale;ctx.shadowOffsetY=.094*scale;
    path([shadow(0),shadow(3.46),shadow(4.86,-.16),shadow(5.67),shadow(6.27)],'#100a0555',true,.17);
    path([shadow(-1.27),shadow(-.5)],'#120f0870',true,.57);
    path([shadow(5.54),shadow(6.26)],'#0c0b0960',true,.34);
    ctx.restore();
    // Parallel projection of turned parts. The sweep follows the pivot and arm lift.
    function rod(from,to,r,cols=satin){
      const x=xy(...from),y=xy(...to),dx=y[0]-x[0],dy=y[1]-x[1],len=hypot(dx,dy)||1;
      const nx=-dy*r/len,ny=dx*r/len;
      const offset=(p,k)=>[p[0]+nx*k,p[1]+ny*k];
      const c=Array.isArray(cols)?grad(offset(x,-1),offset(x,1),cols):cols;
      path([offset(x,-1),offset(y,-1),offset(y,1),offset(x,1)],c);
      disk(y,r,c,atan2(ny,nx),.335);disk(x,r,c,atan2(ny,nx),.335)
    }
    // Faceted parts retain their actual XYZ coordinates through projection.
    function block(t,u,z,w,l,h,top,left,front){
      const pts=[];for(const Z of [z-h/2,z+h/2])for(const v of [[-1,-1],[-1,1],[1,1],[1,-1]])pts.push(xy(t+v[0]*l/2,u+v[1]*w/2,Z));
      const face=(ids,c)=>path(ids.map(i=>pts[i]),Array.isArray(c)?grad(pts[4],pts[5],c):c);
      face([1,2,6,5],left);face([2,3,7,6],front);face([4,5,6,7],top)
    }
    // Counterweight, calibrated tracking force wheel.
    rod([-1.18],[.15],.14,black);
    rod([-1.34],[-.68],.345,satin);
    for(let j=0;j<10;j++)rod([-1.29+j*.057],[-1.272+j*.057],.35,'#242522bc');
    rod([-.77],[-.54],.348,black);
    for(let j=-3;j<=3;j++)path([xy(-.69,j*.074,.32),xy(-.575,j*.074,.32)],'#edeee2',true,.014);
    const arm=[[0,0],[3.50,0],[3.86,-.018],[4.12,-.062],[4.46,-.147],[4.72,-.167],[4.93,-.153],[5.26,-.075],[5.67,0]];
    for(let j=1;j<arm.length;j++)rod(arm[j-1],arm[j],.097,chrome);
    rod([.34],[.84],.15,black);rod([.71],[.79],.159,satin);
    const cap=(h,r,f)=>{const p=xy(0,0,h);disk(p,r,Array.isArray(f)?grad([p[0]-r,p[1]],[p[0]+r,p[1]],f):f)};
    cap(-.125,.515,black);cap(.108,.50,chrome);cap(.14,.422,black);
    block(0,0,.155,1.03,.48,.29,['#222321','#474846','#171916'],'#20211f','#10110f');
    for(const dir of [-1,1]){
      rod([0,.42*dir,.16],[0,.60*dir,.16],.177,chrome);
      disk(xy(0,.48*dir,.32),.078,'#dfe1d8');path([xy(-.05,.48*dir,.321),xy(.05,.48*dir,.321)],'#171917',true,.021)
    }
    cap(.325,.296,satin);cap(.345,.24,'#252522');cap(.355,.219,['#61635e','#131514','#40413d']);cap(.37,.082,'#bdbcb3');
    rod([5.23,-.071],[5.54,-.023],.144,black);rod([5.42,-.043],[5.51,-.022],.151,satin);
    block(5.92,0,-.157,.405,.81,.184,['#f0180d','#ff7651','#f33118'],'#941e0b','#a32b18');
    block(5.93,0,.008,.472,.905,.134,['#1c1e1c','#3b3c36','#141614'],'#0b0c0c','#181914');
    block(6.18,0,.096,.398,.269,.036,'#d63d17','#712718','#702618');
    for(const t of [5.65,5.86])for(const u of [-.133,.133]){disk(xy(t,u,.084),.047,'#cccfc6');path([xy(t-.032,u,.09),xy(t+.032,u,.09)],'#171716',true,.013)}
    rod([5.94,.193,.036],[6.03,.593,.071],.044,chrome);rod([6.0,.566,.098],[6.21,.81,.13],.051,black);
    needle=xy(L,0,-.408);
    if(armAngle>.02){
      const under=xy(L,0,-.291);
      path([under,needle],'#fff8c9',true,.039);disk(needle,.042,'#ffd656')
    }
    if(running){const m=screen([-5.46,-4.478,.054]);ctx.save();ctx.shadowColor='#fe5714';ctx.shadowBlur=scale*.146;disk(m,.068,'#ff4b13');ctx.restore()}
    for(let i=0;i<2;i++)disk(screen([-4.30+.606*i,-4.547,.044]),.052,((speed===45?1:0)===i)?'#ff541d':'#171717');
    const vol=screen([5.41,-3.7,.317]);disk(vol,.432,grad([vol[0]-.42,vol[1]],[vol[0]+.42,vol[1]],['#bcbdb8','#e4e5df','#b8b8b0']));
    const ang=2.31+(muted?0:volume)*4.82;
    path([vol,[vol[0]+cos(ang)*.418,vol[1]+sin(ang)*.418*C]],'#31312d',true,.045);
    // The entire polished cap slides on the guide, not just its red index.
    const fader=screen([5.40,-.96+(pitch-1)*12,.35]);
    const [fx,fy]=fader;
    ctx.fillStyle='#0005';ctx.fillRect(fx-.229,fy+.024,.522,.204);
    ctx.fillStyle='#292a28';ctx.fillRect(fx-.248,fy-.055,.50,.262);
    ctx.fillStyle=grad([fx,fy-.115],[fx,fy+.116],satin);
    ctx.fillRect(fx-.247,fy-.115,.494,.229);
    ctx.fillStyle='#b33417';ctx.fillRect(fx-.238,fy-.014,.476,.033);
    machine.dataset.zone=String(armed?track+1:0);machine.dataset.tonearm=(armAngle*180/PI).toFixed(2);
    machine.dataset.tip=needle.map(c=>c.toFixed(3)).join(',');
    machine.dataset.radius=(hypot(needle[0]-mid[0],(needle[1]-mid[1])/C)).toFixed(3);
  }
  function layout(){
    const b=unit.getBoundingClientRect();
    const w=Math.round(Math.min(1950,b.width*Math.max(2,devicePixelRatio||1)));
    if(w>0&&canvas.width!==w){canvas.width=w;canvas.height=Math.round(H*w/W);scale=w/W}
    if(!drag){moving=null;disc.style.clipPath='';place(geom()[location]);attributes()}
    request()
  }
  function valid(e){return e.button===0&&e.isPrimary!==false}
  let suppress=0;
  disc.addEventListener('pointerdown',e=>{
    if(!valid(e)||moving||location==='deck')return;
    const a=cur||geom()[location];
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,a,prev:location,move:false};
    disc.setPointerCapture(e.pointerId)
  });
  function diskMove(e){
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.move&&hypot(dx,dy)<5)return;
    drag.move=true;
    const {a}=drag,p=geom(),u=surface.getBoundingClientRect();
    const x=lim(a.x+dx,0,u.width), y=lim(a.y+dy,0,u.height);
    const dist=hypot(x-p.deck.x,y-p.deck.y),reach=lim(1-dist/(p.deck.d*1.15));
    const d=a.d+(p.deck.d-a.d)*reach;
    const mouse=eventPt(e);
    drag.ok=dist<p.deck.d*.65||mouse.r<4.29;
    surface.dataset.position='held';surface.classList.toggle('over',drag.ok);
    if(drag.prev==='sleeve'){
      const emergence=lim((x-p.sleeve.x)/a.d+.78*Math.abs(y-p.sleeve.y)/a.d);
      disc.style.clipPath=emergence<.32?'inset(0 0 0 '+(64-200*emergence)+'%)':'';
    }
    place({x,y,d,r:8+reach*14});
  }
  disc.addEventListener('pointermove',diskMove);
  function diskDone(e,cancel=false){
    if(!drag||e.pointerId!==drag.id)return;
    const was=drag;if(!cancel)diskMove(e);
    drag=null;disc.style.clipPath='';surface.classList.remove('over');
    if(cancel){travel(was.prev,false,cur);return}
    if(!was.move)return;
    suppress=performance.now()+420;
    const p=geom();const back=hypot(cur.x-p.sleeve.x,cur.y-p.sleeve.y)<p.sleeve.d*.2;
    travel(was.ok?'deck':back?'sleeve':'out',false,cur);
    if(was.ok)callbacks.drop()
  }
  for(const e of ['pointerup','pointercancel','lostpointercapture'])disc.addEventListener(e,v=>diskDone(v,e!=='pointerup'));
  disc.addEventListener('click',e=>{
    if(e.detail&&performance.now()<suppress||moving||location==='deck')return;
    if(location==='sleeve')travel('out');
    else{travel('deck');callbacks.drop();if(!e.detail)machine.focus({preventScroll:true})}
  });
  let down=null,ignore=0;
  function preview(index){
    if(hover===index)return;
    if(index<0)attributes();
    else{
      hover=index;const hint=id('hint');hint.classList.add('preview');
      hint.textContent='А'+(index+1)+' · '+callbacks.title(index)
    }
    request()
  }
  machine.addEventListener('pointerleave',()=>{if(!down)preview(-1)});
  const speedChange=(r,p)=>{speed=r;pitch=lim(p,.9,1.1);callbacks.rate(speed,pitch);request()};
  function updateDial(e){
    const p=eventPt(e);
    if(down.kind==='volume'){
      const f=lim(down.gain+(down.y-e.clientY)*3/unit.clientHeight+(e.clientX-down.x)*2/unit.clientWidth);
      callbacks.volume(f);return
    }
    if(down.kind==='pitch'){speedChange(speed,1+(p.y+.809)/12);return}
    if(down.kind!=='needle'||location!=='deck')return;
    held=lim(p.r,1.51,3.95);pose=null;
    id('hint').textContent='А'+(where(held)+1)+' · '+callbacks.title(where(held))+' · отпустите иглу';request()
  }
  machine.addEventListener('pointerdown',e=>{
    if(!valid(e)||moving)return;
    preview(-1);
    const p=eventPt(e),tip=hypot(p.sx-needle[0],p.sy-needle[1]);
    const kind=hypot(p.x-5.41,p.y+3.7)<.84?'volume':p.x>5&&p.x<6.05&&p.y<.72&&p.y>-2.52?'pitch':
      p.x<-3.34&&p.x>-4.7&&p.y< -3.80?'speed':p.x<-4.70&&p.y>3.12?'power':p.x<-4.70&&p.y< -3.32?'start':
      (tip<.94||p.r<4.18&&p.r>1.12||p.x>3.22&&p.x<4.99&&p.y<2.6)?'needle':'start';
    down={id:e.pointerId,x:e.clientX,y:e.clientY,gain:volume,kind,moved:false};
    machine.setPointerCapture(e.pointerId);machine.classList.add('grab')
  });
  machine.addEventListener('pointermove',e=>{
    if(!down&&e.pointerType==='mouse'&&location==='deck'&&!moving){
      const p=eventPt(e);
      preview(p.r<4.0&&p.r>1.45?where(p.r):-1);return
    }
    if(!down||e.pointerId!==down.id)return;
    if(!down.moved&&hypot(e.clientX-down.x,e.clientY-down.y)>4){
      down.moved=true;
      if(down.kind==='needle'&&running&&location==='deck')callbacks.pause()
    }
    if(down.moved)updateDial(e)
  });
  function finish(e,cancel=false){
    if(!down||e.pointerId!==down.id)return;
    const p=eventPt(e),g=down;
    down=null;held=null;machine.classList.remove('grab');ignore=performance.now()+450;
    if(cancel){attributes();transition();return}
    if(g.kind==='volume'){
      if(!g.moved)callbacks.mute();
    }else if(g.kind==='speed'){
      speedChange(p.x<-3.985?33:45,pitch)
    }else if(g.kind==='pitch'){
      if(!g.moved)speedChange(speed,1)
    }else if(g.kind==='power')callbacks.eject();
    else if(p.x<-4.70&&p.y< -3.32)callbacks.toggle();
    else if(location!=='deck'){travel('deck');callbacks.drop()}
    else if(g.kind==='needle'&&p.r>=1.17&&p.r<4.32)callbacks.play(where(p.r));
    else if(g.kind==='needle'&&g.moved){callbacks.pause();transition()}
    else callbacks.toggle();
    attributes()
  }
  for(const e of ['pointerup','pointercancel','lostpointercapture'])machine.addEventListener(e,v=>finish(v,e!=='pointerup'));
  machine.addEventListener('click',e=>{if(!e.detail||performance.now()>ignore)callbacks.toggle()});
  for(const v of [machine,disc])v.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    let next={'1':0,'2':1,'3':2,ArrowLeft:(track+2)%3,ArrowRight:(track+1)%3}[e.key];
    if(next!==undefined){e.preventDefault();callbacks.play(next);machine.focus({preventScroll:true})}
    if(e.key==='Home'||e.key==='End'){e.preventDefault();speedChange(e.key==='Home'?33:45,1)}
    if(['-','+','='].includes(e.key)){e.preventDefault();speedChange(speed,Math.round((pitch+(e.key==='-'?-.01:.01))*100)/100)}
    if(e.key==='Escape'){e.preventDefault();callbacks.eject();disc.focus({preventScroll:true})}
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();callbacks.volume(lim(volume+(e.key==='ArrowUp'?.1:-.1)))}
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(layout).observe(surface);
  else addEventListener('resize',layout);
  layout();
  return {
    set(next,progress,isPlaying){
      const diff=track!==next||!armed||running!==isPlaying;
      track=next;part=progress;armed=true;running=isPlaying;
      if(location!=='deck')travel('deck');else attributes();
      if(diff)transition();else request()
    },
    time(p){part=p;const step=Math.round(p*200);if(step!==lastPhase){lastPhase=step;request()}},
    reset(quick=false){
      held=null;down=null;drag=null;running=armed=false;track=0;part=0;
      if(quick){armAngle=0;raise=.19;pose=null}
      travel('sleeve',quick);transition(quick?0:300)
    },
    finish(){
      hover=-1;track=0;running=false;armed=false;part=0;
      attributes();transition(520)
    },
    sonic(v,m){volume=v;muted=m;request()},
    get where(){return location}
  }
}
