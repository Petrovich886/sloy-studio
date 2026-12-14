/* Self-contained studio for the AXIOM workbench, motion and tooling views.
 * All geometry is authored for this visual study. Pivots are in study units.
 * The assembly exhibit owns its renderer independently. We share only its
 * read-only light capture and compiled triangle rasterizer (no WebGL required).
 */
const clamp=(n,a,b)=>Math.min(b,Math.max(n,a))
const I=[1,0,0,0,1,0,0,0,1],O=[0,0,0]
const dot=(a,b,i=0)=>a[i]*b[0]+a[i+1]*b[1]+a[i+2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)}
const sum=(a,b)=>a.map((v,i)=>v+b[i])
const diff=(a,b)=>a.map((v,i)=>v-b[i])
const scale=(a,k)=>a.map(v=>v*k)
const apply=(m,v)=>[dot(m,v),dot(m,v,3),dot(m,v,6)]
const local=(o,m,v)=>sum(o,apply(m,v))
function multiply(a,b){
  const m=[]
  for(let i=0;i<9;i+=3)for(let j=0;j<3;j++)m.push(a[i]*b[j]+a[i+1]*b[j+3]+a[i+2]*b[j+6])
  return m
}
function plan(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,1,0,s,0,c]}
function side(a){const c=Math.cos(a),s=Math.sin(a);return [c,-s,0,s,c,0,0,0,1]}
function along(v){
  const x=unit(v),z=unit(cross(x,Math.abs(x[1])>.985?[0,0,1]:[0,1,0])),y=cross(z,x)
  return [x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]]
}
function orbit(a,b){
  const c=Math.cos(a),s=Math.sin(a),p=Math.cos(b),v=Math.sin(b)
  return [c,0,-s,-s*v,p,-c*v,s*p,v,c*p]
}
const blend=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const gripNames=['jaws','vacuum','arc','spot']
const bayA=[166,0,117],bayB=[246,0,-106]
export function transfer(progress){
  const reverse=progress%1>=.5,k=progress*2%1
  const s=reverse?bayB:bayA,t=reverse?bayA:bayB
  const move=blend(.3,.70,k)
  const lift=1-blend(0,.15,k)+blend(.23,.37,k)-blend(.63,.77,k)+blend(.85,1,k)
  const open=1-blend(.155,.214,k)+blend(.786,.845,k)
  const reach=sum(s,scale(diff(t,s),move))
  const phase=k<.155?0:k<.23?1:k<.77?2:k<.845?3:4
  const carried=phase===2
  return {hand:sum(reach,[0,122+lift*92,0]),work:sum(reach,[0,11+(carried?lift*92:0),0]),open,phase}
}

