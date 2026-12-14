/* AXIOM • shared scene surface. Numeric selection and commercial
 * calculations remain in engineering.js and the site's own calculator. */
const clamp=(v,low,high)=>Math.min(high,Math.max(low,v))
const phases=[
  ['Подвод','Захват','Перенос','Укладка','Возврат'],
  ['Approach','Grip','Transfer','Place','Retract']
]
const icon={
  out:'M4 12h16',add:'M4 12h16M12 4v16',reset:'M4 9a8.4 8.4 0 1 1 1 9M4 3v6h6',
  pause:'M8 5v14m8-14v14',play:'M7 4l12 8-12 8Z',
  left:'M9 4 5 8l4 4M5 8h8c5 0 8 1.5 8 5s-3 5-8 5h-2',
  right:'m15 4 4 4-4 4m4-4h-8c-5 0-8 1.5-8 5s3 5 8 5h2'
}
function surface(root,initial){
  const machine=root.querySelector('.cell-bay'),canvas=machine.querySelector('canvas')
  const ctx=canvas.getContext('2d'),timeline=root.querySelector('.cell-scrub')
  const motion=initial.kind==='motion',preview=initial.kind==='preview'
  const selection=initial.kind==='design'
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const abort=new AbortController(),on=(el,event,fn,options={})=>el.addEventListener(event,fn,{...options,signal:abort.signal})
  let opts=initial,renderer,loading=false,failed=false,disposed=false,near=false,visible=false
  let play=motion&&!reduced.matches,yaw=motion?.46:preview?.33:.19,pitch=motion?.158:.165
  let zoom=1,progress=.25,dirty=true,raf=0,last=0,settle=0,low=false,drag=null,limit=490000
  const text=(ru,en)=>opts.en?en:ru
  const el=selector=>root.querySelector(selector)
  function controls(){
    if(failed&&!selection){
      machine.removeAttribute('tabindex')
      machine.setAttribute('aria-label',motion?text('Статичные виды AX-12','AX-12 still views'):machine.querySelector('.cell-corner').textContent)
    }
    if(!motion)return
    const btn=el('[data-cell="pause"]')
    btn.setAttribute('aria-pressed',String(play))
    btn.querySelector('path').setAttribute('d',icon[play?'pause':'play'])
    btn.querySelector('span').textContent=play?text('Пауза','Pause'):text('Пуск','Play')
    for(const name of ['left','right','add','out']){
      el('[data-cell="'+name+'"]').disabled=failed||name==='add'&&zoom>=1.72||name==='out'&&zoom<=.76
    }
    el('.cell-hint').textContent=failed?text('Статичные виды · выберите момент ползунком','Still views · use the timeline'):
      text('Тяните, чтобы повернуть. Нажмите для паузы.','Drag to orbit. Tap to pause.')
  }
  function counter(phase){
    if(!motion)return
    const label=phases[+opts.en][phase],percent=Math.round(progress*100)
    el('.cell-phase').textContent=label
    timeline.value=Math.round(progress*1000)
    timeline.setAttribute('aria-valuetext',label+' · '+percent+'%')
    timeline.style.setProperty('--cell-head',progress*100+'%')
    el('.cell-count').textContent=percent+'%'
  }
  function fallback(){
    if(!motion)return
    const v=progress*2%1
    const phase=v<.155?0:v<.23?1:v<.77?2:v<.845?3:4
    const seq=progress%1<.5?[0,1,2,3,4]:[4,3,2,1,0]
    const img=el('.cell-still')
    const name='./cell/cycle-'+seq[phase]+'.webp'
    if(img.getAttribute('src')!==name)img.setAttribute('src',name)
    counter(phase)
  }
  function fail(){
    failed=true;play=false;renderer=null
    machine.dataset.state='still';controls();fallback()
  }
  function load(){
    if(loading||failed||renderer||disposed)return
    if(!ctx||typeof WebAssembly==='undefined'){fail();return}
    loading=true
    import('./projector.js?v=1').then(lib=>lib.openCell()).then(engine=>{
      if(disposed)return
      renderer=engine
      controls();schedule()
    }).catch(()=>{if(!disposed)fail()}).finally(()=>loading=false)
  }
  function shade(x,y,w,h,a){
    ctx.save()
    ctx.translate(x,y);ctx.scale(w,h)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'rgba(3,5,9,'+a+')')
    g.addColorStop(.57,'rgba(2,4,7,'+a*.74+')')
    g.addColorStop(1,'rgba(2,4,7,0)')
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  function paint(){
    const start=performance.now(),pw=canvas.clientWidth,ph=canvas.clientHeight
    if(!pw||!ph)return
    const fast=play||low
    const dpr=clamp(window.devicePixelRatio||1,1,2.25)
    const ratio=Math.min(fast?Math.max(1.38,dpr):dpr,Math.sqrt((fast?limit:1590000)/(pw*ph)),4096/pw)
    const width=Math.max(1,Math.round(pw*ratio)),height=Math.max(1,Math.round(ph*ratio))
    const sampling=fast?(width*height<190000&&limit>350000?2:1):width*height<390000?3:2
    const scene=renderer.render({width,height,sampling,motion,preview,progress,model:opts.model,
      tool:opts.tool,yaw,pitch,zoom,extension:opts.distance/opts.maxReach})
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    ctx.putImageData(new ImageData(scene.pixels,width,height),0,0)
    // Contact patches follow the base, the two nests and the lifted component.
    ctx.globalCompositeOperation='destination-over'
    for(const [x,y,w,h,a] of scene.shadows){
      shade(x,y,w,h*1.17,Math.min(.99,a))
      shade(x+w*.27,y-h*.13,w*1.74,h*1.42,a*.52)
    }
    ctx.globalCompositeOperation='source-over'
    if(selection){
      machine.style.setProperty('--target-x',clamp(scene.target[0]*100/width,7,93)+'%')
      machine.style.setProperty('--target-y',clamp((scene.target[1]-scene.k*9)*100/height,45,90)+'%')
    }
    if(motion)counter(scene.phase)
    if(machine.dataset.state!=='ready')machine.dataset.state='ready'
    if(fast&&performance.now()-start>40)limit=Math.max(230000,limit*.87)
  }
  function frame(now){
    raf=0
    if(disposed||document.hidden||!visible)return
    if(!renderer&&!failed)return
    if(play){
      if(last&&now-last<29){raf=requestAnimationFrame(frame);return}
      if(last)progress=(progress+Math.min(now-last,170)/12400)%1
      last=now
    }
    if(renderer){try{paint()}catch{fail()}}else fallback()
    dirty=false
    if(play)raf=requestAnimationFrame(frame)
  }
  function schedule(moving=false){
    dirty=true
    clearTimeout(settle)
    low=moving
    if(moving)settle=setTimeout(()=>schedule(false),108)
    if(!raf&&!disposed&&visible&&!document.hidden)raf=requestAnimationFrame(frame)
  }
  // Commit discrete user selections before the next composite. A queued
  // animation frame may be deferred during a dialog or tab transition; an
  // old tool must never remain paired with the new label and price.
  function syncViewport(){
    const box=machine.getBoundingClientRect()
    visible=!!(box.width&&box.height&&box.bottom>0&&box.top<window.innerHeight)
    if(visible&&!renderer&&!failed)load()
    return box
  }
  function commitStill(){
    if(disposed||failed)return
    const box=syncViewport()
    if(!renderer)return
    clearTimeout(settle);cancelAnimationFrame(raf);raf=0
    if(!visible){
      machine.dataset.state='pending';dirty=true
      return
    }
    low=box.width*box.height*Math.min(2,window.devicePixelRatio||1)**2>300000
    try{paint()}catch{fail()}
    dirty=false
    if(low)settle=setTimeout(()=>schedule(false),108)
  }
  function command(cmd){
    if(cmd==='pause'){
      play=!play;last=0
    }else if(cmd==='reset'){
      play=false;zoom=1;progress=.25;last=0
      yaw=motion?.46:preview?.33:.19;pitch=motion?.158:.165
    }else if(!failed){
      if(cmd==='left')yaw-=.26
      if(cmd==='right')yaw+=.26
      if(cmd==='up'||cmd==='down')pitch=clamp(pitch+(cmd==='up'?.045:-.045),.052,.32)
      if(cmd==='add'||cmd==='out')zoom=clamp(zoom*(cmd==='add'?1.16:1/1.16),.76,1.72)
    }
    controls()
    if(preview)commitStill()
    else {syncViewport();schedule(cmd!=='pause'&&cmd!=='reset')}
  }
  on(root,'click',e=>{
    const btn=e.target.closest('[data-cell]')
    if(btn)command(btn.dataset.cell)
  })
  on(machine,'keydown',e=>{
    if(e.target!==machine||e.ctrlKey||e.metaKey||e.altKey)return
    const cmd=({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
      Home:'reset','=':'add','+':'add','-':'out',Enter:motion?'pause':null,' ':motion?'pause':null})[e.key]
    if(cmd){e.preventDefault();command(cmd)}
  })
  on(machine,'pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||e.target.closest('button'))return
    syncViewport()
    if(!selection)machine.focus({preventScroll:true})
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,distance:opts.distance,moved:false}
    machine.setPointerCapture(e.pointerId)
  })
  on(machine,'pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    drag.moved=true
    if(selection){
      const d=drag.distance+dx*3100/(machine.clientWidth*.80)
      opts.onDistance(clamp(Math.round(d/25)*25,300,3400))
    }else if(!failed){
      yaw=drag.yaw+dx*4.8/machine.clientWidth
      pitch=clamp(drag.pitch+dy*.45/machine.clientHeight,.052,.32)
      schedule(true)
    }
  })
  const finish=e=>{
    if(!drag||drag.id!==e.pointerId)return
    if(motion&&!drag.moved&&e.type==='pointerup')command('pause')
    else if(drag.moved){
      if(!motion&&!failed)commitStill()
      else schedule()
    }
    drag=null
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(machine,name,finish)
  if(motion)on(timeline,'input',()=>{
    play=false;last=0;progress=+timeline.value/1000;syncViewport();controls();schedule(true)
  })
  on(reduced,'change',()=>{if(reduced.matches){play=false;last=0;controls();schedule()}})
  on(document,'visibilitychange',()=>{last=0;if(!document.hidden&&(play||dirty))schedule()})
  const resize=new ResizeObserver(()=>{if(near)schedule()})
  // A scroll plus a modal close may queue leave and enter in one batch.
  // Consume the final event, not the stale edge at the start of the batch.
  const around=new IntersectionObserver(entries=>{
    near=entries[entries.length-1].isIntersecting
    if(near)load()
  },{rootMargin:'200px 0px'})
  const inView=new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting
    last=0
    if(visible){load();schedule()}
  })
  around.observe(machine);inView.observe(machine);resize.observe(machine)
  controls()
  return {
    change(next){
      const old=opts;opts=next
      if(failed||old.en!==opts.en)controls()
      if(old.model!==opts.model||old.tool!==opts.tool){commitStill();return}
      if(old.distance!==opts.distance||old.maxReach!==opts.maxReach||old.en!==opts.en){
        if(old.distance!==opts.distance)syncViewport()
        schedule(!!drag||old.distance!==opts.distance)
      }
    },
    dispose(){
      disposed=true;abort.abort();resize.disconnect();around.disconnect();inView.disconnect()
      cancelAnimationFrame(raf);clearTimeout(settle);renderer=null
    }
  }
}

