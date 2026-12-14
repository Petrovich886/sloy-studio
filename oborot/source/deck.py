# OB-33. Fixed body of a layered turntable model; movable parts in deck.js.
# blender -b -t 4 -P source/deck.py -- /absolute/output.png 1800 16
import bpy as b, math as m, sys
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
out,size,samples=sys.argv[sys.argv.index('--')+1:][:3]
from pathlib import Path
import os
def mat(name,hex,metal=0,rough=.29,texture=''):
 a=b.data.materials.new(name);a.use_nodes=True
 nodes=a.node_tree.nodes;n=nodes['Principled BSDF'];l=a.node_tree.links
 base=tuple((int(hex[t:t+2],16)/255)**2.2 for t in (0,2,4))+(1,)
 n.inputs['Base Color'].default_value=base;n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=rough
 if texture:
  co=nodes.new('ShaderNodeTexCoord');mul=nodes.new('ShaderNodeVectorMath');mul.operation='MULTIPLY'
  mul.inputs[1].default_value={'wood':(4,5,180),'metal':(3,283,5),'rubber':(80,80,80)}[texture]
  l.new(co.outputs['Generated'],mul.inputs[0])
  noise=nodes.new('ShaderNodeTexNoise');l.new(mul.outputs[0],noise.inputs[0]);noise.inputs['Scale'].default_value=2.75;noise.inputs['Detail'].default_value=2.3
  mix=nodes.new('ShaderNodeMixRGB');mix.inputs[1].default_value=tuple(x*({'wood':.22,'metal':.75,'rubber':.52}[texture]) for x in base[:3])+(1,);mix.inputs[2].default_value=tuple(x*1.15 for x in base[:3])+(1,)
  l.new(noise.outputs[0],mix.inputs[0]);l.new(mix.outputs[0],n.inputs['Base Color'])
 return a
silver=mat('Brushed satin','b9bab3',.72,.35,'metal');light=mat('Chamfer','f9ece2',.85,.2);nickel=mat('Polished nickel','dfe1de',.96,.17);steel=mat('Turned titanium','919693',.9,.275);pewter=mat('Motor mount','444342',.68,.35);graph=mat('Graphite enamel','252625',.52,.31);black=mat('EPDM','151617',.01,.42,'rubber');ink=mat('Ink','131313',0,.6);jet=mat('Dark rubber','090b0c',.18,.54);coal=mat('Turned rubber','1c1e1e',.09,.42);ivory=mat('Markings','f2efdc',0,.4);wood=mat('Oiled walnut','865236',0,.42,'wood');red=mat('Scarlet','fc3a17',.12,.26);ceramic=mat('Light enamel','efebe2',.2,.245)
def finish(o,a,bevel=0):
 o.data.materials.append(a)
 if bevel:
  v=o.modifiers.new('Rolled edge','BEVEL');v.width=bevel;v.segments=4;v.harden_normals=True
  o.modifiers.new('Normals','WEIGHTED_NORMAL')
 return o
def box(x,y,z,w,h,d,a,bevel=0,angle=0):
 b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=b.context.object
 o.dimensions=(w,h,d);b.ops.object.transform_apply(location=False,rotation=False,scale=True);o.rotation_euler.z=angle
 return finish(o,a,bevel)
def cyl(x,y,z,r,h,a,bev=0,n=96):
 b.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=(x,y,z));o=b.context.object
 for p in o.data.polygons:p.use_smooth=abs(p.normal.z)<.1
 return finish(o,a,bev)
def ring(x,y,z,rad,w,a,n=224):
 b.ops.mesh.primitive_torus_add(major_segments=n,minor_segments=8,location=(x,y,z),major_radius=rad,minor_radius=w)
 o=b.context.object
 for p in o.data.polygons:p.use_smooth=True
 return finish(o,a)
