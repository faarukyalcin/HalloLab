/* Adaptive curriculum graph, session planner and CEFR readiness estimator.
   Starter curriculum — not an official CEFR certification syllabus. */
(function(root){'use strict';
const levels=['A1','A2','B1','B2','C1','C2'];
const packs={de:[
  ["a1-pronouns","A1","grammar","Kişi zamirleri",[]],
  ["a1-present","A1","grammar","Präsens düzenli fiiller",["a1-pronouns"]],
  ["a1-sein","A1","grammar","sein ve haben",["a1-pronouns"]],
  ["a1-articles","A1","grammar","Belirli ve belirsiz artikeller",[]],
  ["a1-wordorder","A1","grammar","Temel cümle dizilimi ve sorular",["a1-present"]],
  ["a1-acc","A1","grammar","Nominativ ve Akkusativ",["a1-articles","a1-wordorder"]],
  ["a1-negation","A1","grammar","nicht ve kein",["a1-articles","a1-wordorder"]],
  ["a1-modal","A1","grammar","Modal fiiller",["a1-present","a1-wordorder"]],
  ["a1-separable","A1","grammar","Ayrılabilen fiiller",["a1-wordorder"]],
  ["a1-vocab","A1","vocabulary","Günlük hayat ve temel kelimeler",[]],
  ["a1-read","A1","reading","Kısa ilanlar ve günlük mesajlar",["a1-vocab"]],
  ["a1-listen","A1","listening","Basit günlük konuşmaları anlama",["a1-vocab"]],
  ["a1-write","A1","writing","Kısa mesaj ve kendini tanıtma",["a1-wordorder"]],
  ["a1-speak","A1","speaking","Tanışma ve temel sorular",["a1-pronouns"]],
  ["a2-perfect","A2","grammar","Perfekt",["a1-sein","a1-present"]],
  ["a2-dative","A2","grammar","Dativ",["a1-acc"]],
  ["a2-preps","A2","grammar","Wechselpräpositionen",["a2-dative","a1-acc"]],
  ["a2-sub","A2","grammar","weil, dass ve yan cümleler",["a1-wordorder"]],
  ["a2-comp","A2","grammar","Komparativ und Superlativ",["a1-articles"]],
  ["a2-vocab","A2","vocabulary","İş, ulaşım ve alışveriş",["a1-vocab"]],
  ["a2-read","A2","reading","E-posta ve kısa haberler",["a1-read"]],
  ["a2-listen","A2","listening","Duyuru ve diyaloglar",["a1-listen"]],
  ["a2-write","A2","writing","Davet, rica ve günlük e-posta",["a1-write"]],
  ["a2-speak","A2","speaking","Plan yapma ve deneyim anlatma",["a1-speak"]],
  ["b1-relative","B1","grammar","Relativsätze",["a2-sub","a2-dative"]],
  ["b1-k2","B1","grammar","Konjunktiv II",["a1-modal","a2-perfect"]],
  ["b1-passive","B1","grammar","Passiv",["a2-perfect"]],
  ["b1-inf","B1","grammar","Infinitiv mit zu",["a2-sub"]],
  ["b1-vocab","B1","vocabulary","Eğitim, iş ve toplum",["a2-vocab"]],
  ["b1-read","B1","reading","Metinde ana fikir ve ayrıntı",["a2-read"]],
  ["b1-listen","B1","listening","Görüş ve anlatıları anlama",["a2-listen"]],
  ["b1-write","B1","writing","Görüş bildiren e-posta",["a2-write"]],
  ["b1-speak","B1","speaking","Görüş belirtme ve ortak planlama",["a2-speak"]],
  ["b2-nom","B2","grammar","Nominalisierung",["b1-inf"]],
  ["b2-k1","B2","grammar","Konjunktiv I ve dolaylı anlatım",["b1-k2"]],
  ["b2-connect","B2","grammar","Karmaşık bağlaçlar",["b1-relative"]],
  ["b2-vocab","B2","vocabulary","Soyut konular ve sözcük birliktelikleri",["b1-vocab"]],
  ["b2-read","B2","reading","Argüman ve çıkarım",["b1-read"]],
  ["b2-listen","B2","listening","Tartışma ve sunumları anlama",["b1-listen"]],
  ["b2-write","B2","writing","Gerekçeli görüş yazısı",["b1-write"]],
  ["b2-speak","B2","speaking","Tartışma ve görüş savunma",["b1-speak"]],
  ["c1-style","C1","grammar","Nominalstil ve karmaşık cümleler",["b2-nom","b2-connect"]],
  ["c1-vocab","C1","vocabulary","Akademik ve mesleki sözcükler",["b2-vocab"]],
  ["c1-read","C1","reading","Örtük anlam ve metin yapısı",["b2-read"]],
  ["c1-listen","C1","listening","Uzun ve yoğun konuşmalar",["b2-listen"]],
  ["c1-write","C1","writing","Yapılandırılmış akademik metin",["b2-write"]],
  ["c1-speak","C1","speaking","Akıcı sunum ve tartışma",["b2-speak"]],
  ["c2-style","C2","grammar","Üslup, register ve anlam incelikleri",["c1-style"]],
  ["c2-vocab","C2","vocabulary","Deyimler ve anlam nüansları",["c1-vocab"]],
  ["c2-read","C2","reading","Karmaşık metinlerin eleştirel analizi",["c1-read"]],
  ["c2-listen","C2","listening","Hızlı ve örtük söylemi anlama",["c1-listen"]],
  ["c2-write","C2","writing","Üsluba uygun ileri yazılı üretim",["c1-write"]],
  ["c2-speak","C2","speaking","Esnek ve nüanslı sözlü iletişim",["c1-speak"]]
].map(([id,level,skill,topic,requires])=>({id:'de:'+id,level,skill,topic,requires:requires.map(x=>'de:'+x)}))};

const routes={grammar:'grammar',vocabulary:'words',reading:'practice',listening:'practice',writing:'writing',speaking:'writing'};

function skillWeights(goal){
  const label=String(goal?.label||goal?.type||'').toLocaleLowerCase('tr');
  if(/ydt|yks|yds/.test(label))return {reading:0,vocabulary:1,grammar:2,listening:5,writing:5,speaking:5};
  if(/konuşma|conversation|sprechen|seyahat|travel/.test(label))return {speaking:0,listening:1,vocabulary:2,grammar:3,reading:4,writing:5};
  if(/yazma|writing|schreiben|testdaf|iş|work/.test(label))return {writing:0,grammar:1,vocabulary:2,reading:3,speaking:4,listening:5};
  return {grammar:0,vocabulary:1,reading:2,listening:3,writing:4,speaking:5};
}

function indexEvidence(evidence){
  const known=new Map();
  for(const e of Array.isArray(evidence)?evidence:[]){
    if(e?.nodeId)known.set(e.nodeId,e);
  }
  return known;
}

function packDecision(language,n,mode,reason,evidence,blockedBy=null){
  return {
    language,
    nodeId:n.id,
    topic:n.topic,
    skill:n.skill,
    level:n.level,
    route:routes[n.skill],
    mode,
    reason,
    ...(evidence?{
      retrievability:evidence.retrievability??null,
      isLeech:Boolean(evidence.isLeech),
      urgency:evidence.urgency??null
    }:{}),
    ...(blockedBy?{blockedBy}:{})
  };
}

function decide({language='de',level='A1',evidence=[],goal=null,skill=null}={}){
  const nodes=packs[language];
  if(!nodes)return {mode:'unavailable',reason:'Bu dilin müfredatı henüz eklenmedi.'};
  const current=Math.max(0,levels.indexOf(level));
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const known=indexEvidence(evidence);
  const status=n=>known.get(n.id);
  const passed=n=>status(n)?.status==='pekişti';
  const eligible=nodes.filter(n=>levels.indexOf(n.level)===current&&(!skill||n.skill===skill));
  if(!eligible.length)return {mode:'unavailable',reason:'Uygun konu bulunamadı.'};

  const w=skillWeights(goal);
  const order=(a,b)=>(w[a.skill]??6)-(w[b.skill]??6)||nodes.indexOf(a)-nodes.indexOf(b);

  const resolve=(n,seen=new Set())=>{
    if(seen.has(n.id))return {node:n,blockedBy:null};
    seen.add(n.id);
    for(const id of n.requires){
      const p=byId.get(id),e=p&&status(p);
      if(p&&((e&&(e.status==='zorlanıyor'||e.isLeech))||(levels.indexOf(p.level)===current&&!passed(p)))){
        const inner=resolve(p,seen);
        return {node:inner.node,blockedBy:n.id};
      }
    }
    return {node:n,blockedBy:null};
  };

  // 1. Urgent items: due reviews, leeches or struggling topics ordered by forgetting risk / urgency.
  const urgent=eligible
    .filter(n=>status(n)?.status==='zorlanıyor'||status(n)?.due||status(n)?.isLeech)
    .sort((a,b)=>{
      const ea=status(a)||{},eb=status(b)||{};
      const ua=Number.isFinite(ea.urgency)?ea.urgency:(ea.due?40:0)+(ea.status==='zorlanıyor'?22:0)+Math.max(0,100-(ea.accuracy??0))*0.2;
      const ub=Number.isFinite(eb.urgency)?eb.urgency:(eb.due?40:0)+(eb.status==='zorlanıyor'?22:0)+Math.max(0,100-(eb.accuracy??0))*0.2;
      return ub-ua||Number(!!eb.due)-Number(!!ea.due)||((ea.accuracy??0)-(eb.accuracy??0));
    });
  if(urgent.length){
    const target=urgent[0],ev=status(target),resolved=resolve(target);
    if(ev?.isLeech&&resolved.node.id===target.id){
      return packDecision(language,target,'remediate','Bu konuda tekrarlayan zorlanma var; farklı bir açıklama ve kısa örneklerle temeli güçlendirelim.',ev);
    }
    return packDecision(
      language,
      resolved.node,
      'review',
      resolved.node.id===target.id
        ?'Cevapların veya unutma eğrisi bu konunun tekrarını öncelikli kılıyor.'
        :'Ön koşul bilgisi yeniden çalışılmalı.',
      status(resolved.node),
      resolved.blockedBy
    );
  }

  // 2. Unlocked unseen topics prioritized by learner goal weights.
  const unseen=eligible.filter(n=>!status(n)).sort(order);
  const unlocked=unseen.filter(n=>resolve(n).node.id===n.id);
  if(unlocked.length){
    return packDecision(language,unlocked[0],'teach','Bu konu henüz ölçülmedi; ön koşulları uygun.',null);
  }

  // 3. Developing topics needing spaced independent retrieval.
  const developing=eligible
    .filter(n=>!passed(n))
    .sort((a,b)=>(status(a)?.independent||0)-(status(b)?.independent||0)||((status(a)?.retrievability??1)-(status(b)?.retrievability??1))||order(a,b));
  if(developing.length){
    const resolved=resolve(developing[0]);
    return packDecision(
      language,
      resolved.node,
      'practice',
      'Bağımsız uygulama ve zaman aralıklı ölçüm gerekiyor.',
      status(resolved.node),
      resolved.blockedBy
    );
  }

  return packDecision(
    language,
    eligible[0],
    'assessment',
    'Bu çalışma düzeyinde gözlenen konular pekişti; kapsamlı seviye kontrolü gerekiyor.',
    status(eligible[0])
  );
}

/* Estimate real mastery readiness for the given CEFR level (0..100). */
function predictReadiness({language='de',level='A1',evidence=[]}={}){
  const nodes=packs[language];
  if(!nodes)return {level,totalNodes:0,mastered:0,developing:0,struggling:0,leeches:0,unseen:0,readinessPercent:0,retentionPercent:null,readyForNextLevel:false,nextLevel:null};
  const levelNodes=nodes.filter(n=>n.level===level);
  const known=indexEvidence(evidence);
  let mastered=0,developing=0,struggling=0,leeches=0,unseen=0,weightedSum=0;
  const retentionVals=[];
  for(const n of levelNodes){
    const e=known.get(n.id);
    if(!e){unseen++;continue;}
    if(e.isLeech)leeches++;
    if(Number.isFinite(e.retrievability))retentionVals.push(e.retrievability);
    if(e.status==='pekişti'){mastered++;weightedSum+=1;}
    else if(e.status==='zorlanıyor'){struggling++;weightedSum+=0.2;}
    else if(e.status==='gelişiyor'){developing++;weightedSum+=0.6;}
    else{developing++;weightedSum+=0.3;}
  }
  const totalNodes=levelNodes.length;
  const readinessPercent=totalNodes?Math.round((weightedSum/totalNodes)*100):0;
  const retentionPercent=retentionVals.length?Math.round((retentionVals.reduce((a,b)=>a+b,0)/retentionVals.length)*100):null;
  const idx=levels.indexOf(level);
  const nextLevel=idx>=0&&idx<levels.length-1?levels[idx+1]:null;
  const readyForNextLevel=Boolean(nextLevel)&&totalNodes>0&&mastered/totalNodes>=0.8&&leeches===0&&(retentionPercent===null||retentionPercent>=75);
  return {level,totalNodes,mastered,developing,struggling,leeches,unseen,readinessPercent,retentionPercent,readyForNextLevel,nextLevel};
}

/* Build a balanced, time-boxed adaptive study session for the learner. */
function recommendSession({language='de',level='A1',evidence=[],goal=null,minutes=20,cafeDue=null}={}){
  const nodes=packs[language];
  if(!nodes)return {totalMinutes:0,steps:[],reason:'Bu dilin müfredatı henüz eklenmedi.'};
  const budget=Math.max(10,Math.min(120,Math.round(Number(minutes)||20)));
  const known=indexEvidence(evidence);
  const w=skillWeights(goal);
  const used=new Set();
  const steps=[];

  const pickNext=(candidates,mode,label,alloc)=>{
    const item=candidates.find(n=>!used.has(n.id));
    if(!item||alloc<=0)return 0;
    used.add(item.id);
    const ev=known.get(item.id)||null;
    steps.push({...packDecision(language,item,mode,label,ev),minutes:alloc});
    return alloc;
  };

  let remaining=budget;
  const count=cafeDue??evidence.filter(e=>e?.due&&/^de:a1-cafe:[012]$/.test(e.nodeId)).length;
  if(language==='de'&&count>0){
    const minutes=Math.min(3,count);
    steps.push({nodeId:'de:a1-cafe',topic:'Kafe tekrarı · '+count+' sipariş',route:'cafe-review',mode:'review',skill:'writing',minutes});
    remaining-=minutes;
  }
  const levelNodes=nodes.filter(n=>n.level===level);
  const dueOrWeak=levelNodes
    .filter(n=>known.get(n.id)?.due||known.get(n.id)?.isLeech||known.get(n.id)?.status==='zorlanıyor')
    .sort((a,b)=>(known.get(b.id)?.urgency||0)-(known.get(a.id)?.urgency||0));

  // Step 1: Warm-up spaced review (~30% of budget)
  if(dueOrWeak.length&&remaining>=9){
    const target=dueOrWeak[0],ev=known.get(target.id);
    remaining-=pickNext(
      [target],
      ev?.isLeech?'remediate':'review',
      ev?.isLeech?'Sık takıldığın konuyu farklı bir yaklaşımla pekiştir.':'Unutma riski yüksek kısa tekrar.',
      Math.max(4,Math.round(budget*0.3))
    );
  }

  // Step 2: Primary curriculum decision (~40% of remaining)
  const mainPick=decide({language,level,evidence,goal});
  if(mainPick.nodeId&&!used.has(mainPick.nodeId)&&remaining>=5){
    const mainAlloc=Math.min(remaining,Math.max(5,Math.round(budget*0.4)));
    used.add(mainPick.nodeId);
    steps.push({...mainPick,minutes:mainAlloc});
    remaining-=mainAlloc;
  }

  // Step 3: Interleaved different skill practice
  if(remaining>=4){
    const usedSkills=new Set(steps.map(s=>s.skill));
    const interleaved=levelNodes
      .filter(n=>!used.has(n.id)&&!usedSkills.has(n.skill))
      .sort((a,b)=>(w[a.skill]??6)-(w[b.skill]??6)||nodes.indexOf(a)-nodes.indexOf(b));
    remaining-=pickNext(interleaved,'practice','Farklı beceriyi devreye sokarak kalıcılığı artır.',Math.min(remaining,Math.max(4,Math.round(budget*0.25))));
  }

  // Step 4: Quick recall check if time remains
  if(remaining>0){
    const recallPool=dueOrWeak.filter(n=>!used.has(n.id));
    if(recallPool.length){
      remaining-=pickNext(recallPool,'review','Oturum sonu hızlı hatırlama kontrolü.',remaining);
    }else if(steps.length){
      const last=steps.at(-1);
      if(last.route==='cafe-review')steps.push({...mainPick,minutes:remaining});
      else last.minutes+=remaining;
      remaining=0;
    }
  }

  return {
    language,
    level,
    totalMinutes:steps.reduce((n,s)=>n+s.minutes,0),
    steps,
    readiness:predictReadiness({language,level,evidence})
  };
}

root.DilCurriculum={packs,decide,predictReadiness,recommendSession,skillWeights,levels};
if(typeof module!=='undefined'&&module.exports)module.exports=root.DilCurriculum;
})(typeof window!=='undefined'?window:globalThis);
