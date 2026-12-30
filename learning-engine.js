/* Account-scoped adaptive learning evidence engine (FSRS-inspired).
   Backward-compatible with legacy deutschai-mastery-v1 records.
   No AI-generated mastery scores: mastery requires independent, spaced evidence. */
(function(root){
'use strict';
const KEY='deutschai-mastery-v1',DAY=86400000,MAX_TOPICS=160,MAX_EVENTS=1000;
const clean=(v,n=120)=>String(v||'').normalize('NFKC').trim().slice(0,n);
const norm=v=>clean(v).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const skillOf=v=>{
  const s=norm(v);
  return /wort|vocab|kelime|words/.test(s)?'vocabulary'
    :/gram|grammar|fiil|artikel/.test(s)?'grammar'
    :/lesen|reading|okuma|paragraf/.test(s)?'reading'
    :/hören|horen|listening|dinleme/.test(s)?'listening'
    :/schreiben|writing|yazma/.test(s)?'writing'
    :/sprechen|speaking|konuşma/.test(s)?'speaking'
    :'general';
};
const LEGACY_INTERVALS=[1,1,3,7,14];

/* Power-law forgetting curve (FSRS-inspired): R(t, S) = (1 + t / (9 * S))^-1 */
function retrievability(stabilityDays,elapsedDays){
  const s=Math.max(0.25,Number(stabilityDays)||0.5);
  const t=Math.max(0,Number(elapsedDays)||0);
  return Math.pow(1+t/(9*s),-1);
}

function hydrateTopic(t,fallback={}) {
  const ease=clamp(Number(t.ease)||2.5,1.3,3.0);
  const stage=clamp(Number(t.reviewStage)||0,0,6);
  const defaultInterval=LEGACY_INTERVALS[Math.min(stage,LEGACY_INTERVALS.length-1)];
  const intervalDays=Math.max(0.5,Number(t.intervalDays)||defaultInterval);
  const stabilityDays=Math.max(0.4,Number(t.stabilityDays)||intervalDays);
  const lapses=Math.max(0,Number(t.lapses)||0);
  const independentRecent=Array.isArray(t.independentRecent)?t.independentRecent.slice(-10):[];
  const independentKeys=Array.isArray(t.independentKeys)?t.independentKeys.slice(-80):[];
  return {
    ...fallback,
    ...t,
    ease,
    reviewStage:stage,
    intervalDays,
    stabilityDays,
    lapses,
    practiceCount:Math.max(0,Number(t.practiceCount)||0),
    days:Array.isArray(t.days)?t.days.slice(-18):[],
    recent:Array.isArray(t.recent)?t.recent.slice(-12):[],
    independentRecent,
    independentKeys
  };
}

function scheduleReview(t,correct,now,responseMs){
  const wasScheduled=Number(t.lastIndependentAt)||0;
  const elapsedDays=wasScheduled?Math.max(0,(now-wasScheduled)/DAY):0;
  const currentR=wasScheduled?retrievability(t.stabilityDays,elapsedDays):0.5;
  const isEarlyReview=Boolean(t.dueAt)&&now<t.dueAt;
  const fast=Number.isFinite(responseMs)&&responseMs>0&&responseMs<=4500;
  const slow=Number.isFinite(responseMs)&&responseMs>=18000;

  if(!correct){
    t.streak=0;
    t.lapses=(Number(t.lapses)||0)+1;
    t.reviewStage=0;
    t.ease=clamp((Number(t.ease)||2.5)-0.2,1.3,3.0);
    // Shorten interval smoothly on lapse so well-learned items recover faster than brand new ones.
    t.intervalDays=clamp(Math.max(0.5,(Number(t.intervalDays)||1)*0.25),0.5,2);
    t.stabilityDays=clamp(Math.max(0.4,(Number(t.stabilityDays)||1)*0.35),0.4,3);
    t.lastIndependentAt=now;
    t.dueAt=now+Math.round(t.intervalDays*DAY);
    return;
  }

  t.streak=(Number(t.streak)||0)+1;
  // Early cramming should not explode stability; reward spaced recall.
  if(isEarlyReview&&elapsedDays<0.5){
    t.ease=clamp((Number(t.ease)||2.5)+(fast?0.03:0),1.3,3.0);
    t.lastIndependentAt=now;
    return;
  }

  const speedFactor=fast?1.12:slow?0.9:1.0;
  // Recalling when R is lower (closer to forgetting) gives stronger consolidation gain.
  const spacingBonus=clamp(1+(1-currentR)*0.9,1.0,1.65);
  const nextStage=Math.min(6,(Number(t.reviewStage)||0)+1);
  t.reviewStage=nextStage;
  t.ease=clamp((Number(t.ease)||2.5)+(fast?0.08:slow?-0.04:0.04),1.3,3.0);

  let nextInterval;
  if(nextStage<=1)nextInterval=1;
  else if(nextStage===2)nextInterval=Math.round(2.5*speedFactor*10)/10;
  else nextInterval=clamp(Math.round((Number(t.intervalDays)||2)*t.ease*spacingBonus*speedFactor*10)/10,1,120);

  const nextStability=clamp(Math.max(nextInterval,Number(t.stabilityDays)||1)*1.05,0.6,180);
  t.intervalDays=nextInterval;
  t.stabilityDays=Math.round(nextStability*100)/100;
  t.lastIndependentAt=now;
  t.dueAt=now+Math.round(nextInterval*DAY);
}

function topicKey(e,fallbackLevel='unknown'){
  const level=/^(A1|A2|B1|B2|C1|C2)$/.test(e.level)?e.level:fallbackLevel;
  const skill=skillOf(e.skill);
  const topic=clean(e.topic);
  const nodeId=clean(e.nodeId,80);
  return {level,skill,topic,nodeId,key:nodeId?'node|'+nodeId:level+'|'+skill+'|'+norm(topic)};
}

function saveDb(store,storageKey,db){
  db.events=db.events.slice(-MAX_EVENTS);
  const entries=Object.entries(db.topics).sort((a,b)=>(b[1].lastAt||0)-(a[1].lastAt||0)).slice(0,MAX_TOPICS);
  db.topics=Object.fromEntries(entries);
  store.setItem(storageKey,JSON.stringify(db));
}

function createEngine(store,clock=()=>Date.now(),language='de'){
  const storageKey=language==='de'?KEY:KEY+'-'+String(language).replace(/[^a-z0-9-]/gi,'').slice(0,12);
  const load=()=>{
    try{
      const x=JSON.parse(store.getItem(storageKey)||'null');
      if(x?.version===1&&x.topics&&typeof x.topics==='object'&&Array.isArray(x.events))return x;
    }catch{}
    return {version:1,topics:{},events:[]};
  };

  function record(e){
    if(!e||!e.id||typeof e.correct!=='boolean'||!clean(e.topic))return false;
    const db=load(),id=clean(e.id,220);
    if(db.events.includes(id))return false;
    const {level,skill,topic,nodeId,key}=topicKey(e);
    const now=clock();
    const base={topic,level,skill,nodeId,language,total:0,correct:0,independent:0,independentCorrect:0,streak:0,reviewStage:0,days:[],recent:[],independentRecent:[],independentKeys:[],lastAt:0,dueAt:0,ease:2.5,intervalDays:1,stabilityDays:1,lapses:0,practiceCount:0};
    const order=/^de:a1-cafe:[012]$/.test(nodeId);
    if(order&&!Object.hasOwn(db.topics,key)){
      const previous=topicKey({...e,nodeId:''}).key;
      if(Object.hasOwn(db.topics,previous)){
        db.topics[key]={...db.topics[previous],nodeId};
        delete db.topics[previous];
      }
    }
    const t=Object.hasOwn(db.topics,key)?hydrateTopic(db.topics[key],base):base;

    t.total++;
    if(e.correct)t.correct++;
    t.recent=[...t.recent,e.correct?1:0].slice(-12);

    const questionKey=clean(e.questionKey,180);
    const repeated=Boolean(questionKey)&&t.independentKeys.includes(questionKey);
    const responseMs=Number(e.responseMs);
    if(Number.isFinite(responseMs)&&responseMs>0&&responseMs<=180000){
      t.avgResponseMs=t.avgResponseMs?Math.round(t.avgResponseMs*0.7+responseMs*0.3):Math.round(responseMs);
    }

    if(!e.assisted&&!repeated){
      if(questionKey)t.independentKeys=[...t.independentKeys,questionKey].slice(-80);
      t.independent++;
      if(e.correct)t.independentCorrect++;
      t.independentRecent=[...t.independentRecent,e.correct?1:0].slice(-10);
      const date=new Date(now).toISOString().slice(0,10);
      t.days=[...new Set([...t.days,date])].slice(-18);
      scheduleReview(t,e.correct,now,responseMs);
    }else if(repeated&&!e.assisted&&t.dueAt&&now>=t.dueAt){
      // Mature recall changes scheduling, never the number of distinct items.
      scheduleReview(t,e.correct,now,responseMs);
    }else if(e.assisted&&(!e.correct||!t.dueAt)){
      t.dueAt=now+DAY;
      t.reviewStage=0;
      if(!e.correct)t.lapses=(Number(t.lapses)||0)+1;
    }

    if(order&&Number.isFinite(e.dueAt)&&e.dueAt>0)t.dueAt=e.dueAt;
    t.lastAt=now;
    db.topics[key]=t;
    db.events.push(id);
    saveDb(store,storageKey,db);
    return true;
  }

  /* Ungraded exposure/practice tracking — does not inflate mastery or streaks. */
  function practice(e){
    if(!e?.id||!clean(e.topic))return false;
    const db=load(),id=clean(e.id,220);
    if(db.events.includes(id))return false;
    const {level,skill,topic,nodeId,key}=topicKey(e);
    const now=clock();
    const base={topic,level,skill,nodeId,language,total:0,correct:0,independent:0,independentCorrect:0,streak:0,reviewStage:0,days:[],recent:[],independentRecent:[],independentKeys:[],lastAt:0,dueAt:0,ease:2.5,intervalDays:1,stabilityDays:1,lapses:0,practiceCount:0};
    const t=Object.hasOwn(db.topics,key)?hydrateTopic(db.topics[key],base):base;
    t.practiceCount++;
    t.lastAt=now;
    db.topics[key]=t;
    db.events.push(id);
    saveDb(store,storageKey,db);
    return true;
  }

  function summarizeTopic(id,raw,now){
    const t=hydrateTopic(raw);
    const accuracy=t.total?Math.round(t.correct/t.total*100):0;
    const independentAccuracy=t.independent?Math.round(t.independentCorrect/t.independent*100):null;
    const recent=t.recent.length?t.recent.reduce((a,b)=>a+b,0)/t.recent.length:0;
    const independentRecent=t.independentRecent.length?t.independentRecent.reduce((a,b)=>a+b,0)/t.independentRecent.length:recent;
    const elapsedDays=t.lastIndependentAt?Math.max(0,(now-t.lastIndependentAt)/DAY):t.lastAt?Math.max(0,(now-t.lastAt)/DAY):0;
    const r=t.independent>0?Math.round(retrievability(t.stabilityDays,elapsedDays)*100)/100:null;
    const due=Boolean(t.dueAt)&&t.dueAt<=now;
    const recentIndependentWrong=t.independentRecent.filter(v=>v===0).length;
    const isLeech=t.lapses>=3&&(t.independent>=4?independentRecent<0.65:recent<0.6);
    const mastered=t.independent>=5&&t.days.length>=2&&t.streak>=3&&(independentAccuracy??0)>=80&&independentRecent>=0.8&&!isLeech;
    const status=mastered?'pekişti':t.total<3?'ölçülüyor':(isLeech||recent<0.6)?'zorlanıyor':'gelişiyor';
    // Higher score = more urgent to study now.
    const forgettingRisk=r===null?0.5:1-r;
    const urgency=Math.round((
      (due?40:0)+
      (isLeech?30:0)+
      (status==='zorlanıyor'?22:0)+
      forgettingRisk*30+
      Math.max(0,100-(independentAccuracy??accuracy))*0.2
    )*10)/10;
    return {
      id,
      nodeId:t.nodeId||null,
      language:t.language||language,
      topic:t.topic,
      level:t.level,
      skill:t.skill,
      accuracy,
      independentAccuracy,
      total:t.total,
      independent:t.independent,
      practiceCount:t.practiceCount,
      streak:t.streak,
      lapses:t.lapses,
      ease:Math.round(t.ease*100)/100,
      intervalDays:Math.round(t.intervalDays*10)/10,
      stabilityDays:Math.round(t.stabilityDays*10)/10,
      retrievability:r,
      recentIndependentWrong,
      isLeech,
      avgResponseMs:t.avgResponseMs||null,
      status,
      dueAt:t.dueAt,
      due,
      urgency,
      lastAt:t.lastAt
    };
  }

  function summary(level){
    const now=clock();
    const all=Object.entries(load().topics)
      .map(([id,t])=>summarizeTopic(id,t,now))
      .filter(x=>!level||x.level===level);
    const priority=all
      .filter(x=>x.due||x.status==='zorlanıyor'||x.isLeech)
      .sort((a,b)=>b.urgency-a.urgency||Number(b.due)-Number(a.due)||(a.dueAt||0)-(b.dueAt||0));
    const skills={};
    for(const t of all){
      const s=skills[t.skill]||(skills[t.skill]={skill:t.skill,topics:0,mastered:0,due:0,struggling:0,leeches:0,total:0,correctWeighted:0});
      s.topics++;
      if(t.status==='pekişti')s.mastered++;
      if(t.due)s.due++;
      if(t.status==='zorlanıyor')s.struggling++;
      if(t.isLeech)s.leeches++;
      s.total+=t.total;
      s.correctWeighted+=(t.independentAccuracy??t.accuracy)*t.total;
    }
    const skillBreakdown=Object.values(skills)
      .map(s=>({skill:s.skill,topics:s.topics,mastered:s.mastered,due:s.due,struggling:s.struggling,leeches:s.leeches,avgAccuracy:s.total?Math.round(s.correctWeighted/s.total):null}))
      .sort((a,b)=>(b.struggling-a.struggling)||(b.due-a.due)||((a.avgAccuracy??100)-(b.avgAccuracy??100)));
    const leeches=all.filter(x=>x.isLeech).sort((a,b)=>b.lapses-a.lapses||b.urgency-a.urgency);
    const avgRetrievability=all.filter(x=>x.retrievability!==null);
    const retention=avgRetrievability.length?Math.round(avgRetrievability.reduce((n,x)=>n+x.retrievability,0)/avgRetrievability.length*100):null;
    return {
      topics:all.sort((a,b)=>b.lastAt-a.lastAt),
      priority:priority.slice(0,8),
      leeches:leeches.slice(0,6),
      skillBreakdown,
      retentionEstimate:retention,
      next:priority[0]||null,
      observations:all.reduce((n,t)=>n+t.total,0)
    };
  }

  return {record,practice,summary,retrievability};
}

root.DilLearningEngine={create:createEngine,skillOf,retrievability};
if(typeof module!=='undefined'&&module.exports)module.exports=root.DilLearningEngine;
})(typeof window!=='undefined'?window:globalThis);