// Build the display out of actual joint instances, not pre-recorded frames.
// A model-specific illustrative linkage follows the normalized requested
// extension. The numerical reach scale lives separately in the calculation UI.
export function stage({model=0,tool=0,extension=.70,motion=false,progress=0,preview=false}={}){
  const pieces=[],shadows=[]
  const place=(id,p=O,r=I,finish=0,size=null,light=1)=>pieces.push({id,p,r,finish,size,light})
  const ground=(p,rx,rz,density)=>shadows.push({p,rx,rz,density})
  const arm=clamp(extension,0,1),scara=model===4,delta=model===5,pallet=model===7
  const black=model===3||model===6,white=model===1
  const coat=white?2:black?1:0
  const width=preview?.66:arm
  const rad=115+width*184
  const sideSwing=preview?-.14:0
  const moving=transfer(progress)
  const head=clamp(tool|0,0,3)
  const height=[124,130,145,127][head]+(preview?35:0)
  let hand=motion?moving.hand:[rad,height,0],spin=0
  let target=motion?moving.work:[rad,11,0]
  if(delta){
    hand=[(width-.45)*157,height,0];target=[hand[0],11,0]
    place('delta',[0,352,0]);place('deltaHub',hand);place('gantry')
    for(const sign of [-1,1])ground([165*sign,0,-61],33,33,.90)
    for(let i=0;i<3;i++){
      const angle=-Math.PI/2+i*Math.PI*2/3
      const ext=[Math.cos(angle),0,Math.sin(angle)],tan=[-ext[2],0,ext[0]]
      const parent=sum([0,315,0],scale(ext,108))
      const end=sum(hand,scale(ext,18))
      const bend=sum(parent,[ext[0]*28+hand[0]*.32,-69,ext[2]*28])
      place('deltaElbow',parent,along(tan))
      const dir=diff(bend,parent)
      place('rod',parent,along(dir),2,[Math.hypot(...dir),10,10])
      for(const n of [-1,1]){
        const a=sum(bend,scale(tan,n*10)),b=sum(end,scale(tan,n*10)),v=diff(b,a)
        place('end',a);place('end',b)
        place('rod',a,along(v),0,[Math.hypot(...v),2.7,2.7])
      }
    }
    ground([0,0,0],145,64,.27)
  }else if(scara){
    const a=Math.acos(clamp((rad*rad+146*146-159*159)/(292*rad),-1,1))
    const elbow=[146*Math.cos(a),209,-146*Math.sin(a)]
    place('scara')
    place('scara1',[0,174,0],plan(-a))
    place('scara2',elbow,plan(Math.atan2(-elbow[2],rad-elbow[0])))
    place('spindle',hand)
    ground([7,0,1],63,56,.92)
  }else{
    const psi=Math.atan2(hand[2],hand[0])+sideSwing
    const base=plan(psi)
    const shift=white?0:12
    const start=[shift,138,0],origin=apply(base,start)
    const horizontal=Math.hypot(hand[0],hand[2])-shift,dy=hand[1]-138
    const span=clamp(Math.hypot(horizontal,dy),13.01,304.99)
    const a=Math.atan2(dy,horizontal)+Math.acos(clamp((span*span+146*146-159*159)/(292*span),-1,1))
    const fore=Math.atan2(dy-146*Math.sin(a),horizontal-146*Math.cos(a))
    const first=multiply(base,side(a)),second=multiply(base,side(fore))
    const elbow=local(origin,first,[146,0,0])
    hand=local(elbow,second,[159,0,0])
    if(!motion)target=[hand[0]+(head===2?25:head===3?9:0),11,hand[2]]
    if(white){
      place('cobotbase',O,base);place('cobot1',origin,first);place('cobot2',elbow,second)
      ground(O,54,47,.89)
    }else{
      const heavy=model===2||pallet
      place('deck')
      place('base',O,I,coat)
      if(heavy)place('skid')
      place('turret',O,base,coat)
      place('upper',origin,first,coat,heavy?[1,1.12,1]:black?[1,.88,1]:null)
      place('fore',elbow,second,coat,heavy?[1,1.12,1]:black?[1,.85,1]:null)
      if(pallet){
        const joint=local(origin,base,[-25,5,-57])
        place('bar',joint,first,0)
        place('bar',local(elbow,base,[0,23,-43]),second,0,[159/146,1,1])
        for(const p of [origin,elbow,hand]){
          const q=local(p,base,[0,0,-58])
          place('rod',q,multiply(base,plan(Math.PI/2)),0,[37,10,10])
        }
      }
      ground(O,95,84,.94)
    }
    spin=motion?0:sideSwing
  }
  place('wrist',hand,plan(spin),coat,delta?[.78,1,.78]:null)
  const adaptor=sum(hand,[0,-38,0]),axis=plan(spin)
  place(gripNames[head],adaptor,axis,0,delta?[.53,1,.5]:null)
  if(head===0){
    const gap=20+(motion?moving.open:1)*10
    for(const sign of [-1,1]){
      place('finger',local(adaptor,axis,[sign*gap,0,0]),plan(spin+(sign<0?Math.PI:0)))
    }
  }
  // Leave the arm at its limit and move the stock beyond it when reach fails.
  if(!motion&&!preview&&extension>1)target[0]+=(delta?35:98)*Math.min(1,extension-1)
  const locs=motion?[bayA,bayB]:[[target[0],0,target[2]]]
  for(const p of locs){
    place(head?'flatNest':'nest',p,axis)
    ground(p,head?66:51,head?51:44,.85)
  }
  place(['work','blank','coupon','tab'][head],target,axis)
  ground([target[0],0,target[2]],29,28,clamp(.75-(target[1]-11)/120,.16,.78))
  return {pieces,shadows,target,hand,phase:moving.phase}
}

