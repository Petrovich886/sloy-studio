/* View components share the original catalogue, pricing and configuration state. */
export function selectModel(db,job,part,fixture,distance){
  const load=Math.round((part+fixture)*100)/100
  const pool=db.names.map((name,id)=>({id,name,load:db.payload[id],reach:db.reach[id],price:db.price[id],job:db.job[id]}))
    .filter(item=>item.job===job)
  const matches=pool.filter(item=>item.load>=load&&item.reach>=distance)
    .sort((a,b)=>a.price-b.price||a.reach-b.reach||a.id-b.id)
  const closest=pool.slice().sort((a,b)=>
    Math.max(0,load/a.load-1)+Math.max(0,distance/a.reach-1)
    -Math.max(0,load/b.load-1)-Math.max(0,distance/b.reach-1))[0]
  return {load,matches,closest}
}

export function scenarioUrl(base,{model,tool,cells,savings,horizon,language}){
  const url=new URL(base)
  url.search=new URLSearchParams({page:'solutions',m:model,tool,n:cells,save:savings}).toString()
  if(Number.isInteger(horizon)&&horizon>=0&&horizon<=60)url.searchParams.set('months',horizon)
  if(language==='en'||language==='ru')url.searchParams.set('lang',language)
  url.hash='calc'
  return url.href
}
export function readScenario(params,db){
  const model=Number(params.get('m')??2)
  if(!Number.isInteger(model)||!db.names[model])return null
  const cells=Number(params.get('n')??1)
  const tool=Number(params.get('tool')??db.tools[model][0])
  const amount=Number(params.get('save')??350)
  return {
    model,
    cells:Number.isInteger(cells)&&cells>=1&&cells<=10?cells:1,
    tool:db.tools[model].includes(tool)?tool:db.tools[model][0],
    savings:Number.isFinite(amount)&&amount>=0&&amount<=1000000?Math.round(amount*1000)/1000:350
  }

}

