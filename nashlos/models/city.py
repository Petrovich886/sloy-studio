# A fictional river town with five public landmarks. Orthographic map projection.
angle=54;yaw=12;target=V((0,0,.366));width=22
setup(w,round(w*2/3),width,target,angle)
cam.location=mx(-radians(yaw))@(cam.location-target)+target
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
def screen(x,y,z=0):
 u,v,k=mx(radians(yaw))@(V((x,y,z))-target)
 return [round(50+100*u/width,2),round(50-150*(v*sin(radians(angle))+k*cos(radians(angle)))/width,2)]
print('Projection',[(p,screen(*p))for p in [(-5.4,4.3,1.35),(5.63,4.23,1.2),(-.3,-.6,.88),(-6.3,-3.9,.79),(5.8,-4.8,.863)]],flush=True)
ivory='faf3db';snow='fffdf8';steel='456076';sky='9cc6d4';navy='223d58';gold='ffb62a';coral='e25234';red='c83724';mint='589d8c';graphite='253846';wood='b17642';ochre='dfa654';sand='e4d2ae';paving='e7e3d7';road='999fa8';curb='dbd5c4';water='249fce'
trees=['5d9c58','619f42','8bb251','558848','83ad50','499252','76b162','91ba4d']
roofs=['d56848','c35c46','5c8190','769795','428e97','ee9c57','c95d48','7e8790']
facades=['e8b398','f3c691','f3d6a6','d3d0b7','df9e7b','e4b67a','dc8997','a6c2bf','e4dfbe','efebd6']
cars=[snow,snow,ivory,red,coral,gold,'4cacc1','18819e','3661aa','47698c','dbe6e9']
def sq(x,y,z,w,h,d,c,r=0):box((x,y,z),(w,h,d),c,r,0)
def quad(pts,c):
 base=addpts([V(p)for p in pts]);fac(tuple(range(base,base+len(pts))),c)
def path(a,b,width,col,z=.082):
 P,Q=V((a[0],a[1],z)),V((b[0],b[1],z))
 sq(*(P+Q)*.5,(P-Q).length,width,.027,col,atan2((Q-P).y,(Q-P).x))
def dome(x,y,z,rx,ry,rz,c,base=True):
 ball((x,y,z),(rx,ry,rz),c,n=26,h=16)
 if base:rounded((x,y,z-.082),(rx*2.15,ry*2.15,.161),ivory,.092)
def cap(x,y,z,w,h,s,c):
 for j in [-1,1]:
  # pitched roof 
  d=math.hypot(h*.5,s)
  sq(x,y+j*h*.25,z+s*.5,w,d,.079,c,(-j*atan2(s,h*.5),0,0))
  for edge in [-1,1]:
   t=x+edge*(w*.5-.088)
   quad([(t,y,z),(t,y+j*h*.5,z),(t,y,z+s)],ivory)
 sq(x,y,z+s,w+.048,.077,.076,tone(c,.955))
def house(x,y,w,h,n=2,facade=None,top=None):
 z=n*.61+.16;c=facade or pick(facades);sh=top or pick(roofs)
 box((x,y,.092+z/2),(w,h,z),c,b=.031)
 sq(x,y,z+.096,w+.07,h+.07,.123,ivory)
 sq(x,y,.208,w+.032,h+.032,.245,blend(c,steel,.336))
 for floor in range(n):
  t=.551+floor*.61
  for side in [0,1]:
   wide=w if side==0 else h;columns=round(wide/.481)
   for a in range(columns):
    cx=x-w/2-.013+(a+.5)/columns*w if side==0 else x-w/2-.013
    cy=y-h/2-.013 if side==0 else y-h/2-.013+(a+.5)/columns*h
    glass=pick([steel,navy,'6d8995','b4c2c4'])
    sq(cx,cy,t,.235 if side==0 else .033,.033 if side==0 else .225,.334,glass)
    sq(cx-.013,cy-.009,t-.19,.293 if side==0 else .07,.07 if side==0 else .293,.056,ivory)
 sq(x,y-h*.5-.033,.353,.379,.091,.594,navy)
 if R.random()<.632:
  cap(x,y,z+.147,w+.167,h+.193,min(.443,h*.27),sh)
  sq(x-w*.216,y+h*.175,z+.432,.253,.23,.672,facade or c)
 else:
  sq(x,y,z+.184,w-.141,h-.139,.122,sh)
  sq(x+w*.22,y,z+.41,w*.325,.521,.379,blend(ivory,sh,.33))