const patterns={finger:2,nest:2,deltaElbow:3,end:12,rod:9,bar:2}
async function get(name){
  const res=await fetch(new URL(name,import.meta.url))
  if(!res.ok)throw Error('AXIOM cell unavailable')
  const data=await res.arrayBuffer()
  if(new Uint8Array(data)[0]!==31)return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
let shared
export function openCell(){
  if(!shared)shared=Promise.all(['./rig.bin','../ax12/light.bin?v=2','../ax12/raster.wasm?v=2'].map(get))
    .then(async ([model,light,wasm])=>createProjector((await WebAssembly.instantiate(wasm)).instance,model,light))
    .catch(error=>{shared=undefined;throw error})
  return shared
}

export function createProjector(instance,asset,light){
  const {memory,draw,__heap_base}=instance.exports
  const [sig,length,nv,nt]=new Uint32Array(asset,0,4)
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(asset,16,length)))
  const raw=new Uint8Array(asset,16+Math.ceil(length/4)*4)
  if(sig!==0x325841||nv*12+nt*6!==raw.length||light.byteLength!==12*262144)throw Error('Invalid study mesh')
  const mesh=new Uint8Array(nv*12),coords=new Int16Array(mesh.buffer),faces=new Uint16Array(nt*3)
  for(let j=0;j<3;j++){
    let value=0
    for(let i=0;i<nv;i++){
      const d=raw[2*j*nv+i]|(raw[(2*j+1)*nv+i]<<8)
      coords[i*6+j]=value+=(d>>>1)^-(d&1)
    }
  }
  for(let c=6;c<12;c++)for(let i=0;i<nv;i++)mesh[i*12+c]=raw[c*nv+i]
  let value=0
  for(let i=0;i<nt*3;i++){
    const d=raw[nv*12+i]|(raw[nv*12+nt*3+i]<<8)
    faces[i]=value+=(d>>>1)^-(d&1)
  }
  const slots=[],lookup=new Map()
  let v=0,f=0,v0=0,f0=0
  for(const p of meta){
    const group=[]
    for(let n=0;n<(patterns[p.id]||1);n++){
      group.push(slots.length)
      slots.push({...p,v,f,v0,f0,finish:0,sx:1,sy:1,sz:1})
      v+=p.n;f+=3*p.t
    }
    lookup.set(p.id,group)
    v0+=p.n;f0+=3*p.t
  }
  let ptr=__heap_base.value
  const alloc=n=>{const start=ptr;ptr+=Math.ceil(n/16)*16;return start}
  const maxPixels=1640000,budget=1940000
  const points=alloc(v*12),indices=alloc(f*2),table=alloc(light.byteLength)
  const frame=alloc(slots.length*64),scratch=alloc(24*Math.max(...slots.map(p=>p.n)))
  const rgba=alloc(4*maxPixels),ids=alloc(maxPixels),depth=alloc(budget*4)
  const tmp=alloc(budget*4),keys=alloc(budget)
  memory.grow(Math.max(0,Math.ceil((ptr-memory.buffer.byteLength)/65536)))
  const buf=memory.buffer,m=new Float32Array(buf,frame,slots.length*16)
  const bytes=new Uint8Array(buf,points,12*v),positions=new Int16Array(buf,points,6*v)
  const elements=new Uint16Array(buf,indices,f)
  const lut=new Uint8Array(buf,table,light.byteLength)
  lut.set(new Uint8Array(light))
  for(let i=4;i<lut.length;i++)lut[i]+=lut[i-4]
  slots.forEach((p,i)=>{
    bytes.set(mesh.subarray(p.v0*12,(p.v0+p.n)*12),p.v*12)
    elements.set(faces.subarray(p.f0,p.f0+p.t*3),p.f)
    m[i*16+12]=p.n;m[i*16+13]=p.t
  })
  function render({width,height,yaw=.25,pitch=.164,zoom=1,sampling=2,...config}){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||
      width*height>maxPixels||width>16384)throw RangeError('Invalid projection size')
    const n=clamp(sampling|0,1,3)
    const {motion=false,model=0,preview=false}=config
    const {pieces,shadows,target,phase,hand}=stage(config)
    const camera=orbit(yaw,pitch)
    const project=p=>apply(camera,p)
    const xWorld=project(target)[0]
    const span=[-106,106]
    if(motion){
      // The same camera frame for every step. Moving the hand must not
      // slide the base or the pickup nests across the worktop.
      for(const p of [bayA,bayB])span.push(project(p)[0]-58,project(p)[0]+58)
    }else if(model===5){
      span.push(-211,211)
    }else{
      if(!preview)span.push(343)
      const pad=config.tool?70:54
      span.push(project(hand)[0]-51,project(hand)[0]+51,xWorld+pad,xWorld-pad)
      if(model===4){
        const elbow=project(pieces.find(o=>o.id==='scara2').p)[0]
        span.push(elbow-42,elbow+42)
      }
    }
    const lo=Math.min(...span),hi=Math.max(...span)
    const originY=motion?.83:preview?.864:.849
    const maxHeight=model===5?476:model===4?(preview?505:465):motion?414:preview?406:392
    const center=(hi+lo)/2
    const back=motion?[bayA,bayB]:[[target[0],0,target[2]]]
    const floor=Math.max((model===5?220:103)*Math.sin(pitch),...back.map(p=>-project(p)[1]+Math.sin(pitch)*69))
    const ceiling=height*(1-originY)
    const cap=model===4?project(sum(hand,[0,245,0]))[1]:model===5?366*Math.cos(pitch)+196*Math.sin(pitch):0
    const k=Math.min(width/(hi-lo+26),height/maxHeight,height/(floor+maxHeight*originY+14),
      cap>0?height*(originY-.074)/cap:Infinity)*zoom
    const ox=width*.5-center*k
    const oy=height*.5+(height*.5-Math.max(ceiling,floor*k/zoom+height*.021))*zoom
    const layout=p=>{const t=project(p);return [ox+t[0]*k,oy-t[1]*k,t[2]*64]}
    for(let i=15;i<m.length;i+=16)m[i]=0
    const counts={}
    for(const {id,p,r,finish,size,light} of pieces){
      const number=counts[id]||0
      counts[id]=number+1
      const ix=lookup.get(id)[number],slot=slots[ix],i=ix*16
      const [sx,sy,sz]=size||[1,1,1]
      if(sx!==slot.sx||sy!==slot.sy||sz!==slot.sz){
        for(let j=0;j<slot.n;j++){
          const s=(slot.v0+j)*6,q=(slot.v+j)*6
          positions[q]=Math.round(coords[s]*sx);positions[q+1]=Math.round(coords[s+1]*sy);positions[q+2]=Math.round(coords[s+2]*sz)
        }
        Object.assign(slot,{sx,sy,sz})
      }
      if(finish!==slot.finish){
        for(let j=0;j<slot.n;j++){
          const src=mesh[(slot.v0+j)*12+9]
          bytes[(slot.v+j)*12+9]=src===0&&finish?(finish===1?2:8):src===2&&finish===1?11:src
        }
        slot.finish=finish
      }
      m.set(multiply(camera,r),i)
      m.set(layout(p),i+9);m[i+14]=0;m[i+15]=light
    }
    draw(width,height,rgba,ids,depth,slots.length,frame,points,indices,table,scratch,k/64,0,n,budget,tmp,keys)
    return {pixels:new Uint8ClampedArray(buf,rgba,width*height*4),mask:new Uint8Array(buf,ids,width*height),
      shadows:shadows.map(({p,rx,rz,density})=>[...layout(p).slice(0,2),rx*k,rz*k*Math.max(.12,Math.sin(pitch)),density]),
      origin:[ox,oy],target:layout(target),hand:layout(hand),phase,k}
  }
  return {render,slots,bytes:buf.byteLength}
}