export function engineering(React,db){
  const h=React.createElement,{useState,useRef,useEffect,useLayoutEffect}=React
  const pref='axiom:estimates:v1'
  const txt=en=>(ru,eng)=>en?eng:ru
  const fmt=(v,en,dec=1)=>new Intl.NumberFormat(en?'en-US':'ru-RU',{maximumFractionDigits:dec}).format(v)
  const number=v=>Number.isFinite(+v)&&v!==''?+v:null
  const bounded=(v,min,max)=>Math.min(max,Math.max(min,v))
  const chevron=h('svg',{viewBox:'0 0 24 24','aria-hidden':true,width:20,height:20},
    h('path',{d:'M5 19 19 5M5 5h14v14',stroke:'currentColor',fill:'none',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round'}))
  const arrow=h('svg',{viewBox:'0 0 24 24','aria-hidden':true,width:20,height:20},
    h('path',{d:'M3 12h17m-7-7 7 7-7 7',stroke:'currentColor',fill:'none',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round'}))
  const text=(x,y,v,props={})=>h('text',{x,y,...props},v)
  const segment=(x1,y1,x2,y2,props)=>h('line',{x1,y1,x2,y2,...props})
  function HeroPins({en,onDetail}){
    const t=txt(en),wrap=useRef(null),[dots,setDots]=useState([]),[chosen,setChosen]=useState(-1)
    const data=[
      [.36,.492,t('Захват','Gripper'),t('В нагрузку входят деталь, захват и переходник.','Include the part, gripper and adapter in the payload.')],
      [.879,.182,t('Вылет до 2 850 мм','Reach up to 2,850 mm'),t('Сравните радиус обслуживания с габаритами участка.','Compare the working radius with your floor plan.')],
      [.8,.68,t('Шесть осей','Six axes'),t('Запястье разворачивает короб при укладке следующего слоя.','The wrist rotates cartons for the next pallet layer.')],
      [.56,.21,t('Повторяемость ±0,06 мм','Repeatability ±0.06 mm'),t('Показывает, насколько близко робот возвращается в одну и ту же точку.','Describes how closely the robot returns to the same position.')]
    ]
    useLayoutEffect(()=>{
      const el=wrap.current,parent=el.closest('main'),photo=parent.querySelector('.photo'),copy=parent.querySelector('.copy')
      if(!photo)return
      const update=()=>{
        const style=getComputedStyle(photo),scale=Math.max(photo.offsetWidth/1672,photo.offsetHeight/941)
        const originX=photo.offsetLeft+(photo.offsetWidth-1672*scale)*parseFloat(style.backgroundPositionX)/100
        const originY=photo.offsetTop+(photo.offsetHeight-941*scale)*parseFloat(style.backgroundPositionY)/100
        const width=parent.clientWidth,height=parent.clientHeight
        setDots(data.map(([u,v],i)=>{
          const x=originX+1672*scale*u,y=originY+941*scale*v
          const covered=x<copy.offsetLeft+copy.offsetWidth+18&&y<copy.offsetTop+copy.offsetHeight+25
          const top=y>height*.54
          return {x,y,top,openX:bounded(x-122,16,width-260),visible:!covered&&x>=28&&x<width-27&&y>35&&y<height-85&&!(width<700&&(i===0||i===3))}
        }))
      }
      const ro=new ResizeObserver(update)
      ro.observe(parent);ro.observe(copy);ro.observe(photo);update()
      window.addEventListener('resize',update)
      const outside=e=>{if(!el.contains(e.target))setChosen(-1)}
      document.addEventListener('pointerdown',outside)
      return ()=>{ro.disconnect();window.removeEventListener('resize',update);document.removeEventListener('pointerdown',outside)}
    },[en])
    const active=dots[chosen]
    return h('div',{className:'ax-hotspots',ref:wrap,onKeyDown:e=>{
      if(e.key==='Escape'){wrap.current.querySelector('[aria-expanded=true]')?.focus();setChosen(-1)}
    }},
      dots.map(({x,y,visible},k)=>visible&&h('button',{key:k,type:'button',className:'ax-pin',style:{left:x,top:y},
        'aria-label':'AX-210 · '+data[k][2],'aria-expanded':chosen===k,onClick:()=>setChosen(chosen===k?-1:k)},
        h('span',{'aria-hidden':true},chosen===k?'−':'+'))),
      active?.visible&&h('div',{className:'ax-annotation',style:{left:active.openX,top:active.top?'auto':active.y+33,bottom:active.top?'calc(100% - '+active.y+'px + 32px)':'auto'}},
        h('b',null,data[chosen][2]),h('p',null,data[chosen][3]),
        h('button',{className:'bare',onClick:onDetail},t('Открыть AX-210','Explore AX-210'),chevron)))
  }
  function Joint({x,y,r}){
    return h('g',{transform:'translate('+x+' '+y+')'},
      h('circle',{r,fill:'url(#ax-metal)',stroke:'#5c6975',strokeWidth:2}),
      h('circle',{r:r*.74,fill:'#262e36',stroke:'#10151b',strokeWidth:2}),
      h('circle',{r:r*.53,fill:'url(#ax-metal)',stroke:'#b5bec6'}),
      Array.from({length:8},(_,i)=>h('circle',{key:i,cx:r*.85*Math.cos(i*Math.PI/4),cy:r*.85*Math.sin(i*Math.PI/4),r:1.8,fill:'#151a20'})))
  }
  function Boom({a,b,size}){
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)*180/Math.PI
    return h('g',{transform:'translate('+a.join(' ')+') rotate('+angle+')'},
      h('path',{d:'M0 '+(-size)+'L'+l+' '+(-size*.72)+'V'+(size*.72)+'L0 '+size+'Z',fill:'url(#ax-paint)',stroke:'#e96125',strokeWidth:1.3}),
      segment(8,-size*.63,l-8,-size*.41,{stroke:'#ffc27d',strokeWidth:1.6}),
      segment(12,size*.39,l-11,size*.33,{stroke:'#9c3106',strokeWidth:2}),
      l>95&&h('rect',{x:l*.35,y:-size*.26,width:l*.37,height:size*.55,rx:2,fill:'#292f36'}))
  }
  function Drawing({distance,maxReach,onDistance,ok,model,t}){
    const svg=useRef(null),drag=useRef(false)
    const k=548/3400,base=[90,282],tip=[90+Math.min(distance,maxReach)*k,238]
    const target=90+distance*k,limit=90+maxReach*k
    const dx=tip[0]-base[0],dy=tip[1]-base[1],span=Math.hypot(dx,dy)
    const height=Math.sqrt(Math.max(0,((maxReach*k)**2+dy**2-span**2)/4))
    const joint=[(base[0]+tip[0])/2+dy*height/span,(base[1]+tip[1])/2-dx*height/span]
    const active=ok?'#ff7536':'#ffd49b'
    const change=e=>{
      const m=svg.current.getScreenCTM()
      if(!m)return
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse())
      onDistance(bounded(Math.round((point.x-90)/k/25)*25,300,3400))
    }
    return h('svg',{className:'ax-drawing',ref:svg,viewBox:'0 0 700 394','aria-hidden':true},
      h('defs',null,
        h('pattern',{id:'ax-grid',width:24,height:24,patternUnits:'userSpaceOnUse'},h('path',{d:'M0 24V0H24',fill:'none',stroke:'#a1bfda',strokeOpacity:.16,strokeWidth:.7})),
        h('linearGradient',{id:'ax-paint',x2:'0%',y2:'100%'},['#ffae5d','#ff6728','#e14d12','#a12e05'].map((c,i)=>h('stop',{key:i,offset:[0,.27,.78,1][i],stopColor:c}))),
        h('linearGradient',{id:'ax-metal',x2:'100%',y2:'40%'},['#46505b','#c4cbd2','#6e7a87','#313d47'].map((c,i)=>h('stop',{key:i,offset:[0,.35,.65,1][i],stopColor:c})))),
      h('rect',{width:700,height:394,fill:'url(#ax-grid)'}),
      h('path',{d:'M90 282V'+(282-maxReach*k)+' A'+maxReach*k+' '+maxReach*k+' 0 0 1 '+limit+' 282 Z',fill:'#ff7738',fillOpacity:.045,stroke:'#ff8a55',strokeOpacity:.55,strokeDasharray:'5 7'}),
      segment(limit,32,limit,316,{stroke:'#f99061',strokeDasharray:'4 6',opacity:.72}),
      text(bounded(limit+10,90,536),28,'R '+maxReach,{fill:'#ff9b68',className:'ax-anno'}),
      segment(25,317,675,317,{stroke:'#939fab',strokeWidth:1}),
      Array.from({length:27},(_,i)=>segment(25+i*25,317,15+i*25,327,{key:i,stroke:'#9baab8',opacity:.5})),
      h('g',null,
        h('path',{d:'M43 314L54 287 75 274H104L125 286 135 314Z',fill:'url(#ax-paint)',stroke:'#ec804d'}),
        h('rect',{x:35,y:305,width:111,height:12,rx:3,fill:'url(#ax-metal)'}),
        h(Boom,{a:base,b:joint,size:24}),h(Boom,{a:joint,b:tip,size:18}),
        h('path',{d:'M'+base.join(' ')+' Q'+[joint[0]-40,joint[1]-55].join(' ')+' '+joint.join(' ')+' T'+tip.join(' '),fill:'none',stroke:'#050607',strokeWidth:6,opacity:.8}),
        h(Joint,{x:base[0],y:base[1],r:26}),h(Joint,{x:joint[0],y:joint[1],r:22}),
        h('rect',{x:tip[0]-9,y:tip[1],width:18,height:29,fill:'url(#ax-metal)'}),
        h(Joint,{x:tip[0],y:tip[1],r:16}),
        h('path',{d:'M'+(tip[0]-25)+' 286V267H'+(tip[0]+25)+'V286',stroke:'#bbc5cb',fill:'none',strokeWidth:6})),
      segment(target,222,target,363,{stroke:active,strokeDasharray:'3 5',opacity:.8}),
      h('g',{className:'ax-pick',onPointerDown:e=>{drag.current=true;e.currentTarget.setPointerCapture(e.pointerId);change(e)},
        onPointerMove:e=>{if(drag.current)change(e)},onPointerUp:()=>{drag.current=false},onLostPointerCapture:()=>{drag.current=false}},
        h('rect',{x:target-32,y:265,width:64,height:58,fill:'transparent'}),
        h('rect',{x:target-20,y:277,width:40,height:39,rx:3,fill:'#a5b6ca',fillOpacity:.28,stroke:active,strokeWidth:2}),
        h('path',{d:'M'+(target-4)+' 291l-6 5 6 5m8 0 6-5-6-5',stroke:'#fff',fill:'none',strokeWidth:2})),
      segment(90,333,90,362,{stroke:'#aeb6bd'}),
      segment(90,349,target,349,{stroke:active,strokeWidth:1.5}),
      h('path',{d:'M90 349l9 -4v8Z M'+target+' 349l-9 -4v8Z',fill:active}),
      text(Math.max(117,(90+target)/2),381,distance+t(' мм',' mm'),{textAnchor:'middle',fill:'#eee',className:'ax-anno'}))
  }
  // In the four original studio tiles the horizontal cut is ~70 px too low.
  // Only change the viewport: no resampling or re-encoding of the photography.
  function RobotPhoto({id,alt}){
    const split=id===2||id===3
    const tile=(i,y,edge=false)=>h('image',{href:'./r'+i+'.webp',x:edge?-25:0,y,width:edge?677:627,height:627,preserveAspectRatio:'none'})
    if(id>=4)return h('img',{loading:'lazy',src:'./r'+id+'.webp',alt:alt||''})
    return h('svg',{className:'ax-portrait',viewBox:split?'-25 0 677 677':'36 1 554 554',
      'aria-hidden':!alt,role:alt?'img':undefined,'aria-label':alt||undefined,focusable:false},
      split&&tile(id-2,-560,true),split&&tile(id,67,true),
      split&&tile(id-2,-560),tile(id,split?66.6:0))
  }
  function Comparison({en,ids,specs,configure}){
    const t=txt(en)
    const [small,setSmall]=useState(()=>matchMedia('(max-width: 740px)').matches)
    const [pair,setPair]=useState(()=>ids.slice(0,2))
    const [diff,setDiff]=useState(false)
    useEffect(()=>{
      const query=matchMedia('(max-width: 740px)')
      const update=()=>setSmall(query.matches)
      query.addEventListener('change',update)
      return ()=>query.removeEventListener('change',update)
    },[])
    const models=small?pair:ids
    const columns=models.map(specs)
    const rows=columns[0].map(([field],index)=>{
      const values=columns.map(column=>column[index][1])
      return {field,values,distinct:new Set(values).size>1}
    })
    const pick=(index,selected)=>setPair(previous=>{
      const next=[...previous]
      if(next[1-index]===selected)next[1-index]=previous[index]
      next[index]=selected
      return next
    })
    return h('div',{className:'ax-diff'},
      h('div',{className:'ax-diff-options'},
        h('label',null,h('input',{type:'checkbox',checked:diff,onChange:e=>setDiff(e.target.checked)}),t('Только отличия','Differences only')),
        small&&ids.length>2&&h('small',null,t('Выберите пару из ','Compare two of ')+ids.length)),
      h('div',{className:'scroll',tabIndex:!small&&models.length>3?0:undefined},
        h('table',{'aria-label':t('Сравнение характеристик роботов','Robot specifications compared')},
          h('thead',null,h('tr',null,h('th',{scope:'col',className:'ax-gap'},t('Модель','Model')),
            models.map((id,index)=>h('th',{scope:'col',key:index},
              h(RobotPhoto,{id}),
              small&&ids.length>2?h('select',{value:id,onChange:e=>pick(index,Number(e.target.value)),'aria-label':t('Модель ','Model ')+(index+1)},
                ids.map(i=>h('option',{key:i,value:i},db.names[i]))):db.names[id])))),
          h('tbody',null,
            rows.filter(row=>!diff||row.distinct).map(({field,values})=>h('tr',{key:field},
              h('th',{scope:'row'},field),values.map((value,index)=>h('td',{key:index},value)))),
            h('tr',null,h('th',{className:'ax-gap',scope:'row'},t('Линия','Line')),
              models.map(id=>h('td',{key:id},configure(id))))))))
  }
  function Selector({en,onDetails}){
    const t=txt(en)
    const presets=[[7,3,1200],[4,2,1050],[85,12,2500],[12,6,1600],[1,.6,900]]
    const [job,setJob]=useState(0),[part,setPart]=useState('7'),[fixture,setFixture]=useState('3'),[distance,setDistance]=useState(1200)
    const {jobs}=db.copy(en)
    const setPreset=idx=>{const [a,b,d]=presets[idx];setJob(idx);setPart(String(a));setFixture(String(b));setDistance(d)}
    const validWeight=(value,min)=>{
      const v=number(value)
      return v!==null&&v>=min&&v<=500&&Math.abs(v*100-Math.round(v*100))<1e-8
    }
    const valid=validWeight(part,.01)&&validWeight(fixture,0)
    const {load,matches,closest}=selectModel(db,job,valid?Number(part):0,valid?Number(fixture):0,distance)
    const best=matches[0],current=best||closest,ok=!!best&&valid
    const kg=t(' кг',' kg'),mm=t(' мм',' mm')
    const field=(label,val,change,min)=>h('label',{className:'ax-input'},label,
      h('input',{type:'number',inputMode:'decimal',step:'0.01',min,max:500,value:val,
        onChange:e=>change(e.target.value),'aria-invalid':!validWeight(val,min)}))
    return h('section',{id:'design',className:'ax-design','aria-labelledby':'design-title'},
      h('div',{className:'ax-heading'},
        h('div',null,h('div',{className:'ax-kicker'},t('Инженерный подбор','Engineering selection')),
          h('h2',{id:'design-title'},t('Какой робот подойдёт?','Which robot fits?'))),
        h('p',null,t('Укажите операцию и массу. Перетащите деталь на схеме или измените вылет ползунком.','Choose an operation and enter the weights. Drag the part in the drawing or adjust reach with the slider.'))),
      h('div',{className:'ax-workbench'},
        h('div',{className:'ax-visual'},
          h('div',{className:'ax-legend'},h('span',null,t('Схема вылета','Reach study')),h('span',null,t('Миллиметры','Millimetres'))),
          h(Drawing,{distance,maxReach:current.reach,onDistance:setDistance,ok,model:current.name,t}),
          h('div',{className:'ax-range'},
            h('div',null,h('label',{htmlFor:'ax-span'},t('Требуемый вылет','Required reach')),h('output',{htmlFor:'ax-span'},fmt(distance,en)+mm)),
            h('input',{id:'ax-span',type:'range',min:300,max:3400,step:25,value:distance,onChange:e=>setDistance(+e.target.value),'aria-valuetext':distance+mm}),
            h('div',null,h('span',null,'300'+mm),h('span',null,fmt(3400,en)+mm)))),
        h('div',{className:'ax-controls'},
          h('label',{className:'ax-input'},t('Операция','Operation'),
            h('select',{value:job,onChange:e=>setPreset(+e.target.value)},jobs.map((name,i)=>h('option',{key:i,value:i},name)))),
          h('div',{className:'ax-load'},field(t('Деталь, кг','Part, kg'),part,setPart,.01),field(t('Оснастка, кг','Tooling, kg'),fixture,setFixture,0)),
          h('div',{className:'ax-sum'},h('span',null,t('Нагрузка на фланце','Combined payload')),h('strong',null,valid?fmt(load,en,2)+kg:'—')),
          h('div',{className:'ax-match'+(ok?'':' ax-no-fit'),'aria-live':'polite','aria-atomic':true},
            ok&&h(RobotPhoto,{id:best.id}),
            h('small',null,ok?t('Подходит по параметрам','Preliminary match'):t('Проверьте условия','Review the inputs')),
            h('h3',null,!valid?t('Проверьте массу','Check the weights'):ok?best.name:t('Нет совпадений','No match')),
            h('p',null,!valid?t('Укажите массу детали от 0,01 кг и оснастки от 0 кг, не более 500 кг каждая. Шаг 0,01 кг.','Enter a part weight of at least 0.01 kg and nonnegative tooling, at most 500 kg each in steps of 0.01 kg.'):
              ok?t('Запас по массе: ','Payload margin: ')+fmt(best.load-load,en,2)+kg+t(' · по вылету: ',' · reach margin: ')+fmt(best.reach-distance,en)+mm:
              t('Ближайшая модель ','Closest model ')+current.name+': '+current.load+kg+' / '+fmt(current.reach,en)+mm+'. '+
                t('Измените условия подбора.','Adjust the constraints.'))),
          h('div',{className:'ax-actions'},
            ok&&h('a',{className:'hot',href:'?page=solutions&m='+best.id+'&n=1#calc'},t('Рассчитать линию','Configure line'),arrow),
            ok?h('button',{className:'bare',onClick:()=>onDetails(best.id)},t('Подробнее','Details'),chevron):
              h('button',{className:'bare',onClick:()=>setPreset(job)},t('Вернуть пример','Reset example'),arrow)))),
      h('p',{className:'ax-foot'},t('Подбор учитывает операцию, суммарную массу и вылет. При нескольких совпадениях показана модель с меньшей ценой. Схема условная: кинематику, инерцию и компоновку проверяет инженер.','Selection uses operation, combined mass and reach. The lowest-priced match is shown. The drawing is illustrative; an engineer must verify kinematics, inertia and layout.')))
  }


  function Ledger({en,model,tool,cells,savings,total,onRestore}){
    const t=txt(en)
    const [horizon,setHorizon]=useState(()=>{
      const raw=new URLSearchParams(location.search).get('months')
      return raw!==null&&/^\d{1,2}$/.test(raw)&&+raw<=60?+raw:24
    })
    const plotDrag=useRef(false)
    const scrub=e=>{
      const matrix=e.currentTarget.getScreenCTM()
      if(matrix)setHorizon(bounded(Math.round((new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()).x-30)/9),0,60))
    }
    const [items,setItems]=useState(()=>{
      try{
        const raw=JSON.parse(localStorage.getItem(pref)||'[]')
        return Array.isArray(raw)?raw.filter(v=>v&&Number.isInteger(v.model)&&db.names[v.model]&&db.tools[v.model].includes(v.tool)&&
          Number.isInteger(v.cells)&&v.cells>0&&v.cells<=10&&Number.isFinite(v.savings)&&v.savings>=0&&v.savings<=1000000).slice(0,3):[]
      }catch{return []}
    })
    const [feedback,setFeedback]=useState(''),[url,setUrl]=useState('')
    useEffect(()=>{setFeedback('');setUrl('')},[model,tool,cells,savings,en,horizon])
    const current={model,tool,cells,savings}
    const cost=Math.round(total*1e6),monthly=Math.round(savings*1000)
    const net=horizon*monthly-cost
    const cross=monthly>0?Math.ceil(cost/monthly):null
    const money=n=>fmt(n,en,0)+' ₽'
    const x=month=>30+month*9
    const cap=Math.max(cost,monthly*60,1),y=balance=>190-((balance+cost)/cap)*143
    const floor=y(0)
    const whole=v=>fmt(v/1e6,en,2)+t(' млн ₽',' M ₽')
    function save(arr,message){
      setItems(arr)
      try{localStorage.setItem(pref,JSON.stringify(arr));setFeedback(message)}catch{setFeedback(t('Варианты доступны до закрытия страницы.','Scenarios are available until this page closes.'))}
    }
    function append(){
      if(items.some(v=>v.model===model&&v.tool===tool&&v.cells===cells&&v.savings===savings)){
        setFeedback(t('Этот вариант уже в списке.','Already in the comparison.'));return
      }
      if(items.length===3){setFeedback(t('В списке три варианта. Уберите один, чтобы добавить другой.','Remove a scenario before adding a fourth.'));return}
      save([...items,current],t('Вариант добавлен к сравнению.','Scenario added to the comparison.'))
    }
    async function copy(){
      const link=scenarioUrl(location.href,{...current,horizon,language:en?'en':'ru'})
      try{await navigator.clipboard.writeText(link);setFeedback(t('Ссылка на расчёт скопирована.','Estimate link copied.'))}
      catch{setUrl(link);setFeedback(t('Скопируйте ссылку из поля.','Copy the link from the field.'))}
    }
    return h('div',{className:'ax-ledger'},
      h('div',{className:'ax-forecast'},
        h('div',{className:'ax-figures'},
          h('div',{className:'ax-kicker'},t('Сценарий линии','Line scenario')),
          h('h3',null,t('Баланс за ','Balance after ')+horizon+t(' мес.',' months')),
          h('b',{className:'ax-balance'},(net>0?'+':'')+money(net)),
          h('p',null,t('Накопленная чистая экономия за вычетом стоимости линии. Без дисконтирования и дополнительных вложений.','Cumulative net savings minus the cost of the line. No discounting or additional investment.')),
          h('div',{className:'ax-ledger-actions'},
            h('button',{onClick:append},t('Сохранить вариант','Save scenario')),
            h('button',{className:'bare',onClick:copy},t('Скопировать ссылку','Copy link'),chevron)),
          url&&h('input',{className:'ax-copy-url',value:url,readOnly:true,'aria-label':t('Ссылка на расчёт','Estimate link'),onFocus:e=>e.target.select()}),
          h('div',{role:'status',className:'ax-status'},feedback)),
        h('div',{className:'ax-plot'},
          h('div',{className:'ax-summary'},h('span',null,t('Первоначальные затраты','Initial investment')),h('strong',null,whole(cost))),
          h('svg',{viewBox:'0 0 600 224','aria-hidden':true,
            onPointerDown:e=>{plotDrag.current=true;e.currentTarget.setPointerCapture(e.pointerId);scrub(e)},
            onPointerMove:e=>{if(plotDrag.current)scrub(e)},onPointerUp:()=>{plotDrag.current=false},onLostPointerCapture:()=>{plotDrag.current=false}},
            h('defs',null,h('linearGradient',{id:'ax-profit',x2:'0%',y2:'100%'},h('stop',{stopColor:'#ff7843',stopOpacity:.22}),h('stop',{offset:'100%',stopColor:'#ff7843',stopOpacity:.015}))),
            [0,12,24,36,48,60].map(month=>h('g',{key:month},
              segment(x(month),32,x(month),190,{stroke:'#fff',opacity:.09}),
              text(x(month),218,month,{fill:'#abb5be',textAnchor:'middle'}))),
            h('path',{d:'M30 190L570 '+y(monthly*60-cost)+'V190Z',fill:'url(#ax-profit)'}),
            segment(26,floor,577,floor,{stroke:'#b4bec9',strokeDasharray:'4 6',opacity:.7}),
            text(22,floor+4,'0',{textAnchor:'end',fill:'#ccc'}),
            segment(30,190,570,y(monthly*60-cost),{stroke:'#ffa779',strokeWidth:2.2}),
            cross&&cross<=60&&h('circle',{cx:x(cost/monthly),cy:floor,r:5,stroke:'#fff',fill:'#1a1f23',strokeWidth:2}),
            segment(x(horizon),32,x(horizon),190,{stroke:'#ff6a26',strokeWidth:1.6}),
            h('circle',{cx:x(horizon),cy:y(net),r:6,stroke:'#ff793e',fill:'#fff',strokeWidth:3})),
          h('label',{htmlFor:'ax-months'},t('Горизонт расчёта, мес.','Projection period, months'),h('output',{htmlFor:'ax-months'},horizon)),
          h('input',{id:'ax-months',type:'range',min:0,max:60,value:horizon,onChange:e=>setHorizon(+e.target.value),
            'aria-valuetext':horizon+t(' мес. · ',' months · ')+money(net)}),
          h('span',{className:'ax-plot-notice'},cross?t('Окупаемость: ','Simple payback: ')+cross+t(' мес.',' months'):t('При нулевой экономии линия не окупается.','With zero savings the investment is not recovered.')))),
      items.length>0&&h('div',{className:'ax-scenarios'},
        h('h3',null,t('Сравнение вариантов','Scenario comparison')),
        h('p',null,t('До трёх расчётов в этом браузере. Выберите вариант, чтобы вернуть его параметры в конфигуратор.','Save up to three estimates in this browser. Choose one to restore its inputs.')),
        h('div',null,items.map((v,i)=>{
          const initial=Math.round((db.price[v.model]+db.toolPrice[v.tool]+.75)*v.cells*1e6)
          const profit=horizon*Math.round(v.savings*1000)-initial
          return h('div',{key:i,className:'ax-case'},
            h('button',{className:'ax-restore',onClick:()=>{
              onRestore(v)
              const target=document.querySelector('#calc select')
              target?.focus({preventScroll:true});document.getElementById('calc').scrollIntoView({block:'start'})
            }},
              h('strong',null,db.names[v.model]+' × '+v.cells),
              h('small',null,db.copy(en).tools[v.tool]),
              h('span',null,t('Линия: ','Line: ')+money(initial)),
              h('span',null,t('Экономия: ','Savings: ')+money(v.savings*1000)+t('/мес.','/month')),
              h('b',null,horizon+t(' мес. · ',' months · ')+(profit>0?'+':'')+money(profit)),
              h('span',{className:'ax-restore-link'},t('Применить','Apply'),arrow)),
            h('button',{className:'ax-remove','aria-label':t('Убрать вариант ','Remove scenario ')+(i+1),onClick:()=>save(items.filter((_,k)=>k!==i),t('Вариант убран.','Scenario removed.'))},'×'))
        }))))
  }
  function Impact({en,before,after}){
    const t=txt(en),[hours,setHours]=useState(7)
    const first=Math.floor(hours*3600/before),second=Math.floor(hours*3600/after)
    return h('div',{className:'ax-shift'},
      h('label',null,t('Чистое время смены','Net shift length'),h('strong',null,fmt(hours,en)+t(' ч',' h')),
        h('input',{type:'range',min:1,max:12,step:.5,value:hours,onChange:e=>setHours(Number(e.target.value)),'aria-label':t('Продолжительность смены','Shift length'),'aria-valuetext':fmt(hours,en)+t(' ч',' h')})),
      h('div',null,h('span',null,t('До','Before')),h('i',{style:{width:first/second*100+'%'}}),h('strong',null,fmt(first,en))),
      h('div',null,h('span',null,t('После','After')),h('i',{style:{width:'100%'}}),h('strong',null,fmt(second,en))),
      h('p',{'aria-live':'polite'},t('Разница: +','Difference: +')+fmt(second-first,en)+t(' шт. за смену, без учёта брака и простоев.',' units per shift, excluding rejects and stoppages.')))
  }
  function CompareBar({en,ids,onChange,onCompare}){
    const t=txt(en)
    if(!ids.length)return null
    return h('div',{className:'ax-compare-bar'},
      h('div',null,h('strong',null,t('В сравнении: ','Selected: ')+ids.length),
        h('small',null,ids.length>1?ids.map(id=>db.names[id]).join(' · '):t('Добавьте ещё одну модель','Select one more model'))),
      h('button',{className:'hot',disabled:ids.length<2,onClick:onCompare},t('Сравнить','Compare'),arrow),
      h('button',{className:'bare',onClick:()=>onChange([]),'aria-label':t('Очистить сравнение','Clear comparison')},'×'))
  }
  return {HeroPins,Selector,Ledger,Impact,CompareBar,Comparison,RobotPhoto}
}

// Keep conventional download links and use a UTF-8 Blob for applications
// that would otherwise open a data URL instead of saving the text document.
export function prepareText(anchor){
  if(!anchor.href.startsWith('data:text/plain;charset=utf-8,'))return
  const data=anchor.href
  try{
    const blob=new Blob(['\ufeff',decodeURIComponent(data.slice(data.indexOf(',')+1))],{type:'text/plain;charset=utf-8'})
    const file=URL.createObjectURL(blob)
    anchor.href=file
    setTimeout(()=>{if(anchor.href===file)anchor.href=data;URL.revokeObjectURL(file)},60000)
  }catch{/* Keep the original link as the fallback. */}
}
