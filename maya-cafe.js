(function(root){
'use strict';
const key='deutschai-cafe-v1';
const items=[
 ['Wasser','su','Ein Wasser, bitte.','das Wasser → ein Wasser. Bir bardak istersen ein Glas Wasser da diyebilirsin.'],
 ['Kaffee','kahve','Einen Kaffee, bitte.','der Kaffee → einen Kaffee. Siparişte içecek nesnedir. Bu yüzden der için einen kullanılır. Bu hâle Akkusativ denir.'],
 ['Tee','çay','Einen Tee, bitte.','der Tee → einen Tee. Kahvedeki kural çay için de geçerli.']
];
function load(store){
 try{const v=JSON.parse(store.getItem(key));if(v&&Array.isArray(v.logs)&&Array.isArray(v.due)&&Array.isArray(v.queue)&&v.queue.every(i=>Number.isInteger(i)&&items[i]))return v;}catch{}
 return {logs:[],due:[],queue:[],stage:[0,0,0]};
}
// Evidence is scoped by the same per-account store as the exercises.
const evidenceKey='deutschai-help-v1', interval=12*3600000;
function evidence(store,id,now=Date.now(),mark=false){
 let seen={};
 try{seen=JSON.parse(store.getItem(evidenceKey))||{}}catch{}
 if(mark){
  for(const k of Object.keys(seen))if(now-seen[k]>=interval)delete seen[k];
  seen[id]=now;
  store.setItem(evidenceKey,JSON.stringify(seen));
 }
 return Number.isFinite(seen[id])&&now-seen[id]<interval;
}
function summary(store,now=Date.now(),db=load(store)){
 return items.flatMap(([word],i)=>{
  const result=db.logs.filter(e=>e.item===i).at(-1);
  if(!result)return [];
  return [{word,due:db.due[i],ready:db.due[i]<=now,status:!result.correct?'Yeniden dene':result.assisted?'Destekli':'Bağımsız'}];
 });
}
function turn(store,core,raw,pending,now=Date.now()){
 const db=load(store),text=raw.trim().toLocaleLowerCase('tr-TR');
 const mark=i=>evidence(store,'cafe:'+i,now,true);
 const solo=/ipucusuz|yardımsız|kendim (?:dene|çöz)|(?:ipucu|cevab|yanıt|yardım).*?(?:söyleme|gösterme|verme|etme|olmadan)/.test(text);
 const save=(reply,event)=>{store.setItem(key,JSON.stringify(db));return {reply,event}};
 const prompt=()=>db.queue.length?'Kafede bir '+items[db.queue[0]][1]+' iste. Almanca nasıl söylersin?':'';
 const dates=()=>summary(store,now,db).map(x=>x.word+' · '+x.status+' · '+new Date(x.due).toLocaleDateString('tr-TR')).join('\n');
 if(/^(kafe dersi|kafede sipariş|kafe pratiği)( başlat)?[.!]?$/.test(text)){
  mark(0);db.queue=[0,1,2];db.help=true;db.review=false;
  return save('das Wasser = su, ein = bir, bitte = lütfen. “Ein Wasser, bitte.” bir su istemenin kısa yolu. Bir bardak için “Ein Glas Wasser, bitte.” de diyebilirsin. '+prompt());
 }
 if(/^(kafe tekrarı|sipariş tekrarı)[.!]?$/.test(text)||(/kafe|sipariş/.test(text)&&/tekrar|yeniden sor/.test(text))){
  const ready=items.map((_,i)=>i).filter(i=>db.due[i]&&db.due[i]<=now);
  if(!ready.length)return {reply:'Şu an zamanı gelen sipariş yok. '+dates()};
  db.queue=ready;db.help=false;db.review=true;return save(prompt());
 }
 if(db.logs.length&&/(hangi konuda zorlandım|kafe geçmişim|siparişleri kaydet)/.test(text)){
  const missed=[...new Set(db.logs.filter(e=>!e.correct&&(!text.includes('dün')||new Date(e.at).toDateString()===new Date(new Date(now).setDate(new Date(now).getDate()-1)).toDateString())).map(e=>items[e.item][0]))];
  return {reply:(missed.length?'Zorlandığın siparişler: '+missed.join(', '):'Bu dönem için kayıtlı sipariş hatası yok.')+'\n'+dates()};
 }
 if(!db.queue.length&&pending&&/^(ein |eine |einen |ich |bitte )/.test(text)){
  const i=items.findIndex(x=>pending.answers.some(a=>core.checkTranslation({answers:[x[2]]},a)==='correct'));
  if(i>=0){db.queue=items.slice(i).map((_,j)=>i+j);db.help=true;mark(i);db.review=false;}
 }
 if(!db.queue.length)return null;
 const leave=()=>{db.queue=[];store.setItem(key,JSON.stringify(db));return null;};
 if(/^(çık|bitir|dersi bitir|kafeden çık)$/.test(text)){db.queue=[];return save('Kafe dersini kapattım. Tekrar tarihlerin saklandı.');}
 const i=db.queue[0],[word,tr,answer,rule]=items[i];
 if(/başka örnek/.test(text))return save('Garson siparişini bekliyor. '+prompt());
 if(solo)return save(prompt());
 if(/ipucu|anlamadım|bilmiyorum|yardım/.test(text)){mark(i);db.help=true;return save(rule+' '+prompt());}
 if(!/^(ein\w* |bitte |ich |das |der |die |wasser\b|kaffee\b|tee\b)/i.test(raw.trim())||raw.length>100)return leave();
 const correct=core.checkTranslation({answers:[answer]},raw)==='correct';
 if(!correct&&!/(wasser|kaffee|tee)/i.test(raw))return leave();
 if(!correct&&!/^(?:ich\s+(?:möchte|nehme|hätte gern)\s+)?(?:(?:ein|eine|einen|der|die|das)\s+)?(?:glas\s+)?(?:wasser|kaffee|tee)(?:,?\s+bitte)?[.!]?$/i.test(raw.trim()))return save('Bu ifadeyi kesin değerlendiremedim. '+prompt());
 const assisted=evidence(store,'cafe:'+i,now);
 const stage=correct&&db.review&&!assisted?Math.min(2,(db.stage[i]||0)+1):0;
 const date=new Date(now);date.setDate(date.getDate()+[1,3,7][stage]);date.setHours(0,0,0,0);
 db.stage??=[0,0,0];
 if(!correct||!(db.due[i]>now))db.stage[i]=stage;
 db.due[i]=db.due[i]>now&&correct?db.due[i]:date.getTime();
 const event={id:'cafe:'+i+':'+now,nodeId:'de:a1-cafe:'+i,questionKey:'cafe:order:'+i,language:'de',level:'A1',topic:'Kafede sipariş · '+word,skill:'writing',item:i,correct,assisted,at:now,dueAt:db.due[i],answer:raw,mode:db.review?'recall':'practice',error:correct?null:raw.toLowerCase().includes(word.toLowerCase())?'article':'word'};
 db.logs=[...db.logs,event].slice(-90);
 if(!correct){mark(i);db.help=true;return save((event.error==='word'?'İstenen içecek '+tr+' ('+word+'). ':'' )+rule+' Tekrar dene. '+prompt(),event);}
 db.queue.shift();db.help=!db.review&&db.queue[0]===1;
 if(db.help)mark(db.queue[0]);
 let reply='Doğru! '+(assisted?'Destekli çalışma. ':'Yardımsız söyledin. ');
 if(db.queue.length){
  if(!db.review)reply+=db.queue[0]===1?'Şimdi kahve. der Kaffee = kahve. Sipariş verirken der → einen olur. ':'Şimdi aynı kuralı başka bir içecekte dene. der Tee = çay. ';
  return save(reply+prompt(),event);
 }
 return save(reply+'Kafe çalışman defterinde. Tekrar planın:\n'+dates(),event);
}
const api={turn,summary,evidence,active:store=>load(store).queue.length>0};root.MayaCafe=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);