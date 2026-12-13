import {openStudio,guidePose} from './studio.js?v=2'
import {groups,entries} from './parts.js'

const icons={
  play:'M6 4l13 8-13 8Z',pause:'M8 5v14M16 5v14',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
  out:'M5 12h14',in:'M5 12h14M12 5v14',reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
  close:'M4 10h6V4M14 4v6h6M20 14h-6v6M10 20v-6H4',
  left:'M6 8h4M6 8V4M6 8c6-3 15 0 15 4s-8 7-15 4q-6-3-1-6',
  right:'M18 8h-4M18 8V4M18 8C12 5 3 8 3 12s8 7 15 4q6-3 1-6',
  orbit:'M7 6a9 9 0 1 1-4 6M3 4v6h6M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  home:'M3 8l9-5 9 5-9 5-9-5ZM3 8v9l9 5 9-5V8M12 13v9',
  focus:'M5 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0M14 14l6 6M8 10h4M10 8v4',
  link:'M5 19 19 5M6 5h13v13',clear:'M5 5l14 14M5 19 19 5'
}
const ico=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>'
const fmt=n=>String(n).padStart(2,'0')
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const all=groups.flatMap(g=>g.slice(2))
const stageAt=t=>clamp(Math.ceil(t*6-1e-8)-1,0,5)
const guide=['loom','tool','wrRoll','elMotor','shMotor','race']
export const macroAngles=part=>{
  if(part.spin){
    const [x,y,z]=part.spin.slice(3)
    if(Math.abs(y)>.88)return [.65,Math.sign(y)*.48]
    return [Math.atan2(x,z)+.86,Math.asin(y)*.68+.12]
  }
  if(part.id==='shSensor')return [.56,.34]
  if(part.id==='tool'||part.id==='wrSeal'||part.id==='wrRace')return [.42,-.31]
  if(part.id==='elDrive'||part.id==='shBack')return [2.59,.31]
  if(part.id==='socket')return [-.1,.34]
  if(part.g===5)return [.52,.64]
  return [.68,.32]
}
const initial=()=>({mode:'all',key:'shMotor',item:0,time:0,local:1,play:0,picked:false,
  yaw:.54,pitch:.145,x:0,y:0,zoom:1,manual:false,focus:false})
