const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../learning-engine.js');
const curriculum=require('../curriculum-engine.js');
function fixture(){const m=new Map();let now=Date.UTC(2026,0,1);return {e:engine.create({getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)},()=>now),advance:()=>now+=86400000}}
test('A1 starts with vocabulary',()=>assert.equal(curriculum.decide({level:'A1'}).skill,'vocabulary'));
test('duplicate answers count only once',()=>{const {e}=fixture();const a={id:'1',level:'A1',skill:'vocabulary',topic:'Hallo',correct:true};assert.equal(e.record(a),true);assert.equal(e.record(a),false);assert.equal(e.summary().observations,1)});
test('assisted answers cannot count as independent mastery',()=>{const {e,advance}=fixture();for(let i=0;i<9;i++){e.record({id:String(i),level:'A1',topic:'Hallo',skill:'vocabulary',correct:true,assisted:true});advance()}assert.equal(e.summary().topics[0].independent,0);assert.notEqual(e.summary().topics[0].status,'pekişti')});
test('independent spaced practice counts as mastery',()=>{const {e,advance}=fixture();for(let i=0;i<5;i++){e.record({id:String(i),level:'A1',topic:'Hallo',skill:'vocabulary',correct:true});advance()}assert.equal(e.summary().topics[0].status,'pekişti')});