def sycamore(x,y,s=1,kind=0,fl=None,z=.1):
 C=fl or pick(trees)
 if kind==3:
  ball((x,y,z+.21*s),(.228*s,.201*s,.224*s),C,n=7,h=5);return
 beam((x,y,z),(x,y,z+s*.721),.075*s,.051*s,wood,7)
 if kind==2:
  for j in range(3):
   beam((x,y,z+s*(.25+.306*j)),(x,y,z+s*(1.167+.306*j)),s*(.407-.051*j),.015,C if j%2 else tone(C,1.08),8)
 elif kind==1:ball((x,y,z+.78*s),(.256*s,.254*s,.672*s),C,n=8,h=5,tip=.15)
 else:
  ball((x,y,z+.83*s),(.46*s,.487*s,.539*s),C,n=8,h=5,tip=.119)
  for j in [1,2,3]:
   ball((x+s*cos(j*2.08)*.239,y+s*sin(j*2.08)*.233,z+s*rr(.618,.9)),(.303*s,.303*s,.336*s),tone(C,rr(.91,1.12)),n=7,h=5)
def human(x,y,z=.11):
 c=pick(cars);ball((x,y,z+.127),(.053,.059,.113),c,n=7,h=4)
 ball((x,y,z+.246),.048,pick(['9d5536','edb183','a47853','854d32']),n=7,h=4)
def carriage(x,y,a,c=None,van=False,z=.015):
 c=c or pick(cars);start=len(vertices)
 for j in [-1,1]:
  for f in [-1,1]:dial((.239*j,.164*f,.104),.085,.084,graphite,8)
 box((0,0,.158),(.786,.375,.176),c,b=.062)
 box((-.009,0,.274),(.598 if van else .482,.343,.19),graphite,b=.065)
 box((-.009,0,.364),(.531 if van else .387,.334,.051),c,b=.026)
 for s in [-1,1]:
  sq(s*.244,0,.289,.031,.36,.158,c)
  sq(.393,s*.117,.148,.019,.084,.067,snow)
 spin(start,(x,y,z),a)
def street(x,y,w,h):
 sq(x,y,-.025+(0 if h>w else .002 if w>6 else .004),w,h,.115,road)
 n=int(max(w,h)/.93)
 for i in range(n):
  p=((i+.5)/n-.5)*max(w,h)
  sq(x+(p if w>h else 0),y+(p if h>w else 0),.039+(.001 if h>w else .0016),.376 if w>h else .04,.04 if w>h else .376,.009,snow)
def crossing(x,y,hori):
 for j in range(7):sq(x+(0 if hori else (j-3)*.164),y+((j-3)*.164 if hori else 0),.045,.503 if hori else .088,.088 if hori else .503,.015,snow)
# Sidewalks, edge streets, pale quays and river currents.
sq(0,0,-.742,37,34,.911,water)
for j in range(182):
 x=rr(-1.67,1.67);y=rr(-10.86,10.83)
 sq(x,y,-.285,rr(.012,.04),rr(.114,.574),.008,pick(['8acee2','72bfd5','67bbd2','48a4cd']))