export function exhibit(React){
  return function Anatomy({en,onDetails,onMotion}){
    const root=React.useRef(null),api=React.useRef(null),actions=React.useRef()
    actions.current={onDetails,onMotion}
    React.useLayoutEffect(()=>{
      api.current=start(root.current,en,actions)
      return ()=>api.current.destroy()
    },[])
    React.useLayoutEffect(()=>api.current.language(en),[en])
    return React.createElement('section',{id:'ax12','aria-labelledby':'ax12-title',ref:root})
  }
}
function start(root,en,actions){
  const $=sel=>root.querySelector(sel)
  const t=(ru,eng)=>en?eng:ru
  let view=initial(),engine,loading=false,failed=false,near=false,inview=false,destroyed=false
  let drawing,thumb,canvas,stage,lastThumb,settle=0,last=0,refresh=0
  let frame,dir=1,focusedBefore,oldOverflow='',hiddenNodes=[],expanded=false
  let queued=false,high=true,af,ob,ro,wasPinch=false,drag=null
  let motionBudget=960000,slowFrames=0
  const pointers=new Map(),signal=new AbortController()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const g=()=>groups.findIndex(a=>a.includes(view.key))
  const instances=()=>engine?.members.get(view.key)||[0]
  const selected=()=>instances()[view.item]??instances()[0]
  const modeTime=()=>view.mode==='all'?view.time:view.local
  const title=key=>entries[key][+en]
  const button=(cmd,icon,label,css='')=>`<button type="button" class="am-ic ${css}" data-act="${cmd}" aria-label="${label}" title="${label}">${ico(icon)}</button>`
  const action=(key,label)=>`<button type="button" data-act="${key}">${label}</button>`
  function template(){
    const tabs=[['all',t('Робот','Robot')],['unit',t('Узел','Assembly')],['piece',t('Деталь','Part')]]
    const zoomIn=t('Приблизить','Zoom in'),zoomOut=t('Отдалить','Zoom out')
    root.innerHTML=`<div class="am-wrap">
      <div class="am-head">
        <div><div class="am-eyebrow">${t('Интерактивный разбор','Interactive teardown')}</div>
          <h2 id="ax12-title">${t('Устройство AX-12','Inside the AX-12')}<em>.</em></h2></div>
        <div class="am-meta"><span>${t('6 узлов','6 assemblies')}</span><i></i><span>${t('55 позиций','55 part types')}</span><i></i><span>${t('123 детали','123 parts')}</span></div>
      </div>
      <div class="am-frame">
        <div class="am-primary">
          <div class="am-stage">
            <div class="am-top">
              <div class="am-modes" role="group" aria-label="${t('Показать в 3D','3D view')}">${tabs.map(([key,label])=>action(key,label)).join('')}</div>
              <div class="am-tools">${button('reset','reset',t('Сбросить вид и собрать робота','Reset view and assemble robot'))}
              ${button('expand',expanded?'close':'expand',t('На весь экран','Expand viewer'))}</div>
            </div>
            <div class="am-plane">
              <div class="am-shadow"></div>
              <img class="am-still" alt="${t('AX-12 в сборе','Assembled AX-12')}" loading="lazy" src="./ax12/assembled.webp">
              <canvas class="am-canvas" tabindex="0" role="group" aria-label="${t('Трёхмерная модель AX-12. Стрелки вращают, плюс и минус меняют масштаб, пробел запускает и останавливает показ, Home возвращает исходный вид.','AX-12 3D model. Arrow keys orbit, plus and minus zoom, Space plays or pauses and Home resets.')}"></canvas>
              <div class="am-target" hidden aria-hidden="true"></div>
              <div class="am-tip" hidden></div>
              <div class="am-loading" role="status">${t('Загрузка модели…','Loading model…')}</div>
            </div>
            <div class="am-bottom">
              <div class="am-orbit">${button('left','left',t('Повернуть влево','Rotate left'))}${button('right','right',t('Повернуть вправо','Rotate right'))}</div>
              <span class="am-help">${t('Вращайте модель и выбирайте детали','Drag to orbit · Select any part')}</span>
              <div class="am-zoom">${button('out','out',zoomOut)}<button type="button" data-act="fit" aria-label="${t('Вписать в окно','Fit to view')}">100%</button>${button('in','in',zoomIn)}</div>
            </div>
          </div>
          <div class="am-deck">
            <div class="am-transport">
              <button type="button" class="am-play" data-act="play"></button>
              <div class="am-track">
                <div class="am-at"><span></span><output for="am-range"></output></div>
                <div class="am-timeline"><div class="am-rail"><i></i>${Array.from({length:5},(_,i)=>`<b style="left:${(i+1)*100/6}%"></b>`).join('')}</div>
                <input type="range" min="0" max="600" step="1" value="0" id="am-range" aria-label="${t('Степень разборки','Exploded view progress')}"></div>
              </div>
              <div class="am-step">${button('prev','prev',t('Предыдущий этап','Previous step'))}${button('next','next',t('Следующий этап','Next step'))}</div>
            </div>
            <div class="am-piece-bar" hidden>
              <button type="button" data-act="all">${ico('home')}${t('К роботу','Full robot')}</button>
              <button type="button" data-act="spin"></button>
            </div>
            <div class="am-fallback" hidden>
              <span>${t('Статичные виды · 3D недоступно','Static views · 3D unavailable')}</span>
              ${action('static',t('Показать разбор','Exploded view'))}
            </div>
          </div>
        </div>
        <aside class="am-side" aria-label="${t('Справочник деталей','Parts guide')}">
          <div class="am-sidehead"><b>${t('Детали','Parts')}</b><span class="am-no"></span></div>
          <div class="am-select">
            <select aria-label="${t('Выбрать деталь','Choose a part')}" class="am-list">
            ${groups.map((a,index)=>`<optgroup label="${fmt(index+1)} · ${a[+en]}">${a.slice(2).map(key=>`<option value="${key}">${title(key)}</option>`).join('')}</optgroup>`).join('')}
            </select>
            <div>${button('back','prev',t('Предыдущая деталь','Previous part'))}${button('forth','next',t('Следующая деталь','Next part'))}</div>
          </div>
          <button class="am-thumbnail" type="button" data-act="preview" aria-label="${t('Увеличить деталь','Enlarge part')}">
            <canvas aria-hidden="true"></canvas>${ico('focus')}
          </button>
          <div class="am-description" aria-live="polite" aria-atomic="true">
            <div class="am-tag"><span class="am-index"></span><h3></h3></div><p></p>
          </div>
          <div class="am-repeat" hidden><span></span><div>${button('before','prev',t('Предыдущий экземпляр','Previous instance'))}${button('after','next',t('Следующий экземпляр','Next instance'))}</div></div>
          <div class="am-actions">${action('showunit','')}${action('macro','')}</div>
        </aside>
      </div>
      <div class="am-note"><small>${t('Конструкторская визуализация AX-12. Не сервисная документация.','AX-12 design visualisation, not a service manual.')}</small>
        <div><button type="button" data-act="motion">${t('Робот в движении','Robot motion')} ${ico('orbit')}</button>
        <button type="button" data-act="details">${t('Характеристики AX-12','AX-12 specifications')} ${ico('link')}</button></div>
      </div>
    </div>`
    stage=$('.am-stage');canvas=$('.am-canvas');thumb=$('.am-thumbnail canvas')
    drawing=canvas.getContext('2d',{alpha:true})
    lastThumb=null
    ro?.disconnect()
    ro=new ResizeObserver(()=>{lastThumb=null;request()})
    ro.observe($('.am-plane'));ro.observe($('.am-thumbnail'))
    setExpandedLabels();sync();request()
  }
  const act=cmd=>$('[data-act="'+cmd+'"]')
  function sync(){
    const unit=view.mode==='unit',piece=view.mode==='piece'
    root.dataset.state=failed?'fallback':engine?'ready':'loading'
    root.dataset.mode=view.mode
    $('.am-modes').hidden=failed
    $('.am-transport').hidden=piece||failed
    $('.am-piece-bar').hidden=!piece||failed
    $('.am-fallback').hidden=!failed
    $('.am-loading').hidden=Boolean(engine)||failed
    for(const name of ['unit','all','piece'])act(name).setAttribute('aria-pressed',String(name===view.mode))
    for(const button of root.querySelectorAll('[data-act]')){
      const k=button.dataset.act
      if(!['expand','motion','details','back','forth','static'].includes(k))button.disabled=!engine
    }
    $('#am-range').disabled=!engine
    canvas.tabIndex=failed?-1:0
    if(failed){
      $('.am-still').src='./ax12/'+(view.time?'exploded':'assembled')+'.webp'
      $('.am-still').alt=view.time?t('AX-12 в разборе','Exploded AX-12'):t('AX-12 в сборе','Assembled AX-12')
      act('static').textContent=view.time?t('Собранный вид','Assembled view'):t('Показать разбор','Exploded view')
    }
    const current=entries[view.key]
    $('.am-no').textContent=fmt(all.indexOf(view.key)+1)+' / '+all.length
    $('.am-list').value=view.key
    $('.am-index').textContent=fmt(g()+1)+'   /   '+groups[g()][+en]
    $('.am-description h3').textContent=current[+en]
    $('.am-description p').textContent=current[2+Number(en)]
    $('.am-thumbnail').setAttribute('aria-label',piece?t('Рассмотреть узел в разборе','Explore this assembly'):t('Увеличить деталь','Enlarge part'))
    const count=instances().length
    $('.am-repeat').hidden=count<=1
    $('.am-repeat span').textContent=t('Экземпляр ','Instance ')+(view.item+1)+' / '+count
    act('showunit').innerHTML=ico('home')+(unit?t('Весь робот','Full robot'):t('Показать узел','Show assembly'))
    $('.am-actions [data-act="macro"]').innerHTML=ico('focus')+(piece?t('На модели','On robot'):t('Крупный план','Close-up'))
    const label=view.play?t('Пауза','Pause'):modeTime()>=1||dir<0&&modeTime()>0?t('Собрать','Assemble'):t('Разобрать','Explode')
    act('play').innerHTML=ico(view.play?'pause':'play')+label
    act('spin').innerHTML=ico(view.play?'pause':'orbit')+(view.play?t('Пауза','Pause'):t('Вращать','Rotate'))
    $('.am-help').textContent=piece?title(view.key):view.picked?title(view.key)+(count>1?' · '+(view.item+1)+'/'+count:''):t('Вращайте модель и выбирайте детали','Drag to orbit · Select any part')
    meter()
  }
  function meter(){
    const time=modeTime(),pct=Math.round(time*100),unit=view.mode==='unit'
    const step=stageAt(time)
    const caption=unit?groups[g()][+en]:time===0?t('Потяните, чтобы разобрать','Drag to explode'):time===1?t('Робот разобран','Fully exploded'):fmt(step+1)+' / '+groups[step][+en]
    const range=$('#am-range')
    range.value=Math.round(time*600)
    range.setAttribute('aria-valuetext',pct+'% · '+caption)
    $('.am-rail i').style.width=time*100+'%'
    $('.am-at span').textContent=caption
    $('.am-at output').textContent=pct+'%'
    act('prev').disabled=!engine||time<=.00001
    act('next').disabled=!engine||time>=.99999
    act('fit').textContent=Math.round(view.zoom*100)+'%'
    act('out').disabled=!engine||view.zoom<=.72
    act('in').disabled=!engine||view.zoom>=6
  }
  async function load(){
    if(loading||engine||destroyed)return
    loading=true
    try{
      const studio=await openStudio(signal.signal)
      if(destroyed)return
      if(!drawing||studio.members.size!==all.length||all.some(key=>!studio.members.has(key)))throw Error('Studio unavailable')
      engine=studio;failed=false
    }catch(error){
      if(destroyed)return
      failed=true;queued=false
    }finally{loading=false}
    sync();request();runQueued()
  }
  function camera(){
    if(view.manual)return [view.yaw,view.pitch]
    if(view.mode==='piece')return macroAngles(engine.parts[selected()])
    if(view.mode==='unit')return guidePose(g(),view.picked?selected():-1)
    if(view.picked&&view.time===1)return guidePose(-1,selected())
    const p=clamp((view.time-.20)*1.45,0,1)
    return [.54+.26*p,.145+.172*p]
  }
  function orient(){
    if(!view.manual){
      ;[view.yaw,view.pitch]=camera()
      view.manual=true
    }
  }
  function render(){
    if(!engine||destroyed||!near)return
    const began=performance.now()
    const pw=canvas.clientWidth,ph=canvas.clientHeight
    if(pw<=0||ph<=0)return
    const piece=view.mode==='piece',unit=view.mode==='unit'
    const fast=!high||view.play
    // Present at display resolution. The renderer integrates the subpixels
    // itself, without asking the compositor to minify an aliased bitmap.
    const dpr=clamp(window.devicePixelRatio||1,1,2.5)
    const limit=fast?motionBudget:2970000
    const scale=Math.min(dpr,fast?1.35:2.5,Math.sqrt(limit/(pw*ph)),16384/pw)
    const w=Math.max(1,Math.round(pw*scale)),h=Math.max(1,Math.round(ph*scale))
    const sampling=fast?1:w*h<=260000?4:w*h<=780000?3:2
    const index=selected()
    const thumbKey=(piece?'group':'part')+index+'@'+dpr
    if(lastThumb!==thumbKey&&thumb.clientWidth&&thumb.clientHeight){
      const [yaw,pitch]=piece?guidePose(g(),index):macroAngles(engine.parts[index])
      const ratio=Math.min(dpr,980/Math.max(thumb.clientWidth,thumb.clientHeight))
      const tw=Math.round(thumb.clientWidth*ratio),th=Math.round(thumb.clientHeight*ratio)
      thumb.width=tw;thumb.height=th
      const part=engine.render({width:tw,height:th,yaw,pitch,sampling:tw*th<90000?3:2,only:piece?-1:index,group:piece?g():-1,
        selected:piece?index:-1,time:1,padding:.055})
      thumb.getContext('2d').putImageData(new ImageData(part.image,tw,th),0,0)
      lastThumb=thumbKey
    }
    const [yaw,pitch]=camera()
    const time=piece?1:unit?(g()+view.local)/6:view.time
    frame=engine.render({width:w,height:h,yaw,pitch,sampling,zoom:view.zoom,time,x:view.x,y:view.y,
      group:unit?g():-1,only:piece?index:-1,selected:view.picked&&!piece?index:-1,
      padding:piece?.052:.028,focus:view.focus&&!piece})
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    drawing.putImageData(new ImageData(frame.image,w,h),0,0)
    // If a device misses several motion frames, trim only that temporary
    // pass. At rest the native-resolution antialiasing pass always returns.
    if(fast){
      const elapsed=performance.now()-began
      if(elapsed>35){
        if(++slowFrames>=3){
          motionBudget=Math.max(440000,Math.round(Math.min(motionBudget,w*h)*.81))
          slowFrames=0
        }
      }else slowFrames=0
    }
    const dot=$('.am-target')
    if(frame.anchor&&!piece&&view.picked){
      dot.hidden=false;dot.style.left=frame.anchor[0]*100+'%';dot.style.top=frame.anchor[1]*100+'%'
    }else dot.hidden=true
    const shadow=$('.am-shadow')
    shadow.hidden=unit||piece||view.zoom>1.01||view.focus||Math.abs(pitch)>.75
    if(!shadow.hidden){
      shadow.style.left=frame.foot[0]*100+'%'
      shadow.style.top=frame.foot[1]*100+'%'
      shadow.style.width=(frame.scale*220/scale)+'px'
    }
    canvas.classList.add('am-painted')
    $('.am-still').hidden=true
    meter()
  }
  function showStage(value){
    if(view.mode==='unit'){view.local=value;return false}
    view.time=value
    const key=value===0?'shMotor':guide[stageAt(value)]
    if(view.key===key&&view.item===0)return false
    view.key=key;view.item=0
    return true
  }
  function animate(now){
    af=0;clearTimeout(refresh)
    if(destroyed||!near||!engine)return
    if(view.play&&inview&&!document.hidden){
      const dt=last?Math.min(now-last,135):0
      last=now
      if(view.mode==='piece'){
        orient()
        view.yaw+=dt*.00062
      }else{
        const inc=view.mode==='unit'?dt/3000:dt/15700
        const value=clamp(modeTime()+inc*dir,0,1)
        if(showStage(value))sync()
        if((dir>0&&value===1)||(dir<0&&value===0)){dir*=-1;pause();sync()}
      }
    }
    try{render()}catch{engine=null;failed=true;view.play=0;$('.am-still').hidden=false;sync();return}
    if(view.play&&inview&&!document.hidden)af=requestAnimationFrame(animate)
  }
  function request(moving=false){
    if(destroyed)return
    clearTimeout(settle)
    high=!moving
    if(moving)settle=setTimeout(()=>request(),95)
    if(!af&&near&&engine)af=requestAnimationFrame(animate)
    // Some embedded viewers drop a pending frame when changing viewport.
    // Only recover a user-requested still, never run a hidden animation loop.
    if(!moving&&!view.play&&near&&engine){
      clearTimeout(refresh)
      refresh=setTimeout(()=>{
        if(!destroyed&&af&&near&&!view.play&&!document.hidden){
          cancelAnimationFrame(af);animate(performance.now())
        }
      },220)
    }
  }
  function pause(){
    view.play=0;last=0;queued=false
    high=true
  }
  function play(){
    if(!engine)return
    if(view.play)pause()
    else{
      if(modeTime()<=0)dir=1
      if(modeTime()>=1)dir=-1
      if(view.mode!=='piece'){view.picked=false;fit();showStage(modeTime())}
      view.play=1;last=0
    }
    sync();request()
  }
  function runQueued(){
    if(queued&&inview&&engine&&!reduced.matches){
      queued=false
      if(!view.play&&view.mode==='all'&&view.time===0)play()
    }
  }
  function fit(){view.zoom=1;view.x=view.y=0;view.focus=false}
  function pick(key,item=0,viaList=false){
    pause()
    if(!viaList)orient()
    view.key=key;view.item=item;view.picked=true
    if(viaList){
      fit();view.manual=false
      if(view.mode==='all')view.time=1
      if(view.mode==='unit')view.local=1
    }
    sync();request()
  }
  function switchMode(mode){
    pause();fit();view.manual=false
    view.mode=mode;view.picked=mode!=='piece'
    if(mode==='unit')view.local=1
    if(mode==='all')view.time=1
    if(matchMedia('(max-width: 820px)').matches)stage.scrollIntoView({block:'start',behavior:'instant'})
    sync();request()
  }
  function setTime(value,moving=false){
    pause()
    const v=clamp(value,0,1)
    showStage(v)
    view.picked=false
    if(view.focus)fit()
    dir=v>=1?-1:1
    sync();request(moving)
  }
  function zoom(factor,x=.5,y=.5){
    const before=view.zoom
    view.zoom=clamp(before*factor,.72,6)
    const mult=view.zoom/before
    view.x=clamp((x-.5)*(1-mult)+view.x*mult,-2.65,2.65)
    view.y=clamp((y-.5)*(1-mult)+view.y*mult,-2.65,2.65)
  }
  function moveCamera(dx,dy){
    orient()
    view.yaw+=dx;view.pitch=clamp(view.pitch+dy,-1.48,1.48)
  }
  function handle(cmd){
    if(cmd==='expand'){toggleExpanded();return}
    if(cmd==='motion'||cmd==='details'){
      pause();sync()
      if(expanded)toggleExpanded()
      if(cmd==='motion')actions.current.onMotion()
      else actions.current.onDetails()
      return
    }
    if(cmd==='static'){view.time=view.time?0:1;sync();return}
    if(cmd==='back'||cmd==='forth'){
      pick(all[(all.indexOf(view.key)+(cmd==='back'?-1:1)+all.length)%all.length],0,true);return
    }
    if(!engine)return
    if(cmd==='play'||cmd==='spin'){play();return}
    pause()
    if(cmd==='prev'||cmd==='next'){
      const v=modeTime()*6
      setTime((cmd==='prev'?Math.ceil(v-.0001)-1:Math.floor(v+.0001)+1)/6);return
    }
    if(cmd==='preview')cmd=view.mode==='piece'?'unit':'piece'
    if(cmd==='macro')cmd=view.mode==='piece'?'all':'piece'
    if(cmd==='showunit')cmd=view.mode==='unit'?'all':'unit'
    if(['piece','unit','all'].includes(cmd)){
      if(cmd!==view.mode)switchMode(cmd)
      else {view.picked=false;fit();sync();request()}
      return
    }
    if(cmd==='before'||cmd==='after'){
      const n=instances().length
      pick(view.key,(view.item+n+(cmd==='before'?-1:1))%n,true);return
    }
    if(cmd==='reset'){view=initial();dir=1}
    if(cmd==='fit'){fit();view.manual=false}
    if(cmd==='left'||cmd==='right')moveCamera(cmd==='left'?-.30:.30,0)
    if(cmd==='up'||cmd==='down')moveCamera(0,cmd==='up'?.17:-.17)
    if(cmd==='in'||cmd==='out'){
      if(cmd==='in'&&view.picked&&view.mode!=='piece'&&view.zoom===1)view.focus=true
      zoom(cmd==='in'?1.35:1/1.35)
    }
    sync();request(['left','right','up','down','in','out'].includes(cmd))
  }
  function coordinate(e){
    const b=canvas.getBoundingClientRect()
    return {x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height,px:e.clientX,py:e.clientY}
  }
  function pickAt(point){
    if(!frame)return -1
    const w=canvas.width,h=canvas.height,x=Math.floor(point.x*w),y=Math.floor(point.y*h)
    if(x<0||y<0||x>=w||y>=h)return -1
    const hit=frame.mask[x+y*w]
    if(hit)return hit-1
    const radius=Math.ceil(w/canvas.clientWidth*6)
    for(let i=1;i<=radius;i++){
      for(let j=0;j<16;j++){
        const a=Math.round(x+Math.cos(j*Math.PI/8)*i),b=Math.round(y+Math.sin(j*Math.PI/8)*i)
        if(a>=0&&a<w&&b>=0&&b<h&&frame.mask[a+b*w])return frame.mask[a+b*w]-1
      }
    }
    return -1
  }
  function down(e){
    if(!engine||e.target!==canvas||e.button!==0)return
    const p=coordinate(e)
    pointers.set(e.pointerId,p);canvas.setPointerCapture(e.pointerId)
    canvas.focus({preventScroll:true});$('.am-tip').hidden=true
    if(pointers.size===1){
      wasPinch=false;drag={p,travel:0}
    }else wasPinch=true
    pause();sync()
  }
  function pointerMove(e){
    if(!engine||e.target!==canvas)return
    const p=coordinate(e),prev=pointers.get(e.pointerId)
    if(!prev){
      if(e.pointerType!=='mouse'||view.mode==='piece')return
      const id=pickAt(p)
      const tip=$('.am-tip')
      tip.hidden=id<0
      canvas.classList.toggle('am-hover',id>=0)
      if(id>=0){
        const part=engine.parts[id],group=engine.members.get(part.id)
        tip.textContent=title(part.id)+(group.length>1?' · '+(group.indexOf(id)+1)+'/'+group.length:'')
        tip.style.left=clamp(p.x*canvas.clientWidth+12,6,canvas.clientWidth-tip.offsetWidth-8)+'px'
        tip.style.top=clamp(p.y*canvas.clientHeight-41,4,canvas.clientHeight-40)+'px'
      }
      return
    }
    if(pointers.size===2){
      const other=[...pointers].find(([i])=>i!==e.pointerId)[1]
      const old=Math.hypot(prev.px-other.px,prev.py-other.py)
      const next=Math.hypot(p.px-other.px,p.py-other.py)
      if(old>2)zoom(next/old,(p.x+other.x)/2,(p.y+other.y)/2)
      view.x=clamp(view.x+(p.x-prev.x)/2,-2.6,2.6)
      view.y=clamp(view.y+(p.y-prev.y)/2,-2.6,2.6)
    }else if(drag){
      drag.travel+=Math.hypot(p.px-prev.px,p.py-prev.py)
      if(e.shiftKey){
        view.x=clamp(view.x+p.x-prev.x,-2.6,2.6)
        view.y=clamp(view.y+p.y-prev.y,-2.6,2.6)
      }else moveCamera((prev.x-p.x)*4.2,(p.y-prev.y)*2.45)
    }
    pointers.set(e.pointerId,p);request(true)
  }
  function finish(e){
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(pointers.size===0){
      if(e.type==='pointerup'&&drag&&drag.travel<5&&!wasPinch&&view.mode!=='piece'){
        const id=pickAt(coordinate(e))
        if(id>=0){
          const part=engine.parts[id]
          pick(part.id,engine.members.get(part.id).indexOf(id))
        }else {view.picked=false;sync()}
      }
      const moved=wasPinch||drag?.travel>=5
      drag=null;request(moved)
    }
  }
  function setExpandedLabels(){
    const btn=act('expand')
    btn.innerHTML=ico(expanded?'close':'expand')
    btn.title=expanded?t('Свернуть','Exit expanded view'):t('На весь экран','Expand viewer')
    btn.setAttribute('aria-label',btn.title)
    btn.setAttribute('aria-pressed',String(expanded))
  }
  function toggleExpanded(){
    expanded=!expanded
    root.classList.toggle('am-large',expanded)
    if(expanded){
      focusedBefore=document.activeElement;oldOverflow=document.body.style.overflow
      document.body.style.overflow='hidden'
      hiddenNodes=[...root.parentElement.children].filter(el=>el!==root&&!el.inert)
      hiddenNodes.forEach(el=>el.inert=true)
      root.setAttribute('role','dialog');root.setAttribute('aria-modal','true')
      root.scrollTop=0;act('expand').focus({preventScroll:true})
    }else{
      hiddenNodes.forEach(el=>el.inert=false);hiddenNodes=[]
      document.body.style.overflow=oldOverflow
      root.removeAttribute('role');root.removeAttribute('aria-modal')
      focusedBefore?.focus({preventScroll:true})
    }
    setExpandedLabels();lastThumb=null;request()
  }
  function keydown(e){
    if(e.key==='Escape'){
      if(expanded){e.preventDefault();toggleExpanded()}
      else if(e.target===canvas&&view.mode!=='all'){e.preventDefault();handle('all')}
      return
    }
    if(expanded&&e.key==='Tab'){
      const nodes=[...root.querySelectorAll('button:not(:disabled),select,input:enabled,[tabindex="0"]')].filter(el=>el.getClientRects().length)
      if(!nodes.length)return
      const first=nodes[0],end=nodes.at(-1)
      if(e.target===end&&!e.shiftKey||e.target===first&&e.shiftKey){e.preventDefault();(e.shiftKey?end:first).focus()}
    }
    if(e.target!==canvas||e.altKey||e.metaKey||e.ctrlKey)return
    const map={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out',
      Home:'reset','0':'fit',' ':'play',Enter:'play','[':'prev',']':'next'}
    if(map[e.key]){e.preventDefault();handle(map[e.key])}
  }
  const on=(el,type,fn,extra={})=>el.addEventListener(type,fn,{signal:signal.signal,...extra})
  on(root,'click',e=>{const key=e.target.closest('button[data-act]')?.dataset.act;if(key)handle(key)})
  on(root,'change',e=>{if(e.target.matches('.am-list'))pick(e.target.value,0,true)})
  on(root,'input',e=>{if(e.target.id==='am-range')setTime(+e.target.value/600,true)})
  on(root,'keydown',keydown)
  on(root,'pointerdown',down);on(root,'pointermove',pointerMove)
  for(const end of ['pointerup','pointercancel','lostpointercapture'])on(root,end,finish)
  on(root,'pointerout',e=>{if(e.target===canvas)$('.am-tip').hidden=true})
  on(root,'wheel',e=>{
    if(e.target!==canvas||!engine||(!expanded&&document.activeElement!==canvas)||e.ctrlKey||e.metaKey)return
    if(!expanded&&(view.zoom<=.72&&e.deltaY>0||view.zoom>=6&&e.deltaY<0))return
    e.preventDefault()
    pause()
    const p=coordinate(e)
    zoom(Math.exp(-clamp(e.deltaY,-90,90)*.0027),p.x,p.y)
    sync();request(true)
  },{passive:false})
  on(root,'ax12-intro',()=>{if(!reduced.matches){queued=true;runQueued()}load()})
  on(document,'visibilitychange',()=>{last=0;if(!document.hidden)request()})
  on(reduced,'change',()=>{if(reduced.matches){pause();sync();request()}})
  template()
  ob=new IntersectionObserver(([entry])=>{
    near=entry.isIntersecting
    if(near){load();request()}else last=0
  },{rootMargin:'290px 0px'})
  ob.observe(root)
  const active=new IntersectionObserver(([entry])=>{
    inview=entry.isIntersecting
    last=0
    if(inview){runQueued();request()}
  },{threshold:.14})
  active.observe($('.am-stage'))
  return {
    language(next){
      if(en===next)return
      active.disconnect();en=next;template();active.observe(stage)
    },
    destroy(){
      destroyed=true
      if(expanded)toggleExpanded()
      signal.abort();ob.disconnect();active.disconnect();ro.disconnect()
      if(af)cancelAnimationFrame(af)
      clearTimeout(settle);clearTimeout(refresh);engine=null;frame=null
    }
  }
}
