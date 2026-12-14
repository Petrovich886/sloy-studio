'use strict';
// Dependency-free event wiring smoke; browser layout is not tested here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const editor = fs.readFileSync(path.join(__dirname, '..', 'public', 'editor-cabinet.js'), 'utf8');
const installed = {};
const compose = sel => installed[sel] ??= { textContent:'', value:'Новая работа', style:{} };
const modal = compose('#account-save');
modal.showModal = () => { modal.visible = true; };
modal.close = () => { modal.visible = false; };
const requests = [];
const context = {
  document:{querySelector:compose}, location:{search:'?design=7'}, URLSearchParams,
  x:{value:3}, y:{value:-2}, id:0, ink:0, swap:false, busy:false, customInk:false, account:null,
  $$:sel => sel === '.pair' ? [compose('pair')] : [],
  render:() => {},
  pressApi:async function(p,body) {
    requests.push([p,body]);
    if (p==='designs/7/open') return {title:'Сохранённая работа',preset:2,ink:4,swap:true,x:-11,y:7};
    if (p==='session') return {name:'artist',role:'artist',csrf:'test'};
    if (p==='designs') return {id:8};
    throw Error('unexpected call');
  },
};
vm.createContext(context);
(async () => {
  await vm.runInContext(editor, context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.id,2);
  assert.equal(context.ink,4);
  assert.equal(context.swap,true);
  assert.equal(context.x.value,-11);
  assert.equal(context.y.value,7);
  assert.match(compose('#account-feedback').textContent,/Сохранённая работа/);
  await compose('#save-design').onclick();
  assert.equal(modal.visible,true);
  const button = {disabled:false};
  await compose('#save-design-form').onsubmit({preventDefault(){},currentTarget:{querySelector(){return button;}}});
  assert.equal(modal.visible,false);
  assert.equal(button.disabled,false);
  const [dest,data] = requests.at(-1);
  assert.equal(dest,'designs');
  assert.deepEqual(JSON.parse(JSON.stringify(data)),{title:'Новая работа',preset:2,ink:4,swap:true,x:-11,y:7});
  console.log('Editor restore and save wiring: OK');
})().catch(error => { console.error(error); process.exitCode=1; });
