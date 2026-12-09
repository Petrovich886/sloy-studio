"""Original offline 3D concept imagery, not photographs or engineering CAD.
VTK + NumPy, deterministic series. Also exports the interactive geometry.
"""
import math, json, os, sys, hashlib
from pathlib import Path
import numpy as np
import vtk
from vtk.util.numpy_support import vtk_to_numpy, numpy_to_vtk
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/gallery'; OUT.mkdir(parents=True,exist_ok=True)
TAU=math.tau
palette={'titanium':(.28,.30,.32),'gold':(.80,.53,.19),'steel':(.69,.72,.74),'ruby':(.58,.035,.15),'black':(.09,.10,.115),'blue':(.13,.32,.55),'bronze':(.57,.31,.16)}

def ring_mesh(ro,ri,h,n=96,teeth=0):
    n=teeth*8 if teeth else n
    angles=np.arange(n)*TAU/n
    radii=np.full(n,ro)
    if teeth:
        radii=ro*np.array([.91,.91,.985,1,1,.985,.91,.91]*teeth)
    bevel=min(h*.23,(ro-ri)*.12,.035)
    loops=[(radii-bevel,-h/2),(radii,-h/2+bevel),(radii,h/2-bevel),(radii-bevel,h/2),(np.full(n,ri+bevel),h/2),(np.full(n,ri),h/2-bevel),(np.full(n,ri),-h/2+bevel),(np.full(n,ri+bevel),-h/2)]
    verts=[(float(r*math.cos(a)),float(r*math.sin(a)),z) for radii_,z in loops for r,a in zip(radii_,angles)]
    faces=[(k*n+i,k*n+(i+1)%n,((k+1)%8)*n+(i+1)%n,((k+1)%8)*n+i) for k in range(8) for i in range(n)]
    return poly(verts,faces)

def poly(v,f):
    p=vtk.vtkPoints(); [p.InsertNextPoint(*x) for x in v]; cells=vtk.vtkCellArray()
    for face in f:
        cells.InsertNextCell(len(face)); [cells.InsertCellPoint(i) for i in face]
    d=vtk.vtkPolyData();d.SetPoints(p);d.SetPolys(cells)
    tri=vtk.vtkTriangleFilter();tri.SetInputData(d);tri.Update()
    norm=vtk.vtkPolyDataNormals();norm.SetInputConnection(tri.GetOutputPort());norm.SetFeatureAngle(28);norm.SplittingOn();norm.ConsistencyOn();norm.AutoOrientNormalsOn();norm.Update()
    out=vtk.vtkPolyData();out.DeepCopy(norm.GetOutput());return out

