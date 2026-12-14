/* Rigid assemblies in parallel projection, authored in AX-12 study units.
 * This scene runs in devices without WebGL. Geometry, not image frames,
 * is projected and shaded at each pose. Rendering stops when idle.
 */
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const ease=x=>x*x*(3-2*x)
export const steps=t=>Array.from({length:6},(_,i)=>ease(clamp(t*6-i,0,1)))
function rotate(p,axis,angle){
  const x=axis[3],y=axis[4],z=axis[5],s=Math.sin(angle),c=Math.cos(angle),v=1-c
  const a=p[0],b=p[1],d=p[2]
  return [a*(x*x*v+c)+b*(x*y*v+z*s)+d*(x*z*v-y*s),
    a*(x*y*v-z*s)+b*(y*y*v+c)+d*(y*z*v+x*s),
    a*(x*z*v+y*s)+b*(y*z*v-x*s)+d*(z*z*v+c)]
}
function pose(part,progress){
  const off=[0,0,0]
  let first=0
  for(const i in part.move){
    first=Math.max(first,progress[i])
    for(let j=0;j<3;j++)off[j]+=part.move[i][j]*progress[i]
  }
  return {off,first}
}
function bounds(p,off,rows){
  const center=p.min.map((v,i)=>.5*(v+p.max[i])+off[i])
  const half=p.min.map((v,i)=>.5*(p.max[i]-v))
  const [x,y]=rows.map(v=>dot(v,center))
  const [rx,ry]=rows.map(v=>dot(v.map(Math.abs),half))
  return {x,y,rx,ry}
}
// Most fasteners are visible from the default angle. Reveal the ones occluded
// by the casting or the foot when explicitly chosen through the parts guide.
const front=[[.75,.19],[-.15,-.27],[.64,.39],[1.02,.54],[1.06,.24],[.55,.22]]
const baseViews={4:[2.12,.29],5:[-.28,.49],12:[2.12,.29],13:[-.28,.49],36:[1.16,.32]}
const reveals={...baseViews,28:[.48,.15],35:[1.16,.32],42:[.48,.33],70:[1.16,.32],76:[.72,.56],108:[.72,.56]}
export function guidePose(group,index){
  return group<0?(reveals[index]||[.80,.317]):(baseViews[index]||front[group])
}
export function createStudio(machine,asset,material){
  const {draw,memory,__heap_base}=machine.exports
  const [signature,infoLength,vertices,triangles]=new Uint32Array(asset,0,4)
  if(signature!==0x325841||material.byteLength!==12*256*256*4)throw Error('AX-12 asset mismatch')
  const parts=JSON.parse(new TextDecoder().decode(new Uint8Array(asset,16,infoLength)))
  const geom=new Uint8Array(asset,16+Math.ceil(infoLength/4)*4)
  if(geom.length!==vertices*12+triangles*6||parts.length>254)throw Error('AX-12 geometry mismatch')
  let ptr=__heap_base.value
  const alloc=size=>{const start=ptr;ptr+=Math.ceil(size/16)*16;return start}
  const data=alloc(geom.byteLength),indices=data+vertices*12
  const table=alloc(material.byteLength),matrices=alloc(parts.length*64)
  const scratch=alloc(Math.max(...parts.map(p=>p.n))*24)
  // One stable allocation: no per-frame memory.grow detaching ImageData.
  const pixels=3000000
  const budget=typeof innerWidth==='number'&&innerWidth<700?1500000:3000000
  const rgba=alloc(pixels*4),id=alloc(pixels),z=alloc(budget*4)
  const highRGB=alloc(budget*4),highID=alloc(budget)
  memory.grow(Math.max(0,Math.ceil((ptr-memory.buffer.byteLength)/65536)))
  const buf=memory.buffer
  // Column order + zigzag deltas keep repeated hardware compact over the wire.
  const positions=new Int16Array(buf,data,vertices*6)
  const bytes=new Uint8Array(buf,data,vertices*12)
  for(let j=0;j<3;j++){
    let prev=0
    for(let i=0;i<vertices;i++){
      const delta=geom[j*2*vertices+i]|(geom[(j*2+1)*vertices+i]<<8)
      prev+=(delta>>>1)^-(delta&1)
      positions[i*6+j]=prev
    }
  }
  for(let j=6;j<12;j++)for(let i=0;i<vertices;i++)bytes[i*12+j]=geom[j*vertices+i]
  const elements=new Uint16Array(buf,indices,triangles*3)
  let prev=0
  for(let i=0;i<elements.length;i++){
    const delta=geom[vertices*12+i]|(geom[vertices*12+elements.length+i]<<8)
    prev+=(delta>>>1)^-(delta&1)
    elements[i]=prev
  }
  const light=new Uint8Array(buf,table,material.byteLength)
  light.set(new Uint8Array(material))
  for(let j=4;j<light.length;j++)light[j]+=light[j-4]
  const m=new Float32Array(buf,matrices,parts.length*16)
  const members=new Map()
  let start=0
  parts.forEach((part,i)=>{
    part.idx=i;part.start=start;start+=part.n
    if(!members.has(part.id))members.set(part.id,[])
    members.get(part.id).push(i)
    m[i*16+12]=part.n
    m[i*16+13]=part.t
  })
  function render({width:w,height:h,yaw,pitch,zoom=1,x=0,y=0,time=0,only=-1,group=-1,selected=-1,padding=.05,focus=false,sampling=1}){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w*h>pixels||w<1||h<1||w>16384)throw RangeError('AX-12 projection bounds')
    const n=clamp(sampling|0,1,4)
    if(w*n*n*3>budget)throw RangeError('AX-12 strip bounds')
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
    const rows=[[cy,0,-sy],[-sy*sp,cp,-cy*sp],[sy*cp,sp,cy*cp]]
    const progress=steps(time)
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    const items=parts.map(part=>{
      const i=part.idx*16
      m[i+15]=0
      if(only>=0&&part.idx!==only||group>=0&&part.g!==group)return null
      const {off,first}=pose(part,progress)
      const b=bounds(part,off,rows)
      if(only>=0){
        // A diagonal screw occupies only a fraction of its axis-aligned box.
        // At macro scale fit the actual projected silhouette, including the tip.
        const dx=dot(rows[0],off),dy=dot(rows[1],off)
        const end=(part.start+part.n)*6
        for(let k=part.start*6;k<end;k+=6){
          const x=positions[k],y=positions[k+1],z=positions[k+2]
          const u=dx+(rows[0][0]*x+rows[0][1]*y+rows[0][2]*z)/64
          const v=dy+(rows[1][0]*x+rows[1][1]*y+rows[1][2]*z)/64
          if(u<x0)x0=u;if(u>x1)x1=u
          if(v<y0)y0=v;if(v>y1)y1=v
        }
      }else{
        x0=Math.min(x0,b.x-b.rx); x1=Math.max(x1,b.x+b.rx)
        y0=Math.min(y0,b.y-b.ry); y1=Math.max(y1,b.y+b.ry)
      }
      m[i+14]=only>=0?1:Math.max(first,progress[part.g],Math.min(1,time*1.6))
      m[i+15]=selected<0||only>=0?1:part.idx===selected?1.115:part.id===parts[selected].id?1.055:.965
      const spin=part.spin&&first>0&&first<1
      const rotateBy=first*Math.PI*6
      for(let k=0;k<3;k++){
        const row=rows[k],r=spin?rotate(row,part.spin,rotateBy):row
        m.set(r,i+k*3)
        m[i+9+k]=dot(row,off)+(spin?dot(row,part.spin)-dot(r,part.spin):0)
      }
      return b
    })
    const scale=Math.min(w/(x1-x0),h/(y1-y0))*(1-2*padding)*zoom
    const cx=w*(.5+x)-scale*((focus&&items[selected]?.x!=null)?items[selected].x:(x0+x1)*.5)
    const cy2=h*(.5+y)+scale*((focus&&items[selected]?.y!=null)?items[selected].y:(y0+y1)*.5)
    for(let i=0;i<parts.length;i++){
      const o=i*16
      m[o+9]=cx+scale*m[o+9]
      m[o+10]=cy2-scale*m[o+10]
      m[o+11]*=64
    }
    draw(w,h,rgba,id,z,parts.length,matrices,data,indices,table,scratch,scale/64,selected>=0&&only<0,n,budget,highRGB,highID)
    return {samples:n*n,image:new Uint8ClampedArray(buf,rgba,w*h*4),mask:new Uint8Array(buf,id,w*h),scale,
      foot:[cx/w,cy2/h],
      anchor:items[selected]?[(cx+items[selected].x*scale)/w,(cy2-items[selected].y*scale)/h]:null}
  }
  return {render,parts,members,vertices,triangles}
}
async function loadFile(name,signal){
  const res=await fetch(new URL(name,import.meta.url),{signal})
  if(!res.ok)throw Error('Missing AX-12 file')
  const data=await res.arrayBuffer()
  if(new Uint8Array(data)[0]!==31)return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export async function openStudio(signal){
  const [model,light,binary]=await Promise.all(['arm.bin','light.bin?v=2','raster.wasm?v=2'].map(name=>loadFile(name,signal)))
  const {instance}=await WebAssembly.instantiate(binary)
  return createStudio(instance,model,light)
}
