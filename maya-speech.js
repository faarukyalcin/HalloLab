/* On-demand natural speech. Account-scoped, bounded memory and no silent paid retry. */
(function(root){'use strict';
  const clips=new Map(),pending=new Map();let context,source,sequence=0,owner='';
  const provider=()=>root.DeutschAI?.ready?root.DeutschAI:root.FelkanSpeechAPI;
  function chunks(value,limit=600){limit=Math.max(2,Math.min(600,Math.floor(Number(limit)||600)));let rest=String(value||'').normalize('NFC').trim(),out=[];while(rest.length>limit){let cut=rest.lastIndexOf(' ',limit);if(cut<limit/2)cut=limit;if(/[\uD800-\uDBFF]/.test(rest.charAt(cut-1)))cut--;out.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim()}if(rest)out.push(rest);return out;}
  function stop(){sequence++;if(source){try{source.stop()}catch{}source=null;}}
  function reset(){stop();clips.clear();pending.clear();owner='';}
  function decode(clip,ctx){if(typeof clip?.audio!=='string'||clip.audio.length>4000000)throw Error('Geçersiz Maya ses kaydı.');const bytes=atob(clip.audio),n=bytes.length/2,rate=Number(clip.sampleRate);if(!Number.isInteger(n)||n<1||n>1500000||!Number.isInteger(rate)||rate<8000||rate>48000)throw Error('Geçersiz Maya ses biçimi.');const buffer=ctx.createBuffer(1,n,rate),data=buffer.getChannelData(0);for(let i=0;i<n;i++){const v=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);data[i]=(v>32767?v-65536:v)/32768;}return buffer;}
  // Public, fixed onboarding examples only. Never cache a learner's text on disk.
  const samples=['Hallo!','Danke schön!','Wie geht’s?','Hallo, ich heiße Deniz.','Danke schön für deine Hilfe.','Hallo! Wie geht’s dir heute?','Hallo! Danke!','Ich heiße Eda.','Wie heißen Sie? Ich heiße Eda.'];
  async function sample(text,pace,clip){
    const index=samples.indexOf(text);
    if(index<0||!root.caches)return;
    try{
      const cache=await root.caches.open('maya-public-kore-1');
      const url=new URL('./speech/kore-'+index+'-'+pace,root.location.href);
      if(clip)await cache.put(url,Response.json({audio:clip.audio,sampleRate:clip.sampleRate}));
      else return await (await cache.match(url))?.json();
    }catch{} // Private browsing may disable storage.
  }
  async function speak(text,{pace='normal',language='de',status,allowOffline=true}={}){
    text=String(text||'').normalize('NFC').trim();if(!text||text.length>3600)throw Error('Ses metni 1–3600 karakter olmalı.');pace=pace==='slow'?'slow':'normal';language=language==='mixed'?'mixed':'de';const api=provider(),id=api?.ready&&api.user?.id||null;
    if(!id&&!samples.includes(text))throw Error('Doğal Maya sesi için hesabına giriş yap.');
    root.DeutschAI?.pauseVoice?.();
    if(id!==owner){reset();owner=id;}stop();const turn=sequence,active=()=>turn===sequence&&(provider()?.user?.id||null)===id;
    const Audio=root.AudioContext||root.webkitAudioContext;if(!Audio)throw Error('Cihaz doğal ses oynatmayı desteklemiyor.');context=context||new Audio();await context.resume();
    for(const part of chunks(text)){if(!active())throw Error('Seslendirme durduruldu.');const key=JSON.stringify([id,language,pace,part]);let clip=clips.get(key);
      if(!clip&&language==='de')clip=await sample(part,pace);
      if(!active())throw Error('Seslendirme durduruldu.');
      if(!clip&&!id)throw Error('Maya sesi şu anda hazır değil. Metinle devam et veya yeniden dene.');
      if(!clip){status?.('Maya sesi hazırlanıyor…');let request=pending.get(key);if(!request){request=api.api('/ai/tts',{method:'POST',body:JSON.stringify({text:part,pace,language}),signal:AbortSignal.timeout(35000)});pending.set(key,request);}try{clip=await request;if(owner===id&&provider()?.user?.id===id){clips.set(key,clip);while(clips.size>12)clips.delete(clips.keys().next().value);}}finally{if(pending.get(key)===request)pending.delete(key);}}
      if(!active())throw Error('Seslendirme durduruldu.');let buffer;try{buffer=decode(clip,context);}catch(e){clips.delete(key);throw e;}if(id&&language==='de')void sample(part,pace,clip);status?.('Maya okuyor…');await new Promise((resolve,reject)=>{const node=context.createBufferSource();source=node;node.buffer=buffer;node.connect(context.destination);node.onended=()=>{if(source===node)source=null;active()?resolve():reject(Error('Seslendirme durduruldu.'));};try{node.start();}catch(e){source=null;reject(e);}});
    }if(active())status?.('');
  }
  const api=Object.freeze({speak,stop,reset,chunks,pause:()=>context?.suspend(),resume:()=>context?.resume()});root.MayaSpeech=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
