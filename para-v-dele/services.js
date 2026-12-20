'use strict';
const Shoe = (() => {
  const materials = {
    mix: ['Смешанный',2400,3], mesh: ['Сетка',1800,2],
    suede: ['Замша',2600,3], leather: ['Кожа',2200,2]
  };
  const names = Object.keys(materials);
  const catalog = [
    {id:'wash', title:'Полная чистка', info:'Верх, подошва, подкладка, шнурки и стельки.'},
    {id:'fix', title:'Подклейка подошвы', price:750, days:2, info:'Один участок до 5 см. Если разошёлся шов, потребуется осмотр.'},
    {id:'laces', title:'Новые шнурки', price:350, days:2, info:'Подберём длину и поставим плоские хлопковые шнурки.'},
    {id:'protect', title:'Защита от влаги', price:550, days:1, only:['mix','mesh','suede'], needsWash:true,
      info:'Пропитка для текстиля и ворса. Наносим после полной чистки.'},
    {id:'tone', title:'Тонировка замши', price:1100, days:1, only:['suede'], needsWash:true,
      info:'Освежим цвет ворса после полной чистки, без смены оттенка.'},
    {id:'paint', title:'Восстановление цвета кожи', price:1450, days:2, only:['leather'], needsWash:true,
      info:'После полной чистки подкрасим небольшие потёртости на носках и пятках.'}
  ];
  function options(m) {
    if(!names.includes(m)) throw new Error('Материал не найден');
    return catalog.filter(a=>!a.only || a.only.includes(m))
      .map(a=>a.id==='wash'?{...a,price:materials[m][1],days:materials[m][2]}:a);
  }
  function estimate(m,selection){
    const jobs=options(m).filter(a=>selection.includes(a.id)&&(!a.needsWash||selection.includes('wash')));
    const days=Math.max(0,...jobs.filter(j=>!j.needsWash).map(j=>j.days))+
      jobs.filter(j=>j.needsWash).reduce((d,j)=>d+j.days,0);
    return {jobs, ids:jobs.map(j=>j.id), total:jobs.reduce((s,j)=>s+j.price,0), days};
  }
  function dates(now=new Date()){
    return Array.from({length:6},(_,i)=>{
      const date=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1+i,12);
      return {
        value:[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'),
        name:date.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'}),
        times: ['10:00','11:30','13:00','14:30','16:00','17:30','18:30'].filter((_,j)=>(date.getDate()+j)%4!==0)
      };
    });
  }
  function isValid(s,now=new Date()){
    if(!s||!names.includes(s.mat)||!Array.isArray(s.ids)||!s.ids.length||
      estimate(s.mat,s.ids).ids.length!==s.ids.length) return false;
    const valid=dates(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,12)).concat(dates(now));
    return valid.some(d=>d.value===s.date&&d.times.includes(s.time)&&new Date(s.date+'T'+s.time+':00')>now);
  }
  return {materials,names,catalog,estimate,options,dates,isValid};
})();
if(typeof module!=='undefined') module.exports=Shoe;
