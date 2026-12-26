import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

import worker from './src.js';
const origin='https://faarukyalcin.github.io';
const migrations=await Promise.all(['0001_init.sql','0002_activity.sql','0003_founder.sql'].map(name=>readFile(new URL('./migrations/'+name,import.meta.url),'utf8')));
function makeDb(){
  const db=new DatabaseSync(':memory:');for(const migration of migrations)db.exec(migration);
  const prepare=sql=>{const real=db.prepare(sql);let args=[];const stmt={bind(...v){args=v;return stmt;},run(){const result=real.run(...args);return {meta:{changes:Number(result.changes)}};},first(){return real.get(...args)||null;},all(){return {results:real.all(...args)};}};return stmt;};
  return {db,DB:{prepare,batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>s.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}}};
}

test('one-time recovery is authenticated, rotated, hashed, replay-resistant, and revokes old sessions',async()=>{
  const {db,DB}=makeDb();
  const env={DB,SITE_ORIGIN:origin,ENCRYPTION_SECRET:Buffer.alloc(32,7).toString('base64')};
  const post=(path,body,token)=>worker.fetch(new Request('https://worker.invalid'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);
  const username='qa_recovery_test',password='qa-OldPassword-123',newPassword='qa-NewPassword-456';
  try{
    const fields={username,email:'qa@example.invalid',firstName:'QA',lastName:'Test',password};
    assert.equal((await post('/auth/register',{...fields,privacyNoticeVersion:'2026-12-01-v1',privacyNoticeRead:true})).status,400);
    assert.equal((await post('/auth/register',{...fields,privacyNoticeVersion:'2026-12-26-v2',privacyNoticeRead:false})).status,400);
    const registered=await post('/auth/register',{...fields,privacyNoticeVersion:'2026-12-26-v2',privacyNoticeRead:true});
    assert.equal(registered.status,200);const account=await registered.json();const token=account.token,id=account.user.id;
    const notice=JSON.parse(db.prepare('SELECT value FROM app_settings WHERE key=?').get('privacy_notice:'+id).value);
    assert.equal(notice.version,'2026-12-26-v2');assert.equal(notice.acknowledged,true);
    assert.equal((await post('/auth/recovery-code',{password})).status,401);
    assert.equal((await post('/auth/recovery-code',{password:'qa-invalid-password'},token)).status,401);
    const first=await post('/auth/recovery-code',{password},token);assert.equal(first.status,200);const code1=(await first.json()).code;assert.match(code1,/^[A-Za-z0-9_-]{32}$/);
    const second=await post('/auth/recovery-code',{password},token);assert.equal(second.status,200);const code2=(await second.json()).code;assert.notEqual(code1,code2);
    const stored=db.prepare('SELECT value FROM app_settings WHERE key=?').get('recovery:'+id).value;
    assert.equal(stored,createHash('sha256').update('maya-recovery-v1:'+code2).digest('hex'));assert.notEqual(stored,code2);
    assert.equal((await post('/auth/recover',{username,code:code1,password:newPassword})).status,401);
    assert.equal((await post('/auth/recover',{username,code:code2,password:newPassword})).status,200);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id=?').get(id).count,0);
    assert.equal(db.prepare('SELECT value FROM app_settings WHERE key=?').get('recovery:'+id),undefined);
    assert.equal((await post('/auth/recover',{username,code:code2,password:newPassword})).status,401);
    assert.equal((await post('/auth/recovery-code',{password:newPassword},token)).status,401);
    assert.equal((await post('/auth/login',{username,password})).status,401);
    assert.equal((await post('/auth/login',{username,password:newPassword})).status,200);
  }finally{db.close();}
});
