const test=require('node:test');const assert=require('node:assert/strict');const m=require('../maya-insights.js');
test('no observed answers means unknown, not zero',()=>assert.equal(m.summarize([])[0].accuracy,null));
test('independent observations weighted by sample size',()=>{const r=m.summarize([{skill:'grammar',independent:3,independentAccuracy:100},{skill:'grammar',independent:1,independentAccuracy:0},{skill:'grammar',independent:0,accuracy:100}]).find(x=>x.skill==='grammar');assert.equal(r.accuracy,75);assert.equal(r.attempts,4)});
test('answer resolver handles index and text consistently',()=>{assert.equal(m.answerIndex({options:['a','b'],answer:'1'}),1);assert.equal(m.answerIndex({options:['a','b'],answer:'b'}),1);assert.equal(m.answerIndex({options:['a','b'],answer:9}),-1);assert.equal(m.answerIndex({options:['a','b'],answer:'0'}),0)});
test('calendar day difference avoids DST',()=>{assert.equal(m.examDays('2027-01-01','2026-12-31'),1);assert.equal(m.examDays('2027-02-30','2027-01-01'),null)});
test('review queue includes due words only, oldest first',()=>assert.deepEqual(m.reviewQueue([{de:'a',dueAt:10},{de:'b',dueAt:5},{de:'c',dueAt:30}],20).map(w=>w.de),['b','a']));