for s in [-1,1]:
 sq(s*9.915,0,-.41,16.126,32,.82,paving)
 sq(s*1.834,0,-.102,.139,32,.416,curb)
 for i in range(-16,17):
  sq(s*1.826,i,.113,.155,.93,.062,snow)
 for x in [3.248,9.148]:street(x*s,.2,1.307,28)
 for y in [1.00,-7.51,8.63]:
  street(s*9,y,14.4,1.299)
  for x in [4.417,8.015]:crossing(x*s,y,True)
  for x in [3.248,9.148]:
   for t in [-1,1]:crossing(x*s,y+t*1.046,False)
 for x in [3.248,9.148]:
  for j,y in enumerate([-8.6,-6.1,-4.03,-2.616,-1.4,2.294,4.156,5.514,6.567,7.72,10.1]):
   if R.random()>.75:continue
   side=pick([-1,1])
   if x==3.248 and s<0 and y>4.156:continue
   carriage(x*s+side*.317,y,side*pi/2,van=j%4==0,z=.037)
 for j in range(14):
  x=(1 if j%2 else -1)*.218+2.2
  y=(j-6.5)*1.392
  if abs(y-1)<1.16 or abs(y+7.51)<.8 or s>0 and abs(y+.714)<2.83:continue
  sycamore(x*s,y,rr(.66,.96),1);human(2.411*s,y+rr(-.44,.44))
 for i in range(10):
  x=s*rr(4.314,8.294);y=pick([1,-7.51,8.63])+rr(.702,.912)*pick([-1,1]);human(x,y)
weld('Canal, quays and roads',False)
# Soft skyline framing, rendered beyond the whole view.
for s in [-1,1]:
 for y in [-10.14,-7.994,-5.73,-3.72,-1.55,.851,3.057,5.463,7.55,10.197,12.412]:
  for j in range(2):
   if s<0 and abs(y-5.463)<1.14:continue
   x=s*(11.12+j*2.06)
   house(x,y,rr(1.52,2.052),rr(1.514,1.936),pick([2,3,3,4]))
  sycamore(9.986*s,y-.93,rr(.624,.945))
 for y in [-11.863,-9.42,10.39,12.535]:
  for x in [3.804,6.146,8.493]:house(x*s,y,1.964,1.794,pick([1,2,2,3]))
for y in [1,-7.51,8.63]:
 street(0,y-.007,5.335,1.301)
 for edge in [-1,1]:
  sq(0,y+edge*.681,.056,4.03,.11,.496,ivory)
  sq(0,y+edge*.681,.33,4.08,.085,.078,navy)
  for x in [-1.664,-.966,.966,1.664]:sq(x,y+edge*.68,.002,.283,.192,.799,curb)
 path((-.063,y-.755),(-.047,y+.767),.049,ivory)
 for j,x in enumerate([-7.671,-5.551,-2.455,-.771,1.712,4.887,6.235,7.662]):
  if R.random()>.768:continue
  sign=pick([-1,1]);carriage(x,y+sign*.298,-pi if sign>0 else 0,van=j%4==0,z=.05)
for s in [-1,1]:
 for r in range(10):
  x=s*(4.263+r*.387);y=-8.429
  sycamore(x,y,rr(.426,.692),1)
 for r in range(4):
  sycamore(9.997*s,4.26+.81*r,.736)
 for r in range(11):
  x=2.438*s;y=-6.603+r*1.46
  if abs(1-y)<1.1 or s>0 and abs(y+2.)<1.4:continue
  beam((x,y,.013),(x,y,.738),.022,.025,navy,7)
  ball((x,y,.755),.079,'fff3bc',n=8,h=6)
weld('Crossings, city blocks and traffic',False)
# Clock station. Branch line curves off the map, west of the river.
station=-6.314
for y in [5.94,7.12]:
 sq(-10.23,y,.026,12.882,.792,.098,'a29885')
 for t in range(72):sq(-3.968-.164*t,y,.091,.077,.677,.084,wood)
 for s in [-1,1]:sq(-10.23,y+s*.21,.168,12.96,.05,.087,steel)