def ticks(x,y,z,r,r2,n,width,a,phase=0,pad=.011):
 verts=[];faces=[]
 for j in range(n):
  t=phase+j*2*m.pi/n;co=m.cos(t);si=m.sin(t);i=len(verts)
  for h in (z-pad,z+pad):
   for dist,q in [(r,-width/2),(r2,-width/2),(r2,width/2),(r,width/2)]:
    verts.append((x+co*dist-si*q,y+si*dist+co*q,h))
  for f in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:faces.append(tuple(i+k for k in f))
 mesh=b.data.meshes.new('Milled teeth');mesh.from_pydata(verts,[],faces);obj=b.data.objects.new('Teeth',mesh);sc.collection.objects.link(obj);finish(obj,a,.003)
font=b.data.fonts.load(os.environ.get('OBOROT_INTER_BOLD','/usr/share/fonts/truetype/artifacts/inter/Inter_700Bold.ttf'))
def label(x,y,z,t,size=.117,a=ink):
 f=b.data.curves.new('Engraving','FONT');f.body=t;f.font=font;f.size=size;f.align_x='CENTER';f.align_y='CENTER';f.resolution_u=9
 ob=b.data.objects.new(t,f);sc.collection.objects.link(ob);ob.location=(x,y,z);finish(ob,a)
def screw(x,y,z=.009):
 cyl(x,y,z,.087,.03,pewter,.009,36);cyl(x,y,z+.021,.068,.027,nickel,.012,36)
 box(x,y,z+.037,.107,.016,.006,ink,.002,.56);box(x,y,z+.037,.103,.016,.006,ink,.002,2.13)
for x in (-5.42,5.42):
 for y in (-4.2,4.2):cyl(x,y,-.85,.59,.33,black,.13);cyl(x,y,-.83,.595,.065,pewter,.018)
box(0,0,-.575,12.92,9.93,.571,wood,.13)
box(0,0,-.285,12.9,9.89,.045,jet,.019)
box(0,0,-.131,12.89,9.86,.262,silver,.082)
for x in (-6.17,6.17):
 for y in (-4.655,4.66):screw(x,y)
cx,cy=-1.48,.22
for z,r,h,a,edge in [(.022,4.43,.05,jet,.022),(.065,4.398,.076,pewter,.026),(.136,4.34,.123,nickel,.04),(.235,4.32,.16,graph,.03),(.335,4.286,.075,steel,.022),(.384,4.17,.043,nickel,.016),(.438,4.098,.114,black,.034),(.506,4.056,.036,coal,.009),(.531,4.01,.022,jet,.007)]:
 cyl(cx,cy,z,r,h,a,edge,360)
for i in range(3):ticks(cx,cy,.157+.057*i,4.295,4.344,230+i*8,.072-i*.005,light,i*.01,.017)
ticks(cx,cy,.375,4.194,4.249,260,.066,graph)
for r in [4.318,4.285,4.13]:ring(cx,cy,.38,r,.012,light,360)
for i in range(25):ring(cx,cy,.546,3.96-i*.100,.015 if i%5 else .031,coal if i%4==0 else black,360)
for r in [1.31,1.265,.53,.48,.436]:ring(cx,cy,.544,r,.014,coal)
cyl(cx,cy,.56,.315,.04,pewter,.02);cyl(cx,cy,.59,.232,.058,steel,.02)
bx,by=4.25,2.48

