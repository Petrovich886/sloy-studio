"use strict";
const pick = id => document.getElementById(id);
const area = pick('workspace'), params = new URLSearchParams(location.search);
const adminView = params.get('view') === 'admin';
const selected = Number(params.get('record'));
const labels = {reserved:'Забронирована',ready:'Готова к выдаче',collected:'Выдана',cancelled:'Отменена'};
const events = {reserved:'Создана бронь',ready:'Подготовлена к выдаче',collected:'Выдана',cancelled:'Бронь отменена'};
let user = null, items = [], busy = false;
const safe = x => String(x ?? '').replace(/[&<>"']/g, v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const pic = id => 'covers/' + String(Number(id)).padStart(2,'0') + '.webp';
const money = p => Number(p).toLocaleString('ru-RU') + ' ₽';
const when = dt => new Date(dt).toLocaleString('ru-RU', {dateStyle:'short',timeStyle:'short'});
const notice = (txt, type='') => {const s = pick('status'); s.className='msg '+type; s.textContent=txt;};

async function api(path, body) {
  const headers = body === undefined ? {} : {'Content-Type':'application/json', ...(user ? {'X-CSRF':user.csrf} : {})};
  const resp = await fetch('/api/'+path, {headers, method:body === undefined ? 'GET' : 'POST',credentials:'same-origin',cache:'no-store',
    ...(body === undefined ? {} : {body:JSON.stringify(body)})});
  const data = await resp.json().catch(()=>({error:'Запустите локальный сервер командой из README.'}));
  if (!resp.ok) throw Error(data.error || 'Не удалось выполнить операцию.');
  return data;
}

function ticket(r, admin) {
  const actions = admin
    ? (r.status==='reserved' ? [['ready','Готова'],['cancelled','Отменить']] : r.status==='ready' ? [['collected','Выдать'],['cancelled','Отменить']] : [])
    : ['reserved','ready'].includes(r.status) ? [['cancelled','Отменить бронь']] : [];
  const buttons=actions.map(([value,name])=>'<button data-res="'+Number(r.id)+'" data-status="'+value+'">'+name+'</button>').join('');
  const history=r.history.map(h=>'<li>'+safe(when(h.at))+' · '+safe(events[h.action] || h.action)+' · '+(h.role==='admin'?'лавка':'покупатель')+'</li>').join('');
  return '<article class="ticket"><div class="ticket-title"><img width="60" height="60" src="'+pic(r.record_id)+'" alt=""><div><p>'+safe(r.artist)+'</p><h3>'+safe(r.title)+'</h3></div></div>'+
  '<div class="ticket-meta"><span class="tag '+safe(r.status)+'">'+safe(labels[r.status])+'</span><b>'+safe(r.receipt)+'</b><small>'+safe(money(r.price))+' · условная цена'+(admin?' · '+safe(r.owner):'')+'</small></div>'+
  '<details><summary>Журнал брони</summary><ol>'+history+'</ol></details><div class="actions">'+buttons+
  (!admin?'<button data-receipt="'+Number(r.id)+'">Скачать квитанцию</button>':'')+'</div></article>';
}

async function render() {
  const identity = await api('session');
  user = identity.user;
  area.replaceChildren();
  pick('logout').hidden = !user;
  pick('entry').hidden = !!user;
  if (!user) {
    notice(adminView?'Войдите как сотрудник лавки.':'Войдите как покупатель.');
    return;
  }
  const mismatch = (adminView && user.role!=='admin') || (!adminView && user.role!=='customer');
  if (mismatch) {
    notice('Вошли как '+user.handle+'. Этот раздел доступен другой роли.');
    const link = document.createElement('a');
    link.href = user.role==='admin'?'cabinet.html?view=admin':'cabinet.html';
    link.textContent = 'Перейти в свой раздел';
    area.append(link);
    return;
  }
  notice('Вошли как '+user.handle+'.');
  if (adminView) {
    const d=await api('admin');
    items=d.reservations;
    const stock=d.records.map(r=>'<form class="stock" data-stock="'+Number(r.id)+'"><div class="stock-info"><strong>'+safe(r.title)+'</strong><p>На полке: '+r.stock+' · в бронях: '+r.held+' · свободно: '+r.available+'</p></div><label>На полке<input name="stock" type="number" min="'+Number(r.held)+'" max="999" step="1" value="'+Number(r.stock)+'" required></label><button type="submit">Сохранить</button></form>').join('');
    const ledger=d.stock_history.map(h=>'<li>'+safe(when(h.at))+' · '+safe(h.title)+' · '+Number(h.old_stock)+' → '+Number(h.new_stock)+'</li>').join('');
    area.innerHTML='<section class="block"><h2>Выдача броней</h2>'+(items.map(r=>ticket(r,true)).join('') || '<p>Броней пока нет.</p>')+
      '</section><section class="block"><h2>Остатки</h2><p>Указывайте физическое число копий на полке, включая отложенные в бронь.</p>'+stock+
      '<details><summary>Последние изменения остатков</summary>'+(ledger?'<ol>'+ledger+'</ol>':'<p>Остатки ещё не менялись.</p>')+'</details></section>';
  } else {
    const [catalog, res] = await Promise.all([api('catalog'),api('reservations')]);
    items=res;
    const available=catalog.filter(r=>r.available>0 && !res.some(q=>q.record_id===r.id&&['reserved','ready'].includes(q.status)));
    const choices=available.map(r=>'<option value="'+Number(r.id)+'"'+(r.id===selected?' selected':'')+'>'+safe(r.title)+' · '+safe(r.artist)+' / '+Number(r.available)+' свободно</option>').join('');
    const preview=catalog.map(r=>'<div class="disc '+(r.available===1?'tight':'')+'"><img width="48" height="48" src="'+pic(r.id)+'" alt=""><div><strong>'+safe(r.title)+'</strong><small>'+Number(r.available)+' свободно · '+safe(money(r.price))+'</small></div></div>').join('');
    area.innerHTML='<section class="block"><h2>Отложить пластинку</h2><p>Одна активная бронь одного тиража на покупателя. Цена в квитанции условная.</p>'+
    (choices?'<form class="inline" id="reserve"><label>Пластинка<select name="record">'+choices+'</select></label><button type="submit" class="btn">Забронировать</button></form>':'<p>Нет пластинок для новой брони.</p>')+
    (selected && !available.some(r=>r.id===selected)?'<p>Пластинка из ссылки сейчас недоступна для новой брони.</p>':'')+
    '<div class="collection">'+preview+'</div></section><section class="block"><h2>Мои брони</h2>'+(items.map(r=>ticket(r,false)).join('')||'<p>Здесь пока тихо.</p>')+'</section>';
  }
}

async function run(fn, success) {
  if (busy) return;
  busy=true;
  try {await fn(); await render(); if(success) notice(success,'success');}
  catch (e) {notice(e.message || 'Проверьте, запущен ли локальный сервер.','error');}
  finally {busy=false;}
}
pick('login').addEventListener('submit', e=>{
  e.preventDefault();
  const f=new FormData(e.target);
  run(async ()=>{await api('login',{handle:f.get('handle'), password:f.get('password')});e.target.reset();},'Вход выполнен.');
});
pick('logout').addEventListener('click',()=>run(()=>api('logout',{}),'Вы вышли.'));
area.addEventListener('submit',e=>{
  e.preventDefault();
  const f=new FormData(e.target);
  if (e.target.id==='reserve') run(()=>api('reservations',{recordId:Number(f.get('record'))}),'Бронь оформлена.');
  else if (e.target.dataset.stock) run(()=>api('admin/stock/'+Number(e.target.dataset.stock),{stock:Number(f.get('stock'))}),'Остаток обновлён.');
});
area.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if (!b) return;
  if (b.dataset.res) {
    const id=Number(b.dataset.res), state=b.dataset.status;
    run(()=>adminView?api('admin/reservations/'+id,{status:state}):api('reservations/'+id+'/cancel',{}),'Статус обновлён.');
  } else if (b.dataset.receipt) {
    const r=items.find(i=>i.id===Number(b.dataset.receipt));
    if (!r) return;
    const text=['ОБОРОТ · ДЕМО-КВИТАНЦИЯ',r.receipt,r.artist+' — '+r.title,
      labels[r.status],money(r.price)+' (условно)',...r.history.map(h=>when(h.at)+' · '+events[h.action]),
      'Ничего не оплачено и не заказано.'].join('\n');
    const a=document.createElement('a'); a.download=r.receipt+'.txt';
    a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
});
if (adminView) {
  pick('heading').textContent='Панель лавки';
  pick('intro').textContent='Проверьте остатки, подготовьте бронь и отметьте выдачу. Все изменения остаются в журнале.';
}
pick(adminView?'admin-nav':'customer-nav').setAttribute('aria-current','page');
render().catch(e=>notice(e.message || 'Запустите локальный сервер.','error'));
