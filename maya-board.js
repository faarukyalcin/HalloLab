(()=>{
'use strict';
const evidence=(id,mark=false)=>window.MayaCafe.evidence(window.deutschaiStore,'practice:'+id,Date.now(),mark);
let focused;
function remember(e){
 const card=e.target.closest?.('#questions .question');
 if(card){focused=card;if(!card.dataset.done)window.mayaSavePractice?.(card);}
}
for(const name of ['focusin','pointerdown','click'])document.addEventListener(name,remember,true);
function target(n){
 const cards=[...document.querySelectorAll('#questions .question')];
 if(n!=null)return cards[n-1]?.getClientRects().length?n:0;
 let best=0,distance=Infinity;
 for(const [index,card] of cards.entries()){
  const r=card.getBoundingClientRect();
  if(!r.height||r.bottom<=0||r.top>=innerHeight)continue;
  if(card===focused)return index+1;
  const gap=Math.max(0,r.top-innerHeight/2,innerHeight/2-r.bottom);
  if(gap<distance){distance=gap;best=index+1;}
 }
 return best;
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const controls=()=>`<section class="mb-shell" aria-label="Maya öğretmen">
<form class="mb-form"><input aria-label="Maya'ya sor" maxlength="160" placeholder="1. soruyu anlamadım" autocomplete="off"><button type="submit">Tahtada anlat</button><button type="button" data-mb="voice">Sesli Maya</button></form>
<div class="mb-msg" role="status"></div><div class="mb-panel" hidden></div></section>`;
let current;
function context(){
 if(document.querySelector('#da-auth-screen:not([hidden])'))return null;
 const d=document.querySelector('dialog[open]');
 if(d&&!d.matches('.mc.quiz-mode'))return null;
 const host=d||document.querySelector('#questions')?.parentElement;
 const shell=host?.querySelector('.mb-shell');
 return shell?{shell,d}:null;
}
function lookup(d,n){
 if(d)return d.mayaQuestion?.(n);
 const list=window.deutschaiPracticeItems?.()||[];
 const number=target(n);
 const q=list[number-1];
 if(!q)return null;
 const card=document.getElementById('q-'+(number-1));
 if(!card||card.dataset.exercise!==String(q.id))return null;
 return {number,card,prompt:q.prompt,passage:q.passage,answer:q.answer,explanation:q.explanation,assist(){
  const el=document.getElementById('q-'+(number-1));
  if(!el?.dataset.done)evidence(q.id,true);
 }};
}
function act(action='open',n){
 const ctx=context();
 if(!ctx)return {success:false,error:'Alıştırma veya sınıf sorusu aç.'};
 const {shell,d}=ctx,box=shell.querySelector('.mb-panel'),msg=shell.querySelector('.mb-msg');
 const fail=error=>{msg.textContent=error;return {success:false,error}};
 msg.textContent='';
 if(action==='close'){window.MayaSpeech?.stop();box.hidden=true;box.replaceChildren();
 const card=current?.shell===shell&&current.q.card;
 current=null;
 if(card?.isConnected){card.tabIndex=-1;card.focus({preventScroll:true});card.scrollIntoView({block:'center'});card.removeAttribute('data-maya-target');}return {success:true,closed:true}}
 if(action==='reveal'&&(n!=null||current?.shell!==shell)){
  const result=act('open',n);
  if(!result.success)return result;
 }
 if(action==='open'){
  if(n!=null&&(!Number.isInteger(n)||n<1))return fail('Soru numarasını kontrol et.');
  const q=lookup(d,n??undefined);
  if(!q)return fail(!d&&n&&document.getElementById('more-questions')?'Önce “Daha fazla soru göster” ile soruyu aç.':'Hangi açık soruyu anlatayım? Numarasını yaz.');
  current?.q.card?.removeAttribute('data-maya-target');
  if(q.card){focused=q.card;q.card.dataset.mayaTarget='true';}
  q.assist();
  if(q.card)window.mayaSavePractice?.(q.card,'board');
  current={shell,q,step:0};
 }else if(current?.shell!==shell)return fail('Önce bir soru aç.');
 else if(action==='next'||action==='back')current.step=action==='back'?Math.max(0,current.step-1):Math.min(1,current.step+1);
 else if(action==='reveal')current.step=2;
 else if(action!=='read')return fail('Tahtada ileri veya geri gidebilirsin.');
 const {q,step}=current;
 const answer=String(q.answer??'');
 const prompt=String(q.prompt||'');
 const example=String(q.passage||prompt);
 const source=example.includes('___')?example:prompt.includes('___')?prompt:example;
 const completed=source.replace(/_{2,}/,()=>answer);
 const clues={
  ich:['Konuşan kişi kendisinden mi bahsediyor?','Tek bir kişi kendini anlatıyor. “___ wohne in Berlin.” cümlesindeki özneyi düşün.'],
  wir:['Konuşan kişi kendisini de gruba katıyor mu?','Birden fazla kişi birlikte konuşuyor. “___ lernen Deutsch.” cümlesinde hangi özne gerekir?'],
  du:['Tek bir arkadaşına mı sesleniyorsun?','Samimi hitabı düşün. “___ bist hier.” cümlesinde fiilin sonuna bak.'],
  sie:['Muhatabınla arandaki resmiyet derecesini düşün.','Resmî hitapta zamirin ilk harfi büyük yazılır. “Wie heißen ___?”'],
  er:['Bahsedilen kişiyi kim anlatıyor?','Üçüncü tekil şahsı düşün. “Ali kommt. ___ lernt Deutsch.”'],
  lerne:['Cümledeki özneyi bul.','Birinci tekil şahısta düzenli fiilin köküne -e eklenir. Örnek: Ich spiele.']
 };
 const hints=(Object.hasOwn(clues,answer)?clues[answer]:null)||(/_{2,}/.test(source)?['Boşluğun iki yanındaki kelimelere bak.','Boşluğa her seçeneği sırayla yerleştir. Özne ve fiil birbiriyle uyumlu mu?']:['Soruda hangi bilgi isteniyor?','Metinde soruyla aynı anlamı veren ifadeyi bul. Hangi seçeneği eleyebilirsin?']);
 const line=step===2?'Yanıt: '+answer+'. '+(q.explanation||'Şimdi benzer bir cümle kur.'):hints[step];
 const drawing=source.split(/_{2,}/).map(esc).join('<mark>'+esc(step===2?answer:'?')+'</mark>');
 const say=step===2&&completed!==source?completed:line;
 box.hidden=false;
 box.innerHTML=`<header><img src="./maya-fox.webp" alt=""><b>${q.number}. soru · ${['Soruyu anla','Kuralı gör','Çözümü kontrol et'][step]}</b><button data-mb="close" aria-label="Tahtayı kapat">×</button></header>
 <div aria-live="polite">${source!==prompt?'<p>'+esc(prompt)+'</p>':''}<strong>${drawing}</strong>
 <svg viewBox="0 0 220 35" aria-hidden="true"><path d="M9 6 Q100 1 206 6 M100 10 Q101 22 120 29 L110 30 M120 29 L116 19"/></svg>
 <p class="mb-note">${esc(line)}</p></div>
 <nav><button data-mb="back" ${step===0?'disabled':''}>Geri</button><button data-mb="read">Dinle</button><button data-mb="${step===2?'close':step===1?'reveal':'next'}">${step===2?'Soruya dön':step===1?'Cevabı göster':'Devam →'}</button></nav>`;
 if(action==='read'){
  window.MayaSpeech.speak(say,{language:step===2&&completed!==source?'de':'mixed'}).catch(()=>msg.textContent='Ses açılamadı. Yeniden dene veya metni oku.');
 }
 box.scrollIntoView({block:'nearest'});
 return {success:true,number:q.number,step:step+1,question:prompt,example:step===2?completed:source,explanation:line};
}
const routes=new Map([
 ['hedefimi aç','program'],['yazılı mayayı aç','maya'],['öğren','learn'],['tekrarı aç','practice'],['kelimeler','words'],
 ['ana sayfayı aç','home'],['ana sayfaya dön','home'],['dersleri aç','lessons'],['grameri aç','grammar'],
 ['kelimeleri aç','words'],['kelime kartlarını aç','words'],['alıştırmaları aç','practice'],['pratik yapalım','practice'],
 ['programımı aç','program'],['programı aç','program'],['ilerlememi göster','progress'],['yazmayı aç','writing'],
 ['defterimi aç','notes'],['defteri aç','notes'],['dersime dön','resume'],['derse başla','resume'],['sınıfı aç','resume'],['ders yolumu aç','map']
]);
const normalize=s=>s.trim().toLocaleLowerCase('tr-TR').replace(/^maya[, ]+|[.!?]+$/g,'').replace(/\s+/g,' ');
function navigate(target){
 if(![...routes.values()].includes(target)||document.querySelector('#da-auth-screen:not([hidden]),dialog[open]:not(.mc)'))return {success:false};
 const modal=document.querySelector('dialog.mc[open]');
 if(modal&&['notes','map'].includes(target)){
  const button=modal.querySelector('[data-mc="'+target+'"]');
  if(button){button.click();return {success:true,page:target};}
 }
 if(modal&&target==='resume'){
  modal.querySelector('[data-mc=resume]')?.click();
  return {success:modal.hasAttribute('data-intro')||modal.classList.contains('quiz-mode')||!!modal.querySelector('[data-mc=board],[data-mc=write],[data-mc=quiz]')};
 }
 const homeTool=['notes','map','resume'].includes(target);
 modal?.close();
 window.setPage(homeTool?'home':target);
 if(homeTool){
  const button=[...document.querySelectorAll('.mc-entry [data-mc="'+target+'"]')].find(el=>el.getClientRects().length);
  if(!button)return {success:false};
  button.click();
 }
 return {success:homeTool?!!document.querySelector('dialog.mc[open]'):window.mayaRouteState?.().page===target,page:target};
}
function command(input){
 const route=routes.get(normalize(input));
 if(route)return navigate(route);
 const text=input.toLocaleLowerCase('tr-TR').trim();

 if(/kapat|soruya dön/.test(text))return act('close');
 if(/geri|önceki/.test(text))return act('back');
 if(/devam|ileri|sonraki/.test(text))return act('next');
 if(/dinle|seslendir/.test(text))return act('read');
 const num=text.match(/\d+/);
 const ordinal=['birinci','ikinci','üçüncü','dördüncü','beşinci','altıncı','yedinci','sekizinci','dokuzuncu','onuncu'].findIndex(x=>text.includes(x));
 const n=num?Number(num[0]):ordinal>=0?ordinal+1:undefined;
 const hide=/(söyleme|gösterme|verme|açma|ipucu)/.test(text);
 if(!hide&&/(cevab[ıi]|yanıtı|çözümü) (göster|söyle|ver|aç)/.test(text))return act('reveal',n);
 return act('open',n??(!/bu soru/.test(text)&&current?.shell===context()?.shell?current?.q.number:undefined));
}
document.addEventListener('submit',e=>{
 if(!e.target.matches('.mb-form'))return;
 e.preventDefault();const input=e.target.querySelector('input');
 const action=window.MayaActions.parse(input.value);
 if(action){
  window.MayaActions.run(action).then(r=>{if(r.success)input.value='';else if(r.error)window.hlNotice?.(r.error);}).catch(()=>window.hlNotice?.('İşlem tamamlanamadı.'));
 }else if(command(input.value).success)input.value='';
});
document.addEventListener('click',e=>{
 const b=e.target.closest('.mb-shell [data-mb]');if(!b)return;
 if(b.dataset.mb==='voice')window.DeutschAI?.openFelkan();
 else act(b.dataset.mb);
});
window.MayaBoard={controls,act,command,navigate,route:input=>routes.get(normalize(input)),target,helped:id=>evidence(id),mark:id=>evidence(id,true)};
})();