/* AI-only German speech, scoped cache and bounded passage playback. */
(function(root){'use strict';
const clips=new Map(),pending=new Map();let context,source,sequence=0,owner='';
const currentAPI=()=>root.DeutschAI||root.FelkanSpeechAPI;
function chunkText(value,limit=600){const text=String(value||'').normalize('NFC').trim();if(!text)return [];const chunks=[];let rest=text;while(rest.length>limit){let cut=rest.lastIndexOf(' ',limit);if(cut<Math.floor(limit/2))cut=limit;const sentence=rest.slice(0,cut).match(/^[\s\S]*[.!?](?=\s)/);if(sentence&&sentence[0].length>=Math.floor(limit/2))cut=sentence[0].length;chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim()}if(rest)chunks.push(rest);return chunks}
function decode(clip,ctx){if(typeof clip?.audio!=='string')throw Error('Geçersiz ses');const bytes=atob(clip.audio),n=Math.floor(bytes.length/2),rate=Number(clip.sampleRate)||24000;if(bytes.length%2||n<1||n>1500000||rate<8000||rate>48000)throw Error('Geçersiz ses');const buffer=ctx.createBuffer(1,n,rate),data=buffer.getChannelData(0);for(let i=0;i<n;i++){const v=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);data[i]=(v>32767?v-65536:v)/32768}return buffer}
function stop(){sequence++;if(source){try{source.stop()}catch{}source=null}}
function reset(){stop();clips.clear();pending.clear();owner=''}
async function speak(text,{pace='normal',status}={}){
 text=String(text||'').normalize('NFC').trim();if(!text||text.length>6000)throw Error('Seslendirilecek metin çok kısa veya uzun.');
 const api=currentAPI(),id=api?.user?.id;if(!api?.ready||!id)throw Error('Maya sesi için hesabına giriş yap.');
 if(id!==owner){reset();owner=id}const turn=++sequence,active=()=>turn===sequence&&currentAPI()?.user?.id===id;
 if(source){try{source.stop()}catch{}source=null}const Audio=root.AudioContext||root.webkitAudioContext;if(!Audio)throw Error('Bu cihaz ses oynatmayı desteklemiyor.');context=context||new Audio();await context.resume();
 for(const part of chunkText(text)){if(!active())throw Error('Seslendirme durduruldu.');const key=JSON.stringify([pace,part]);let clip=clips.get(key);
 if(!clip){status?.('Maya sesi hazırlanıyor…');let request=pending.get(key);if(!request){request=api.api('/ai/tts',{method:'POST',body:JSON.stringify({text:part,pace}),signal:AbortSignal.timeout(35000)});pending.set(key,request)}try{clip=await request;if(owner===id&&currentAPI()?.user?.id===id){clips.set(key,clip);while(clips.size>24)clips.delete(clips.keys().next().value)}}finally{if(pending.get(key)===request)pending.delete(key)}}
 if(!active())throw Error('Seslendirme durduruldu.');let buffer;try{buffer=decode(clip,context)}catch(e){clips.delete(key);throw e}status?.('Maya okuyor…');await new Promise((resolve,reject)=>{const node=context.createBufferSource();source=node;node.buffer=buffer;node.connect(context.destination);node.onended=()=>{if(source===node)source=null;active()?resolve():reject(Error('Seslendirme durduruldu.'))};try{node.start()}catch(e){source=null;reject(e)}});
 }status?.('');
}
const api={speak,stop,reset,chunkText,pause:()=>context?.suspend(),resume:()=>context?.resume()};root.MayaSpeech=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
