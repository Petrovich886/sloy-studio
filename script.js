'use strict';
// Progressive enhancement: main content and native FAQ work without scripts.
document.documentElement.classList.add('js');
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const theme = $('.theme');
const preference = matchMedia('(prefers-color-scheme: dark)');
let storedTheme;
try { storedTheme = localStorage.getItem('sloy-theme'); } catch (_) { /* Storage can be blocked. */ }
function setTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.setAttribute('aria-pressed', String(value === 'dark'));
  theme.setAttribute('aria-label', value === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  $('meta[name="theme-color"]').content = value === 'dark' ? '#20241f' : '#f4f1ea';
}
setTheme(storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : preference.matches ? 'dark' : 'light');
theme.addEventListener('click', () => {
  storedTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(storedTheme);
  try { localStorage.setItem('sloy-theme', storedTheme); } catch (_) {}
});
preference.addEventListener('change', (e) => { if (!storedTheme) setTheme(e.matches ? 'dark' : 'light'); });
// Mobile navigation is a disclosure, not an ARIA menu widget.
const menu = $('.menu'), nav = $('#navigation');
function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  menu.textContent = open ? '×' : '☰';
}
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', e => { if (e.target.closest('a')) { const mobile = nav.classList.contains('open'); setMenu(false); if (mobile) menu.focus(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });
matchMedia('(min-width: 781px)').addEventListener('change', () => setMenu(false));
// Filter the actual project elements, including keyboard accessibility.
$$('[data-filter]').forEach(button => button.addEventListener('click', () => {
  $$('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  let count = 0;
  $$('.project').forEach(project => { project.hidden = button.dataset.filter !== 'all' && project.dataset.category !== button.dataset.filter; if (!project.hidden) count++; });
  $('#filter-status').textContent = `Показано проектов: ${count}`;
}));
const projects = {
  villa: {title:'Террасы', meta:'Архитектура · 248 м² · Подмосковье', alt:'Ступенчатый дом из светлого камня с панорамными окнами', description:'Концепция дома на участке с перепадом высот. Общие пространства раскрываются к саду, а приватные комнаты находятся на втором уровне. Вынос кровли защищает остекление от летнего солнца. В основе образа — светлый камень, дерево и спокойный ландшафт.'},
  interior: {title:'Тёплый свет', meta:'Интерьер · 96 м² · Санкт-Петербург', alt:'Гостиная с деревянными панелями и светлым диваном', description:'Квартира для семьи из трёх человек. Кухня и гостиная объединены, хранение интегрировано в стены. Дуб, льняные ткани и тёплый свет формируют мягкую палитру без лишнего декора.'},
  cafe: {title:'Тихий', meta:'Коммерческий интерьер · 112 м² · Казань', alt:'Интерьер кофейни с зелёными креслами, столами и подвесными светильниками', description:'Концепция районной кофейни на 32 посадочных места. Открытая стойка, витрины и терраса создают удобные сценарии для короткой остановки и долгой встречи. Материалы рассчитаны на ежедневную эксплуатацию.'}
};
const dialog = $('#project-dialog'); let opener = null;
$$('[data-project]').forEach(button => button.addEventListener('click', () => {
  const data = projects[button.dataset.project]; opener = button;
  $('#dialog-title').textContent = data.title; $('#dialog-meta').textContent = data.meta; $('#dialog-description').textContent = data.description;
  $('#dialog-image').src = `assets/${button.dataset.project}.webp`; $('#dialog-image').alt = data.alt; $('#dialog-image').dataset.project = button.dataset.project;
  dialog.showModal(); $('.close').focus();
}));
$('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) { const b = dialog.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close(); } });
dialog.addEventListener('close', () => { if (opener) opener.focus(); });
$('.dialog-contact').addEventListener('click', () => { opener = null; dialog.close(); $('#name').focus({preventScroll:true}); });
// The calculator gives a transparent, reproducible estimate.
const area = $('#area'), pack = $('#package');
const rub = new Intl.NumberFormat('ru-RU', {style:'currency',currency:'RUB',maximumFractionDigits:0});
function updateEstimate() { $('#area-value').textContent = `${area.value} м²`; $('#estimate').textContent = rub.format(Number(area.value) * Number(pack.value)); }
area.addEventListener('input', updateEstimate); pack.addEventListener('change', updateEstimate); updateEstimate();
$('#estimate-button').addEventListener('click', () => {
  const text = `Состав работ: ${pack.selectedOptions[0].textContent}. Площадь: ${area.value} м². Ориентир: ${$('#estimate').textContent}.`;
  const field = $('#message'); field.value = field.value.trim() ? `${field.value.trim()}\n\n${text}` : text; field.value = field.value.slice(0,2000); field.dispatchEvent(new Event('input')); $('#name').focus();
});
// A local-only brief export; never claim that a request was sent.
const form = $('#brief'), status = $('#form-status');
form.querySelector('[type=submit]').disabled = false;
const nameInput = $('#name'), message = $('#message');
function validateText() { nameInput.setCustomValidity(nameInput.value.trim() ? '' : 'Введите имя.'); message.setCustomValidity(message.value.trim().length >= 10 ? '' : 'Опишите проект минимум в 10 символах.'); }
form.addEventListener('input', () => { validateText(); status.textContent = ''; });
form.addEventListener('submit', e => {
  e.preventDefault(); validateText(); if (!form.reportValidity()) return;
  const data = new FormData(form);
  const text = `СЛОЙ — демонстрационный бриф\nИмя: ${data.get('name').trim()}\nПочта: ${data.get('email').trim()}\n\nО проекте:\n${data.get('message').trim()}\n`;
  const url = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = 'sloy-brief.txt'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'Бриф подготовлен для скачивания. Данные не отправлены на сервер.';
});
// No content is hidden before IntersectionObserver runs.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('animate'); observer.unobserve(entry.target); } }), {threshold: .15});
  $$('.reveal').forEach(el => observer.observe(el));
}
