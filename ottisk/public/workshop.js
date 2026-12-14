'use strict';
const el = id => document.getElementById(id);
const records = el('records');
const login = el('login');
const mode = new URLSearchParams(location.search).get('view');
const isGallery = mode === 'gallery';
const isReview = mode === 'review';
const statuses = { draft:'Черновик', pending:'На проверке', approved:'Одобрено', rejected:'Отклонено' };
const previewColors = [
  ['#ff4523','#123ab1'],['#ffd531','#006543'],['#ff699e','#5b1cb1'],
  ['#ff6425','#1b1723'],['#31bfbb','#66265c']
];
const make = (tag, label='', classe='') => {
  const e = document.createElement(tag);
  if (label) e.textContent = label;
  if (classe) e.className = classe;
  return e;
};
const say = t => { el('status-line').textContent = t; };
el('page-title').textContent = isGallery?'Галерея оттисков':isReview?'Админка мастерской':'Личный кабинет';
function renderCard(d) {
  const card = make('article', '', 'card-ottisk');
  const img = make('div');
  const seq = previewColors[d.ink];
  if (seq && Number.isInteger(d.preset) && d.preset >= 0 && d.preset <= 2) {
    img.innerHTML = art(d.preset, d.swap ? [seq[1],seq[0]] : seq, d.x, d.y, 'c'+d.id);
    img.querySelector('[data-crop="a"]').setAttribute('y','0');
    img.querySelector('[data-crop="b"]').setAttribute('height','810');
  }
  card.append(img, make('h2', d.title));
  if (isGallery) return card;
  card.append(make('span', statuses[d.status], 'status-mark'));
  if (isReview) card.append(make('p', 'Учебный автор: ' + d.owner));
  if (d.note) card.append(make('p', 'Куратор: ' + d.note));
  const buttons = make('div', '', 'buttons');
  if (!isReview) {
    const open = make('a','Открыть в редакторе','light');
    open.href = '/?design=' + d.id;
    buttons.append(open);
    if (d.status === 'draft') {
      const b = make('button','Отправить на проверку');
      b.onclick = () => action(b,'designs/'+d.id+'/submit',{},'Макет отправлен на проверку.');
      buttons.append(b);
    }
  } else if (d.status === 'pending') {
    const label = make('label','Заметка для автора · обязательна');
    const note = make('textarea');
    note.maxLength = 280;
    note.required = true;
    note.placeholder = 'Короткое пояснение, до 280 знаков';
    note.oninput = () => note.setCustomValidity('');
    note.rows = 2;
    label.append(note);
    card.append(label);
    for (const [text,status] of [['Одобрить','approved'],['Отклонить','rejected']]) {
      const b = make('button',text);
      b.onclick = () => {
        const value = note.value.trim().replace(/\s+/g, ' ');
        note.setCustomValidity(value ? '' : 'Оставьте короткий комментарий для автора.');
        if (!note.reportValidity()) return;
        action(b,'designs/'+d.id+'/review',{status,note:value},'Решение сохранено.');
      };
      buttons.append(b);
    }
  }
  card.append(buttons);
  return card;
}
async function action(button,path,body,message) {
  button.disabled = true;
  try {
    await pressApi(path,body);
    await update();
    say(message);
  } catch(error) { say(error.message); } finally { button.disabled=false; }
}
async function update() {
  account = await pressApi('session');
  records.replaceChildren();
  login.hidden = Boolean(account) || isGallery;
  el('logout').hidden = !account;
  el('account-strip').textContent = account
    ? 'Учебный профиль: ' + account.name + (account.role === 'artist' ? ' · автор' : ' · куратор')
    : 'Вы не вошли.';
  const message = el('empty-note');
  message.textContent = '';
  if (!isGallery && !account) return;
  if (!isGallery && account.role !== (isReview?'curator':'artist')) {
    message.textContent = isReview ? 'Для доступа войдите как куратор.' : 'Для работы с макетами войдите как автор.';
    return;
  }
  const list = await pressApi(isGallery?'gallery':isReview?'review':'designs');
  if (list.length === 0) message.textContent = isGallery
    ? 'Одобренных работ пока нет.'
    : isReview ? 'Работ на проверке пока нет.' : 'Макетов пока нет. Сделайте оттиск в редакторе и сохраните его.';
  else records.append(...list.map(renderCard));
}
login.querySelectorAll('[data-login]').forEach(b => b.onclick = () => {
  login.elements.namedItem('name').value = b.dataset.login;
  login.elements.namedItem('password').value = 'demo-' + b.dataset.login;
  login.querySelector('[type="submit"]').focus();
});
login.onsubmit = async event => {
  event.preventDefault();
  const data = new FormData(login);
  try {
    account = await pressApi('login',{name:data.get('name'),password:data.get('password')});
    login.reset();
    say('');
    await update();
  } catch(error) { say(error.message); }
};
el('logout').onclick = () => action(el('logout'),'logout',{},'Сеанс завершён.');
update().catch(error => say(error.message));
