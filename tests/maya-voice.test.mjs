import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import teacher from '../maya-teacher.js';

test('teacher keeps actual CEFR apart from goal, bounds context and uses one policy in both modes',()=>{
  const profile={level:'A2',dailyMinutes:30,learningGoal:{label:'YDT Almanca',targetLevel:'C1',details:'x'.repeat(3000)},email:'private@example.invalid',learnerProgress:{wrongVocabulary:[{de:'das Buch',tr:'kitap'}]}};
  const c=teacher.context(profile);assert.equal(c.level,'A2');assert.equal(c.goal.targetLevel,'C1');assert.equal(c.dailyMinutes,30);assert.equal(c.goal.details.length,180);assert.equal(c.wrongWords[0].de,'das Buch');assert.equal(JSON.stringify(c).includes('private@'),false);
  const voice=teacher.prompt(c,'Bir örnek','voice'),written=teacher.prompt(profile,'Bir örnek','text');assert.ok(voice.startsWith(teacher.POLICY));assert.ok(written.startsWith(teacher.POLICY));assert.ok(voice.includes('YDT Almanca'));assert.ok(written.includes('YDT Almanca'));assert.equal(teacher.context({level:'not a level',dailyMinutes:999}).level,'A1');assert.equal(teacher.context({}).dailyMinutes,20);
});
test('voice facts preserve recent education memory without sending unbounded mastery or program arrays',()=>{
  const data=teacher.voiceFacts({currentLearning:{conversationMemory:{notes:Array.from({length:30},(_,i)=>({category:'difficulty',note:String(i)})),lastStudy:{category:'next_step',note:'Artikel tekrar'}},weeklyProgram:{today:'Cumartesi',days:Array(100).fill('do not send'),next:{step:2,activity:'Pratik',minutes:10}},mastery:Array(1000).fill('do not send')}});
  assert.equal(data.conversationMemory.notes.length,6);assert.equal(data.conversationMemory.lastStudy.note,'Artikel tekrar');assert.equal(data.weeklyProgram.next.activity,'Pratik');assert.equal(JSON.stringify(data).includes('do not send'),false);
});

test('speech client caches clips per account, chunks bounded text and does not secretly retry an error',async()=>{
  const source=await readFile(new URL('../maya-speech.js',import.meta.url),'utf8');let calls=0,played=0,owner='a',fail=false;
  class Audio{async resume(){}async suspend(){}createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)};}createBufferSource(){return {connect(){},start(){played++;queueMicrotask(()=>this.onended?.());},stop(){queueMicrotask(()=>this.onended?.());}};}}
  const window={AudioContext:Audio,DeutschAI:{get user(){return {id:owner};},ready:true,async api(path,options){calls++;assert.equal(path,'/ai/tts');assert.ok(JSON.parse(options.body).text.length<=600);if(fail)throw Error('quota');return {audio:'AAAAAA==',sampleRate:24000};}}};
  vm.runInNewContext(source,{window,atob,AbortSignal,queueMicrotask});const speech=window.MayaSpeech;
  await speech.speak('Hallo');await speech.speak('Hallo');assert.equal(calls,1);assert.equal(played,2);owner='b';await speech.speak('Hallo');assert.equal(calls,2);fail=true;await assert.rejects(speech.speak('Neu'),/quota/);assert.equal(calls,3);assert.equal(played,3);
  const split=speech.chunks('😀'.repeat(400));assert.equal(split.join(''),'😀'.repeat(400));assert.ok(split.every(x=>x.length<=600));
});
