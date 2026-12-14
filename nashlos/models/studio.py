import bpy, math, os, random, sys
from math import sin,cos,pi,sqrt,atan2,radians
from mathutils import Vector as V, Matrix, Euler
from pathlib import Path
R=random.Random(219032)
def rr(a=0,b=1):return R.uniform(a,b)
def pick(arr):return R.choice(arr)
def rgb(c):
 if not isinstance(c,str):return c
 return tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])
def tone(c,k):return tuple(min(1,max(.0005,q*k))for q in rgb(c))
def clamp(x,l=0,r=1):return min(r,max(l,x))
def blend(a,b,t):return tuple(u+(v-u)*t for u,v in zip(rgb(a),rgb(b)))
I=Matrix.Identity(3)
def mx(r):return r if isinstance(r,Matrix)else Euler(r,'XYZ').to_matrix() if isinstance(r,tuple)else Matrix.Rotation(r,3,'Z')if r else I
def on(c,x=0,y=0,z=0):return V(c)+V((x,y,z))
def direction(a,b):
 d=V(b)-V(a)
 return d.to_track_quat('Z','Y').to_matrix()
def conv(c):return tuple(round(v,5)for v in rgb(c))
def generate():
 global vertices,faces,colors,smooth
 vertices=[];faces=[];colors=[];smooth=[]
def addpts(p):k=len(vertices);vertices.extend(p);return k
def fac(f,c,s=False):faces.append(f);colors.append(c);smooth.append(s)
def rings(n,pts,c,s=True,cap=True):
 start=len(vertices)
 for L in pts:vertices.extend(L)
 for i in range(len(pts)-1):
  base=start+n*i
  for a in range(n):
   b=base+(a+1)%n;a+=base
   fac((a,b,b+n,a+n),c,s)
 if cap:
  fac(tuple(range(start+n-1,start-1,-1)),c)
  last=start+(len(pts)-1)*n;fac(tuple(range(last,last+n)),c)
trigs={}
def loop(n):
 if n not in trigs:trigs[n]=[(cos(2*pi*j/n),sin(2*pi*j/n))for j in range(n)]
 return trigs[n]
def ball(P,S,C,r=0,n=12,h=7,tip=0):
 m=mx(r);x,y,z=S if isinstance(S,tuple)or isinstance(S,list)else (S,S,S)
 p=V(P);rect=[]
 for j in range(h+1):
  lat=(j/h-.5)*3.105
  a,b=cos(lat)*(1-tip*sin(lat)),sin(lat)
  rect.append([p+m@V((x*a*g,y*a*f,z*b)) for g,f in loop(n)])
 rings(n,rect,C)
def beam(P,Q,a,b,C,n=10):
 v,u=V(P),V(Q)
 if (u-v).length<1e-5:return
 M=direction(P,Q)
 rings(n,[[p+M@V((g*r,f*r,0))for g,f in loop(n)]for p,r in [(v,a),(u,b)]],C)
def box(P,S,C,r=0,b=.02):
 p=V(P);x,y,z=[q*.5 for q in S];m=mx(r);a=min(x*.7,y*.7,z*.7,b)
 def outline(x,y,t,k):
  return [p+m@V((u,v,t))for u,v in [(x,-y+k),(x,y-k),(x-k,y),(-x+k,y),(-x,y-k),(-x,-y+k),(-x+k,-y),(x-k,-y)]]
 if a>0:rings(8,[outline(x-a,y-a,-z,.0001),outline(x,y,-z+a,a),outline(x,y,z-a,a),outline(x-a,y-a,z,.0001)],C,False)
 else:rings(8,[outline(x,y,-z,.0001),outline(x,y,z,.0001)],C,False)
def plank(A,B,w,d,C,b=.012):
 a,p=V(A),V(B)
 box((a+p)*.5,(w,d,(a-p).length),C,direction(a,p),b)
def hoop(c,rad,wire,col,r=0,n=22,k=6):
 m=mx(r);p=V(c)
 rings(k,[[p+m@V((g*(rad+wire*a),f*(rad+wire*a),wire*b))for a,b in loop(k)]for g,f in loop(n)+[loop(n)[0]]],col,True,False)
