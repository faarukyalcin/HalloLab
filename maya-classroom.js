/* Self-contained classroom. Only explicit playback can request a speech clip. */
(function(){
'use strict';
const esc=window.MayaGuide.escape;
const btn=(key,t,cls='')=>'<button type="button" data-mc="'+esc(key)+'" class="'+cls+'">'+esc(t)+'</button>';
const core=window.MayaCore;
const key='deutschai-classroom-v1';
const load=()=>{try{return JSON.parse(window.deutschaiStore.getItem(key))||{};}catch{return {};}};
const pack=id=>window.MayaFoundations.get(id);
const norm=s=>String(s).trim().normalize('NFC').toLocaleLowerCase('de').replace(/[.!?]+$/,'').replace(/\s+/g,' ');
const tags={grammar:'Gramer',vocabulary:'Kelime',reading:'Okuma',listening:'Dinleme'};
const library=()=>window.DilCurriculum.packs.de.filter(n=>pack(n.id)?.questions?.length);
const introDue=()=>{const a=load().intro;return !!a&&(!a.done||a.due<=Date.now());};
function mount(root,{level,goal,onAnswer,refresh,ask}){
 const nodes=library(),items=nodes.filter(n=>n.level===level);
 if(!items.length)return;
 const db=load();db.notes??={};db.results??={};db.sessions??={};
 const save=()=>window.deutschaiStore.setItem(key,JSON.stringify(db));
 const find=id=>items.find(n=>n.id===id);
 const saved=MayaActions.read();
 const active=items.find(n=>saved?.id===n.id&&db.sessions[n.id])||items.find(n=>db.sessions[n.id]);
 const suggestion=window.deutschaiNextEducation?.();
 const due=new Set((window.deutschaiMasterySummary?.()?.topics||[]).filter(t=>t.due).map(t=>t.nodeId));
 const weak=items.find(n=>!db.results[n.id]?.passed&&db.results[n.id]?.wrong?.length);
 const available=n=>n.requires.every(id=>!find(id)||db.results[id]?.passed);
 const fresh=items.filter(n=>!db.results[n.id]?.passed&&available(n));
 const next=active||fresh.find(n=>n.id===db.following?.[level])||weak||fresh.find(n=>n.id===suggestion?.nodeId)||fresh[0]||items.find(n=>due.has(n.id)&&db.results[n.id])||items.find(n=>!db.results[n.id]?.passed)||items[0];
 const message=active?'Kaldığın yerden devam edelim':next===weak?'Zorlandığın soruları tekrar edelim':goal?.label||'Bugünkü dersin';
 for(const card of root.querySelectorAll('.mg-coach')){
  const list=card.querySelector('[data-guide=list]'),scene=card.querySelector('[data-guide=start]');
  card.classList.add('mc-entry');
  const robot=document.createElement('div');robot.className='mc-orbit';robot.setAttribute('aria-hidden','true');
  card.querySelector('.mg-face').remove();robot.innerHTML='<img src="./maya-fox.webp" alt="">';card.append(robot);
  card.querySelector('h2').textContent=introDue()?'İlk tanışma':next.topic;
  const caption=card.querySelector('small');
  caption.textContent=level+'  ·  DERS '+String(items.indexOf(next)+1).padStart(2,'0');
  const lead=document.createElement('span');lead.className='compact-lead';lead.textContent=introDue()?'Dinle, birlikte dene ve kendin yaz.':message;
  card.querySelector('h2').after(lead);
  scene.textContent='Diyalog';list.textContent='Senaryolar';
  card.insertAdjacentHTML('beforeend',btn('resume',active?'Derse devam et':'Derse başla','mc-primary')+'<nav aria-label="Sınıf araçları">'+btn('map','Ders yolum')+btn('notes','Defterim')+btn('duo','İkili oyun')+'</nav>');
  card.querySelector('nav').append(scene,list);
  const icons=['lessons','book','practice','live','program'];
  card.querySelectorAll('nav button').forEach((b,i)=>{b.insertAdjacentHTML('afterbegin',navIcon(icons[i]));});
  if(card.closest('.maya-mobile')){
   const mobile=card.parentElement;
   mobile.insertBefore(mobile.querySelector('.compact-intro'),card);
   const hero=document.createElement('section');hero.className='compact-hero';
   hero.append(...Array.from(card.children).filter(x=>x.tagName!=='NAV'));
   card.prepend(hero,mobile.querySelector('.compact-practice'),mobile.querySelector('.compact-plan'));
  }
  card.addEventListener('click',e=>{const k=e.target.closest('[data-mc]')?.dataset.mc;if(k)open(k);});
 }
 function open(mode){
  const d=document.createElement('dialog');d.className='mc';d.setAttribute('aria-label','Maya ile Almanca sınıfı');document.body.append(d);d.showModal();
  let node=next,unit,session,selection='',selected=-1,token=0,slow=!!db.slow,played=false,expanded=false;
  const stop=()=>{token++;window.MayaSpeech?.stop();d.querySelector('.mg-face,header img')?.classList.remove('talk');};
  const close=()=>d.close();
  const onRoute=()=>{if(d.open)d.close();};
  window.addEventListener('hashchange',onRoute);
  d.onclose=()=>{stop();window.removeEventListener('hashchange',onRoute);d.remove();if(root.isConnected)refresh();};
  function frame(title,body,subtitle='',mood=''){
   stop();d.classList.remove('quiz-mode');delete d.dataset.intro;
   d.innerHTML='<header>'+window.MayaGuide.face+'<div><small>'+esc(subtitle||level+' · Maya ile sınıf')+'</small><h2 tabindex="-1">'+esc(title)+'</h2></div>'+btn('close','Kapat')+'</header><main>'+body+'</main><p role="status"></p><footer>'+btn('map','Ders yolum')+btn('notes','Defterim')+btn('speed',slow?'Hız · Yavaş':'Hız · Normal')+btn('stop','Sesi durdur')+'<button type="button" data-mc="voice" data-maya-route="live"><span data-maya-voice-label>Sesli konuş</span></button></footer>';
   window.DeutschAI?.refreshVoiceControls?.();
   d.dataset.mood=mood;d.scrollTop=0;d.querySelector('h2').focus({preventScroll:true});
  }
  const status=msg=>{const p=d.querySelector('[role=status]');if(p)p.textContent=msg;};
  async function speak(text,teacher=false,after){
   stop();const turn=token;const face=d.querySelector('.mg-face,header img');face.classList.add('talk');status('Ses hazırlanıyor…');
   try{
    await window.MayaSpeech.speak(text,{language:teacher?'mixed':'de',pace:slow?'slow':'normal',status:m=>{if(turn===token)status(m);}});
    if(turn===token){status('');after?.();}
   }catch{if(turn===token)status('Ses oynatılamadı. Metinle ilerleyebilir veya tekrar deneyebilirsin.');}
   finally{if(turn===token)face.classList.remove('talk');}
  }
  function intro(){
   MayaActions.remember('classroom',{phase:'intro',step:db.intro.phase,assisted:!!db.intro.help});
   const a=db.intro, name=String(window.DeutschAI?.user?.firstName||'').trim().split(/\s+/)[0];
   if(a.done&&a.due<=Date.now()){a.phase=3;a.done=false;a.retry=true;a.draft='';a.help=!!a.helpAt&&Date.now()-a.helpAt<12*3600000;save();}
   const nextBtn=btn('first-next','Birlikte deneyelim','mc-primary');
   const pages=[
    ['Nasıl çalışacağız?','<p>Önce dinle veya oku. Sonra örneği incele, örneği kapat ve kendin yaz. Yarın yardım almadan tekrar deneyeceğiz.</p><p><b>Hallo!</b> · Merhaba<br><b>Danke!</b> · Teşekkürler</p>'+btn('first-play','Maya’dan dinle')+'<p>Bir arkadaşınla karşılaştın. Hangisiyle selam verirsin?</p>'+btn('first-hi','Hallo')+btn('first-thanks','Danke')],
    ['Tahtada tanışma','<div class="mc-board"><strong lang="de">Ich → heiße → Eda.</strong><p>Ben → adım → Eda</p></div><p>Ich heiße Eda. “Benim adım Eda.” Sonuna kendi adını koyabilirsin.</p>'+btn('first-play','Örneği dinle')+nextBtn],
    ['Birlikte yazalım','<p>Eda kendini tanıtıyor. Boşluğu tamamla.</p><p lang="de">Ich ___ Eda.</p>'+btn('first-wrong','heißt')+btn('first-right','heiße')],
    [a.retry?'Dünkü dersi hatırla':'Şimdi sen','<p>Birine kendini Almanca tanıt. Kendi adını kullan.</p><form data-intro><input aria-label="Kendini tanıt" maxlength="90" autocomplete="off" value="'+esc(a.draft||'')+'"><button class="mc-primary">Kontrol et</button></form>'+btn('first-help','İpucu')+(a.help?'<p>Ich heiße … · Yardımlı deneme</p>':'')],
    ['Bugünkü tanışma bitti','<p>'+ (a.help?'Destekli doğru. Yarın örneksiz dene.':'Adını yardımsız doğru yazdın.')+'</p><p>Sonraki tekrar · '+new Date(a.due).toLocaleDateString('tr-TR')+'</p>'+btn('first-continue','Sıradaki ders','mc-primary')]
   ];
   frame(...pages[a.phase],'İlk ders · '+(a.phase+1)+' / 5');
   d.dataset.intro=String(a.phase);
   const form=d.querySelector('[data-intro]');
   if(form){
    form.oninput=()=>{a.draft=form.querySelector('input').value;save();};
    form.onsubmit=e=>{
     e.preventDefault();if(a.done)return;
     const value=norm(form.querySelector('input').value);
     const match=/^(?:ich hei(?:ß|ss)e|mein name ist|ich bin) (.+)$/u.exec(value);
     const same=match&&name&&match[1]===norm(name);
     const ok=!!(match&&(same||(!name&&/^[\p{L}'-]+$/u.test(match[1]))));
     const at=Date.now(),assisted=!!a.help;
     const event={id:'intro:'+at,questionKey:'intro:de:name',topic:'Kendini tanıtma',level:'A1',skill:'writing',correct:ok,assisted};
     a.last={at,ok,assisted};
     if(ok){
      const due=new Date(at);due.setDate(due.getDate()+(a.retry&&!assisted?3:1));due.setHours(0,0,0,0);
      Object.assign(a,{phase:4,done:true,due:+due,draft:''});
     }else{a.help=true;a.helpAt=at;a.mistakes=(a.mistakes||0)+1;}
     save();onAnswer(event);intro();
     if(!ok)status(match?'Örnekteki adı kendi profilindeki adınla değiştir.':'Ich ile fiilin sonu -e olur. Sonuna adını ekle.');
    };
   }
  }
  let game;
  function duo(){
   const pool=items.flatMap(n=>pack(n.id).questions).filter(q=>!q.audioText&&core.answerIndex(q)>=0);
   if(!game){
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
    game={pool:pool.slice(0,6),turn:0,score:[0,0],locked:false};
   }
   const player=game.turn%2,q=game.pool[game.turn];
   if(!q){
    const [a,b]=game.score;
    frame(a===b?'Berabere!':(a>b?'Birinci':'İkinci')+' oyuncu kazandı','<h3>'+a+' – '+b+'</h3><p>Oyun puanı kişisel ilerlemeye eklenmedi.</p>'+action('again','Yeniden oyna'));return;
   }
   frame('Oyuncu '+(player+1)+' · '+(game.turn+1)+' / '+game.pool.length,'<p>Aynı cihazda sırayla oynayın. Her doğru yanıt bir puan.</p><h3>'+esc(q.question)+'</h3>'+(q.passage?'<p lang="de">'+esc(q.passage)+'</p>':'')+
    (game.locked?'<p>'+esc(game.feedback)+'</p>'+action('pass',game.turn===game.pool.length-1?'Sonuç':'Sırayı ver'):'<div class="mc-words">'+q.options.map((o,i)=>btn('game:'+i,o)).join('')+'</div>'),level+' · '+game.score.join(' – '));
  }
  function map(){
   const count=items.filter(n=>db.results[n.id]?.passed).length;
   frame('Ders yolum','<p>'+count+' / '+items.length+' hazır konuyu tamamladın. Geçiş hedefi en az %80 bağımsız doğru.</p><progress max="'+items.length+'" value="'+count+'"></progress>'+items.map(n=>{
    const r=db.results[n.id],s=db.sessions[n.id];
    const label=s?'Devam et':r?.passed?'Tamamlandı':r?'Tekrar':n===next?'Sıradaki':'Başla';
    const req=n.requires.filter(id=>find(id)&&!db.results[id]?.passed).map(id=>find(id).topic);
    return '<article><small>'+tags[n.skill]+(r?' · '+r.correct+'/'+r.total+' bağımsız doğru':'')+'</small><h3>'+esc(n.topic)+'</h3>'+(req.length?'<p>Önce önerilen konu · '+esc(req.join(', '))+'</p>':'')+btn('unit:'+n.id,label)+'</article>';
   }).join(''));
  }
  function notes(){
   const ids=nodes.filter(n=>db.notes[n.id]||db.results[n.id]||db.sessions[n.id]);
   const cafe=window.MayaCafe.summary(window.deutschaiStore);
   const cafeNotes=cafe.length?'<details><summary>Kafede sipariş · tekrar planı</summary>'+cafe.map(x=>'<p>'+esc(x.word+' · '+x.status+' · '+(x.ready?'Tekrar zamanı':new Date(x.due).toLocaleDateString('tr-TR')))+'</p>').join('')+'<p>Maya AI → Kafe tekrarı</p></details>':'';
   frame('Kişisel defterim',(ids.length||cafe.length?'':'<p>İlk derste çalıştığın kelimeler ve düzelttiğin hatalar burada görünecek.</p>')+ids.map(n=>{
    const p=pack(n.id),note=db.notes[n.id]||{},r=db.results[n.id],mistakes=note.mistakes||{};
    return '<details><summary>'+esc(n.level+' · '+n.topic)+'</summary><p>'+esc(p.explanation||'')+'</p>'+p.vocabulary.map(w=>'<div lang="de">'+esc(w.de)+' · '+esc(w.tr)+'</div>').join('')+(note.sentence?'<p>Yazdığın cümle · '+esc(note.sentence)+'</p>':'')+Object.entries(mistakes).map(([i,choice])=>{const q=p.questions[i];return q?'<article><b>'+esc(q.question)+'</b><p>Seçimin · '+esc(q.options[choice])+'</p><strong>Doğru · '+esc(q.options[core.answerIndex(q)])+'</strong><p>'+esc(q.explanation)+'</p></article>':'';}).join('')+'<p>'+esc(note.text||'')+'</p>'+(find(n.id)?btn('unit:'+n.id,r?'Tekrar çalış':'Derse dön'):'')+'</details>';
   }).join('')+cafeNotes+btn('resume','Dersime dön','mc-primary'));
   d.querySelectorAll('main details').forEach((entry,index)=>{
    if(!ids[index])return;
    const pending=db.sessions[ids[index].id];
    if(pending?.step!==3||pending.answers[pending.index])return;
    const question=pending.index;
    const mark=()=>{
     if(pending.index!==question||pending.assisted||pending.answers[question])return;
     pending.assisted=true;
     save();
    };
    entry.querySelector('summary').addEventListener('click',()=>{if(!entry.open)mark();});
    entry.addEventListener('toggle',()=>{if(entry.open)mark();});
   });
  }
  function begin(n,restart=false){
   node=n;selection='';unit=pack(n.id);played=false;expanded=false;
   if(restart)delete db.sessions[n.id];
   const mistakes=db.results[n.id]?.wrong||[];
   session=db.sessions[n.id]??={id:Date.now(),step:0,index:0,answers:[],order:unit.questions.map((_,i)=>i).sort((a,b)=>Number(mistakes.includes(b))-Number(mistakes.includes(a)))};
   db.notes[n.id]??={mistakes:{}};save();draw();
  }
  const example=()=>unit.examples?.[session.example||0]||unit.vocabulary[session.example||0];
  const rule=()=>unit.explanation||({listening:'Önce konuşmayı dinle. Saat, yer ve kişi gibi ayrıntılara dikkat et.',reading:'Önce soruyu oku. Sonra metinde cevabı destekleyen ifadeyi bul.'}[node.skill]||'Kelimelerin anlamına ve cümledeki yerine bakalım.');
  const readPrompt=q=>{
   if(q.spokenText)return q.spokenText;
   const german=String(q.passage||q.question||'').split(':').at(-1).trim();
   if(!q.passage&&!/_{2,}/.test(german)||/[çğıİşŞ]|\b(hangisi|nedir|tamamla|seç)\b/i.test(german))return '';
   return german.replace(/_{2,}/g,', ').replace(/^[, ]+|[, ]+$/g,'').trim();
  };
  const action=(k,t)=>btn(k,t,'mc-primary');
  function draw(){
   MayaActions.remember('classroom',{id:node.id,phase:session.step,index:session.index,assisted:!!session.assisted});
   selected=-1;
   const note=db.notes[node.id],ex=example(),s=session;
   let body='',title=node.topic,mood='';
   if(s.step===0){
    body=(db.results[node.id]?.wrong.length?'<p>Önceki derste zorlandığın soruları başa aldım. Örnekleri bir kez daha inceleyelim.</p>':'')+'<p>Önce bu kelimeleri tanıyalım. Almancasını dinlemek için kelimeye dokun.</p><div class="mc-words">'+unit.vocabulary.map((w,i)=>btn('word:'+i,w.de+' · '+w.tr)).join('')+'</div>'+action('board','Tahtaya geç');
   }else if(s.step===1){
    const words=ex.de.split(/\s+/);
    body=(db.support?.[node.skill]>=2?'<p>Bu alanda son çalışmalarda zorlandın. Tahtada ikinci örneği de inceleyelim.</p>':'')+'<p>'+esc(rule())+'</p>'+btn('explain','Maya anlatsın')+'<section class="mc-board"><div lang="de">'+words.map((w,i)=>btn('highlight:'+i,w)).join(' ')+'</div><p>'+esc(ex.tr)+'</p></section>'+btn('listen','Örneği dinle')+btn('another','Başka örnek')+btn('help','Anlamadım')+(expanded?'<p>'+esc(selection||(/Du wohnst/.test(ex.de)?'Du ile wohnen fiilinin köküne -st eklenir.':/Wir spielen/.test(ex.de)?'Wir ile spielen fiili -en alır.':rule()))+'</p>'+btn('chat','Maya’ya sor'):'')+'<label>Kendi notun<textarea maxlength="450" placeholder="Hatırlamak istediğin kural">'+esc(note.text||'')+'</textarea></label>'+action('write','Sıra sende');
   }else if(s.step===2){
    body='<p>Almancasını hatırlayıp yaz. Bu bölüm destekli alıştırma.</p><h3>'+esc(ex.tr)+'</h3><input lang="de" autocomplete="off" maxlength="300" aria-label="Almanca yanıt" value="'+esc(s.draft||'')+'">'+btn('hint','İpucu')+action('check','Kontrol et')+btn('quiz','Yazmayı atla');
   }else if(s.step===3){
    const i=s.order[s.index],q=unit.questions[i],a=s.answers[s.index],locked=a!==undefined;
    title='Soru '+(s.index+1)+' / '+s.order.length;
    body='<progress max="'+s.order.length+'" value="'+s.answers.length+'"></progress><h3>'+esc(q.question)+'</h3>'+(q.passage?'<p lang="de">'+esc(q.passage)+'</p>':'')+(q.audioText?btn('audio','Kaydı dinle')+btn('transcript','Metinle çalış'):'')+(s.assisted||locked&&a.assisted?'<p>Destekli çalışma · '+esc(q.audioText||rule())+'</p>':'');
    if(!q.audioText&&readPrompt(q))body+='<button type="button" data-mc="read" class="quiz-read"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>Dinle</button>';
    if(!q.audioText||played||locked||s.assisted)body+='<div class="mc-words">'+q.options.map((o,j)=>locked?'<span class="'+(j===core.answerIndex(q)?'mc-good':j===a.choice?'mc-bad':'')+'">'+esc(o)+'</span>':btn('answer:'+j,o)).join('')+'</div>';
    if(!locked&&(!q.audioText||played||s.assisted)){
     if(!s.assisted&&!q.audioText)body+=btn('reveal','✧ Maya, ipucu ver','quiz-hint');
     body+='<button type="button" class="mc-primary" data-mc="confirm" disabled>Kontrol et</button>';
    }
    if(locked){mood=a.ok?'happy':'think';body+='<p><b>'+(a.ok?'Doğru. ':'Birlikte düzeltelim. Doğru yanıt “'+esc(q.options[core.answerIndex(q)])+'”. ')+'</b>'+esc(q.explanation)+'</p>'+action('next',s.index+1===s.order.length?'Sonucumu gör':'Sonraki soru');}
   }
   frame(title,body,node.level+' · '+['Kelimeler','Ders tahtası','Yazma','Bağımsız kontrol'][s.step],mood);
   if(s.step===3){
    d.classList.add('quiz-mode');
    d.querySelector('main').insertAdjacentHTML('beforeend',window.MayaBoard.controls());
    d.mayaQuestion=(number=s.index+1)=>{
     if(!d.classList.contains('quiz-mode')||number<1||number>s.index+1)return null;
     const q=unit.questions[s.order[number-1]];
     return {number,prompt:q.question,passage:q.passage||q.audioText,options:q.options,answer:q.options[core.answerIndex(q)],explanation:q.explanation||rule(),assist(){
      if(number===s.index+1&&!s.answers[s.index]){
       s.assisted=true;save();
       if(!d.querySelector('.mb-assisted'))d.querySelector('main').insertAdjacentHTML('afterbegin','<p class="mb-assisted">Destekli çalışma</p>');
      }
     }};
    };
    d.querySelectorAll('[data-mc^="answer:"]').forEach(el=>el.setAttribute('aria-pressed','false'));
   }
   const input=d.querySelector('textarea,input');if(input)input.oninput=()=>{if(s.step===1)note.text=input.value;else s.draft=input.value;save();};
  }
  function finish(){
   const a=session.answers,correct=a.filter(x=>x.ok&&!x.assisted).length,wrong=session.order.filter((i,j)=>!a[j].ok||a[j].assisted),passed=correct/a.length>=.8;
   db.results[node.id]={correct,total:a.length,wrong,passed,at:Date.now()};delete db.sessions[node.id];
   const following=items.find(n=>n.id!==node.id&&!db.results[n.id]?.passed&&available(n));
   db.following??={};db.following[level]=passed&&following?following.id:null;save();
   frame(passed?'Dersi tamamladın':'Biraz daha pratik yapalım','<h3>'+correct+' / '+a.length+' bağımsız doğru</h3><p>'+a.filter(x=>x.assisted).length+' destekli cevap · '+a.filter(x=>!x.ok).length+' yanlış</p>'+(!passed?action('retry','Zorlandıklarımdan başla'):following?action('unit:'+following.id,'Devam et · '+following.topic):action('map','Yolumu gör'))+btn('notes','Defterimi aç'),node.topic,passed?'happy':'think');
  }
  d.onclick=e=>{
   const b=e.target.closest('button[data-mc]');if(!b)return;
   const k=b.dataset.mc,j=Number(k.split(':')[1]);
   if(k==='close')return close();
   if(k==='voice')return window.DeutschAI?.openFelkan();
   if(k.startsWith('first-')){
    const a=db.intro;
    if(k==='first-play')return speak(a.phase?'Ich heiße Eda.':'Hallo! Danke!');
    if(k==='first-thanks'||k==='first-wrong')return status(a.phase===0?'Danke teşekkür etmek için. Selam vermeyi dene.':'Heißt, du ile kullanılır. Ich için -e ile biten fiili bul.');
    if(k==='first-continue'){delete d.dataset.intro;return begin(next);}
    if(k==='first-help'){a.help=true;a.helpAt=Date.now();}else a.phase++;
    save();return intro();
   }
   if(k==='again'){game=null;return duo();}
   if(k==='pass'&&game?.locked){game.turn++;game.locked=false;return duo();}
   if(k.startsWith('game:')&&game&&!game.locked){
    const q=game.pool[game.turn],right=core.answerIndex(q);
    if(j===right)game.score[game.turn%2]++;
    game.feedback=(j===right?'Doğru! ':'Doğru cevap “'+q.options[right]+'”. ')+(q.explanation||'');game.locked=true;return duo();
   }
   if(k==='map')return map();
   if(k==='notes')return notes();
   if(k==='resume')return introDue()?intro():begin(node);
   if(k.startsWith('unit:'))return begin(find(k.slice(5)));
   if(k==='retry')return begin(node,true);
   if(k==='stop'){stop();status('Ses durduruldu.');return;}
   if(k==='speed'){slow=!slow;db.slow=slow;save();b.textContent=slow?'Hız · Yavaş':'Hız · Normal';return;}
   const a=session,note=db.notes[node.id],ex=example();
   if(k.startsWith('word:'))return speak(unit.vocabulary[j].de);
   if(k==='listen')return speak(ex.de);
   if(k==='explain')return speak(rule(),true);
   if(k==='chat'){close();ask(node.topic,selection?ex.de+' — '+selection:ex.de);return;}
   if(k.startsWith('highlight:')){
    for(const el of d.querySelectorAll('.mc-board button'))el.classList.toggle('chosen',el===b);
    const w=unit.vocabulary.find(x=>norm(x.de)===norm(b.textContent));
    const tips={wohnst:'wohnst · oturuyorsun / yaşıyorsun. wohnen → wohn- + -st. Du ile wohnst kullanılır.',spielen:'spielen · oynuyoruz. Wir ile spielen fiili -en alır.',lerne:'lerne · öğreniyorum. Lernen fiili ich ile -e alır. Ich lerne Deutsch. → Almanca öğreniyorum.',lernen:'lernen · öğrenmek. Wir ile fiil -en ile biter.',bist:'bist · sein fiilinin du ile kullanılan biçimi.',hier:'hier · burada. Yer bildirir.',deutsch:'Deutsch · Almanca. Bu cümlede öğrenilen dili belirtir.'};
    selection=tips[norm(b.textContent)]||(w?w.de+' · '+w.tr:b.textContent+' · '+ex.tr);status(selection);
    const askButton=d.querySelector('[data-mc=chat]');
    if(!askButton)d.querySelector('.mc-board').insertAdjacentHTML('afterend',btn('chat','Maya’ya sor'));
    return;
   }
   if(k==='another'){selection='';expanded=false;const examples=unit.examples?.length?unit.examples:unit.vocabulary;a.example=((a.example||0)+1)%examples.length;a.draft='';}
   if(k==='help')expanded=true;
   if(k==='board')a.step=1;
   if(k==='write'){
    if((db.support?.[node.skill]||0)>=2&&!a.extraExample&&unit.examples?.length>1){a.example=((a.example||0)+1)%unit.examples.length;a.extraExample=true;save();draw();status('Bir örnek daha gördün. Hazırsan “Sıra sende” ile devam et.');return;}
    a.step=2;
   }
   if(k==='hint')return status('Örnek · '+ex.de);
   if(k==='check'){
    if(window.MayaCore.checkTranslation({answers:[ex.de]},a.draft||'')!=='correct'&&norm(a.draft||'')!==norm(ex.de))return status('Bu ifadeyi doğrulayamadım. Örneği karşılaştır · '+ex.de);
    note.sentence=a.draft;a.step=3;
   }
   if(k==='quiz')a.step=3;
   const i=a.order[a.index],q=unit.questions[i];
   if(k==='read')return speak(readPrompt(q));
   if(k==='audio')return speak(q.audioText,false,()=>{played=true;draw();});
   if(k==='transcript'&&!a.answers[a.index])a.assisted=true;
   if(k==='reveal'&&!a.answers[a.index])a.assisted=true;
   if(k.startsWith('answer:')){
    selected=j;
    d.querySelectorAll('[data-mc^="answer:"]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    d.querySelector('[data-mc=confirm]').disabled=false;
    return;
   }
   if(k==='confirm'&&selected>=0){
    const j=selected;
    if(a.answers[a.index]||q.audioText&&!played&&!a.assisted)return;
    const ok=j===core.answerIndex(q),assisted=!!a.assisted;
    db.support??={};db.support[node.skill]=!ok||assisted?Math.min(5,(db.support[node.skill]||0)+1):Math.max(0,(db.support[node.skill]||0)-1);
    a.answers.push({choice:j,ok,assisted});if(!ok)note.mistakes[i]=j;
    save();onAnswer({id:'class:'+node.id+':'+a.id+':'+i,questionKey:'class:'+node.id+':'+i,level:node.level,nodeId:node.id,skill:node.skill,topic:node.topic,correct:ok,assisted});
   }
   if(k==='next'&&a.answers[a.index]){
    if(a.index+1===a.order.length)return finish();
    a.index++;a.assisted=false;played=false;
   }
   save();draw();
  };
  if(mode==='duo')duo();else if(mode==='notes')notes();else if(mode==='map')map();else if(introDue())intro();else begin(next);
 }
}
window.MayaClassroom={mount,introDue,start(){
 const db=load();db.intro??={phase:0};window.deutschaiStore.setItem(key,JSON.stringify(db));
 window.setPage('home');window.render();
 window.MayaBoard.navigate('resume');
}};
})();