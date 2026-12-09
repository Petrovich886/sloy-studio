'use strict';
/* Small, dependency-free WebGL renderer. Illustrative mechanics, not CAD. */
class AxionModel {
  constructor(canvas, data) {
    this.canvas=canvas; this.data=data; this.gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:true});
    if(!this.gl)throw Error('WebGL недоступен');
    this.yaw=.28;this.pitch=.3;this.zoom=1;this.explode=0;this.time=0;this.model=0;this.spin=!matchMedia('(prefers-reduced-motion: reduce)').matches;this.material={metal:'titanium',gear:'gold',screw:'steel',finish:'satin'};this.active=true;this.frame=0;
    const gl=this.gl;
    const vert=`attribute vec3 p,n;uniform mat4 mvp;uniform mat3 rot;uniform vec3 offset;varying vec3 normal,local;void main(){normal=rot*n;local=p;gl_Position=mvp*vec4(rot*p+offset,1.);}`;
    const frag=`precision mediump float;uniform vec3 color;uniform float rough;varying vec3 normal,local;void main(){vec3 N=normalize(normal);vec3 l=normalize(vec3(-.45,.65,1.));vec3 r=normalize(vec3(.65,-.35,.8));vec3 V=vec3(0.,0.,1.);float d=max(dot(N,l),0.);float d2=max(dot(N,r),0.);float s=pow(max(dot(N,normalize(l+V)),0.),mix(94.,9.,rough));float s2=pow(max(dot(N,normalize(r+V)),0.),mix(80.,12.,rough));float grain=0.96+0.04*sin(length(local.xy)*350.);vec3 result=color*(.28+.58*d+.24*d2)*grain+vec3(1.,.85,.62)*s*.9+vec3(.6,.76,1.)*s2*.38;gl_FragColor=vec4(pow(clamp(result,0.,1.),vec3(.85)),1.);}`;
    const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vert));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);this.prog=prog;
    this.loc={};['p','n'].forEach(x=>this.loc[x]=gl.getAttribLocation(prog,x));['mvp','rot','offset','color','rough'].forEach(x=>this.loc[x]=gl.getUniformLocation(prog,x));
    const buffer=(type,arr)=>{const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,arr,gl.STATIC_DRAW);return b};this.meshes={};
    for(const [id,m]of Object.entries(data.meshes)){this.meshes[id]={p:buffer(gl.ARRAY_BUFFER,new Float32Array(m.v)),n:buffer(gl.ARRAY_BUFFER,new Float32Array(m.n)),i:buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(m.i)),count:m.i.length}}
    gl.enable(gl.DEPTH_TEST);gl.clearColor(.012,.012,.014,1);
    this.resize=new ResizeObserver(()=>this.draw());this.resize.observe(canvas);this.animate=this.animate.bind(this);this.frame=requestAnimationFrame(this.animate);
  }
  // Column-major rotation matrices for each mesh and the view.
  static mul(a,b){const c=new Float32Array(9);for(let j=0;j<3;j++)for(let i=0;i<3;i++)for(let k=0;k<3;k++)c[j*3+i]+=a[k*3+i]*b[j*3+k];return c}
  static transform(m,v){return [m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]]}
  draw(){if(!this.active)return;const gl=this.gl,c=this.canvas;const w=Math.max(1,Math.round(c.clientWidth*Math.min(devicePixelRatio,1.5))),h=Math.max(1,Math.round(c.clientHeight*Math.min(devicePixelRatio,1.5)));if(c.width!==w||c.height!==h){c.width=w;c.height=h}gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.prog);
    const cx=Math.cos(this.pitch),sx=Math.sin(this.pitch),cy=Math.cos(this.yaw),sy=Math.sin(this.yaw);
    const view=AxionModel.mul(new Float32Array([1,0,0,0,cx,sx,0,-sx,cx]),new Float32Array([cy,0,-sy,0,1,0,sy,0,cy]));
    const base=0.20*this.zoom/(1+this.explode*.12),aspect=w/h,scaleX=base/Math.max(1,aspect),scaleY=base*Math.min(1,aspect);
    gl.uniformMatrix4fv(this.loc.mvp,false,new Float32Array([scaleX,0,0,0,0,scaleY,0,0,0,0,-.065,0,0,0,0,1]));
    for(const p of this.data.models[this.model]){const m=this.meshes[p.mesh],a=p.rot*Math.PI/180+(p.spin||0)*this.time,cos=Math.cos(a),sin=Math.sin(a);const rot=AxionModel.mul(view,new Float32Array([cos,sin,0,-sin,cos,0,0,0,1]));let [x,y,z]=p.xyz;const spin=(p.spin||0)*this.time;if(p.pivot&&spin){const dx=x-p.pivot[0],dy=y-p.pivot[1];x=p.pivot[0]+dx*Math.cos(spin)-dy*Math.sin(spin);y=p.pivot[1]+dx*Math.sin(spin)+dy*Math.cos(spin)}const offset=AxionModel.transform(view,[x,y,z+this.explode*(p.layer-2)]);let material=p.mat;
      if(p.role==='gear'||p.role==='rotor')material=this.material.gear;else if(p.mat==='titanium')material=this.material.metal;else if(p.mat==='steel'&&p.layer===3)material=this.material.screw;
      const color=material==='titanium'?[.15,.16,.18]:(this.data.palette[material]||this.data.palette[p.mat]);gl.uniformMatrix3fv(this.loc.rot,false,rot);gl.uniform3fv(this.loc.offset,offset);gl.uniform3fv(this.loc.color,color);gl.uniform1f(this.loc.rough,this.material.finish==='polish'?.12:this.material.finish==='matte'?.74:p.rough);
      gl.bindBuffer(gl.ARRAY_BUFFER,m.p);gl.enableVertexAttribArray(this.loc.p);gl.vertexAttribPointer(this.loc.p,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.n);gl.enableVertexAttribArray(this.loc.n);gl.vertexAttribPointer(this.loc.n,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
    }
  }
  animate(t){if(this.last===undefined)this.last=t;const dt=Math.min((t-this.last)/1000,.05);this.last=t;if(this.spin&&this.active&&!document.hidden){this.time+=dt;this.draw()}this.frame=requestAnimationFrame(this.animate)}
  rotate(x,y){this.yaw+=x;this.pitch=Math.max(-1.5,Math.min(1.5,this.pitch+y));this.draw()}
  magnify(f){this.zoom=Math.max(.55,Math.min(2.7,this.zoom*f));this.draw()}
  reset(){this.yaw=.28;this.pitch=.3;this.zoom=1;this.explode=0;this.draw()}
}