def weld(name,grain=True):
 me=bpy.data.meshes.new(name+' mesh')
 me.from_pydata(vertices,[],faces)
 obj=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(obj)
 me.polygons.foreach_set('use_smooth',smooth)
 vcol=me.color_attributes.new(name='Slip',type='FLOAT_COLOR',domain='CORNER')
 from array import array
 data=array('f');cache={}
 for i,c in enumerate(colors):
  if c not in cache:cache[c]=(*rgb(c),1)
  data.extend(cache[c]*len(faces[i]))
 vcol.data.foreach_set('color',data)
 mat=bpy.data.materials.new('Urban enamel'); mat.use_nodes=True;mat.diffuse_color=(1,.7,.2,1)
 nodes=mat.node_tree.nodes;links=mat.node_tree.links;bs=nodes.get('Principled BSDF')
 bs.inputs['Roughness'].default_value=.72;bs.inputs['Specular IOR Level'].default_value=.29
 paint=nodes.new('ShaderNodeVertexColor');paint.layer_name='Slip'
 links.new(paint.outputs['Color'],bs.inputs['Base Color'])
 if grain:
  coord=nodes.new('ShaderNodeTexCoord')
  tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=28;tex.inputs['Detail'].default_value=2.2
  links.new(coord.outputs['Object'],tex.inputs['Vector'])
  bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.21;bump.inputs['Distance'].default_value=.008
  links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
 me.materials.append(mat);me.update()
 print('Assembly',name,len(vertices),len(faces),flush=True);generate();return obj

def setup(w,h,width,target,tilt=32):
 global sc,cam
 bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
 sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=spp
 sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=True
 sc.cycles.max_bounces=3;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=1
 sc.cycles.sample_clamp_indirect=3.;sc.render.film_transparent=True
 sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.resolution_percentage=100
 sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
 sc.render.image_settings.compression=55;sc.cycles.pixel_filter_type='BLACKMAN_HARRIS';sc.cycles.filter_width=1.42
 sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.22
 world=bpy.data.worlds.new('Sky');world.use_nodes=True
 node=world.node_tree.nodes['Background'];node.inputs[0].default_value=(.94,.968,1,1);node.inputs[1].default_value=.82;sc.world=world
 bpy.ops.object.camera_add(location=on(target,0,-30*cos(radians(tilt)),30*sin(radians(tilt))))
 cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=width;cam.rotation_euler=(V(target)-cam.location).to_track_quat('-Z','Y').to_euler();sc.camera=cam
 bpy.ops.object.light_add(type='SUN',location=(-6,-5,10))
 sun=bpy.context.object;sun.rotation_euler=V((.65,.37,-1)).to_track_quat('-Z','Y').to_euler()
 sun.data.energy=3.74;sun.data.angle=radians(9);sun.data.color=(1,.947,.84)
 for pos,power,size,color in [((-4,-5,11),450,6,(1,.91,.83)),((4,5,8),750,5,(1,.944,.78))]:
  bpy.ops.object.light_add(type='AREA',location=pos)
  lamp=bpy.context.object;lamp.data.energy=power;lamp.data.color=color;lamp.data.shape='DISK';lamp.data.size=size
  lamp.rotation_euler=(V(target)-lamp.location).to_track_quat('-Z','Y').to_euler()
 generate()
def render(name):
 sc.render.filepath=str(Path(here,name+'.png'));bpy.ops.render.render(write_still=True)
# Rounded rectangles with bevelled corners in the XY plane, lofted in Z.
def rounded(p,s,c,b=.12,rot=0,edge=.04,n=5):
 m=mx(rot);x,y,z=[q*.5 for q in s];u=min(edge,x*.55,y*.55,z*.69,b*.89)
 layers=[(-z,u),(-z+u*.31,u*.26),(-z+u,0),(z-u,0),(z-u*.31,u*.26),(z,u)]if u else [(-z,0),(z,0)]
 a=min(x*.995,y*.995,b);t=V(p);arr=[]
 for dz,k in layers:
  points=[]
  for i,(g,f)in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
   for j in range(n):
    ang=pi*.5*(i+j/(n-1))
    points.append(t+m@V((g*(x-a)+(a-k)*cos(ang),f*(y-a)+(a-k)*sin(ang),dz)))
  arr.append(points)
 rings(4*n,arr,c,True)
def tube(points,r,c,n=8):
 for p,q in zip(points,points[1:]):beam(p,q,r,r,c,n)
 for p in points[1:-1]:ball(p,r,c,n=7,h=4)
def rect(p,s,c,b=.12,a=0,e=.04):
 rounded(p,(s[0],s[2],s[1]),c,b,mx(a)@mx((pi/2,0,0)),e)
def spin(start,p,rot):
 m=mx(rot)
 for v in range(start,len(vertices)):vertices[v]=m@vertices[v]+V(p)
def dial(p,r,d,col,n=26):
 beam(on(p,0,d*.5),on(p,0,-d*.5),r,r,col,n)
def cyl(p,r,d,col,n=26):beam(on(p,0,0,-d*.5),on(p,0,0,d*.5),r,r,col,n)
mode,out,w,spp=sys.argv[sys.argv.index('--')+1:][:4];w=int(w);spp=int(spp);here=Path(__file__).parent
if mode=='items':exec((here/'objects.py').read_text())
elif mode=='atlas':exec((here/'city.py').read_text())
else:raise Exception('mode unknown')
