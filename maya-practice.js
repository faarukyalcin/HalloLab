/* Deterministic local practice: no AI calls, no guessed scores. */
(function(root){'use strict';
const normalize=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'').toLocaleLowerCase('de');
function germanWord(w){const de=String(w?.de||w?.word||'').trim(),article=String(w?.article||'').trim();return article&&!de.toLocaleLowerCase('de').startsWith(article.toLocaleLowerCase('de')+' ')?article+' '+de:de}
function recall(w,answer){const expected=germanWord(w);return {correct:!!expected&&normalize(answer)===normalize(expected),expected}}
function sentence(example){const text=String(example?.de||'').trim(),tokens=text.match(/\S+/g)||[];if(tokens.length<3||tokens.length>12)return null;const order=tokens.map((_,i)=>i).reverse();return {tokens,order,prompt:String(example.tr||'')}}
function sentenceCorrect(task,order){return !!task&&Array.isArray(order)&&order.length===task.tokens.length&&new Set(order).size===order.length&&order.every(i=>Number.isInteger(i)&&i>=0&&i<task.tokens.length)&&normalize(order.map(i=>task.tokens[i]).join(' '))===normalize(task.tokens.join(' '))}
function questionVisible(step,index){return step===2?index===0:step===3?index>0:true}
const api={normalize,germanWord,recall,sentence,sentenceCorrect,questionVisible};root.MayaPractice=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