sq(-7.931,5.324,.098,8.382,.525,.175,ivory)
for j in range(4):
 x=-5.19-2.487*j;y=6.923 if j>0 else 6.923
 box((x,y,.48),(2.362,.663,.628),mint if j%3 else '1e619e',b=.062)
 box((x,y,.78),(2.362,.676,.157),ivory,b=.054)
 for t in [-1,1]:
  sq(x,y+.331*t,.428,2.352,.012,.062,'ffd442')
  for a in range(6):sq(x-.916+.366*a,y+.335*t,.57,.273,.026,.181,navy)
  sq(x+t*1.177,y,.494,.044,.5,.241,navy)
  sq(x+t*.612,y,.89,.553,.397,.091,snow)
for x in [-5.07,-6.285,-7.59]:
 beam((x,5.397,.065),(x,5.397,.902),.053,.048,navy,8)
sq(-6.258,5.154,.968,4.28,.891,.101,'477394')
house(station,4.562,4.061,1.125,1,'ea8560','337681')
for t in [-1,1]:
 x=station+t*1.541
 rect((x,4.03,.689),(.896,.616,1.413),'de6441',.018)
 cap(x,4.033,1.412,1.092,.799,.359,'216573')
 for j in range(2):
  xx=x-.217+.441*j
  rect((xx,3.703,.732),(.322,.055,.846),ivory,.128)
  rect((xx,3.654,.732),(.236,.059,.76),navy,.118)
 for j in range(3):rect((station+t*(.538+.183*j),3.904,.529),(.154,.132,.801),navy,.079)
rect((station,4.089,1.041),(.91,1.031,2.119),'ef7d45',.028)
rect((station,3.532,.619),(.595,.081,1.106),navy,.26)
for sign in [-1,1]:
 sq(station+.442*sign,3.554,1.078,.08,.091,2.125,ivory)
for z in [1.293,2.059]:sq(station,4.04,z,1.103,1.15,.14,ivory)
dial((station,3.412,1.688),.348,.311,navy);dial((station,3.246,1.688),.288,.052,snow)
for x,z in [(0,.223),(-.129,-.049)]:plank((station,3.198,1.688),(station+x,3.198,1.688+z),.039,.046,graphite)
beam((station,4,2.121),(station,4,2.788),.82,.036,'24747e',4)
ball((station,4,2.842),.085,gold)
for t in [-1,1]:
 x=station+t*1.294
 rounded((x,2.602,.109),(.998,.675,.187),'a6bf62',.229)
 sycamore(x,2.651,.804)
 for j in range(4):sycamore(x-.305+j*.225,2.302,.502,3,'d9522e')
 for y in [2.269,3.23,4.321]:
  sycamore(station+t*2.083,y,.632,1)
for j in range(11):human(station+rr(-1.112,1.086),rr(1.824,3.47))
weld('Station clock — platform and express',False)
# Park, greenhouse ribs and footpaths.
rounded((6.204,4.81,.042),(4.441,6.023,.09),'a9c674',.55)
for i,(a,b) in enumerate([((4.553,2.164),(7.83,7.388)),((7.663,2.012),(4.579,7.267)),((3.886,4.19),(8.392,4.19))]):
 path(a,b,.315,'f2dfb9',.093+.004*i)
for pos in [(4.443,3.174),(7.939,3.156),(4.286,4.877),(7.971,5.311),(4.468,6.812),(7.194,7.061),(5.241,2.557),(6.525,2.626)]:
 for i in range(4):sycamore(pos[0]+rr(-.355,.357),pos[1]+rr(-.348,.35),rr(.609,1.068),pick([0,1,1,2]),z=.113)
for j in range(32):sycamore(4.185+rr(-.201,.091),2.106+j*.165,.43,3)
for j in range(21):sycamore(4.356+j*.193,1.941,.556,3,pick(['457e44','5d9746','a7ac14']))
for i in range(10):human(6.21+rr(-1.26,.903),rr(3.047,4.052))
for q in range(14):
 ang=q*2*pi/14;ball((5.919+cos(ang)*.915,3.276+sin(ang)*.424,.148),(.231,.116,.098),pick(['eeeae0','d6ccaa','c8d398']),n=8,h=4)
