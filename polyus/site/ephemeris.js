'use strict';
/* All time values are UTC epoch ms. Localisation is purely presentational.
   Darkness follows NOAA GML's fractional-year approximation; the selected
   −12° convention is an observation aid, never a visibility probability. */
const Polar = (function(){
const DEG=Math.PI/180,H=36e5,DAY=24*H,bound=(n,a,b)=>Math.max(a,Math.min(b,n));
const locations=[
 ['Териберка',69.17,35.14,'Europe/Moscow','Кольский полуостров'],
 ['Мурманск',68.97,33.07,'Europe/Moscow','Кольский залив'],
 ['Архангельск',64.54,40.54,'Europe/Moscow','Северная Двина'],
 ['Петрозаводск',61.79,34.36,'Europe/Moscow','Карелия'],
 ['Салехард',66.53,66.60,'Asia/Yekaterinburg','Ямал'],
 ['Норильск',69.35,88.20,'Asia/Krasnoyarsk','Таймыр'],
 ['Якутск',62.03,129.73,'Asia/Yakutsk','Якутия'],
 ['Анадырь',64.73,177.51,'Asia/Anadyr','Чукотка'],
 ['Тромсё',69.65,18.96,'Europe/Oslo','Норвегия'],
 ['Рейкьявик',64.15,-21.94,'Atlantic/Reykjavik','Исландия'],
 ['Йеллоунайф',62.46,-114.37,'America/Yellowknife','Канада'],
 ['Фэрбанкс',64.84,-147.72,'America/Anchorage','Аляска']
].map(([name,lat,lon,tz,region],id)=>({name,lat,lon,tz,region,id}));
const sources={kp:'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',ov:'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',fl:'https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json'};
const classTitle={estimated:'Оценка',predicted:'Прогноз',observed:'Наблюдение'};
const time=x=>typeof x==='string'?Date.parse(x+(/(?:z|[+-]\d\d:?\d\d)$/i.test(x)?'':'Z')):NaN;
function sun(t,loc){
 const d=new Date(t),y=d.getUTCFullYear(),start=Date.UTC(y,0,1),year=(Date.UTC(y+1,0,1)-start)/DAY;
 const g=2*Math.PI/year*((t-start)/DAY-.5);
 const e=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
 const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
 const ha=((t%DAY)/60000+e+4*loc.lon)/4-180,lat=loc.lat*DEG;
 return Math.asin(bound(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha*DEG),-1,1))/DEG;
}
function night(now,loc){
 const dt=300000,at=Math.floor(now/dt)*dt,is=t=>sun(t,loc)<-12,nowDark=is(now);
 let start=at;
 if(nowDark){
  if(!is(start))start+=dt;
  while(is(start-dt)&&at-start<DAY)start-=dt;
 }else{
  start+=dt;while(!is(start)&&start-at<DAY)start+=dt;
 }
 if(!is(start))return {kind:'light',nowDark:false};
 let end=start+dt;while(is(end)&&end-start<DAY*2)end+=dt;
 if(end-start>=DAY&&nowDark)return {kind:'long',nowDark:true};
 return {kind:'range',start,end,nowDark};
}
function kpRead(rows){
 if(!Array.isArray(rows))throw Error('kp rows');
 const out=rows.map(row=>Array.isArray(row)?{time_tag:row[0],kp:row[1],observed:row[2]}:row)
 .filter(r=>r&&r.kp!=null&&r.kp!==''&&Object.hasOwn(classTitle,r.observed)&&Number.isFinite(+r.kp)&&+r.kp>=0&&+r.kp<=9&&Number.isFinite(time(r.time_tag)))
 .map(r=>({t:time(r.time_tag),value:+r.kp,type:r.observed})).sort((a,b)=>a.t-b.t);
 if(!out.length)throw Error('kp empty');
 return Array.from(new Map(out.map(v=>[v.t,v])).values());
}
function ovRead(data){
 if(!data)throw Error('ov missing');const obs=time(data.obs||data['Observation Time']),valid=time(data.valid||data['Forecast Time']);
 if(!Number.isFinite(obs)||!Number.isFinite(valid))throw Error('ov time');
 const grid=new Uint8Array(360*51);
 if(data.grid){
  const d=atob(data.grid);if(d.length!==grid.length)throw Error('ov length');for(let i=0;i<d.length;i++)grid[i]=d.charCodeAt(i);
 }else{
  const seen=new Set();
  for(const [x,y,v] of data.coordinates){
   if(y<40||y>90||x<0||x>359||!Number.isInteger(y)||!Number.isInteger(x)||!Number.isFinite(v)||v<0)continue;
   const index=(y-40)*360+x;grid[index]=bound(Math.round(v),0,100);seen.add(index);
  }
  if(seen.size<360*50)throw Error('ov grid');
 }
 return {obs,valid,grid};
}
const ovCell=(ov,loc)=>ov.grid[(bound(Math.round(loc.lat),40,90)-40)*360+((Math.round(loc.lon)%360)+360)%360];
function flareRead(rows){
 if(!Array.isArray(rows))throw Error('GOES format');
 const result=rows.filter(x=>x&&Number.isFinite(time(x.max_time))&&/^[ABCMX][0-9]{1,3}(?:\.[0-9]{1,3})?$/.test(x.max_class))
 .map(x=>({t:time(x.max_time),peak:x.max_class,satellite:Number(x.satellite)||null,start:time(x.begin_time),end:time(x.end_time)}))
 .sort((a,b)=>b.t-a.t);
 if(!result.length&&rows.length)throw Error('GOES empty');
 return Array.from(new Map(result.map(row=>[row.t,row])).values());
}
const parse={kp:kpRead,ov:ovRead,fl:flareRead};
function fresh(key,data,now){
 if(key==='kp')return data.some(x=>x.t<=now&&x.t+3*H>now)&&data.some(x=>x.t>now&&x.type!=='observed')&&data.some(x=>x.type==='observed'&&x.t<=now&&x.t>now-26*H);
 if(key==='ov')return data.obs<=now+5*60000&&data.obs>now-120*60000&&data.valid>=now-10*60000&&data.valid<now+2*H;
 if(key==='fl')return !data.length||data.every(x=>x.t<=now+5*60000&&x.t>=now-8*DAY);
 return false;
}
function periods(data,now,loc){
 if(!data)return [];
 const zero=Math.floor(now/(3*H))*3*H;
 const output=[];
 for(let i=0;i<3;i++){
  const from=zero+i*24*H,slots=[];
  for(let j=0;j<8;j++){
   let t=from+3*j*H,k=data.find(x=>x.t===t);if(!k&&t>data.at(-1).t)break;
   const mid=t+1.5*H,alt=sun(mid,loc);
   slots.push({t,alt,kind:alt<-12?'mint':alt<-.833?'dawn':'day',value:k?.value??null,type:k?.type||''});
  }
  if(slots.length&&slots.some(v=>v.value!==null))output.push(slots);
 }
 return output;
}
function suggested(slots,at=null,loc=null){
 let best=-1,max=-1;for(let j=0;j<slots.length;j++){
  const r=slots[j];if(loc&&at!==null&&(at>=r.t+3*H||at>r.t+1.5*H&&sun(at,loc)>=-12))continue;if(r.kind==='mint'&&r.value!==null&&r.value>max){best=j;max=r.value}
 }return best;
}
return {locations,sources,classTitle,parse,fresh,periods,sun,night,ovCell,suggested,H,DAY,DEG,bound};
})();
if(typeof module!=='undefined')module.exports=Polar;
