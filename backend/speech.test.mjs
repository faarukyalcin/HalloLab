import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src.js';
import foundations from '../maya-foundations.js';

const origin='https://faarukyalcin.github.io',userA='a'.repeat(48),userB='b'.repeat(48);
const hash=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
const secret=Buffer.alloc(32,4),iv=Buffer.alloc(12,8),aes=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode('test-mock-key'));
const encrypted=iv.toString('base64')+'.'+Buffer.from(cipher).toString('base64');
const users=new Map([[await hash(userA),'a'],[await hash(userB),'b']]);
function fixture(){
  const stat={fetch:0,usage:0,throttle:0,deny:false,badAudio:false,requests:[]},cache=new Map();
  const env={SITE_ORIGIN:origin,ENCRYPTION_SECRET:secret.toString('base64'),GEMINI_TTS_MODEL:'mock-tts',DB:{prepare(sql){let args=[];return {bind(...a){args=a;return this;},async first(){if(sql.includes('FROM sessions')){const id=users.get(args[0]);return id?{id,username:id,role:'user'}:null;}if(sql.includes("key='gemini_api_key'"))return {value:encrypted};return null;},async run(){if(sql.includes('INSERT INTO login_attempts')){stat.throttle++;return {meta:{changes:stat.deny?0:1}};}if(sql.includes('INSERT INTO api_usage'))stat.usage++;return {meta:{changes:1}};},async all(){return {results:[]};}};}}};
  const savedFetch=globalThis.fetch,savedCaches=globalThis.caches;
  globalThis.fetch=async(url,options)=>{assert.match(url,/mock-tts:generateContent$/);assert.equal(options.headers['x-goog-api-key'],'test-mock-key');stat.fetch++;stat.requests.push(JSON.parse(options.body));await new Promise(r=>setTimeout(r,5));return Response.json({usageMetadata:{totalTokenCount:42},candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;rate=24000',data:stat.badAudio?'invalid!':'AAAAAA=='}}]}}]});};
  globalThis.caches={default:{async match(key){return cache.get(key.url)?.clone();},async put(key,v){cache.set(key.url,v.clone());}}};
  const restore=()=>{globalThis.fetch=savedFetch;if(savedCaches===undefined)delete globalThis.caches;else globalThis.caches=savedCaches;};
  const req=(body,token=userA,path='/ai/tts')=>worker.fetch(new Request('https://example.invalid'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);
  return {stat,req,restore,cache};
}
test('TTS is authenticated, validates before charging, and does not cache bad audio',async()=>{
  const f=fixture();try{assert.equal((await f.req({text:'Hallo'},'')).status,401);assert.equal((await f.req({text:'x'.repeat(651)})).status,400);assert.equal(f.stat.fetch,0);assert.equal(f.stat.throttle,0);f.stat.badAudio=true;assert.equal((await f.req({text:'Privater Text'})).status,502);assert.equal(f.cache.size,0);assert.equal(f.stat.usage,0);}finally{f.restore();}
});
test('replay and concurrent TTS share work, account-specific text never shares across accounts',async()=>{
  const f=fixture();try{const payload={text:'Mein persönlicher Satz.',pace:'slow'};const [a,b]=await Promise.all([f.req(payload),f.req(payload)]);assert.equal(a.status,200);assert.equal(b.status,200);assert.deepEqual(await a.json(),await b.json());assert.equal(a.headers.get('Cache-Control'),'no-store');assert.equal(f.stat.fetch,1);assert.equal(f.stat.usage,1);assert.equal((await f.req(payload)).status,200);assert.equal(f.stat.fetch,1);assert.equal((await f.req(payload,userB)).status,200);assert.equal(f.stat.fetch,2);assert.equal(f.cache.size,2);assert.equal((await f.req({...payload,pace:'normal'})).status,200);assert.equal(f.stat.fetch,3);}finally{f.restore();}
});
test('approved German curriculum clips and fixed greeting share cache; cached clips bypass new-production quota',async()=>{
  const f=fixture();try{const text=[...foundations.approvedSpeech()][0];assert.ok(text);assert.equal((await f.req({text})).status,200);assert.equal((await f.req({text},userB)).status,200);assert.equal(f.stat.fetch,1);assert.equal((await f.req({voice:'Kore'},userA,'/ai/greeting-audio')).status,200);assert.equal((await f.req({voice:'Kore'},userB,'/ai/greeting-audio')).status,200);assert.equal(f.stat.fetch,2);f.stat.deny=true;assert.equal((await f.req({text})).status,200);assert.equal((await f.req({text:'No cache'})).status,429);assert.equal(f.stat.fetch,2);assert.equal(f.stat.usage,2);}finally{f.restore();}
});