ball((5.919,3.276,.149),(.918,.434,.085),water,n=20,h=6)
y=5.558
for gi,(x,r,h) in enumerate([(6.151,1.104,1.024),(7.43,.469,.606),(4.826,.469,.606)]):
 sq(x,y+.009*gi,.355,r*1.755,1.52,.521,'68b7aa')
 for l in range(5):sq(x-r*.823+l*.404*r,y-.762+.009*gi,.443,.055,.064,.631,ivory)
 ball((x,y,.62),(r,.881*r,h),'8ed8ca',n=16,h=9)
 for j in range(8):
  a=j*pi/8
  pts=[(x+cos(a)*r*1.01*cos(k*pi/12),y+sin(a)*r*.896*cos(k*pi/12),.62+h*1.008*sin(k*pi/12))for k in range(13)]
  for u,v in zip(pts,pts[1:]):beam(u,v,.022,.022,'edf4de',5)
 ball((x,y,.646+h),.134,gold)
weld('Botanical gardens',False)
# Theatre square.
main=-6.289
for t in [0,1,2,3]:
 sq(main,-3.01+t*.084,.036+t*.084,3.915-.205*t,2.933-.083*t,.128,'eee7d5')
house(main,-2.41,3.157,2.271,2,'f3d094','549da3')
sq(main,-2.478,1.635,3.347,2.344,.278,'487077')
dome(main,-2.386,1.76,1.126,1.041,.826,'438791',False)
cyl((main,-2.386,2.589),.214,.244,'53939a')
ball((main,-2.386,2.759),.144,'ffbd40')
for t in range(7):
 x=main-1.441+t*.48
 beam((x,-3.863,.357),(x,-3.863,1.606),.144,.103,snow,12)
 for z in [.413,1.559]:sq(x,-3.863,z,.31,.314,.158,ivory)
sq(main,-3.683,1.687,3.451,.934,.221,ivory)
quad([(main-1.726,-4.133,1.787),(main+1.726,-4.133,1.787),(main,-4.133,2.548)],'f5c68b')
for t in [-1,1]:
 plank((main,-4.154,2.553),(main+t*1.742,-4.154,1.786),.111,.122,snow)
 sq(main+t*.889,-3.756,2.159,1.95,.826,.116,'638a84',(0,.41*t,0))
dial((main,-4.187,2.062),.187,.102,ivory)
for t in [-1,1]:
 for j in range(4):sycamore(main+t*2.05,-1.36-j*.807,.689,1)
 rounded((main+1.49*t,-5.647,.077),(1.025,1.723,.141),'91b164',.192)
 for j in range(3):sycamore(main+1.478*t,-5.104-.517*j,.717)
 for j in range(8):human(main+rr(.671,1.056)*t,rr(-6.583,-4.34))
cyl((main,-5.645,.113),.724,.209,ivory);hoop((main,-5.645,.241),.659,.052,'efc684',n=24)
cyl((main,-5.645,.231),.627,.033,'7cdced')
beam((main,-5.645,.212),(main,-5.645,.806),.163,.096,mint)
for g,f in loop(7):
 for j in range(5):
  def ray(t):return(main+.557*g*t,-5.645+.557*f*t,.845+.791*t-1.36*t*t)
  beam(ray(j*.2),ray((j+1)*.2),.011,.011,snow,5)
ball((main,-5.645,.821),.14,gold)
weld('Theatre, colonnade and fountain',False)
# Five stalls, main hall and clock arcade of the covered market.
for a in [4.726,6.198,7.67]:
 sq(a,-2.273,.706,1.317,1.938,1.244,'d08447')
 for j in [-1,0,1]:
  rect((a+j*.412,-3.26,.592),(.326,.104,.877),navy,.122)
  rect((a+j*.412,-3.31,1.102),(.388,.183,.042),ivory,.028)
  sq(a+j*.419,-3.446,.185,.317,.264,.371,ochre)
 cap(a,-2.27,1.327,1.413,2.174,.432,red if a!=6.198 else 'ef923b')
