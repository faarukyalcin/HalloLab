import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LearningEngine = require('../learning-engine.js');
const Curriculum = require('../curriculum-engine.js');

const DAY = 86_400_000;

function memoryStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

test('forgetting curve decays monotonically with elapsed time', () => {
  const r0 = LearningEngine.retrievability(5, 0);
  const r1 = LearningEngine.retrievability(5, 2);
  const r2 = LearningEngine.retrievability(5, 10);
  assert.equal(r0, 1);
  assert.ok(r1 < r0 && r2 < r1);
  assert.ok(r2 > 0);
});

test('spaced recall promotes mastery across multiple days with adaptive interval growth', () => {
  let now = Date.UTC(2026, 11, 1, 10, 0, 0);
  const store = memoryStore();
  const engine = LearningEngine.create(store, () => now);

  // Day 1: 3 independent fast answers — must NOT mark mastered on a single day or explode interval
  for (let i = 0; i < 3; i++) {
    assert.equal(engine.record({
      id: `d1-${i}`,
      questionKey: `q-d1-${i}`,
      nodeId: 'de:a1-articles',
      topic: 'Belirli artikeller',
      level: 'A1',
      skill: 'grammar',
      correct: true,
      responseMs: 3000
    }), true);
    now += 60_000;
  }
  let s = engine.summary('A1');
  assert.equal(s.topics[0].status, 'gelişiyor');
  assert.equal(s.topics[0].intervalDays, 1);

  // Day 2 (after dueAt): 2 more independent answers -> mastery achieved and interval grows > 1 day
  now += DAY + 60_000;
  for (let i = 0; i < 2; i++) {
    engine.record({
      id: `d2-${i}`,
      questionKey: `q-d2-${i}`,
      nodeId: 'de:a1-articles',
      topic: 'Belirli artikeller',
      level: 'A1',
      skill: 'grammar',
      correct: true,
      responseMs: 3500
    });
    now += 60_000;
  }
  s = engine.summary('A1');
  assert.equal(s.topics[0].status, 'pekişti');
  assert.ok(s.topics[0].intervalDays >= 2.5);
  assert.ok(s.retentionEstimate >= 90);
});

test('duplicate questionKey does not inflate independent mastery count', () => {
  let now = Date.UTC(2026, 11, 1, 10, 0, 0);
  const engine = LearningEngine.create(memoryStore(), () => now);
  engine.record({ id: 'e1', questionKey: 'same-q', topic: 'Präsens', level: 'A1', skill: 'grammar', correct: true });
  engine.record({ id: 'e2', questionKey: 'same-q', topic: 'Präsens', level: 'A1', skill: 'grammar', correct: true });
  const t = engine.summary('A1').topics[0];
  assert.equal(t.total, 2);
  assert.equal(t.independent, 1);
});

test('repeated lapses trigger leech detection and remediate mode in curriculum', () => {
  let now = Date.UTC(2026, 11, 1, 10, 0, 0);
  const engine = LearningEngine.create(memoryStore(), () => now);
  for (let i = 0; i < 4; i++) {
    engine.record({
      id: `fail-${i}`,
      questionKey: `fail-q-${i}`,
      nodeId: 'de:a1-articles',
      topic: 'Belirli artikeller',
      level: 'A1',
      skill: 'grammar',
      correct: false
    });
    now += DAY;
  }
  const summary = engine.summary('A1');
  assert.equal(summary.topics[0].isLeech, true);
  assert.equal(summary.leeches.length, 1);

  const decision = Curriculum.decide({ language: 'de', level: 'A1', evidence: summary.topics });
  assert.equal(decision.nodeId, 'de:a1-articles');
  assert.equal(decision.mode, 'remediate');
});

