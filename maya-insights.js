/* Learning analytics based on observed answers; no fabricated level scores. */
(function(root){
'use strict';
const SKILLS={vocabulary:'Kelime',grammar:'Gramer',reading:'Okuma',listening:'Dinleme',writing:'Yazma',speaking:'Konuşma'};
function summarize(topics=[],now=Date.now()){
 const rows=Object.keys(SKILLS).map(skill=>{const selected=topics.filter(t=>t.skill===skill);let attempts=0,weighted=0;for(const t of selected){const n=Math.max(0,Number(t.independent)||0),a=t.independentAccuracy;if(n&&typeof a==='number'&&Number.isFinite(a)){attempts+=n;weighted+=n*Math.max(0,Math.min(100,a))}}return {skill,label:SKILLS[skill],attempts,accuracy:attempts?Math.round(weighted/attempts):null,due:selected.filter(t=>t.due||Number(t.dueAt)>0&&Number(t.dueAt)<=now).length}});
 return rows;
}
function answerIndex(q){
 const options=Array.isArray(q?.options)?q.options:[],v=q?.answerIndex??q?.answer;
 if(typeof v==='number')return Number.isInteger(v)&&v>=0&&v<options.length?v:-1;
 if(typeof v!=='string'||!v.trim())return -1;
 const clean=x=>String(x).trim().normalize('NFC').toLocaleLowerCase('de');
 const matches=options.map((x,i)=>clean(x)===clean(v)?i:-1).filter(i=>i>=0);
 if(matches.length===1)return matches[0];
 if(matches.length>1)return -1;
 if(/^\d+$/.test(v)&&Number(v)<options.length)return Number(v);
 return -1;
}
function examDays(deadline,today){
 const parse=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:null};
 const a=parse(deadline),b=parse(today);return a===null||b===null?null:Math.round((a-b)/86400000)
}
function reviewQueue(words,now=Date.now()){return (Array.isArray(words)?words:[]).filter(w=>w&&Number(w.dueAt||0)<=now).sort((a,b)=>Number(a.dueAt||0)-Number(b.dueAt||0)||Number(b.mistakes||0)-Number(a.mistakes||0))}
function cleanReport(a){const feedback=typeof a?.feedbackTr==='string'?a.feedbackTr.trim().slice(0,1200):'';if(!feedback)return null;const rows=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()).slice(0,6).map(x=>x.trim().slice(0,400)):[];return {feedback,strengths:rows(a.strengths),corrections:rows(a.corrections),next:rows(a.next)}}
function resumable(batches,revision,level){
 const routes=['lessons','grammar','words','practice','writing','exam'];
 return routes.map(route=>({route,batch:batches?.[route]})).filter(({route,batch:b})=>b?.content&&(!revision||b.goalRevision===revision)&&(!b.curriculum?.level||b.curriculum.level===level)&&!b.result&&!b.formativeComplete&&!(route==='words'&&b.deck?.done)&&!(b.content.source==='starter'&&(b.vocabFirst?.done||b.vocabFirst?.skipped))&&b.content.source!=='local-fallback').sort((a,b)=>String(b.batch.at||'').localeCompare(String(a.batch.at||'')))[0]||null;
}
const api={summarize,answerIndex,examDays,reviewQueue,cleanReport,resumable};
root.MayaInsights=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
