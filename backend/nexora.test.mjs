import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('./src.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const origin='https://faarukyalcin.github.io';
function env(authenticated=false){return {SITE_ORIGIN:origin,DB:{prepare(sql){return {bind(){return this},async first(){if(sql.includes('FROM sessions'))return authenticated?{id:'test-user',role:'user'}:null;throw Error('Unexpected query')},async run(){throw Error('Invalid requests must not write')}}}}}}
function req(body,token='',site=origin){return new Request('https://example.invalid/nexora/ai',{method:'POST',headers:{Origin:site,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})}
test('unauthenticated AI denied',async()=>{assert.equal((await worker.fetch(req({mode:'notes',text:'test'}),env())).status,401)});
test('untrusted origin denied',async()=>{assert.equal((await worker.fetch(req({},'', 'https://example.org'),env())).status,403)});
for(const [mode,text] of [['__proto__','test'],['voice','test'],['notes',''],['notes','x'.repeat(12001)],['notes',{}]])test('invalid task rejected '+mode+' '+typeof text+' '+String(text).length,async()=>{assert.equal((await worker.fetch(req({mode,text},'a'.repeat(48)),env(true))).status,400)});
