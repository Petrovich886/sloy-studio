'use strict';
let account = null;
async function pressApi(path, body) {
  const hasBody = body !== undefined;
  const init = { credentials:'same-origin', cache:'no-store' };
  if (hasBody) Object.assign(init, {
    method:'POST', body:JSON.stringify(body),
    headers:{ 'Content-Type':'application/json', 'X-CSRF-Token':account?.csrf || '' }
  });
  const response = await fetch('/api/' + path, init);
  let json;
  try { json = await response.json(); }
  catch (_) { throw Error('Сервер не ответил. Запустите python app.py.'); }
  if (!response.ok) throw Error(json.error || 'Не удалось выполнить действие.');
  return json;
}