for s in [-1,1]:
 for j in [0,1,2]:
  x=6.222+1.236*s;y=-4.002-j*1.07
  c=[red,'f68b15','178e83','1b769a'][(j+s)%4]
  sq(x,y,.289,1.081,.671,.498,wood)
  for k in range(7):
   sq(x-.478+k*.159,y,.847,.161,.847,.089,c if k%2==0 else ivory,(.146,0,0))
   sq(x-.478+k*.159,y-.428,.724,.161,.051,.129,c if k%2==0 else ivory)
  for k in [-1,1]:
   sq(x+.459*k,y,.556,.058,.09,.592,ivory)
   ball((x+.213*k,y-.299,.502),(.159,.088,.071),gold if j%2 else red,n=8,h=4)
  for t in range(2):human(x-s*rr(.6,1.101),y+rr(-.181,.202))
 for j in range(7):sycamore(6.21+s*2.026,-1.55-j*.788,rr(.474,.645),pick([0,1]))
for i in range(4):sycamore(4.35+i*1.058,-.539,rr(.692,.921))
for i in range(4):sycamore(-4.792-i*1.032,-.45,.691,0)
weld('Market and striped shades',False)
# Civic pier, lighthouse and ferry.
sq(.996,-1.813,-.139,1.815,2.09,.209,'a17e58')
for t in range(22):
 sq(.99,-2.81+t*.095,-.009,1.814,.089,.067,pick(['c5906d','dc9d5b','e49e61']))
for x in [.19,1.742]:
 for y in [-.901,-1.77,-2.741]:cyl((x,y,-.012),.083,.644,graphite,8);cyl((x,y,.324),.088,.065,ivory,8)
for t in range(7):human(rr(.47,1.512),rr(-2.724,-1.657),.026)
for i in range(4):
 z=i*.312
 beam((.991,-1.272,z),(.991,-1.272,z+.332),.448-.048*i,.397-.048*i,coral if not i%2 else snow,22)
cyl((.991,-1.272,1.312),.403,.12,navy)
cyl((.991,-1.272,1.521),.252,.299,'ffce43')
beam((.991,-1.272,1.669),(.991,-1.272,1.994),.415,.002,red,16)
for i in range(4):
 x=.991+cos(i*pi/2)*.265;y=-1.272+sin(i*pi/2)*.265
 cyl((x,y,1.521),.048,.319,navy,7)
for j in range(4):sycamore(2.181,-.285-j*.747,.625,1)
def ferry(x,y,a,s=1):
 start=len(vertices)
 rounded((0,0,-.092),(.777,2.047,.378),ivory,.356,0,.099,8)
 rounded((0,.031,.119),(.706,1.767,.117),mint,.202)
 rect((0,.091,.358),(.573,1.411,.385),'fdf1d8',.032)
 for i in range(5):
  for sign in [-1,1]:sq(.286*sign,-.395+i*.247,.381,.036,.164,.2,steel)
 rounded((0,-.018,.537),(.63,1.175,.139),snow,.137)
 sq(0,.684,.412,.474,.083,.174,navy)
 cyl((0,-.343,.745),.139,.372,red,18);cyl((0,-.343,.933),.149,.104,graphite,18)
 for i in range(3):hoop((-.358,-.419+i*.452,.035),.068,.024,red,(0,pi/2,0),16)
 for i in range(start,len(vertices)):vertices[i]*=s
 spin(start,(x,y,-.079),a)
ferry(-.512,-1.827,-.032)
ferry(-.894,5.779,.112,.732)
ferry(.818,-5.911,3.11,.574)
for j in range(6):path((-.518,-2.926-j*.106),(-.337+rr(-.344,.319),-2.966-j*.116),.032,'dffeea',-.267)
weld('Harbour and river boats',False)
render(out)
