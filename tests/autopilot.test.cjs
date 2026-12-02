const test=require('node:test');const assert=require('node:assert/strict');const {resumable}=require('../maya-insights.js');
const batch=(at,extra={})=>({at,content:{title:'Ders'},goalRevision:'g',...extra});
test('resume latest unfinished matching goal',()=>assert.equal(resumable({lessons:batch('2026-01-01'),grammar:batch('2026-01-02'),exam:batch('2026-01-03',{result:{score:80}})},'g','A1').route,'grammar'));
test('completed starter and deck are not resumed',()=>assert.equal(resumable({lessons:batch('2026-01-01',{content:{source:'starter'},vocabFirst:{done:true}}),words:batch('2026-01-02',{deck:{done:true}})},'g','A1'),null));
test('changed target or mismatched curriculum level excluded',()=>assert.equal(resumable({lessons:batch('2026-01-01',{goalRevision:'old'}),grammar:batch('2026-01-02',{curriculum:{level:'B2'}})},'g','A1'),null));
