/* Оттиск: original two-colour separations. Units in artboards = 1/4 mm. */
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const p=(d,extra='')=>`<path d="${d}" ${extra}/>`;
const line=(d,w=2,col="currentColor")=>p(d,`fill="none" stroke="${col}" stroke-width="${w}"`);
const c=(x,y,r,f='currentColor')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const block=(x,y,w,h,f='currentColor')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
const word=(s,x,y,w,h,fill='currentColor')=>`<text x="${x}" y="${y}" font-family="Poster,sans-serif" font-size="${h}" font-weight="700" textLength="${w}" lengthAdjust="spacingAndGlyphs" fill="${fill}">${s}</text>`;
const mark=(x,y)=>line(`M${x-10} ${y}h20M${x} ${y-10}v20`,1.6)+`<circle cx="${x}" cy="${y}" r="6.2" fill="none" stroke="currentColor"/>`;
const star=(x,y,r)=>`<g transform="translate(${x} ${y}) scale(${r/100})">${p('M0-100Q5-5 100 0Q5 5 0 100Q-5 5-100 0Q-5-5 0-100')}</g>`;
const paper='#fff6d9';
const designs=[
 {title:'Волна',note:'Тихий океан',slug:'volna',tag:'ПОБЕРЕЖЬЕ     /     САХАЛИН',code:'ОХОТСКОЕ МОРЕ',
 a:()=>c(382,342,176)+many(15,i=>block(45+(i%3)*20,366+i*10,507-(i%4)*30,3))+star(119,251,41)+star(164,211,18)+star(77,295,14)+word('ВОЛНА',40,164,530,134),
 b:()=>word('ВОЛНА',35,158,530,134)+
 many(4,i=>line(`M${83+i*35} ${344-i*23}q17-7 25 7q9-17 28-19`,4))+
 p('M24 606C150 573 196 336 386 375C333 379 286 432 296 487C303 417 401 347 511 404C423 381 358 467 440 506C498 532 555 507 576 470V757H24Z')+
 p('M24 512C158 526 166 346 341 377C185 390 214 595 24 644Z')+
 many(21,i=>line(`M 10 ${629+i*8.5} C ${290-i*6} ${546+i*10} ${193+i*3} ${281+i*20} ${445+i*4} ${372+i*15}`,i%4==0?4.5:2.2,paper))+
 p('M24 670C184 705 254 477 353 432C243 565 499 726 576 450V757H24Z')+
 many(20,i=>line(`M${12+i*13} 771C${21+i*21} ${740-i*3} ${132+i*12} ${713-i*9} ${272+i*4} ${526+i*8}S${513+i*3} ${612+i*7} 595 ${473+i*14}`,i%3?2:4,paper))+
 many(15,i=>c(479+74*Math.cos(i*4.84),422+63*Math.sin(i*5),i%4+1.4))+c(558,336,5)+star(500,271,27)+star(536,242,12)},
 {title:'Взгляд',slug:'vzglyad',tag:'НАБЛЮДЕНИЯ     /     ОПТИКА',code:'ПОЛЕ ЗРЕНИЯ',
 a:()=>block(29,52,542,546)+many(7,i=>c(155+i*51,329,134-i*3,paper))+c(300,325,106)+
 word('ВЗГЛЯД',41,741,526,140)+star(299,327,57,paper),
 b:()=>many(36,i=>`<g transform="translate(300 325) rotate(${10*i})">${p('M-11-159L-24-263L23-263L11-159Z')}</g>`)+
 p('M31 328 Q283 35 569 328 Q296 620 31 328Z')+p('M70 328 Q287 99 530 328 Q312 545 70 328Z','fill="'+paper+'"')+c(300,325,106)+many(46,i=>`<g transform="translate(300,325) rotate(${i*360/46})">${line('M0 -91V-69',3,paper)}</g>`)+star(300,325,64).replace('<path ','<path fill="'+paper+'" ')+c(364,257,13,paper)+word('ВЗГЛЯД',34,733,526,140)},
 {title:'Джаз',slug:'jazz',tag:'СИНКОПА     /     ИМПРОВИЗАЦИЯ',code:'ЖИВОЙ ЗВУК',
 a:()=>c(221,255,187)+c(404,569,164)+many(17,i=>line(`M41 ${496+i*14}Q175 ${367+i*14} 266 ${557+i*8}T590 ${528+i*11}`,5))+star(463,160,58)+star(530,90,29)+word('ДЖАЗ',37,732,532,141),
 b:()=>word('ДЖАЗ',29,726,532,141)+p('M173 77Q299 34 281 204L248 410Q245 505 323 470Q372 452 364 355L313 308L544 267L487 338Q477 569 308 574C142 578 124 451 156 359L229 172Q258 85 176 112Z')+
 line('M258 154L190 394C150 556 469 629 455 310',7,paper)+
 many(6,i=>c(222-i*9,231+i*32,11,paper))+many(6,i=>line(`M${377+i*15} 274q-21 ${-42-i*12} ${-80+i*48} ${-58-i*26}`,4))+star(98,420,44)+star(66,357,21)+
 p('M85 130L175 114V224A32 21-20 1 1 166 207V147L94 163V256A32 21-20 1 1 85 240Z')}
];
function art(i,inks,x,y,id){
 const d=designs[i];let f=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 810" width="600" height="810" role="img" aria-label="Плакат «${d.title}»"><defs><clipPath id="picture-${id}"><rect x="27" y="51" width="546" height="705"/></clipPath><clipPath id="a-${id}"><rect data-crop="a" width="600" height="810"/></clipPath><clipPath id="b-${id}"><rect data-crop="b" width="600" height="810"/></clipPath></defs>${block(0,0,600,810,paper)}`;
 return f+['a','b'].map((k,j)=>`<g clip-path="url(#${k}-${id})"><g data-layer="${j}" transform="translate(${j?x:0} ${j?y:0})" color="${inks[j]}" fill="currentColor" style="mix-blend-mode:multiply">
 ${mark(27,28)+mark(573,28)+mark(27,783)+mark(573,783)}
 ${j?word(d.tag,54,34,216,19)+word(d.code,320,790,224,20)+line('M300 28H330M280 783H300',2):word('ОТТИСК   /   МАСТЕРСКАЯ ПЕЧАТИ',55,790,215,18)+word('РИЗОГРАФИЯ   /   ДВА ЦВЕТА',362,34,183,19)}<g clip-path="url(#picture-${id})">${d[k]()}</g></g></g>`).join('')+'</svg>'
}
