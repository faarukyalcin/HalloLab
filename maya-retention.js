/* Conservative initial retention policy; intervals are product hypotheses, not fitted FSRS. */
(function(root){'use strict';
const DAY=86400000,MIN=60000,INTERVALS=[0,1,3,7,14,30];
function schedule(old={},event={},now=Date.now()){
 const previous=old||{},known=event.correct===true,verified=event.method==='recall';
 const priorStage=Math.min(5,Math.max(0,Math.floor(Number(previous.stage)||0)));
 // Legacy self-ratings are retained but are not treated as verified retrieval.
 const hasEvidence=Number(previous.verifiedRecalls)>0&&Number.isFinite(previous.lastVerifiedAt);
 let stage=hasEvidence?priorStage:0;
 let verifiedRecalls=Math.max(0,Number(previous.verifiedRecalls)||0),lastVerifiedAt=hasEvidence?previous.lastVerifiedAt:null;
 const previousDue=Number(previous.dueAt)||0;let dueAt=previousDue;
 if(!known){stage=0;dueAt=now+10*MIN;}
 else if(verified){
   verifiedRecalls++;
   if(!hasEvidence||stage===0){stage=1;dueAt=now+DAY;}
   else if(now>=previousDue&&now-lastVerifiedAt>=DAY){stage=Math.min(5,stage+1);dueAt=now+INTERVALS[stage]*DAY;}
   else if(!dueAt){dueAt=now+INTERVALS[stage]*DAY;}
   // Retain the time of the last spaced success, so early practice does not delay a due review.
   if(!hasEvidence||stage!==priorStage||(now>=previousDue&&now-lastVerifiedAt>=DAY))lastVerifiedAt=now;
 }else{
   // Self-rated exposure never raises mastery. If due, schedule a near-term retrieval opportunity.
   if(!dueAt||dueAt<=now)dueAt=now+10*MIN;
 }
 return {stage,dueAt,at:now,mistakes:(Number(previous.mistakes)||0)+(known?0:1),verifiedRecalls,lastVerifiedAt,reviewPolicy:1,lastReviewMethod:verified?'recall':'self_report'};
}
const api={schedule};root.MayaRetention=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