test('legacy mastery records without FSRS fields hydrate cleanly', () => {
  const now = Date.UTC(2026, 11, 10, 10, 0, 0);
  const legacy = {
    version: 1,
    events: ['old-1'],
    topics: {
      'node|de:a1-vocab': {
        nodeId: 'de:a1-vocab',
        topic: 'Günlük hayat',
        level: 'A1',
        skill: 'vocabulary',
        total: 4,
        correct: 3,
        independent: 3,
        independentCorrect: 2,
        streak: 1,
        reviewStage: 2,
        days: ['2026-12-01'],
        recent: [1, 0, 1, 1],
        lastAt: now - 4 * DAY,
        dueAt: now - DAY
      }
    }
  };
  const engine = LearningEngine.create(memoryStore({ 'deutschai-mastery-v1': JSON.stringify(legacy) }), () => now);
  const s = engine.summary('A1');
  assert.equal(s.topics.length, 1);
  assert.equal(s.topics[0].due, true);
  assert.ok(s.topics[0].retrievability !== null && s.topics[0].retrievability < 1);
});

test('practice() tracks exposure without inflating mastery or streak', () => {
  const engine = LearningEngine.create(memoryStore(), () => Date.UTC(2026, 11, 1));
  assert.equal(engine.practice({ id: 'p1', nodeId: 'de:a1-pronouns', topic: 'Kişi zamirleri', level: 'A1', skill: 'grammar' }), true);
  const t = engine.summary('A1').topics[0];
  assert.equal(t.practiceCount, 1);
  assert.equal(t.total, 0);
  assert.equal(t.independent, 0);
});

test('curriculum recommends time-boxed interleaved session and respects goal weights', () => {
  const ydtSession = Curriculum.recommendSession({
    language: 'de',
    level: 'A1',
    evidence: [],
    goal: { label: 'YKS Almanca YDT' },
    minutes: 30
  });
  assert.equal(ydtSession.totalMinutes, 30);
  assert.ok(ydtSession.steps.length >= 2);
  const uniqueSkills = new Set(ydtSession.steps.map(s => s.skill));
  assert.ok(uniqueSkills.size >= 2, 'Session should interleave multiple skills');
  assert.equal(ydtSession.steps[0].skill, 'vocabulary', 'YDT prioritizes reading/vocab (a1-vocab unlocks a1-read)');

  const conv = Curriculum.skillWeights({ label: 'Günlük konuşma' });
  assert.ok(conv.speaking < conv.writing);
});

test('predictReadiness reports nextLevel and blocks promotion when leeches exist', () => {
  const a1Nodes = Curriculum.packs.de.filter(n => n.level === 'A1');
  const masteredEvidence = a1Nodes.map(n => ({
    nodeId: n.id,
    status: 'pekişti',
    isLeech: false,
    retrievability: 0.9
  }));
  const ready = Curriculum.predictReadiness({ language: 'de', level: 'A1', evidence: masteredEvidence });
  assert.equal(ready.readyForNextLevel, true);
  assert.equal(ready.nextLevel, 'A2');
  assert.equal(ready.readinessPercent, 100);

  const withLeech = [...masteredEvidence];
  withLeech[0] = { ...withLeech[0], isLeech: true };
  const blocked = Curriculum.predictReadiness({ language: 'de', level: 'A1', evidence: withLeech });
  assert.equal(blocked.readyForNextLevel, false);
});

test('only an unassisted due replay reschedules an existing question',()=>{
  let now=Date.UTC(2026,11,1);
  const engine=LearningEngine.create(memoryStore(),()=>now);
  const topic=()=>engine.summary('A1').topics[0];
  const answer=(id,correct,assisted=false,questionKey='q')=>engine.record({id,questionKey,topic:'Pronomen',level:'A1',skill:'grammar',correct,assisted});
  answer('a',false);
  const due=topic().dueAt;
  answer('b',true);
  assert.equal(topic().dueAt,due);
  now=due+1000;
  answer('c',true,true);
  assert.equal(topic().due,true);
  answer('d',true);
  assert.ok(topic().dueAt>now);
  assert.equal(topic().due,false);
  assert.equal(topic().independent,1);
  answer('e',true,false,'different');
  assert.equal(topic().independent,2);
});
