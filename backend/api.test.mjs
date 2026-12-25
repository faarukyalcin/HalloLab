import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./src.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const ORIGIN = 'https://faarukyalcin.github.io';
const TOKEN = 'b'.repeat(48);

function mockStatement(sql, calls, handlers) {
  let bound = [];
  const stmt = {
    bind(...args) { bound = args; return stmt; },
    async first() {
      calls.push({ kind: 'first', sql, bound });
      return handlers.first ? handlers.first(sql, bound) : null;
    },
    async all() {
      calls.push({ kind: 'all', sql, bound });
      return { results: handlers.all ? handlers.all(sql, bound) : [] };
    },
    async run() {
      calls.push({ kind: 'run', sql, bound });
      return handlers.run ? handlers.run(sql, bound) : { meta: { changes: 1 } };
    }
  };
  return stmt;
}

function makeEnv(handlers = {}, extra = {}) {
  const calls = [];
  const env = {
    SITE_ORIGIN: ORIGIN,
    GEMINI_TEXT_MODEL: 'gemini-2.5-flash',
    GEMINI_LIVE_MODEL: 'gemini-3.1-flash-live-preview',
    GEMINI_TTS_MODEL: 'gemini-3.1-flash-tts-preview',
    DB: {
      prepare(sql) { return mockStatement(sql, calls, handlers); },
      async batch(stmts) {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        return out;
      }
    },
    ...extra
  };
  return { env, calls };
}

