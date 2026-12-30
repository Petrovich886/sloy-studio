
// Isolated, in-memory review flow. No network, persistence, real admin rights or sample endorsements.
(()=>{
const $=id=>document.getElementById(id),status=$('n6ReviewStatus'),review=$('n6ReviewForm'),reply=$('n6ReplyForm'),card=$('n6DemoCard'),mode=$('n6Moderation'),clear=$('n6Clear');let entry=null;
function reset(){entry=null;review.reset();reply.reset();review.hidden=false;reply.hidden=true;card.hidden=true;mode.hidden=true;clear.hidden=true;status.hidden=true;status.textContent='';['n6CardName','n6CardText','n6CardReply'].forEach(id=>$(id).textContent='');$('n6CardReply').hidden=true;}
function say(t){status.textContent=t;status.hidden=false;}
function draw(){if(!entry||entry.status!=='approved')return;card.hidden=false;$('n6CardName').textContent=entry.displayName+' · '+entry.rating+'/5';$('n6CardText').textContent=entry.text;$('n6CardReply').hidden=!entry.reply;$('n6CardReply').textContent=entry.reply?'Ответ бюро: '+entry.reply.text:'';}
review.addEventListener('submit',e=>{e.preventDefault();const displayName=$('n6Name').value.trim(),rating=Number($('n6Rating').value),text=$('n6Text').value.trim();
if(!displayName||!text||!Number.isInteger(rating)||rating<1||rating>5){say('Для примера укажите имя, оценку и текст.');return;}entry={id:'local-1',displayName,rating,text,createdAt:new Date().toISOString(),status:'pending',reply:null};review.hidden=true;mode.hidden=false;clear.hidden=false;say('Черновик на этапе проверки. Его видите только вы.');});
$('n6Approve').onclick=()=>{if(entry?.status!=='pending')return;entry.status='approved';mode.hidden=true;reply.hidden=false;say('Так выглядит проверенный отзыв в примере. Он не опубликован на сайте.');draw();};
$('n6Reject').onclick=()=>{if(entry?.status!=='pending')return;entry.status='rejected';mode.hidden=true;card.hidden=true;reply.hidden=true;say('Пример отклонён. Карточка не показывается.');};
reply.addEventListener('submit',e=>{e.preventDefault();const value=$('n6ReplyText').value.trim();if(!value||entry?.status!=='approved')return;entry.reply={text:value,createdAt:new Date().toISOString()};draw();say('Ответ бюро добавлен только в образец этой вкладки.');});clear.onclick=()=>{reset();$('n6Name').focus();};$('n6ReviewDemo').addEventListener('toggle',()=>{if(!$('n6ReviewDemo').open)reset();});window.addEventListener('pagehide',()=>{reset();$('n6ReviewDemo').open=false});reset();
})();
