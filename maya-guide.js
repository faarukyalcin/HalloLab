/* Local guided lessons. No microphone, AI call or account required. */
(function(){
'use strict';
const goals={goethe:'Goethe sınavı',conversation:'Günlük konuşma',relocation:'Almanya’da yaşam',family:'Aile birleşimi',ydt:'YKS Almanca / YDT',work:'İş ve kariyer',travel:'Seyahat',general:'Genel Almanca'};
const levels=['A1','A2','B1','B2','C1','C2'];
const paths={zero:'Sıfırdan başlayacağım',few:'Birkaç kelime biliyorum',quiet:'Anlıyorum ama konuşamıyorum',some:'Biraz konuşabiliyorum',known:'Seviyemi biliyorum',unsure:'Seviyemden emin değilim'};
const scenes=[
 ['Tanışma','Wie heißen Sie?','Adınız nedir?','Ich heiße Eda.','Benim adım Eda.','heiße','wohne','heißen, adının ne olduğunu söylemek için kullanılır. Ich ile heiße olur.'],
 ['Kafede','Was möchten Sie?','Ne istersiniz?','Ich möchte Wasser.','Su istiyorum.','möchte','heiße','Kibarca bir şey isterken ich möchte kalıbını kullanabilirsin.'],
 ['Belediyede','Haben Sie einen Termin?','Randevunuz var mı?','Ich habe einen Termin.','Bir randevum var.','habe','bin','Bir şeye sahip olduğunu anlatırken haben kullanırsın. Ich ile habe olur.'],
 ['Ailemi anlatıyorum','Wo wohnt Ihre Familie?','Aileniz nerede oturuyor?','Meine Familie wohnt in Berlin.','Ailem Berlin’de oturuyor.','wohnt','wohnen','Familie bir grubu anlatır ama dil bilgisinde tekildir. Bu yüzden wohnt kullanıyoruz.'],
 ['Okuma ve bağlaçlar','Es regnet. Ali bleibt zu Hause.','Yağmur yağıyor. Ali evde kalıyor.','Ali bleibt zu Hause, weil es regnet.','Ali yağmur yağdığı için evde kalıyor.','weil','obwohl','Weil neden belirtir. Yan cümlede çekimli fiil sona gider. Obwohl ise zıtlık bildirir.'],
 ['İş görüşmesinde','Was machen Sie beruflich?','Ne iş yapıyorsunuz?','Ich arbeite als Designer.','Tasarımcı olarak çalışıyorum.','als','mit','Mesleğini söylerken arbeiten als kalıbını kullanabilirsin.'],
 ['Tren istasyonunda','Wohin fahren Sie?','Nereye gidiyorsunuz?','Ich fahre nach Bonn.','Bonn’a gidiyorum.','nach','aus','Şehre doğru giderken nach, şehirden gelirken aus kullanılır.'],
 ['Günlük rutin','Was lernst du?','Ne öğreniyorsun?','Ich lerne Deutsch.','Almanca öğreniyorum.','lerne','lernst','Lernen fiilini ich ile lerne, du ile lernst şeklinde kullanırız.'],
 ['Markette','Was brauchen Sie?','Neye ihtiyacınız var?','Ich brauche Brot.','Ekmeğe ihtiyacım var.','brauche','brauchst','Ich öznesiyle brauchen fiili brauche olur.'],
 ['Doktorda','Was fehlt Ihnen?','Neyiniz var?','Mein Kopf tut weh.','Başım ağrıyor.','tut','tun','Kopf tekil olduğu için tut weh deriz. Çoğulda tun weh kullanılır.'],
 ['Ev ararken','Wie ist die Wohnung?','Ev nasıl?','Die Wohnung ist hell.','Ev aydınlık.','ist','sind','Die Wohnung tekil bir isimdir. Tekil özneyle ist kullanılır.']
];
scenes.push(
 ['Havalimanında','Haben Sie Gepäck?','Bagajınız var mı?','Ich habe einen Koffer.','Bir valizim var.','einen','ein','Koffer eril bir isimdir. Haben ile nesne olduğunda ein yerine einen gelir.'],
 ['Bankada','Was möchten Sie machen?','Ne yapmak istiyorsunuz?','Ich möchte ein Konto eröffnen.','Bir hesap açmak istiyorum.','eröffnen','eröffnet','Möchte ile asıl fiili cümlenin sonunda mastar biçiminde kullanırız.']
);
const face='<span class="mg-face" aria-hidden="true"><i></i><b></b><em></em><u></u><s></s></span>';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sceneFor=goal=>scenes[Math.max(0,Object.keys(goals).indexOf(goal))];
const levelOptions=selected=>levels.map(x=>'<option '+(selected===x?'selected':'')+'>'+x+'</option>').join('');
const button=(key,label,active=false)=>'<button type="button" data-guide="'+key+'" '+(active?'aria-pressed="true"':'')+'>'+escape(label)+'</button>';
const choices=(list,chosen)=>'<div class="mg-grid">'+Object.entries(list).map(([k,v])=>button(k,v,k===chosen)).join('')+'</div>';
const normal=s=>s.normalize('NFC').trim().toLocaleLowerCase('de').replace(/[.!?]+$/,'').replace(/\s+/g,' ');
function silence(){window.speechSynthesis?.cancel();}
function hear(text,host){
 silence();const status=host.querySelector('[role=status]'),head=host.querySelector('.mg-face');
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){status.textContent='Bu cihazda ses yok. Metinle devam edebilirsin.';return;}
 const u=new SpeechSynthesisUtterance(text);u.lang='de-DE';u.rate=.85;
 u.onstart=()=>head?.classList.add('talk');u.onend=()=>head?.classList.remove('talk');
 u.onerror=e=>{head?.classList.remove('talk');if(!['interrupted','canceled'].includes(e.error))status.textContent='Ses açılamadı. Metinle devam edebilirsin.';};speechSynthesis.speak(u);
}
function lesson(host,row,path,finish,exit,roleplay){
 const [title,ask,tr,reply,meaning,word,other,why]=row;
 let stage=0,missed=false,attempts=0,finished=false;
 const blank=reply.replace(word,'____');
 const opts=Math.random()<.5?[word,other]:[other,word];
 function draw(){
  silence();
  const prompt=stage===0?(path==='quiet'?'Önce yanıtı dinle, sonra yüksek sesle tekrar et.':'Önce şu kısa konuşmaya bakalım.'):stage===1?'Şimdi boşluğu sen tamamla.':stage===2?'Bu kez örneğe bakmadan Almanca yaz.':'Bir cümle kurdun!';
  const content=stage===0?'<div class="mg-board"><span lang="de">'+ask+'</span><small>'+tr+'</small><strong lang="de">'+reply+'</strong><small>'+meaning+'</small></div>'+button('hear','Dinle')+button('why','Kuralı anlat')+(roleplay?button('roleplay','Serbest diyalog'):'')+button('go','Şimdi ben deneyeyim'):
  stage===1?'<div class="mg-board"><small>'+meaning+'</small><strong lang="de">'+blank+'</strong></div><div class="mg-grid">'+opts.map((x,i)=>button('opt'+i,x)).join('')+'</div>':
  stage===2?'<label>'+meaning+'<input autocomplete="off" spellcheck="false" lang="de" placeholder="Almanca yanıtın"></label>'+button('hint','İpucu')+button('test','Kontrol et'):
  '<div class="mg-board"><strong lang="de">'+reply+'</strong><small>'+meaning+'</small></div>'+button('done','Devam et');
  host.classList.remove('mg-welcome');
  host.innerHTML='<header>'+face+'<span>'+title+'</span>'+button('exit','Geri')+'</header><h2 tabindex="-1">'+prompt+'</h2>'+content+'<p role="status"></p>';
  host.querySelector('h2').focus({preventScroll:true});
  const status=host.querySelector('[role=status]'),input=host.querySelector('input');
  if(input)input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();host.querySelector('[data-guide=test]').click();}};
  host.onclick=e=>{
   const k=e.target.closest('button')?.dataset.guide;if(!k||finished)return;
   if(k==='exit'){silence();host.onclick=null;exit();return;}
   if(k==='roleplay'&&roleplay){silence();roleplay();return;}
   if(k==='hear')return hear(ask+' '+reply,host);
   if(k==='why'){status.textContent=why;return;}
   if(k==='hint'){missed=true;status.textContent=blank+' — '+why;return;}
   if(k==='go'){stage++;draw();return;}
   if(k.startsWith('opt')){
    if(opts[Number(k.slice(3))]!==word){missed=true;status.textContent='Bir daha deneyelim. '+why;return;}
    stage++;draw();return;
   }
   if(k==='test'){
    if(!input.value.trim()){status.textContent='Önce bir yanıt yaz.';return;}
    if(normal(input.value)!==normal(reply)){missed=true;attempts++;status.textContent=attempts>1?'Bu alıştırmadaki örnek yanıt “'+reply+'”. Bir kez de sen yaz.':'Örnekle tam eşleşmedi. '+why;return;}
    stage++;draw();return;
   }
   if(k==='done'){finished=true;host.onclick=null;silence();finish({title,missed});}
  };
 }draw();
}
function start(screen,login,register){
 const host=document.createElement('section');host.className='mg-panel';screen.replaceChildren(host);
 let step=0,goal='',path='',minutes=20,level='A1',target='',deadline='',score=0,index=0;
 const quiz=[['Ich ___ Ali.','bin','ist'],['Wir ___ Deutsch.','lernt','lernen'],['Ich sehe ___ Mann.','den','dem'],['Sie bleibt zu Hause, weil sie krank ___.','ist','sein'],['Wenn ich mehr Zeit hätte, ___ ich reisen.','werde','würde']];
 const key=[0,1,0,0,1];
 function draw(){
  const title=['Hedefin','Almancan nasıl?','Günde kaç dakika ayırabilirsin?','Birlikte yerini bulalım','İlk çalışman hazır'][step];
  let html=step===0?choices(goals,goal):step===1?choices(paths,path):step===2?'<div class="mg-tempo">'+[10,15,20,30,45].map(m=>button('m'+m,m+' dk',minutes===m)).join('')+'</div>':step===3?'<p>'+(index+1)+' / 5 · '+quiz[index][0]+'</p>'+button('a0',quiz[index][1])+button('a1',quiz[index][2])+button('skip','Bilmiyorum'):'<p>'+goals[goal]+' · '+minutes+' dk / gün</p><p>'+(path==='unsure'?score+' / 5 doğru. Bu kısa kontrol yalnızca başlangıç önerisi verir. ':'')+'İlk çalışmanı yeni hesabına kaydedebilirsin.</p>'+button('register','Hesap oluştur');
  if(step===1&&path==='known')html+='<label>Şu anki seviyen<select id="mg-level">'+levelOptions(level)+'</select></label>';
  if(step===2&&goal==='goethe')html+='<label>Hedef seviyen<select id="mg-target"><option value="">Henüz bilmiyorum</option>'+levelOptions(target)+'</select></label>';
  if(step===2&&['goethe','ydt'].includes(goal))html+='<label>Sınav tarihi (isteğe bağlı)<input id="mg-date" type="date" min="'+new Date().toLocaleDateString('sv-SE')+'" value="'+escape(deadline)+'"></label>';
  host.classList.add('mg-welcome');host.dataset.step=step;
  host.innerHTML='<header>'+face+'<strong>Maya</strong>'+button('login','Giriş yap')+'</header><h1 tabindex="-1">'+(step?title:'Almancayı ne için öğreniyorsun?')+'</h1>'+(step===0?'<p>Ben Maya. Hedefini seç, ilk dersimize kayıt olmadan başlayalım.</p>':'')+html+(step===1&&path?button('next','Devam et'):'')+(step===2?button('begin',path==='unsure'?'5 kısa soruyla başla':'İlk dersimi başlat'):'')+(step?button('back','Geri'):'')+'<p role="status"></p>';
  host.querySelector('h1').focus({preventScroll:true});
  host.onchange=e=>{if(e.target.id==='mg-level')level=e.target.value;if(e.target.id==='mg-target')target=e.target.value;if(e.target.id==='mg-date')deadline=e.target.value;};
  host.onclick=e=>{
   const k=e.target.closest('button')?.dataset.guide;if(!k)return;
   if(k==='login'){host.onclick=null;login();return;}
   if(k==='back'){step=step===4?2:step-1;draw();return;}
   if(step===0&&Object.hasOwn(goals,k)){if(goal!==k){target='';deadline='';}goal=k;step++;draw();return;}
   if(step===1&&Object.hasOwn(paths,k)){path=k;draw();return;}
   if(step===1&&k==='next'){step++;draw();return;}
   if(step===2&&/^m\d+$/.test(k)){minutes=Number(k.slice(1));draw();return;}
   if(k==='begin'){if(host.querySelector('#mg-date')?.reportValidity()===false)return;index=score=0;if(path==='unsure'){step=3;draw();return;}return practice();}
   if(step===3){if(k==='a'+key[index])score++;if(++index===5)return practice();draw();return;}
   if(k==='register')register({goal,path,minutes,level:path==='known'?level:'',target:goal==='goethe'?target:'',deadline,score:path==='unsure'?score:null,review:!!host.review});
  };
 }
 function practice(){lesson(host,sceneFor(goal),path,result=>{host.review=result.missed;step=4;draw();},()=>{step=2;draw();});}
 draw();
}
function coach(overview,profile,goal,save,navigate){
 const row=sceneFor(goal?.type),memory=profile.guide||{},history=memory.history||[];
 const track={work:[5,0,6,1],travel:[6,1,8,0],family:[3,0,2,10],relocation:[2,10,9,8],goethe:[0,3,1,2],ydt:[4,7,5,3],conversation:[1,0,8,7],general:[7,0,3,1]};
 const last=history.at(-1),review=history.find(x=>x.missed),priority=scenes.find(s=>s[0]===review?.title)||[row,...(track[goal?.type]||[]).map(i=>scenes[i]),...scenes].find(s=>!history.some(x=>x.title===s[0]))||row;
 const exam=['goethe','ydt'].includes(goal?.type);
 const intro=review?'Birlikte tekrar edelim':last?'Sıradaki konuşman':'İlk konuşman';
 const markup='<section class="mg-coach">'+face+'<div><small>'+escape(goal?.label||'Günlük Almanca')+(goal?.targetLevel?' · hedef '+escape(goal.targetLevel):'')+'</small><h2>'+intro+' · '+priority[0]+'</h2></div>'+button('start','Maya ile çalış')+button('list',exam?'Sınav ve pratik':'Tüm senaryolar')+'</section>';
 for(const el of overview.querySelectorAll('.maya-desktop,.maya-mobile'))el.insertAdjacentHTML('afterbegin',markup);
 function open(list){
  const d=document.createElement('dialog');d.className='mg-dialog';d.setAttribute('aria-label','Maya ile çalış');document.body.append(d);
  const h=document.createElement('section');h.className='mg-panel';d.append(h);d.onclose=()=>{silence();d.remove();};d.showModal();
  function run(s){lesson(h,s,profile.entryPath,result=>{
   const entries=[...history.filter(x=>x.title!==result.title),result];
   profile.guide={history:entries};save();d.close();navigate('home');
  },menu,()=>{d.close();navigate('roleplay',s);});}
  function menu(){
   const routes=goal?.type==='ydt'?{exam:'YDT denemesi',grammar:'Dil bilgisi',words:'Kelime'}:goal?.type==='goethe'?{exam:'Deneme',listening:'Dinleme',writing:'Yazma',live:'Konuşma',lessons:'Okuma ve dersler'}:{live:'Sesli pratik',writing:'Yazma',placement:'Seviye tespiti'};
   h.innerHTML='<header>'+face+'<strong>Birlikte çalışalım</strong>'+button('close','Kapat')+'</header><h2>'+escape(goal?.label||'Pratik')+'</h2>'+choices(routes)+'<h2>Günlük hayat</h2><div class="mg-grid">'+scenes.map((s,i)=>button('s'+i,s[0]+(history.find(x=>x.title===s[0])?.missed?' · Tekrar':history.some(x=>x.title===s[0])?' ✓':''))).join('')+'</div>';
   h.onclick=e=>{const k=e.target.closest('button')?.dataset.guide;if(!k)return;if(k==='close')d.close();else if(Object.hasOwn(routes,k)){d.close();navigate(k);}else run(scenes[Number(k.slice(1))]);};
  }
  list?menu():run(priority);
 }
 overview.querySelectorAll('.mg-coach').forEach(el=>el.onclick=e=>{const k=e.target.closest('button')?.dataset.guide;if(k)open(k==='list');});
}
window.MayaGuide={coach,start,lesson,face,goals,levels,paths,sceneFor,scenes,button,escape,silence};
})();