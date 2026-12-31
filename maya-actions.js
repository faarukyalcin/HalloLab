/* Shared student commands. No arbitrary selectors, administrative operations or score writes. */
(()=>{
 'use strict';
 const key='deutschai-resume-de-v1', store=()=>window.deutschaiStore;
 function read(){try{return JSON.parse(store().getItem(key))}catch{return null}}
 function remember(activity,detail={}){
  if(!['practice','lesson','words','classroom','cafe','grammar','writing','listening'].includes(activity))return;
  const item={language:'de',activity,...detail,at:Date.now()};
  store().setItem(key,JSON.stringify(item));
 }
 function resume(){
  const item=read();
  if(!item||item.language!=='de'||item.activity==='classroom')return MayaBoard.navigate('resume');
  if(item.activity==='listening')return window.mayaResumeListening(item);
  if(item.activity==='lesson'&&window.mayaLessonExists(item.id)){
    openLesson(item.id);return {success:mayaRouteState().lessonId===item.id};
  }
  if(item.activity==='cafe')return MayaBoard.navigate('maya');
  if(item.activity==='practice'||item.activity==='words')return window.mayaRestoreItem(item);
  if(['grammar','writing'].includes(item.activity))return MayaBoard.navigate(item.activity);
  return {success:false};
 }
 const normal=text=>String(text).trim().toLocaleLowerCase('tr-TR').replace(/^maya[, ]+|[.!?]+$/g,'').replace(/\s+/g,' ');
 function parse(raw){
  const text=normal(raw);
  const minutes=text.match(/^(\d{1,3})\s*(?:dk|dakika)(?:lık)? (?:ders )?program(?:ı|ımı)? (?:yap|hazırla|oluştur)$/);
  if(minutes)return {action:'plan',minutes:Number(minutes[1])};
  if(/^(bugünkü dersime dön|kaldığım yerden devam et|kaldığım yere dön)$/.test(text))return {action:'continue'};
  if(/^(kafe tekrarını başlat|kafe tekrarını aç)$/.test(text))return {action:'review'};
  if(/soru/.test(text)&&/açıkla|anlat|anlamadım|ipucu/.test(text))return {action:'board',text};
  const route=window.MayaBoard.route(text);
  return route?{action:route}:null;
 }
 async function run({action,minutes,text}={}){
  if(document.querySelector('#da-auth-screen:not([hidden])'))return {success:false};
  const modal=document.querySelector('dialog.mc[open]');
  if(action==='board'){
   if(['exam','placement'].includes(mayaRouteState().page)||!text)return {success:false};
   if(mayaRouteState().page!=='practice'&&!modal){
    const prior=read();
    if(prior?.activity==='practice')window.mayaRestoreItem({...prior,phase:'question'});
    else {window.mayaUseReadyContent('practice');setPage('practice');}
   }
   return MayaBoard.command(text);
  }
  if(action==='continue')return resume();
  if(action==='plan'){
   if(!Number.isInteger(minutes)||minutes<10||minutes>240)return {success:false,error:'10–240 dakika arasında bir süre seç.'};
   const result=await window.mayaSetMinutes(minutes);
   if(!result.success)return result;
   modal?.close();setPage('program');
   if(!document.querySelector('#da-study-program'))await new Promise(r=>setTimeout(r,350));
   return {success:!!document.querySelector('#da-study-program')&&deutschaiGetLearningGoal()?.dailyMinutes===minutes,minutes,plan:deutschaiWeeklyContext()};
  }
  if(action==='review'){
   if(!MayaCafe.summary(store()).some(x=>x.ready))return {success:false,error:'Henüz vadesi gelen sipariş yok.'};
   modal?.close();window.mayaReviewCafe();return {success:mayaRouteState().page==='maya'&&MayaCafe.active(store())};
  }
  return MayaBoard.navigate(action);
 }
 window.MayaActions={read,remember,parse,run};
})();
