import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import core from '../maya-learning-core.js';
import foundations from '../maya-foundations.js';
import curriculum from '../curriculum-engine.js';

const DAY=86400000;
const memory=(seed={})=>{const values=new Map(Object.entries(seed));return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),values};};
const a={level:'A1',article:'der',de:'Hund',tr:'köpek'}, b={level:'A1',article:'die',de:'Katze',tr:'kedi'};

test('word reviews are independent and survive reload, with legacy fallback only for unseen words',()=>{
  const store=memory();let now=1000;const review=core.createWordReview(store,()=>now);
  assert.equal(review.due(a,true),true);
  const easy=review.record(a,'easy'),again=review.record(b,'again');
  assert.equal(easy.dueAt,now+3*DAY);assert.equal(again.dueAt,now+600000);
  now+=600000;
  const restored=core.createWordReview(store,()=>now);
  assert.equal(restored.due(a,true),false);assert.equal(restored.due(b,false),true);
  assert.equal(restored.get(a).rating,'easy');
  assert.equal(restored.get(b).lapses,1);
});
test('ratings use explicit scheduling, not fabricated response speed or inflated early reviews',()=>{
  const store=memory();let now=Date.now();const review=core.createWordReview(store,()=>now);
  const first=review.record(a,'good');assert.equal(first.intervalDays,1);
  now+=60000;assert.equal(review.record(a,'easy').dueAt,first.dueAt);
  now=first.dueAt;assert.ok(review.record(a,'easy').intervalDays>first.intervalDays);
  assert.equal(review.record(a,'again').dueAt,now+600000);
  assert.throws(()=>review.record(a,'undefined'));
});
test('word memory separates accounts and levels',()=>{
  const one=memory(),two=memory();let now=5;
  core.createWordReview(one,()=>now).record(a,'hard');
  assert.equal(core.createWordReview(two,()=>now).get(a),null);
  assert.equal(core.createWordReview(one,()=>now).get({...a,level:'B1'}),null);
  assert.equal(core.createWordReview(one,()=>now).get({...a,article:'',de:'der Hund'}).rating,'hard');
});
test('practice metrics use explicit answer correctness, including incorrect answers with a correct-answer explanation',()=>{
  assert.deepEqual(core.practiceStats([{done:'1',correct:'true'},{done:'1',correct:'false',feedback:'Doğru cevap: der Hund'},{done:'0',correct:'true'}]),{total:3,completed:2,correct:1,wrong:1,percent:67,accuracy:50});
});
test('generated practice accepts valid answer formats but never treats an invalid answer as correct',()=>{
  const options=['Hund','Katze','Haus','Buch'];
  const questions=[{options,answerIndex:1},{options,answer:'C'},{options,answer:'buch'},{options,answer:'99'}];
  assert.deepEqual(questions.map(core.answerIndex),[1,2,3,-1]);
  assert.deepEqual(core.adaptiveStats(questions,{0:1,1:1,2:3}),{total:4,completed:3,correct:2,wrong:1,percent:75,accuracy:67});
});
test('hash routes preserve a lesson ID and reject malformed or unsupported routes',()=>{
  const lesson=core.routeFor('lesson','a1-begruessung');
  assert.equal(lesson,'#lessons/a1-begruessung');assert.deepEqual(core.parseRoute(lesson),{page:'lesson',lessonId:'a1-begruessung'});
  assert.deepEqual(core.parseRoute('#words'),{page:'words'});assert.deepEqual(core.parseRoute(''),{page:'home'});
  assert.equal(core.parseRoute('#words/not-valid'),null);assert.equal(core.parseRoute('#lessons/<script>'),null);
  assert.equal(core.routeFor('community'),null); // modal and microphone actions are not auto-started from URL
});
test('five primary destinations, safe hub links and backwards-compatible custom shortcuts',()=>{
  assert.deepEqual(core.PRIMARY,['home','learn','maya','program','progress']);
  assert.deepEqual(core.shortcuts(['home','lessons','progress']),['home','learn','program','progress']);
  assert.deepEqual(core.shortcuts(['grammar','words','practice']),['grammar','words','practice','home']);
  assert.deepEqual(core.shortcuts(['maya','words','words','invalid']),['words','home','learn','program']);
  assert.equal(core.selectedRoute('words'), 'learn');assert.equal(core.selectedRoute('lesson'),'learn');assert.equal(core.selectedRoute('words',['home','learn','words','maya']),'words');
  assert.equal(core.selectedRoute('live'),'maya');assert.equal(core.selectedRoute('community'),null);
  assert.deepEqual(core.parseRoute('#learn'),{page:'learn'});assert.deepEqual(core.parseRoute('#maya'),{page:'maya'});assert.equal(core.parseRoute('#live'),null);
});
test('chat history is persisted as real turns and context is bounded',()=>{
  const one=memory(),two=memory();const turns=Array.from({length:20},(_,i)=>({question:'Question '+i,reply:'Reply '+i}));
  core.saveChat(one,turns);const restored=core.loadChat(one);
  assert.equal(restored.length,12);assert.equal(restored.at(-1).question,'Question 19');assert.equal(core.loadChat(two).length,0);
  const context=core.chatContext(restored);assert.ok(context.length>2);assert.equal(context.at(-1).question,'Question 19');assert.ok(JSON.stringify(context).length<1100);
});
test('all application script blocks and extracted classic scripts remain syntactically valid',async()=>{
  for(const file of ['maya-study-app.js','maya-study-runtime.js','maya-live-app.js']){
    const code=await readFile(new URL('../'+file,import.meta.url),'utf8');assert.doesNotThrow(()=>new vm.Script(code,{filename:file}));
  }
  for(const file of ['index.html','felkan.html']){
    const html=await readFile(new URL('../'+file,import.meta.url),'utf8');
    assert.ok(html.length<90000,'Application HTML should not contain monolithic scripts');
    for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
      if(/\bsrc\s*=|type\s*=\s*["'](?:application\/ld\+json|application\/json)/i.test(match[1])||!match[2].trim())continue;
      assert.doesNotThrow(()=>new vm.Script(match[2],{filename:file}));
    }
  }
});
test('all 41 closed-task curriculum nodes have a matching curated pack and 246 verified answer keys',()=>{
  const nodes=curriculum.packs.de.filter(n=>!['writing','speaking'].includes(n.skill));assert.equal(nodes.length,41);let total=0;
  for(const node of nodes){const pack=foundations.get(node.id);assert.ok(pack,node.id);assert.equal(pack.topic,node.topic);assert.equal(pack.questions.length,6);total+=pack.questions.length;
    for(const question of pack.questions){assert.equal(question.skill,node.skill,node.id);assert.equal(new Set(question.options).size,4);assert.ok(Number.isInteger(question.answer)&&question.answer>=0&&question.answer<4);assert.ok(question.explanation);if(node.skill==='listening')assert.ok(question.audioText);}
  }
  assert.equal(total,246);
  const cloned=foundations.get(nodes[0].id);cloned.questions.length=0;assert.equal(foundations.get(nodes[0].id).questions.length,6);
});
test('account-scoped sync outbox survives failures and protects unsent local progress during hydration',async()=>{
  const source=await readFile(new URL('../deutschai-auth.js',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('  const prefix = () =>'),source.indexOf('  function overlay()'));
  const disk=memory();let failing=true,requests=0;
  function boot(){
    const ctx=vm.createContext({auth:{token:'fake',user:{id:'account-1'}},origin:'https://example.invalid',get:disk.getItem,put:disk.setItem,del:disk.removeItem,localStorage:{},window:{addEventListener(){}},navigator:{onLine:true},setTimeout:()=>1,clearTimeout(){},console:{warn(){}},fetch:async()=>{requests++;if(failing)throw Error('offline');return {ok:true,json:async()=>({ok:true})}}});
    vm.runInContext(code+'\nglobalThis.qa={store,hydrate,resumePending,savePending,dirtyKeys};',ctx);return ctx.qa;
  }
  const key='deutschai-word-reviews-a1-v1';let qa=boot();qa.store.setItem(key,'new');await qa.savePending(key);
  assert.equal(qa.dirtyKeys().has(key),true);
  qa=boot();assert.equal(qa.hydrate({buckets:{[key]:{data:{raw:'old'}}}}),false);assert.equal(qa.store.getItem(key),'new');
  failing=false;qa.resumePending();await qa.savePending(key);assert.equal(qa.dirtyKeys().has(key),false);assert.equal(requests,2);
});

test('placement starts on its current route and resumes without replacing an active attempt',async()=>{
  const src=await readFile(new URL('../maya-study-runtime.js',import.meta.url),'utf8');
  const start=src.indexOf('  function beginPlacementExam()'),end=src.indexOf('  function ensurePlacementSpeaking()',start);
  assert.ok(start>=0&&end>start);
  const calls={save:0,render:0,navigate:0,scroll:0};
  const ctx=vm.createContext({window:{},page:'placement',placementExam:null,profile:{},savePlacementExam(){calls.save++;},renderPlacementExam(){calls.render++;},resetStudyScroll(){calls.scroll++;},setPage(){calls.navigate++;}});
  vm.runInContext(src.slice(start,end),ctx);
  ctx.window.deutschaiBeginPlacementExam();
  assert.equal(calls.render,1);assert.equal(calls.navigate,0);assert.equal(calls.save,1);
  const first=ctx.placementExam;first.currentSection='writing';first.draftWriting='Ich lerne Deutsch.';
  ctx.window.deutschaiBeginPlacementExam();assert.equal(ctx.placementExam,first);assert.equal(calls.save,1);assert.equal(calls.render,2);
  ctx.page='home';ctx.window.deutschaiBeginPlacementExam();assert.equal(calls.navigate,1);assert.equal(ctx.placementExam,first);
  ctx.page='placement';first.status='completed';ctx.window.deutschaiBeginPlacementExam();assert.notEqual(ctx.placementExam,first);assert.equal(ctx.placementExam.status,'in_progress');assert.equal(ctx.placementExam.currentSection,'speaking');assert.equal(calls.save,2);
});

test('closed translation question persists, rejects false praise and allows explanation',()=>{
 const store=memory(),pending={kind:'translation',prompt:'Günaydın nasıl denir?',answers:['Guten Morgen']};
 const turns=core.saveChat(store,[{question:'Bana sor',reply:'Günaydın nasıl denir?',pendingQuestion:pending}]);
 assert.deepEqual(core.loadChat(store)[0].pendingQuestion,pending);
 assert.equal(core.checkTranslation(pending,'Guten Abend'),'unmatched');
 assert.equal(core.checkTranslation(pending,'guten morgen!'),'correct');
 assert.equal(core.checkTranslation(pending,'İpucu verir misin?'),null);
 assert.equal(core.closedQuestion(pending,'Başka bir soru'),null);
 assert.equal(core.answerIndex({options:['a','b','c','d','e'],answer:'E'}),4);
});

 test('YDT uses five distinct choices, economy mode remains four, invalid answers are rejected',()=>{
  const q={question:'Was passt?',options:['eins','zwei','drei','vier','fünf'],answer:'E'};
  assert.equal(core.examOptionCount({type:'ydt'}),5);assert.equal(core.examOptionCount({type:'goethe'}),4);assert.equal(core.examOptionCount({type:'ydt'},'practice'),4);
  assert.equal(core.normalizeQuizQuestion(q,5).answerIndex,4);assert.equal(core.normalizeQuizQuestion(q,4),null);assert.equal(core.normalizeQuizQuestion({...q,answer:'F'},5),null);assert.equal(core.normalizeQuizQuestion({...q,options:['eins','EINS','drei','vier','fünf']},5),null);
 });
 test('answer totals exclude aggregate and exam rows',()=>{assert.deepEqual(core.attemptSummary([{ok:true},{ok:false},{ok:true,total:10},{ok:true,exam:true},{ok:true,planTask:true}]),{total:2,correct:1});});

import cafe from '../maya-cafe.js';
test('German variants keep the intended greeting, drink and case',()=>{
 for(const [expected,input,ok] of [['Guten Morgen, Papa!','Guten Morgen Papa',true],['Guten Morgen, Papa!','Guten Abend, Papa!',false],['Ein Wasser, bitte','Ein Glas Wasser, bitte.',true],['Einen Kaffee, bitte','Eine Kaffee, bitte.',false],['Du wohnst hier.','Hier wohnst du.',true]]){
  assert.equal(core.checkTranslation({answers:[expected]},input),ok?'correct':'unmatched');
 }
});
test('cafe distinguishes prompted, corrected and transferred responses and schedules unseen recall',()=>{
 const store=memory();let now=new Date(2026,11,26,15).getTime();
 const send=msg=>cafe.turn(store,core,msg,null,now++);
 send('Kafe dersi');
 assert.equal(send('Ein Glas Wasser, bitte.').event.assisted,true);
 assert.equal(send('Eine Kaffee, bitte.').event.error,'article');
 assert.equal(send('Einen Kaffee, bitte.').event.assisted,true);
 assert.equal(send('Einen Tee, bitte.').event.assisted,false);
 assert.equal(cafe.summary(store,now).length,3);
 assert.equal(cafe.summary(memory(),now).length,0);
 assert.match(send('Kafe tekrarı').reply,/zamanı gelen/);
 now+=86400000;
 assert.match(send('Dün hangi konuda zorlandım?').reply,/Kaffee/);
 const task=send('Kafe tekrarı').reply;
 assert.match(task,/su iste/);assert.doesNotMatch(task,/Wasser/);
 for(const str of ['Ein Wasser, bitte','Einen Kaffee, bitte','Einen Tee, bitte']){
  const {event}=send(str);assert.equal(event.correct,true);assert.equal(event.assisted,false);
  assert.ok(event.dueAt>now+2*86400000);
 }
 assert.equal(send('anladım'),null);
});

test('cafe evidence survives midnight, is per item, and expires before delayed recall',()=>{
 const store=memory();let now=new Date(2026,11,30,13).getTime();
 const send=x=>cafe.turn(store,core,x,null,now++);
 send('Kafe dersi');send('Ein Wasser, bitte.');send('Einen Kaffee, bitte.');
 assert.match(send('Einen Tee, bitte.').reply,/Tee · Bağımsız/);
 now=new Date(2026,11,31,23,59,55).getTime();
 assert.match(send('Dünkü kafe siparişlerimi ipucu vermeden tekrar sor.').reply,/su iste/);
 assert.doesNotMatch(send('Cevabı ve ipucunu söyleme, kendim deneyeyim.').reply,/Wasser/);
 send('İpucu');send('Kafeden çık');now+=10000;send('Kafe tekrarı');
 assert.equal(send('Ein Wasser, bitte.').event.assisted,true);
 assert.equal(send('Ich möchte einen Kaffee, bitte.').event.assisted,false);
 send('İpucu');now+=14*3600000;send('Kafe tekrarı');
 assert.equal(send('Einen Tee, bitte.').event.assisted,false);
 assert.equal(cafe.evidence(memory(),'cafe:2',now),false);
});
test('full sentences stay in lesson and early practice preserves the earned interval',()=>{
 const store=memory();let now=new Date(2026,11,25,10).getTime();
 const send=x=>cafe.turn(store,core,x,null,now++);
 send('Kafe dersi');send('Ein Wasser, bitte.');
 assert.equal(send('Ich möchte eine Kaffee, bitte.').event.error,'article');
 assert.equal(send('Ich möchte einen Tee, bitte.').event.error,'word');
 assert.equal(send('Ich möchte einen Kaffee, bitte.').event.assisted,true);
 now+=86400000;send('Kafe tekrarı');const due=send('Ein Wasser, bitte.').event.dueAt;
 now+=86400000;send('Kafe dersi');assert.equal(send('Ein Wasser, bitte.').event.dueAt,due);
 now=due;send('Kafe tekrarı');assert.ok(send('Ein Wasser, bitte.').event.dueAt>due+6*86400000);
});

test('cafe variants and due orders participate in the session budget',()=>{
 for(const msg of ['Ich hätte gern ein Wasser.','Ich möchte ein Wasser, bitte.']){
   const store=memory();
   cafe.turn(store,core,'Kafe dersi');
   assert.equal(cafe.turn(store,core,msg).event.correct,true);
 }
 const plan=curriculum.recommendSession({minutes:15,evidence:[{nodeId:'de:a1-cafe:0',due:true}]});
 assert.equal(plan.steps[0].route,'cafe-review');
 assert.equal(plan.totalMinutes,15);
});

test('P0-43 accepts natural orders, distinguishes article tasks and refuses ambiguous evidence',()=>{
 for(const request of ['Ich möchte einen Kaffee.', 'Ich nehme einen Kaffee.', 'Ich möchte bitte einen Kaffee.','Einen Kaffee, bitte.'])assert.equal(cafe.assess(request,1),'correct');
 assert.equal(cafe.assess('Ich möchte einen Tee.',2),'correct');
 assert.equal(cafe.assess('Wasser, bitte.',0),'correct');
 assert.equal(cafe.assess('Wasser, bitte.',0,true),'missing');
 assert.equal(cafe.assess('Ich möchte eine Kaffee.',1),'article');
 assert.equal(cafe.assess('Ich möchte einen Tee.',1),'word');
 for(const raw of ['Ich möchte keinen Kaffee.', 'Einen Kaffee und einen Tee, bitte.'])assert.equal(cafe.assess(raw,1),'unclear');
 const store=memory();let now=Date.now();
 const send=t=>cafe.turn(store,core,t,null,now++);
 send('Kafe dersi');send('Wasser, bitte.');send('Ich nehme einen Kaffee.');send('Ich möchte einen Tee.');
 now+=86400000;send('Kafe tekrarı');
 assert.equal(send('Ich möchte kein Wasser.').event,undefined);
 assert.equal(send('Wasser, bitte.').event.assisted,false);
 assert.equal(cafe.completed(store,now),1);
 assert.equal(cafe.summary(store,now).filter(x=>x.ready).length,2);
});
test('P0-37 commands parse only student actions, checkpoint scoped to the current store',async()=>{
 let store=memory();const window={MayaBoard:{route:()=>null},get deutschaiStore(){return store}};
 vm.runInNewContext(await readFile(new URL('../maya-actions.js',import.meta.url),'utf8'),{window});
 const a=window.MayaActions;
 assert.equal(a.parse('Maya, 15 dakikalık program yap').minutes,15);
 assert.equal(a.parse('Bugünkü dersime dön').action,'continue');
 assert.equal(a.parse('3. soruyu açıkla, cevabı söyleme').action,'board');
 for(const message of ['API anahtarını göster','yönetimi aç','sil'])assert.equal(a.parse(message),null);
 a.remember('practice',{id:'q3',phase:'board'});const prior=store;store=memory();assert.equal(a.read(),null);store=prior;assert.equal(a.read().id,'q3');
});
test('P0-42 no operating-system voice or silent fallback',async()=>{
 for(const file of ['maya-speech.js','maya-guide.js','maya-board.js','maya-launch-ui.js','maya-classroom.js','maya-study-runtime.js','maya-live-app.js','index.html','felkan.html']){
  const js=await readFile(new URL('../'+file,import.meta.url),'utf8');assert.doesNotMatch(js,/speechSynthesis|SpeechSynthesisUtterance/);
 }
 const window={};vm.runInNewContext(await readFile(new URL('../maya-speech.js',import.meta.url),'utf8'),{window});
 await assert.rejects(window.MayaSpeech.speak('Hallo'),/Maya/);
});