function authReq(path, { method = 'GET', body, origin = ORIGIN, token = TOKEN } = {}) {
  return new Request('https://example.invalid' + path, {
    method,
    headers: {
      Origin: origin,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

test('health endpoint returns ok without auth', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://example.invalid/health', { headers: { Origin: ORIGIN } }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('CORS supports EXTRA_ORIGINS and rejects unknown origins', async () => {
  const { env } = makeEnv({}, { EXTRA_ORIGINS: 'https://maya.example.com' });
  const ok = await worker.fetch(new Request('https://example.invalid/health', { headers: { Origin: 'https://maya.example.com' } }), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://maya.example.com');

  const blocked = await worker.fetch(new Request('https://example.invalid/health', { headers: { Origin: 'https://evil.example.com' } }), env);
  assert.equal(blocked.status, 403);
});

test('/ai/status exposes centralized model config', async () => {
  const { env } = makeEnv({
    first(sql) {
      if (sql.includes('FROM sessions')) return { id: 'u1', username: 'ali', role: 'user', first_name: 'Ali', last_name: 'K', email: 'a@b.c' };
      if (sql.includes("key='gemini_api_key'")) return null;
      return null;
    }
  });
  const res = await worker.fetch(authReq('/ai/status'), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.configured, false);
  assert.deepEqual(data.models, {
    text: 'gemini-2.5-flash',
    tts: 'gemini-3.1-flash-tts-preview',
    live: 'gemini-3.1-flash-live-preview'
  });
});

test('/community avoids N+1 queries for badgeless users and batches profiles', async () => {
  const users = Array.from({ length: 12 }, (_, i) => ({
    id: `user-${i}`,
    username: `user${i}`,
    role: 'user',
    is_founder: 0,
    founder_hidden: 0
  }));
  const { env, calls } = makeEnv({
    first(sql) {
      if (sql.includes('FROM sessions')) return { id: 'user-0', username: 'user0', role: 'user', first_name: 'U', last_name: '0', email: 'u0@example.com' };
      if (sql.includes("founder_reset_v2")) return { value: '1' };
      return null;
    },
    all(sql) {
      if (sql.includes('FROM users u')) return users;
      if (sql.includes("bucket IN ('deutschai-ai-placement-v1'")) return [];
      if (sql.includes("LIKE ('badge:'||u.id||':%')")) return [];
      if (sql.includes("bucket='deutschai-personal-profile-v1'")) {
        return [{ user_id: 'user-0', data: JSON.stringify({ raw: JSON.stringify({ displayName: 'İlk Üye' }) }) }];
      }
      throw new Error('Unexpected query in /community: ' + sql);
    }
  });

  const res = await worker.fetch(authReq('/community'), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.members.length, 12);
  assert.equal(data.members[0].displayName, 'İlk Üye');
  // 1 auth + 1 founder_reset_v2 + 1 users + 1 ranks + 1 awards + 1 batched profiles = 6 total (no N+1)
  const profileQueries = calls.filter(c => c.sql.includes("deutschai-personal-profile-v1"));
  const badgePerUserQueries = calls.filter(c => c.sql.includes("key LIKE ?"));
  assert.equal(profileQueries.length, 1);
  assert.equal(badgePerUserQueries.length, 0);
});

test('/learning/insights computes due, leech and retention from synced mastery state', async () => {
  const nowMs = Date.now();
  const mastery = {
    version: 1,
    topics: {
      'node|de:a1-articles': {
        nodeId: 'de:a1-articles',
        topic: 'Belirli artikeller',
        level: 'A1',
        skill: 'grammar',
        total: 8,
        correct: 3,
        independent: 6,
        independentCorrect: 2,
        lapses: 4,
        streak: 0,
        days: ['2026-12-20'],
        recent: [0, 0, 1, 0, 0],
        independentRecent: [0, 0, 1, 0, 0],
        stabilityDays: 0.6,
        lastIndependentAt: nowMs - 3 * 86_400_000,
        dueAt: nowMs - 86_400_000
      }
    }
  };
  const { env } = makeEnv({
    first(sql) {
      if (sql.includes('FROM sessions')) return { id: 'u1', username: 'ali', role: 'user', first_name: 'Ali', last_name: 'K', email: 'a@b.c' };
      if (sql.includes("bucket='deutschai-mastery-v1'")) {
        return { data: JSON.stringify({ raw: JSON.stringify(mastery) }), revision: 3, updated_at: 1700000000 };
      }
      if (sql.includes("COUNT(*) AS count")) return { count: 14 };
      return null;
    }
  });

  const res = await worker.fetch(authReq('/learning/insights'), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.totalTopics, 1);
  assert.equal(data.dueCount, 1);
  assert.equal(data.leechCount, 1);
  assert.equal(data.taughtItems, 14);
  assert.equal(data.next.nodeId, 'de:a1-articles');
  assert.equal(data.next.isLeech, true);
  assert.ok(data.retentionEstimate !== null && data.retentionEstimate < 100);
});

test('/ai/usage returns today usage and budget', async () => {
  const { env } = makeEnv({
    first(sql) {
      if (sql.includes('FROM sessions')) return { id: 'u1', username: 'ali', role: 'user', first_name: 'Ali', last_name: 'K', email: 'a@b.c' };
      return null;
    },
    all(sql) {
      if (sql.includes('FROM api_usage')) return [{ day: '2099-01-01', tokens: 500 }];
      return [];
    }
  }, { DAILY_TOKEN_BUDGET: '50000' });

  const res = await worker.fetch(authReq('/ai/usage'), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.dailyTokenBudget, 50000);
  assert.equal(Array.isArray(data.history), true);
});

test('/admin/users and /admin/users/activity use bound Istanbul date instead of UTC date(now)', async () => {
  const { env, calls } = makeEnv({
    first(sql) {
      if (sql.includes('FROM sessions')) return { id: 'admin-1', username: 'admin', role: 'admin', first_name: 'A', last_name: 'B', email: 'a@b.c' };
      if (sql.includes("founder_reset_v2")) return { value: '1' };
      if (sql.includes("key='founder_user_id'")) return { value: 'admin-1' };
      if (sql.includes('COUNT(*) AS count FROM users')) return { count: 1 };
      if (sql.includes('SELECT id,username FROM users WHERE id=?')) return { id: '11111111-1111-1111-1111-111111111111', username: 'student' };
      return null;
    },
    all() { return []; }
  });

  const usersRes = await worker.fetch(authReq('/admin/users'), env);
  assert.equal(usersRes.status, 200);
  const actRes = await worker.fetch(authReq('/admin/users/activity?userId=11111111-1111-1111-1111-111111111111'), env);
  assert.equal(actRes.status, 200);
  for (const c of calls) {
    assert.ok(!c.sql.includes("date('now'"), 'Query must not use UTC SQLite date(now): ' + c.sql);
  }
});
