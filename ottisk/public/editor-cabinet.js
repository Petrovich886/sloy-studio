'use strict';
const dialogOttisk = document.querySelector('#account-save');
const feedbackOttisk = document.querySelector('#account-feedback');
const cabinetFeedback = (message) => { feedbackOttisk.textContent = message; };

function restoreOttisk(design) {
  id = design.preset;
  ink = design.ink;
  swap = design.swap;
  x.value = design.x;
  y.value = design.y;
  customInk = true;
  render();
  $$('.pair').forEach(el => el.style.transform = swap ? 'scaleX(-1)' : '');
  cabinetFeedback('Открыт макет «' + design.title + '».');
}
(async () => {
  const saved = new URLSearchParams(location.search).get('design');
  if (!saved || !/^\d{1,18}$/.test(saved)) return;
  try { restoreOttisk(await pressApi('designs/' + saved + '/open')); }
  catch (error) { cabinetFeedback(error.message); }
})();

document.querySelector('#save-design').onclick = async () => {
  if (busy) return;
  try {
    account = await pressApi('session');
    if (!account) {
      cabinetFeedback('Войдите как автор в личном кабинете, чтобы сохранить макет.');
      return;
    }
    if (account.role !== 'artist') {
      cabinetFeedback('Макеты сохраняются в аккаунте автора.');
      return;
    }
    dialogOttisk.showModal();
  } catch (error) { cabinetFeedback(error.message); }
};
document.querySelector('#cancel-design').onclick = () => dialogOttisk.close();
document.querySelector('#save-design-form').onsubmit = async e => {
  e.preventDefault();
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const title = document.querySelector('#design-title').value;
    await pressApi('designs', { title, preset:id, ink, swap, x:Number(x.value), y:Number(y.value) });
    dialogOttisk.close();
    cabinetFeedback('Макет сохранён. Откройте личный кабинет, чтобы отправить его на проверку.');
  } catch (error) { document.querySelector('#design-error').textContent = error.message; }
  finally { button.disabled = false; }
};