def extruded(points,h):
    n=len(points);cx=sum(x for x,y in points)/n;cy=sum(y for x,y in points)/n;b=min(.03,h*.20);scale=.98
    v=[(cx+(x-cx)*sc,cy+(y-cy)*sc,z) for z,sc in [(-h/2,scale),(-h/2+b,1),(h/2-b,1),(h/2,scale)] for x,y in points]
    f=[tuple(range(n-1,-1,-1)),tuple(range(3*n,4*n))]
    f += [(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(3) for i in range(n)]
    return poly(v,f)

def rounded_bar(length,width,h):
    # horizontal capsule
    r=width/2; d=max(0,length/2-r)
    pts=[(d+r*math.cos(a),r*math.sin(a)) for a in np.linspace(-math.pi/2,math.pi/2,14)]
    pts += [(-d+r*math.cos(a),r*math.sin(a)) for a in np.linspace(math.pi/2,3*math.pi/2,14)]
    return extruded(pts,h)

CACHE={}
def mesh_ring(ro,ri,h,n=96,t=0):
    k=('r',ro,ri,h,n,t)
    if k not in CACHE:CACHE[k]=ring_mesh(ro,ri,h,n,t)
    return CACHE[k]
def mesh_bar(l,w,h):
    k=('b',l,w,h)
    if k not in CACHE:CACHE[k]=rounded_bar(l,w,h)
    return CACHE[k]

def part(mesh,xyz,mat,rot=0,layer=0,spin=0,rough=.28,role='fixed'):
    return dict(mesh=mesh,xyz=tuple(xyz),mat=mat,rot=rot,layer=layer,spin=spin,rough=rough,role=role)

def ring(ro,ri,h,xyz,mat,**kw):return part(mesh_ring(ro,ri,h),xyz,mat,**kw)
def bar(l,w,h,xyz,mat,**kw):return part(mesh_bar(l,w,h),xyz,mat,**kw)
def screw(x,y,z,mat='steel',layer=3):
    return [ring(.17,.001,.13,(x,y,z),mat,layer=layer,rough=.17),bar(.22,.045,.018,(x,y,z+.073),'black',rot=23+x*19,layer=layer)]
def jewel(x,y,z,layer=3,ro=.25):
    return [ring(ro,ro*.62,.09,(x,y,z),'gold',layer=layer,rough=.15),ring(ro*.62,ro*.20,.11,(x,y,z+.02),'ruby',layer=layer,rough=.11),ring(ro*.20,.001,.08,(x,y,z+.045),'black',layer=layer)]
def gear(x,y,z,r,t,spokes=5,mat='gold',spin=0,layer=1):
    a=[part(mesh_ring(r,r*.72,.16,t=t), (x,y,z),mat,layer=layer,spin=spin,role='gear',rough=.23),ring(r*.22,.04,.19,(x,y,z),mat,layer=layer,spin=spin,role='gear')]
    for k in range(spokes):
        ang=k*360/spokes;ar=math.radians(ang);d=r*.46
        # spokes use common pivot when exported
        a.append(bar(r*.67,r*.16,.13,(x+d*math.cos(ar),y+d*math.sin(ar),z),mat,rot=ang,layer=layer,spin=spin,role='gear'))
    for p in a:p['pivot']=(x,y,z)
    return a

def bridge(x1,y1,x2,y2,z,w=.5,mat='titanium',layer=3):
    l=math.hypot(x2-x1,y2-y1)+w;ang=math.degrees(math.atan2(y2-y1,x2-x1));x=(x1+x2)/2;y=(y1+y2)/2
    a=[bar(l,w,.28,(x,y,z),mat,rot=ang,layer=layer,rough=.38),bar(l-.12,w-.12,.035,(x,y,z+.16),'steel' if mat=='steel' else 'titanium',rot=ang,layer=layer,rough=.22)]
    return a+jewel(x1,y1,z+.20,layer)+screw(x2,y2,z+.20,layer=layer)

def rotor(x,y,z,r=3.3,mat='gold',layer=4,angle=0):
    a=[];rad=np.linspace(-.2,math.pi+.2,80);pts=[(r*math.cos(t),r*math.sin(t)) for t in rad]+[(r*.73*math.cos(t),r*.73*math.sin(t)) for t in rad[::-1]]
    a.append(part(extruded(pts,.24),(x,y,z),mat,rot=angle,layer=layer,spin=.18,role='rotor',rough=.24));a[-1]['pivot']=(x,y,z)
    for theta in [20,90,160]:
        t=math.radians(theta+angle);p=bar(r*.62,.32,.16,(x+math.cos(t)*r*.45,y+math.sin(t)*r*.45,z),mat,rot=theta+angle,layer=layer,spin=.18,role='rotor');p['pivot']=(x,y,z);a.append(p)
    return a+jewel(x,y,z+.18,layer,.3)

def calibre(variant=0,with_rotor=False,mat='titanium',wheel='gold'):
    a=[ring(3.92,3.55,.38,(0,0,-.45),mat,layer=0),ring(3.55,3.39,.26,(0,0,-.38),'steel',layer=0),ring(3.93,3.87,.10,(0,0,-.2),'gold',layer=0)]
    # open skeleton frame, not a solid plate
    for k in range(6):
        t=TAU*k/6+.13*(variant%3);x,y=3.36*math.cos(t),3.36*math.sin(t)
        a += [bar(1.52,.74,.25,(x*.84,y*.84,-.25),mat,rot=math.degrees(t),layer=0)]+screw(x,y,-.06,layer=0)
    off=(variant%3-1)*.13
    gears=[(-1.57,1.17,1.36,48,5),(.62,1.05,1.04,36,6),(1.75,-.37,.90,32,5),(-.10,-1.09,1.15,40,5),(-2.12,-1.18,.78,28,4),(2.35,1.57,.59,22,4)]
    for i,(x,y,r,t,s) in enumerate(gears):a+=gear(x,y+off*(i%2),.04+(i%2)*.07,r,t+(variant%2)*2,s,wheel,(-1)**i*(.28+.14*i),1)
    # barrel lid with fine concentric machined grooves
    a += [ring(1.18,.13,.17,(-1.57,1.17,.29),mat,layer=2,rough=.34)]
    for rr in np.linspace(.26,1.11,13):a.append(ring(float(rr),float(rr-.012),.009,(-1.57,1.17,.38),'steel',layer=2,rough=.4))
    a += jewel(-1.57,1.17,.43,2)
    # balance and simulated hairspring
    bx,by=1.64,-1.95
    a += gear(bx,by,.33,1.13,60,4,wheel,1.8,2)
    for rr in np.linspace(.15,.67,7):a.append(ring(float(rr),float(rr-.025),.017,(bx,by,.49),'blue',layer=2))
    a+=jewel(bx,by,.60,2,.27)
    a+=bridge(-2.87,.3,-.60,2.71,.69,.76,mat)+bridge(.64,1.05,2.81,2.09,.69,.66,mat)+bridge(-.10,-1.09,-2.72,-2.0,.70,.72,mat)+bridge(bx,by,2.94,-1.37,.77,.49,mat)
    for xx,yy in [(-2.9,2.1),(2.9,.95),(-.1,3.23),(-.1,-3.25)]:a+=screw(xx,yy,-.08,layer=0)
    if with_rotor:a+=rotor(0,0,1.12,3.31,wheel,4,variant*25)
    return a

def actor(p,exploded=0):
    m=vtk.vtkPolyDataMapper();m.SetInputData(p['mesh']);ac=vtk.vtkActor();ac.SetMapper(m)
    x,y,z=p['xyz'];ac.SetPosition(x,y,z+exploded*p['layer']);ac.RotateZ(p['rot'])
    pr=ac.GetProperty();pr.SetColor(*palette[p['mat']]);pr.SetInterpolationToPBR();pr.SetMetallic(.92 if p['mat'] not in ('ruby','black') else .18);pr.SetRoughness(p['rough']);pr.SetAmbient(.18);return ac

ren=vtk.vtkRenderer();ren.SetBackground(.012,.012,.015);ren.AutomaticLightCreationOff()
win=vtk.vtkRenderWindow();win.SetOffScreenRendering(1);win.SetMultiSamples(4);win.AddRenderer(ren)
for pos,col,power in [((4,-6,8),(1,.84,.65),1.7),((-6,2,5),(.66,.78,1),1.25),((1,7,3),(1,.71,.36),1.3),((0,0,12),(.96,.97,1),.5)]:
    l=vtk.vtkLight();l.SetLightTypeToSceneLight();l.SetPosition(*pos);l.SetFocalPoint(0,0,0);l.SetColor(*col);l.SetIntensity(power);ren.AddLight(l)
# Ambient image-based lighting, created locally as a neutral studio environment.
# Equirectangular studio softboxes and strip lights for metallic reflections.
h,w=256,512; yy,xx=np.mgrid[0:h,0:w]; env=np.full((h,w,3),.012,np.float32)
for cx,cy,sx,sy,level,col in [(90,55,40,22,4.5,(1,.88,.68)),(310,78,28,70,3.6,(.72,.84,1)),(430,120,12,50,2.1,(1,.67,.27)),(180,12,65,12,3.1,(1,1,1)),(256,190,85,15,.7,(.7,.8,1))]:
    dx=np.minimum(abs(xx-cx),w-abs(xx-cx)); weight=np.exp(-((dx/sx)**4+((yy-cy)/sy)**4))*level
    env+=weight[...,None]*np.array(col,dtype=np.float32)
img=vtk.vtkImageData();img.SetDimensions(w,h,1);img.GetPointData().SetScalars(numpy_to_vtk(env.reshape(-1,3),deep=True,array_type=vtk.VTK_FLOAT));tex=vtk.vtkTexture();tex.SetInputData(img);tex.SetColorModeToDirectScalars();tex.InterpolateOn();tex.MipmapOn();ren.SetEnvironmentTexture(tex,False);ren.SetUseImageBasedLighting(True)

def render(parts,path,target=(0,0,0),distance=12,az=0,tilt=23,explode=0,size=(900,650)):
    ren.RemoveAllViewProps()
    for p in parts:ren.AddActor(actor(p,explode))
    # backdrop with muted graphite metallic surface
    # No floor in macro studio renders; pure black backdrop.
    cam=ren.GetActiveCamera();a=math.radians(az);t=math.radians(tilt);x,y,z=target;cam.SetFocalPoint(x,y,z);cam.SetPosition(x+distance*math.sin(t)*math.cos(a),y+distance*math.sin(t)*math.sin(a),z+distance*math.cos(t));cam.SetViewUp(0,1,0);cam.SetViewAngle(39);ren.ResetCameraClippingRange();win.SetSize(*size);win.Render()
    w=vtk.vtkWindowToImageFilter();w.SetInput(win);w.ReadFrontBufferOff();w.Update();arr=vtk_to_numpy(w.GetOutput().GetPointData().GetScalars()).reshape(size[1],size[0],3)[::-1].copy();im=Image.fromarray(arr)
    im.save(path,'WEBP',quality=87,method=4)

CATS=[('calibres','Калибры'),('gears','Зубчатые колёса'),('jewels','Рубины'),('bridges','Мосты'),('balance','Баланс'),('rotors','Роторы'),('barrels','Барабаны'),('finishes','Отделка'),('exploded','Послойный вид'),('assembly','Композиции деталей')]
NAMES=[['Обсидиан','Полночь','Сатурн','Атлас','Вектор','Орбита','Ноктюрн','Эхо','Астра','Меридиан'],['Тонкий венец','Косые спицы','Золотая пара','Малое колесо','Триб','Сатинированный венец','Радиальная пара','Большое колесо','Открытый центр','Три колеса'],['Опора баланса','Камень в шатоне','Рубиновая пара','Полированный шатон','Опора моста','Двойная опора','Камень колеса','Три рубина','Грань камня','Рубиновый акцент'],['Диагональ','Титановый мост','Светлая фаска','Золотой мост','Двойной мост','Открытый профиль','Графитовый мост','Опора анкерного узла','Фрезерованный мост','Сборка мостов'],['Балансир','Синяя спираль','Кольцо баланса','Радиальный узел','Золотой обод','Стальной баланс','Узел регулировки','Опора спирали','Тёмный обод','Открытый регулятор'],['Полукруг','Сектор','Скелетон','Ротор с тремя спицами','Тёмный ротор','Светлый сектор','Медный ротор','Радиальный ротор','Золотой сектор','Автоподзавод'],['Барабан','Радиальные риски','Сатинирование','Венец барабана','Пружинный блок','Стальное кольцо','Графитовый барабан','Золотая крышка','Полированная ось','Два барабана'],['Тёплый металл','Графит','Светлая сталь','Латунь','Синяя сталь','Кольца обработки','Фаски','Радиальные линии','Контраст металлов','Полировка'],['Три уровня','Мосты и колёса','Верхний уровень','Открытая база','Сборка с ротором','Разнесённый баланс','Конструкция калибра','Высокий разнос','Рама механизма','Модульный вид'],['Разложенные колёса','Мост и рубины','Группа винтов','Радиальная композиция','Ротор и баланс','Пара механизмов','Золото и титан','Детали на подложке','Узел в сборе','Набор компонентов']]

def make_scene(ci,i):
    mat=['titanium','steel','black'][i%3];wheel=['gold','steel','bronze','gold','blue'][i%5];az=22+i*37;tilt=12+(i%5)*10
    if ci==0:return calibre(i,i%3==1,mat,wheel),(0,0,.1),13,az,tilt,0
    if ci==1:
        a=gear(-.65,0,.15,1.42,32+i*2,3+i%5,wheel,.5)+gear(1.45,.3,.05,.88,24+i,4,mat,-.5)
        if i%3==0:a+=gear(.7,-1.7,.1,.7,20+i,5,'gold')
        return a,(.2,-.2,.1),6.8,az,tilt,0
    if ci==2:
        a=bridge(-1.75,0,1.4,.3,.05,.9,mat,0)+jewel(-.4,.85,.2,0,.35+i*.025)
        if i%2:a+=jewel(.8,-.7,.15,0,.4)
        return a,(-.5,.05,.1),5.4,az,tilt,0
    if ci==3:
        a=bridge(-1.8,-.6,1.5,.8,.1,.6+i*.065,mat,0)+bridge(-1.2,1.1,1.8,-.8,-.2,.5,wheel,0)
        return a,(0,0,0),6.6,az,tilt,0
    if ci==4:
        a=gear(0,0,.12,1.45,48+i*2,3+i%4,wheel,1,0)
        for rr in np.linspace(.12,.94,9+i%4):a.append(ring(float(rr),float(rr-.03),.04,(0,0,.26),'blue',layer=0))
        a+=jewel(0,0,.38,0,.3)+bridge(-1.3,.2,1.8,-.3,.52,.42,mat,0)
        return a,(.1,0,.2),5.8,az,tilt,0
    if ci==5:return rotor(0,0,.1,2.2+i*.04,wheel,0,i*21)+[ring(2.58,2.42,.14,(0,0,-.15),mat,layer=0)],(0,0,0),8.5,az,tilt,0
    if ci==6:
        a=gear(0,0,.05,1.7,52+i*2,5,wheel,layer=0)+[ring(1.5,.10,.22,(0,0,.27),mat,layer=0)]
        for rr in np.linspace(.19,1.43,16+i):a.append(ring(float(rr),float(rr-.014),.018,(0,0,.39),wheel,layer=0))
        return a+jewel(0,0,.48,0,.27),(0,0,.2),5.8,az,tilt,0
    if ci==7:
        a=[bar(4.5,2.5,.28,(0,0,.0),wheel,rot=13*i,rough=.17+.065*(i%6))]
        for k in range(32):a.append(bar(3.2,.018,.008,(0,-.85+k*.055,.15),mat,rot=13*i,rough=.5))
        a+=screw(-1,0,.23,layer=0)+jewel(1,0,.23,0,.45)
        return a,(0,0,.1),6.6,az,tilt,0
    if ci==8:return calibre(i,i%2==0,mat,wheel),(0,0,1.1),15.3,az,40+i%3*10,.46+i*.05
    a=gear(-1.6,.5,.13,1.2,36+i*2,4+i%3,wheel,layer=0)+bridge(.5,-.6,2,.6,.1,.62,mat,0)+jewel(.3,1.55,.12,0,.35)+screw(-.3,-1.3,.1,layer=0)+screw(1.5,-1.3,.1,layer=0)
    return a,(0,0,.1),7.4,az,tilt,0

def export_model():
    models=[];meshes={};mesh_ids={}
    for variant in range(3):
        items=[]
        for p in calibre(variant,variant==1):
            key=id(p['mesh']);
            if key not in mesh_ids:
                mid=str(len(mesh_ids));mesh_ids[key]=mid;mesh=p['mesh'];v=vtk_to_numpy(mesh.GetPoints().GetData());n=vtk_to_numpy(mesh.GetPointData().GetNormals());cells=vtk_to_numpy(mesh.GetPolys().GetConnectivityArray()).reshape(-1,3);meshes[mid]={'v':np.round(v,4).ravel().tolist(),'n':np.round(n,4).ravel().tolist(),'i':cells.ravel().tolist()}
            q={k:v for k,v in p.items() if k!='mesh'};q['mesh']=mesh_ids[key];items.append(q)
        models.append(items)
    (ROOT/'assets/model.json').write_text(json.dumps({'meshes':meshes,'models':models,'palette':palette},separators=(',',':')))

if __name__=='__main__':
    if '--sample' in sys.argv:
        render(calibre(1,False),ROOT/'assets/sample.webp',distance=11.8,az=32,tilt=30,size=(1100,760));print('sample');sys.exit()
    manifest=[]
    for ci,(key,cat) in enumerate(CATS):
        for i in range(10):
            filename=f'{key}-{i+1:02}.webp';p=OUT/filename;parts,target,dist,az,tilt,exp=make_scene(ci,i)
            if not p.exists():render(parts,p,target,dist,az,tilt,exp,(960,640))
            manifest.append({'id':ci*10+i+1,'file':'assets/gallery/'+filename,'category':key,'categoryName':cat,'title':NAMES[ci][i],'width':960,'height':640,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
        print(key,10,flush=True)
    render(calibre(0,False),ROOT/'assets/hero-model.webp',distance=10.2,az=23,tilt=37,size=(1600,1050))
    export_model();(ROOT/'assets/gallery.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));print('complete',len(manifest),flush=True)
