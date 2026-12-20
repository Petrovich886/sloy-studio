'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const el=(name,value,cls)=>{
    const node=document.createElement(name);
    if(value) node.textContent=value;
    if(cls) node.className=cls;
    return node;
  };
  function reveal(n) {
    $('split').value=String(n);
    $('split').setAttribute('aria-valuetext',n+'% до чистки, '+(100-n)+'% после');
    $('compare').style.setProperty('--cut',n+'%');
    $('was').setAttribute('aria-pressed',String(n===100));
    $('now').setAttribute('aria-pressed',String(n===0));
  }
  $('split').oninput=e=>reveal(Number(e.target.value));
  $('was').onclick=()=>reveal(100);
  $('now').onclick=()=>reveal(0);
  $('restore').onclick=()=>reveal(44);
  reveal(44);

  const price=n=>String(n).replace(/(\d)(?=(\d{3})+$)/g,'$1\u00a0')+'\u00a0₽';
  const label=m=>Shoe.materials[m][0];
  const storageKey='paravdele:demo:v1';
  const dates=Shoe.dates();
  let mat='mix', ids=['wash'], date=dates[0].value, time='', saved=null, persisted=false;
  try {
    const record=JSON.parse(localStorage.getItem(storageKey));
    if(Shoe.isValid(record)){
      saved=record;mat=saved.mat;ids=saved.ids.slice();persisted=true;
      if(dates.some(d=>d.value===saved.date)){ date=saved.date;time=saved.time; }
    } else if(record) localStorage.removeItem(storageKey);
  } catch {}
  const getDay=()=>dates.find(d=>d.value===date);
  const titles=e=>e.jobs.map(j=>j.title).join(', ');
  const quote=()=>Shoe.estimate(mat,ids);

  function makeButton(id,name,cb,parent){
    const button=el('button',name,'opt');
    button.type='button';button.dataset.value=id;
    button.onclick=()=>cb(id);
    parent.append(button);
  }
  function select(parent,value){
    for(const node of parent.children) node.setAttribute('aria-pressed',String(node.dataset.value===value));
  }
  function changeMaterial(m){
    if(m===mat) return;
    mat=m;
    const valid=quote().ids;
    const removed=Shoe.catalog.filter(a=>ids.includes(a.id)&&!valid.includes(a.id));
    ids=valid;
    $('update').textContent=removed.length?'Для этого материала убрали: '+removed.map(a=>a.title).join(', ')+'.':'';
    renderJobs();estimate();
  }
  function toggle(job,checked) {
    $('update').textContent='';
    if(checked){
      ids.push(job.id);
      if(job.needsWash&&!ids.includes('wash')){
        ids.push('wash');
        $('update').textContent='Добавили полную чистку: она нужна перед обработкой.';
      }
    } else {
      ids=ids.filter(i=>i!==job.id);
      if(job.id==='wash'&&quote().ids.length<ids.length)
        $('update').textContent='Вместе с чисткой убрали обработки, которые можно сделать только после неё.';
    }
    ids=quote().ids;
    estimate();
  }
  function renderJobs() {
    $('jobs').replaceChildren();
    for(const job of Shoe.options(mat)) {
      const row=el('label',null,'choice'), input=el('input'), desc=el('span'), meta=el('span',null,'meta');
      input.type='checkbox';input.id='job-'+job.id;
      input.onchange=()=>toggle(job,input.checked);
      meta.append(el('span',job.title),el('b',price(job.price)));
      desc.append(meta,el('small',job.info));row.append(input,desc);$('jobs').append(row);
    }
  }
  function estimate(){
    const e=quote();
    select($('materials'),mat);
    for(const j of Shoe.options(mat)) $('job-'+j.id).checked=e.ids.includes(j.id);
    $('ticket-material').textContent=label(mat);
    $('items').replaceChildren();
    for(const job of e.jobs) {
      const line=el('div',null,'ticket-line');
      line.append(el('span',job.title),el('strong',price(job.price)));
      $('items').append(line);
    }
    $('total').textContent=price(e.total);
    $('days').textContent=e.days?'Срок: '+e.days+(e.days===5?' дней':' дня')+' после приёма':'Отметьте работы для вашей пары';
    if(e.jobs.length) $('chosen').textContent=label(mat)+' · '+titles(e)+' · '+price(e.total);
    else {
      const link=el('a','Выберите хотя бы одну услугу ↑');
      link.href='#order';$('chosen').replaceChildren(link);
    }
    status();
  }
  function status(){
    select($('times'),time);
    $('appointment').textContent=!quote().jobs.length?'Сначала выберите работы.':
      !time?'Выберите свободное время.':getDay().name+' в '+time+' · '+price(quote().total);
    $('confirm').disabled=!time||!quote().jobs.length;
    $('confirm').textContent=saved?'Обновить демозапись':'Сохранить демозапись';
  }
  function changeDay(d){
    if(d!==date) time='';
    date=d;select($('dates'),date);
    $('times').replaceChildren();
    for(const t of getDay().times) makeButton(t,t,v=>{time=v;status()},$('times'));
    status();
  }
  function receipt(){
    const r=$('receipt');r.replaceChildren();r.hidden=!saved;
    if(!saved) return;
    const e=Shoe.estimate(saved.mat,saved.ids);
    const dateText=new Date(saved.date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
    r.append(el('h3',persisted?'Демозапись сохранена':'Демозапись на этом экране'),
      el('p',dateText+', '+saved.time+' · '+label(saved.mat)+' · '+price(e.total)),
      el('p',titles(e)),el('p',persisted?'Запись видна только в этом браузере. В мастерскую ничего не отправлено.':
      'Браузер запретил сохранение. После перезагрузки запись исчезнет.'));
    const cancel=el('button','Отменить демозапись','cta dark');cancel.type='button';
    cancel.onclick=()=>{
      try{localStorage.removeItem(storageKey)}catch{
        if(persisted){r.append(el('p','Нет доступа к хранилищу. Разрешите его и повторите отмену.'));return;}
      }
      saved=null;persisted=false;time='';receipt();status();
      $('appointment').textContent='Демозапись отменена. Можно выбрать другое время.';
      $('times').firstElementChild.focus();
    };
    r.append(cancel);
  }
  $('booking').onsubmit=event=>{
    event.preventDefault();
    const record={mat,ids:quote().ids,date,time};
    if(!Shoe.isValid(record)){
      $('appointment').textContent='Проверьте услуги и время. Если день уже прошёл, обновите страницу.';
      return;
    }
    try{localStorage.setItem(storageKey,JSON.stringify(record));persisted=true}catch{
      if(persisted){$('appointment').textContent='Нет доступа к хранилищу: прежняя запись не изменена.';return;}
      persisted=false;
    }
    saved=record;
    receipt();status();
    $('receipt').focus({preventScroll:true});
    $('receipt').scrollIntoView({block:'center'});
  };
  for(const m of Shoe.names) makeButton(m,label(m),changeMaterial,$('materials'));
  for(const d of dates) makeButton(d.value,d.name,changeDay,$('dates'));
  renderJobs();estimate();changeDay(date);receipt();
})();