export function cellControls(React,db,RobotPhoto){
  const h=React.createElement,{useRef,useLayoutEffect}=React
  const svg=name=>h('svg',{width:20,height:20,viewBox:'0 0 24 24','aria-hidden':true},
    h('path',{d:icon[name],stroke:'currentColor',fill:'none',strokeWidth:1.65,strokeLinecap:'round',strokeLinejoin:'round'}))
  function useScene(props){
    const root=useRef(null),ref=useRef(null)
    useLayoutEffect(()=>{
      ref.current=surface(root.current,props)
      return ()=>{ref.current.dispose();ref.current=null}
    },[])
    useLayoutEffect(()=>ref.current.change(props))
    return root
  }
  function Drawing({distance,maxReach,onDistance,ok,model,t,en,tool}){
    const root=useScene({kind:'design',model,distance,maxReach,onDistance,en,tool})
    return h('div',{ref:root,className:'cell-design'+(!ok?' cell-mismatch':'')},
      h('div',{className:'cell-bay ax-drawing','aria-hidden':true},
        h('div',{className:'cell-still'},h(RobotPhoto,{id:model})),
        h('canvas',null),
        h('div',{className:'cell-corner'},db.names[model]),
        h('div',{className:'cell-cap'},t('Радиус ','Reach '),maxReach.toLocaleString(en?'en-US':'ru-RU'),t(' мм',' mm')),
        h('div',{className:'ax-pick'})),
      h('div',{className:'cell-gauge','aria-hidden':true},
        h('div',{className:'cell-limit',style:{width:(maxReach-300)/31+'%'}}),
        h('div',{className:'cell-required',style:{left:(distance-300)/31+'%'}})))
  }
  function ToolPreview({en,model,tool,cells}){
    const t=(ru,eng)=>en?eng:ru
    const root=useScene({kind:'preview',model,tool,en})
    return h('div',{className:'cell-config',ref:root},
      h('div',{className:'cell-bay cell-cell',tabIndex:0,role:'group',
        'aria-label':db.names[model]+' · '+db.copy(en).tools[tool]+'. '+t('Стрелки вращают. Home возвращает исходный вид.','Arrow keys rotate. Home resets the view.')},
        h('div',{className:'cell-still'},h(RobotPhoto,{id:model})),
        h('canvas',{'aria-hidden':true}),
        h('div',{className:'cell-corner'},db.names[model]),
        h('div',{className:'cell-cap'},t('Ячейка','Cell')+' 1 / '+cells)),
      h('div',{className:'cell-orbit'},
        h('span',null,t('Тяните, чтобы повернуть','Drag to rotate')),
        h('button',{type:'button','data-cell':'left','aria-label':t('Повернуть ячейку влево','Rotate cell left')},svg('left')),
        h('button',{type:'button','data-cell':'reset','aria-label':t('Сбросить вид ячейки','Reset cell view')},svg('reset')),
        h('button',{type:'button','data-cell':'right','aria-label':t('Повернуть ячейку вправо','Rotate cell right')},svg('right'))))
  }
  function Motion({en}){
    const root=useScene({kind:'motion',model:0,tool:0,en})
    const t=(ru,eng)=>en?eng:ru
    const control=(name,ru,eng,show=false)=>h('button',{type:'button','data-cell':name,
      'aria-label':t(ru,eng),title:t(ru,eng)},svg(name),show&&h('span',null,t(ru,eng)))
    return h('div',{ref:root,className:'cell-motion'},
      h('h3',null,t('Движение манипулятора','Robot motion')),
      h('div',{className:'cell-bay viewer',tabIndex:0,role:'group',
        'aria-label':t('3D-модель AX-12. Стрелки для вращения, плюс и минус для масштаба, пробел для паузы, Home для сброса.','AX-12 3D viewer. Arrows rotate, plus and minus zoom, Space pauses and Home resets.')},
        h('img',{className:'cell-still',src:'./cell/cycle-2.webp',alt:'AX-12'}),
        h('canvas',{'aria-hidden':true}),
        h('div',{className:'cell-corner'},'AX-12'),
        h('div',{className:'cell-cap cell-phase'},t('Перенос','Transfer'))),
      h('div',{className:'cell-timeline'},
        h('input',{type:'range',min:0,max:1000,step:1,defaultValue:250,className:'cell-scrub','aria-label':t('Ход цикла','Cycle position')}),
        h('output',{className:'cell-count','aria-live':'off'},'25%')),
      h('div',{className:'ax-view-controls'},
        control('pause','Пуск / пауза','Play / pause',true),
        control('left','Влево','Left'),control('right','Вправо','Right'),
        control('out','Отдалить','Zoom out'),control('add','Приблизить','Zoom in'),
        control('reset','Исходный вид','Reset view')),
      h('p',{className:'cell-hint'}))
  }
  return {Drawing,ToolPreview,Motion}
}