for (z,r,h),a in zip([(.035,1.13,.075),(.113,1.08,.116),(.18,.98,.057),(.232,.912,.073),(.302,.865,.09),(.375,.74,.115),(.49,.54,.139),(.57,.46,.07)],[jet,steel,graph,nickel,black,pewter,graph,nickel]):cyl(bx,by,z,r,h,a,.022)
ticks(bx,by,.27,.85,.91,60,.023,jet)
for j in [0,2.095,4.19]:screw(bx+.967*m.cos(j),by+.967*m.sin(j),.22)
box(4.25,-1.72,.17,.53,.37,.34,graph,.076)
for x in [4.092,4.408]:box(x,-1.72,.42,.068,.34,.45,black,.031)
cyl(5.28,1.06,.256,.21,.512,nickel,.02);box(5.28,.82,.522,.106,.606,.08,jet,.039)
def knob(x,y,r,color):
 cyl(x,y,.04,r*1.08,.086,black,.03);cyl(x,y,.154,r,.218,steel,.025)
 ticks(x,y,.164,r*.983,r*1.008,73,r*.038,graph,.068)
 cyl(x,y,.273,r*.981,.04,light,.019);cyl(x,y,.296,r*.89,.03,color,.014)
 ring(x,y,.312,r*.774,.009,steel,128);box(x-r*.19,y+r*.57,.31,.032,r*.51,.012,jet,.002,.28)
knob(5.41,-3.7,.575,silver);label(5.41,-4.43,.006,'VOLUME',.148)
for i in range(15):
 a=-.43+i*.285
 box(5.41+.699*m.cos(a),-3.7+.699*m.sin(a),.008,.083 if i%7 else .145,.018,.012,ink,.002,a)
knob(-5.48,3.91,.437,graph);label(-5.48,4.517,.009,'POWER',.144);box(-5.48,4.109,.314,.032,.204,.009,red)
box(-5.47,-3.953,.065,1.14,.834,.145,graph,.065)
box(-5.47,-3.955,.17,.97,.663,.124,ceramic,.053);label(-5.47,-3.94,.24,'START',.187)
for i,t in enumerate(['33','45']):
 x=-4.30+.606*i;box(x,-4.24,.047,.537,.35,.09,pewter,.036);box(x,-4.24,.102,.464,.293,.073,nickel,.023)
 label(x,-4.24,.149,t,.157,ink);cyl(x,-4.547,.024,.042,.038,red if not i else ink,.012,32)
box(5.50,-.962,.018,.669,3.278,.039,pewter,.019);box(5.50,-.962,.04,.617,3.223,.038,black,.019);box(5.40,-.962,.072,.096,2.87,.033,jet,.016)
for i in range(29):box(5.654,-.962+.098*i,.067,.145 if i%7==0 else .086,.012,.015,ivory)
# The fader cap and its index mark follow pitch in deck.js.
label(5.5,.824,.012,'PITCH',.15);label(3.39,-3.71,.01,'OB–33',.213);label(3.39,-3.916,.012,'STEREO',.115);label(2.927,4.294,.009,'ОБОРОТ',.426)
for x in [1.893,1.992,2.094]:box(x,4.296,.009,.057,.283,.014,ink,.003,-.215)
def area(x,y,z,power,sx,sy,col):
 d=b.data.lights.new('Strip','AREA');d.energy=power;d.shape='RECTANGLE';d.size=sx;d.size_y=sy;d.color=col
 o=b.data.objects.new('Strip',d);sc.collection.objects.link(o);o.location=(x,y,z);o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area(-5.8,4.6,12,1510,8.3,7.8,(1,.949,.88));area(6,1,9,850,1.87,6.2,(.86,.918,1));area(-9,-6.5,5,560,2.9,6,(1,.901,.803));area(1,10,3,1110,7.9,1.25,(1,1,1))
sc.world=b.data.worlds.new('Studio');sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.72,.708,.666,1);sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.32
a=m.radians(23);b.ops.object.camera_add(location=(0,-m.sin(a)*26,.45+m.cos(a)*26),rotation=(a,0,0));cam=b.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=13.9;sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.samples=int(samples);sc.cycles.use_denoising=False;sc.cycles.max_bounces=4
sc.render.resolution_x=int(size);sc.render.resolution_y=round(int(size)*23/30);sc.render.resolution_percentage=100
sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.filepath=out;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
if os.environ.get('OBOROT_SAVE_BLEND')=='1':
 b.ops.file.pack_all()
 b.ops.wm.save_as_mainfile(filepath=str(Path(out).with_suffix('.blend')),compress=True)
b.ops.render.render(write_still=True)
