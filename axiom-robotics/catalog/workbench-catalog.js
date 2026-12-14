/* Sync the demo quote link with a catalog model already selected by the site. */
(() => {
  const models = ['AX-12','AC-08','AX-210','AX-65','AS-06','AD-03','AW-20','AP-120'];
  const qs = new URLSearchParams(location.search);
  const selected = qs.get(qs.get('page') === 'solutions' ? 'm' : 'robot');
  if (selected === null) return;
  const model = models.includes(selected) ? selected : /^[0-7]$/.test(selected) ? models[Number(selected)] : null;
  const link = document.querySelector('.axiom-case-banner .case-primary');
  if (!link || !model) return;
  link.href = '/cabinet?model=' + encodeURIComponent(model);
  link.textContent = 'Запросить смету: ' + model;
})();
