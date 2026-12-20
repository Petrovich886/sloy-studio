'use strict';
/*
 * City plates are independent original night reconstructions, not photos.
 * Landmark positions are normalized points in each artwork. The skyline is
 * hand-traced for the twilight simulation, not a terrain elevation survey.
 */
const plates=[
 [
  "Баренцево море",
  "Остов в бухте",
  "В старой Териберке на отмели лежат остовы рыболовных судов. Попробуйте оставить в кадре и борт, и его отражение.",
  "Туристический портал Мурманской области",
  "https://murmansk.travel/places/783/",
  0.642,
  [
   0.38,
   0.41,
   0.426,
   0.461,
   0.48,
   0.5,
   0.522,
   0.547,
   0.58,
   0.598,
   0.597,
   0.592,
   0.576,
   0.563,
   0.558,
   0.559,
   0.57,
   0.56,
   0.571,
   0.57,
   0.569,
   0.566,
   0.541,
   0.502,
   0.478,
   0.45,
   0.446,
   0.427,
   0.42,
   0.45,
   0.436
  ]
 ],
 [
  "Кольский залив",
  "Портовые краны",
  "На берегу Кольского залива работают краны торгового порта. Найдите первый высокий кран сразу за судном.",
  "Туристический портал Мурманской области",
  "https://www.murmansk.travel/routes/1077",
  0.702,
  [
   0.64,
   0.61,
   0.609,
   0.6,
   0.59,
   0.582,
   0.59,
   0.602,
   0.61,
   0.632,
   0.618,
   0.608,
   0.6,
   0.598,
   0.604,
   0.623,
   0.63,
   0.608,
   0.637,
   0.62,
   0.61,
   0.586,
   0.594,
   0.56,
   0.48,
   0.572,
   0.492,
   0.514,
   0.416,
   0.483,
   0.371,
   0.45,
   0.587
  ]
 ],
 [
  "Северная Двина",
  "Золотые купола",
  "С гранитной набережной Северной Двины виден Михайло-Архангельский собор. Поищите перекличку тёплого золота и холодного льда.",
  "Туристический портал Архангельской области",
  "https://pomorland.travel/what-to-see/naberezhnaya-severnoy-dviny/",
  0.598,
  [
   0.644,
   0.641,
   0.65,
   0.643,
   0.641,
   0.64,
   0.63,
   0.624,
   0.627,
   0.622,
   0.606,
   0.597,
   0.61,
   0.606,
   0.605,
   0.585,
   0.62,
   0.635,
   0.627,
   0.62,
   0.61,
   0.612,
   0.605,
   0.604,
   0.592,
   0.62
  ]
 ],
 [
  "Онежская набережная",
  "Белая ротонда",
  "На берегу Онего, у Левашовского бульвара, стоит белая ротонда. Попробуйте поймать свет неба между её колоннами.",
  "Туристический центр Карелии",
  "https://ticrk.ru/regions/region/settlement/sights/sight/?CID=7519&ID=17004&PID=7735",
  0.626,
  [
   0.33,
   0.29,
   0.4,
   0.51,
   0.65,
   0.728,
   0.731,
   0.737,
   0.739,
   0.739,
   0.735,
   0.736,
   0.733,
   0.732,
   0.725,
   0.725,
   0.723,
   0.713,
   0.525,
   0.48,
   0.476,
   0.494,
   0.517,
   0.72,
   0.72,
   0.72,
   0.73,
   0.717,
   0.692,
   0.55,
   0.52,
   0.38,
   0.4
  ]
 ],
 [
  "Ямальский мост «Факел»",
  "Пилон моста",
  "Мост «Факел» узнают по высокому пилону и расходящимся вантам. Включите в кадр и опору, и линии подсветки.",
  "Русское географическое общество",
  "https://discoveryamal.rgo.ru/arctic-culture",
  0.613,
  [
   0.659,
   0.658,
   0.65,
   0.68,
   0.657,
   0.658,
   0.64,
   0.634,
   0.647,
   0.649,
   0.65,
   0.653,
   0.664,
   0.657,
   0.658,
   0.655,
   0.63,
   0.614,
   0.58,
   0.484,
   0.401,
   0.46,
   0.55,
   0.626,
   0.645,
   0.651,
   0.646,
   0.65,
   0.64,
   0.645,
   0.649,
   0.655,
   0.634
  ]
 ],
 [
  "Гвардейская площадь",
  "Светлый фасад",
  "Гвардейская площадь входит в ансамбль исторического центра Норильска. Используйте огни улицы как линию, ведущую к фасаду.",
  "Музей Норильска",
  "https://norilskmuseum.ru/22293/генерал-архитектуры/sp/",
  0.564,
  [
   0.087,
   0.149,
   0.226,
   0.348,
   0.471,
   0.54,
   0.591,
   0.613,
   0.618,
   0.619,
   0.61,
   0.624,
   0.638,
   0.638,
   0.647,
   0.645,
   0.639,
   0.614,
   0.61,
   0.613,
   0.626,
   0.617,
   0.604,
   0.6,
   0.599,
   0.594,
   0.591,
   0.605,
   0.61,
   0.639,
   0.636,
   0.632,
   0.61
  ]
 ],
 [
  "Старый город",
  "Надвратная башня",
  "Оригинал восточной надвратной башни утрачен. Зимняя сцена вдохновлена обликом Якутского острога. Выделите контур кровли в морозном воздухе.",
  "Портал «Туризм в Якутии»",
  "https://virtualyakutia.ru/node/275",
  0.625,
  [
   0.142,
   0.347,
   0.426,
   0.512,
   0.585,
   0.595,
   0.615,
   0.661,
   0.693,
   0.699,
   0.689,
   0.68,
   0.662,
   0.684,
   0.64,
   0.66,
   0.662,
   0.686,
   0.604,
   0.555,
   0.491,
   0.546,
   0.578,
   0.689,
   0.679,
   0.69,
   0.695,
   0.632,
   0.636,
   0.646,
   0.547,
   0.532,
   0.499
  ]
 ],
 [
  "Анадырский лиман",
  "Деревянный собор",
  "Деревянный собор Святой Живоначальной Троицы стоит рядом с набережной. Оставьте перед ним широкое поле льда.",
  "Администрация Анадыря",
  "https://anadyr-adm.ru/about/anadyr-today",
  0.591,
  [
   0.572,
   0.582,
   0.589,
   0.6,
   0.57,
   0.579,
   0.58,
   0.592,
   0.582,
   0.592,
   0.601,
   0.61,
   0.614,
   0.618,
   0.612,
   0.59,
   0.573,
   0.595,
   0.549,
   0.476,
   0.574,
   0.61,
   0.62,
   0.627,
   0.609,
   0.605,
   0.612,
   0.617,
   0.623,
   0.618,
   0.628,
   0.623,
   0.629
  ]
 ],
 [
  "Пролив Тромсёйсуннет",
  "Арктический собор",
  "За мостом, на материковом берегу, стоит церковь Тромсдален. Её белые треугольники похожи на льдины. Найдите их среди огней.",
  "Visit Tromsø",
  "https://www.visittromso.no/arctic-cathedral",
  0.59,
  [
   0.53,
   0.508,
   0.483,
   0.463,
   0.46,
   0.472,
   0.448,
   0.464,
   0.478,
   0.472,
   0.486,
   0.491,
   0.476,
   0.477,
   0.482,
   0.475,
   0.49,
   0.472,
   0.456,
   0.424,
   0.44,
   0.373,
   0.376,
   0.319,
   0.312,
   0.281,
   0.285,
   0.267,
   0.267,
   0.227,
   0.224,
   0.247,
   0.267
  ]
 ],
 [
  "Панорама Рейкьявика",
  "Башня над крышами",
  "Башня Хатльгримскиркья возвышается над цветными крышами Рейкьявика. Оставьте над шпилем место для сияния.",
  "Visit Reykjavík",
  "https://visitreykjavik.is/best-views-in-reykjavik",
  0.607,
  [
   0.624,
   0.618,
   0.62,
   0.627,
   0.623,
   0.613,
   0.569,
   0.567,
   0.559,
   0.55,
   0.562,
   0.578,
   0.58,
   0.579,
   0.563,
   0.577,
   0.588,
   0.594,
   0.588,
   0.585,
   0.551,
   0.58,
   0.59,
   0.625,
   0.626,
   0.626,
   0.632,
   0.631,
   0.63,
   0.634,
   0.636,
   0.638,
   0.621
  ]
 ],
 [
  "Большое Невольничье озеро",
  "Дом на воде",
  "У Старого города есть целый квартал плавучих домов. Зимой лёд охватывает их со всех сторон. Поймайте взглядом самый яркий дом.",
  "Northwest Territories Tourism",
  "https://spectacularnwt.com/attractions/houseboat-bay/",
  0.632,
  [
   0.608,
   0.615,
   0.602,
   0.604,
   0.599,
   0.584,
   0.573,
   0.553,
   0.546,
   0.541,
   0.546,
   0.559,
   0.562,
   0.556,
   0.577,
   0.58,
   0.603,
   0.61,
   0.602,
   0.578,
   0.555,
   0.566,
   0.6,
   0.608,
   0.62,
   0.613,
   0.613,
   0.615,
   0.616,
   0.613,
   0.608,
   0.624,
   0.62
  ]
 ],
 [
  "Долина реки Чена",
  "Окно на чердаке",
  "В окрестностях Фэрбанкса река Чена течёт среди лесистых холмов. Домик в нашей сцене вымышленный. Найдите светящееся окно под самой крышей.",
  "Департамент природных ресурсов Аляски",
  "https://dnr.alaska.gov/parks/aspunits/northern/crsrainfo.htm",
  0.596,
  [
   0.195,
   0.303,
   0.404,
   0.467,
   0.552,
   0.619,
   0.63,
   0.633,
   0.635,
   0.635,
   0.642,
   0.624,
   0.612,
   0.61,
   0.576,
   0.551,
   0.524,
   0.519,
   0.571,
   0.577,
   0.57,
   0.544,
   0.559,
   0.515,
   0.455,
   0.475,
   0.5,
   0.457,
   0.347,
   0.289,
   0.125,
   0.181,
   0.162
  ]
 ]
].map(([name,goal,story,source,url,x,sky],i)=>({name,goal,story,source,url,x,sky,y:[0.714,0.667,0.592,0.663,0.534,0.715,0.653,0.593,0.594,0.631,0.637,0.65][i]}));
const aperture=[0,1,2,3,4,5,6,7,8,9,10,11];
const Lens=(()=>{
 const {bound,H,DAY,sun}=Polar,Q=H/4;
 // The twelve starting compositions span different distances and sides.
 const offsets=[.185,.152,-.133,.108,.222,-.111,.23,-.129,.17,-.146,.15,-.125];
 function frame(ratio,id,zoom,heading){
  const {x,y}=plates[id];
  const far=(1-x-.009)/(.5-Math.min(0,offsets[id]));
  const vw=Math.min(.685,2*Math.min(x,1-x)-.016,far,ratio/2.7)/zoom,vh=Math.min(1,2.7*vw/ratio);
  const left=(1-vw)*(.5+heading/100),top=bound(y-.665*vh,0,1-vh);
  const rx=(x-left)/vw,ry=(y-top)/vh;
  return {vw,vh,left,top,rx,ry,on:Math.abs(rx-.5)<.057};
 }
 const home=(id,r,zoom=1)=>{
  const f=frame(r,id,zoom,0);return Math.round(bound((plates[id].x-.5-offsets[id]*f.vw)*100/(1-f.vw),-48,48));
 };
 const goal=(id,r,z=1)=>Math.round(10*bound((plates[id].x-.5)*100/(1-frame(r,id,z,0).vw),-50,50))/10;
 function bearing(view){return Math.round(160*(view.left+view.vw/2-.5))}
 function describe(angle){
  const deg=Math.round((angle+360)%360)%360;return (Math.abs(angle)<22.5?'С':Math.abs(angle)>=67.5?angle<0?'З':'В':angle<0?'СЗ':'СВ')+' · '+String(deg).padStart(3,'0')+'°';
 }
 function smooth(a,b,x){const t=bound((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 // Keep the simulated camera in a winter night if the current season has
 // no darkness. The forecast below always stays on the actual date.
 function session(city,now,hour){
  function range(instant,h){
   const base=Math.floor(instant/H)*H+(12-h-(h<7?24:0))*H;
   let min=91,best=48;const values=[];
   for(let i=0;i<=96;i++){const a=sun(base+i*Q,city);values.push(a);if(a<min){min=a;best=i}}
   return {base,values,best:values[48]<-16?48:best,min,winter:false}
  }
  let r=range(now,+hour(now));
  if(r.min>=-12){const t=Date.UTC(new Date(now).getUTCFullYear(),11,21,12);r=range(t,+hour(t));r.winter=true}
  return r;
 }
 return {frame,home,goal,describe,bearing,smooth,session,Q};
})();
if(typeof module!=='undefined')module.exports=Lens;
'use strict';
/* Layered 2D renderer. No graphics driver, device camera, geolocation
 * or notification permission is required. Pixel work runs once per plate;
 * interactive frames are cropped texture draws. */
const Exposure=(()=>{
 const {bound}=Polar,{smooth}=Lens;
 function paper(w,h,alpha=true){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{alpha});
 }
 function lighting(image,id){
  const w=Math.min((typeof window!=='undefined'&&window.innerWidth<680)?1152:1536,image.naturalWidth),h=Math.round(w*image.naturalHeight/image.naturalWidth);
  const tex=paper(w,h),tw=paper(w,h),day=paper(w,h),gl=paper(w,h);
  tex.drawImage(image,0,0,w,h);
  const full=tex.getImageData(0,0,w,h),b=full.data,u=tw.createImageData(w,h),d=day.createImageData(w,h),v=gl.createImageData(w,h);
  const sky=plates[id].sky,c=sky.length-1,drift=.31*(id+1);
  for(let x=0;x<w;x++){
   const t=x/w*c,i=Math.floor(t),roof=sky[i]+(sky[i+1]-sky[i])*(t-i);
   const east=Math.exp(-((x/w-(.55+.17*Math.sin(drift)))**2)*11);
   const streak=.018*Math.sin(11*x/w+drift)+.013*Math.sin(24*x/w+drift);
   for(let y=0,p=4*x;y<h;y++,p+=4*w){
    const a=y/h,r=b[p],g=b[p+1],z=b[p+2],light=r*.24+g*.53+z*.23;
    const green=smooth(3,28,g-r)*smooth(-4,19,g-z);
    const rose=smooth(0,42,r-g)*smooth(-4,20,z-g);
    const curtain=Math.max(green,rose)*(1-smooth(roof-.08,roof+.055,a));
    v.data[p]=r;v.data[p+1]=g;v.data[p+2]=z;v.data[p+3]=255*curtain;
    // Follow each silhouette, retaining high-frequency details (wires,
    // spires, branches) in the narrow strip around the measured skyline.
    const edge=smooth(roof-.145,roof-.024,a),fd=bound(p-4*w,0,b.length-4),gd=Math.min(p+4*w,b.length-4);
    const seam=Math.abs(g-b[fd+1])+Math.abs(g-b[gd+1])+Math.abs(r-b[fd])+Math.abs(r-b[gd]);
    const solid=Math.max(smooth(7,53,seam),smooth(0,25,r-z),1-smooth(7,24,light));
    const line=1-smooth(roof-.054,roof+.058,a);
    const nebula=Math.max(green,rose);
    const mask=bound(Math.max(line*(1-edge*solid*.9),nebula*(1-smooth(roof+.01,roof+.055,a))),0,1);
    const haze=smooth(.04,.66,a),fire=east*Math.exp(-((a-.58+streak)**2)*29);
    const residual=bound(light-36,-28,32)*.044*(1-nebula);
    const cloud=(Math.sin(61*a+5*Math.sin(a*4+x*3/w)+x/w*4+drift)+Math.sin(101*a+9*Math.cos(x/w*2+drift)))*1.17;
    const air=residual+cloud;
    const sr=22+112*haze+100*fire+air,sg=46+83*haze+46*fire+air,sb=94+60*haze+air;
    const nr=55+144*haze+26*fire+air,ng=115+92*haze+17*fire+air,nb=175+49*haze+air;
    const mineral=.38+.6*nebula;
    const tr=r+(light-r)*mineral,tg=g+(light-g)*mineral,tb=z+(light-z)*mineral;
    const duskFloor=1.17*(1-mask),dayFloor=1.35*(1-mask);
    u.data[p]=sr*mask+(.99*tr+7)*duskFloor;
    u.data[p+1]=sg*mask+(1.01*tg+10)*duskFloor;
    u.data[p+2]=sb*mask+(1.08*tb+16)*duskFloor;
    d.data[p]=nr*mask+(tr+33)*dayFloor;
    d.data[p+1]=ng*mask+(tg+37)*dayFloor;
    d.data[p+2]=nb*mask+(tb+42)*dayFloor;
    u.data[p+3]=d.data[p+3]=255;
   }
  }
  tw.putImageData(u,0,0);day.putImageData(d,0,0);gl.putImageData(v,0,0);
  tex.canvas.width=1;
  return {original:image,dusk:tw.canvas,day:day.canvas,veil:gl.canvas}
 }
 function expose(ctx,l,f,t,phase){
  if(!l)return;
  const w=ctx.canvas.width,h=ctx.canvas.height;
  const sky=smooth(-16,-3,f.alt),day=smooth(-5,6,f.alt);
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
  function put(pic,opacity,dx=0,dy=0){
   if(opacity<.001)return;
   const iw=pic.naturalWidth||pic.width,ih=pic.naturalHeight||pic.height;
   ctx.globalAlpha=bound(opacity,0,1);ctx.drawImage(pic,(f.left+dx)*iw,(f.top+dy)*ih,f.vw*iw,f.vh*ih,0,0,w,h)
  }
  put(l.original,1);
  if(l.veil&&sky<1){
   const a=t*.35+phase*.95,b=t*.43-phase*.37;
   const drift=.013*Math.sin(a)+.006*Math.sin(b),sway=.026*Math.cos(a+.9);
   ctx.save();ctx.translate(.5*w,.35*h);ctx.transform(1+.011*Math.cos(a),.016*Math.cos(b),.022*Math.sin(b),1+.026*Math.sin(b),0,0);ctx.translate(-.5*w,-.35*h);
   put(l.veil,.72+.21*Math.sin(b),drift,sway);ctx.restore();
   const glow=ctx.createLinearGradient(0,0,0,h*.75);glow.addColorStop(0,'rgba(4,13,33,.6)');glow.addColorStop(.7,'rgba(5,16,36,.27)');glow.addColorStop(1,'rgba(4,16,30,0)');
   ctx.globalAlpha=.22+.14*Math.sin(b)+.055*Math.sin(phase*2.72);ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  }
  // Very subtle luminous changes between night hours. No link to NOAA data.
  if(l.veil&&sky<.95){
   ctx.globalCompositeOperation='screen';
   put(l.veil,(1-sky)*(.145+.135*Math.sin(phase*1.6+t*.5)));
   ctx.globalCompositeOperation='source-over';
  }
  if(l.dusk)put(l.dusk,sky);
  if(l.day)put(l.day,day);
  ctx.restore()
 }
 return {lighting,expose,paper};
})();
