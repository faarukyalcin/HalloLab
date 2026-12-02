/* AI-only German speech. Bounded per-account memory, server cache for replay. */
(function(root){
'use strict';
const clips=new Map(),pending=new Map();let context,source,sequence=0,owner='';
function keyFor(text,pace){return JSON.stringify([pace,text.normalize('NFC').trim()])}
function decode(clip,ctx){const bytes=atob(clip.audio),n=Math.floor(bytes.length/2),rate=Number(clip.sampleRate)||24000;if(n<1||n>1500000||rate<8000||rate>48000)throw Error('Geçersiz ses');const buffer=ctx.createBuffer(1,n,rate),data=buffer.getChannelData(0);for(let i=0;i<n;i++){const v=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);data[i]=(v>32767?v-65536:v)/32768}return buffer}
function stop(){sequence++;if(source){try{source.stop()}catch{}source=null}}
async function speak(text,{pace='normal',status}={}){
 text=String(text||'').normalize('NFC').trim();if(!text||text.length>650)throw Error('Seslendirme için 1–650 karakter gerekli.');
 const api=root.DeutschAI||root.FelkanSpeechAPI,id=api?.user?.id;if(!api?.ready||!id)throw Error('Maya sesi için hesabına giriş yap.');
 if(id!==owner){stop();clips.clear();pending.clear();owner=id}
 const turn=++sequence;if(source){try{source.stop()}catch{}source=null}
 const Audio=root.AudioContext||root.webkitAudioContext;if(!Audio)throw Error('Bu cihaz ses oynatmayı desteklemiyor.');
 context=context||new Audio();await context.resume();
 const key=keyFor(text,pace);let clip=clips.get(key);
 if(!clip){status?.('Maya sesi hazırlanıyor…');let request=pending.get(key);if(!request){request=api.api('/ai/tts',{method:'POST',body:JSON.stringify({text,pace}),signal:AbortSignal.timeout(35000)});pending.set(key,request)}try{clip=await request;if(owner===id&&(root.DeutschAI||root.FelkanSpeechAPI)?.user?.id===id){clips.set(key,clip);while(clips.size>24)clips.delete(clips.keys().next().value)}}finally{if(pending.get(key)===request)pending.delete(key)}}
 if(turn!==sequence||(root.DeutschAI||root.FelkanSpeechAPI)?.user?.id!==id)throw Error('Seslendirme durduruldu.');
 const buffer=decode(clip,context);status?.('Maya okuyor…');await new Promise((resolve,reject)=>{const node=context.createBufferSource();source=node;node.buffer=buffer;node.connect(context.destination);node.onended=()=>{if(source===node)source=null;turn===sequence?resolve():reject(Error('Seslendirme durduruldu.'))};try{node.start()}catch(e){source=null;reject(e)}});status?.('');
}
root.MayaSpeech={speak,stop,pause:()=>context?.suspend(),resume:()=>context?.resume()};
})(window);
