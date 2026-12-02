const test=require('node:test');const assert=require('node:assert/strict');const {cleanReport}=require('../maya-insights.js');
test('empty report rejected',()=>assert.equal(cleanReport({feedbackTr:''}),null));
test('report accepts only bounded text and no model-generated scores',()=>{const r=cleanReport({feedbackTr:'İyi',strengths:['a',{}],corrections:['b'],next:['c'],score:100});assert.deepEqual(r,{feedback:'İyi',strengths:['a'],corrections:['b'],next:['c']})});
