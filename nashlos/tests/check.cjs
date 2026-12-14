const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let {find,matches,counts,items,other,relax,blank,zones,tones,types,order}=vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/records.js','utf8')+';archive',{});
const options=n=>['',...Array.from({length:n},(_,i)=>String(i))];
assert.equal(items.length,24);assert.equal(new Set(items.map(x=>x.code)).size,24);assert.equal(new Set(order).size,24);
let valid=0,none=0,nonempty=0;
for(let type of options(types.length))for(let where of options(zones.length))for(let when of ['',8,9,10,11,12,13,14].map(String))for(let colour of tones.map(x=>x[0])){
 const q={type,where,when,colour},hits=find(q),groups=counts(q);
 assert.equal(hits.length,where===''?groups.reduce((a,b)=>a+b,0):groups[+where]);
 for(let h of hits){
  assert((type===''||h.type===+type)&&(where===''||h.z===+where)&&(when===''||h.day===+when)&&(colour===''||h.c===colour))
 }
 if(hits.length===0){none++;let suggestion=relax(q);assert(suggestion.total>0);assert.equal(suggestion.total,find(suggestion.q).length);for(let k of Object.keys(q))assert(suggestion.q[k]===''||suggestion.q[k]===q[k]);}else nonempty++;
 valid++;
}
assert.equal(find({where:'0',when:'12',type:'0',colour:'orange'}).map(x=>x.i).join(','),'0,1');
for(let i=0;i<24;i++){let j=other(i,order).i;assert(i!==j);assert(items[i].type===items[j].type)}
assert.equal(other(0,[0]).i,1);assert.equal(other(1,[1]).i,0)
console.log({valid,none,nonempty,perZone:counts(blank()),perType:types.map((t,i)=>find({...blank(),type:String(i)}).length),names:items.map(x=>x.name)});

const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
const ids=Array.from(html.matchAll(/ id="(.*?)"/g),x=>x[1]);
assert.equal(new Set(ids).size,ids.length,'All controls and SVG symbols need distinct IDs');
for(const link of html.matchAll(/ (?:src|href)="([^"]+)"/g)){
 const s=link[1];
 if(s.startsWith('#'))assert(ids.includes(s.slice(1)),s);
 else if(!['/cabinet','/admin'].includes(s)) assert(fs.existsSync(__dirname+'/../dist/'+s),s);
}
const app=fs.readFileSync(__dirname+'/../dist/bureau.js','utf8');
assert.equal(/(?:fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage)/.test(app),false);
assert.equal(new Set(items.map(x=>x.z)).size,5);
assert.equal(new Set(items.map(x=>x.seal)).size,6);
assert.equal(new Set(items.map(x=>x.badge)).size,24);
assert.notEqual(items[0].seal,items[1].seal);
console.log('Verified unique HTML IDs, references, item clues and local-only UI.');
