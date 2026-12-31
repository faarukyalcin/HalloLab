/* Maya Core — pure, account-scoped learning and navigation primitives. */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const MINUTE = 60000;
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const RATINGS = ['again', 'hard', 'good', 'easy'];
  const PAGES = ['home', 'learn', 'maya', 'lessons', 'program', 'placement', 'words', 'grammar', 'practice', 'exam', 'writing', 'progress'];
  const PRIMARY = ['home','learn','maya','program','progress'];
  const DEFAULT_SHORTCUTS = ['home','learn','program','progress'];
  const LEARN_ROUTES = ['lessons','words','grammar','practice','exam','writing','placement','lesson','lesson-end'];
  function shortcuts(saved,allowed=PAGES.concat('community')) {
    let source=Array.isArray(saved)?saved:[];
    if(source.join('|')==='home|lessons|progress')source=DEFAULT_SHORTCUTS;
    const result=[...new Set(source.filter(id=>id!=='maya'&&id!=='live'&&allowed.includes(id)))].slice(0,4);
    for(const id of DEFAULT_SHORTCUTS)if(result.length<4&&!result.includes(id))result.push(id);
    return result;
  }
  function selectedRoute(active,visible=PRIMARY){
    const route=['lesson','lesson-end'].includes(active)?'lessons':active==='welcome'?'home':active==='live'?'maya':active;
    if(visible.includes(route))return route;
    if(LEARN_ROUTES.includes(route)&&visible.includes('learn'))return 'learn';
    return null;
  }
  const CHAT_KEY = 'deutschai-chat-history-v2';
  const bounded = (s, n) => String(s ?? '').normalize('NFC').trim().slice(0, n);
  const levelOf = word => LEVELS.includes(word?.level) ? word.level : 'A1';
  const bucket = word => `deutschai-word-reviews-${levelOf(word).toLowerCase()}-v1`;
  const cardKey = word => {
    let de=bounded(word?.de,120),article=bounded(word?.article,12).toLocaleLowerCase('de');
    const match=/^(der|die|das)\s+(.+)$/i.exec(de);
    if(match){article=article||match[1].toLocaleLowerCase('de');de=match[2];}
    return JSON.stringify([article,de.toLocaleLowerCase('de'),bounded(word?.tr,120).toLocaleLowerCase('tr')]);
  };
  const read = (store, key, fallback) => {
    try { return JSON.parse(store.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; }
  };
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  function createWordReview(store, clock = Date.now) {
    const load = word => {
      const value = read(store, bucket(word), null);
      return value?.version === 1 && value.cards && typeof value.cards === 'object' && !Array.isArray(value.cards) ? value.cards : {};
    };
    function get(word) {
      const row = load(word)[cardKey(word)];
      if (!row || !RATINGS.includes(row.rating) || !Number.isFinite(row.dueAt) || !Number.isFinite(row.intervalDays)) return null;
      return { ...row, due: row.dueAt <= clock() };
    }
    function due(word, legacyDue = true) {
      const row = get(word);
      return row ? row.due : Boolean(legacyDue);
    }
    function record(word, rating) {
      if (!word?.de || !RATINGS.includes(rating)) throw new TypeError('Invalid vocabulary review');
      const cards = load(word);
      const previous = get(word);
      const now = clock();
      let intervalDays;
      if (rating === 'again') intervalDays = 10 * MINUTE / DAY;
      else if (!previous || previous.rating === 'again') intervalDays = rating === 'hard' ? 0.5 : rating === 'good' ? 1 : 3;
      else if (rating === 'hard') intervalDays = clamp(previous.intervalDays * 0.8, 0.5, 60);
      else if (!previous.due) return previous; // cramming does not postpone a scheduled recall
      else intervalDays = clamp(previous.intervalDays * (rating === 'easy' ? 2.8 : 1.9), 1, 120);
      const row = { rating, intervalDays, dueAt: now + Math.round(intervalDays * DAY), reviewedAt: now, lapses: (previous?.lapses || 0) + (rating === 'again' ? 1 : 0) };
      cards[cardKey(word)] = row;
      // Keep one independent record per word; level buckets separate the vocabulary and limit sync payloads.
      store.setItem(bucket(word), JSON.stringify({ version: 1, cards }));
      return { ...row, due: false };
    }
    return { get, due, record };
  }

  function practiceStats(rows) {
    let completed = 0, correct = 0;
    for (const row of rows) {
      if (String(row.done) !== '1') continue;
      completed++;
      if (String(row.correct) === 'true') correct++;
    }
    return { total: rows.length, completed, correct, wrong: completed - correct, percent: rows.length ? Math.round(completed / rows.length * 100) : 0, accuracy: completed ? Math.round(correct / completed * 100) : 0 };
  }

  function answerIndex(question) {
    const options=Array.isArray(question?.options)?question.options:[];
    const value=question?.answerIndex??question?.answer;
    const normalized=String(value??'').trim();
    let index=Number.isInteger(value)?value:/^\d+$/.test(normalized)?Number(normalized):/^[A-E]$/i.test(normalized)?normalized.toUpperCase().charCodeAt(0)-65:options.findIndex(x=>String(x).normalize('NFC').trim().toLocaleLowerCase('de')===normalized.normalize('NFC').toLocaleLowerCase('de'));
    return Number.isInteger(index)&&index>=0&&index<options.length?index:-1;
  }
  function examOptionCount(goal, kind='exam') { return kind==='exam'&&goal?.type==='ydt'?5:4; }
  function normalizeQuizQuestion(item, count=4) {
    if(!item||typeof item!=='object')return null;
    const options=Array.isArray(item.options)?item.options.map(x=>String(x?.text??x?.label??x).trim()):[];
    const question=String(item.question||item.prompt||'').trim();
    const answer=answerIndex({options,answer:item.answerIndex??item.answer??item.correct_index??item.correctIndex??item.correctAnswer});
    const key=x=>String(x).normalize('NFKC').trim().toLocaleLowerCase('de').replace(/\s+/g,' ');
    return question&&options.length===count&&options.every(Boolean)&&new Set(options.map(key)).size===count&&answer>=0?{...item,question,options,answer,answerIndex:answer}:null;
  }
  function attemptSummary(attempts) {
    const answers=(attempts||[]).filter(x=>!x.exam&&!x.planTask&&typeof x.ok==='boolean'&&x.total===undefined);
    return {total:answers.length,correct:answers.filter(x=>x.ok).length};
  }
  function adaptiveStats(questions, selected={}) {
    return practiceStats((questions||[]).map((q,i)=>({done:selected[i]===undefined?'0':'1',correct:String(answerIndex(q)>=0&&Number(selected[i])===answerIndex(q))})));
  }

  function routeFor(page, lessonId) {
    if (page === 'lesson' && /^[\w-]+$/.test(lessonId || '')) return `#lessons/${lessonId}`;
    if (page === 'lesson-end') return '#lessons';
    return PAGES.includes(page) ? `#${page}` : null;
  }
  function parseRoute(hash) {
    if (!hash || hash === '#') return { page: 'home' };
    const match = /^#([a-z]+)(?:\/([\w-]+))?$/.exec(hash);
    if (!match || !PAGES.includes(match[1]) || (match[2] && match[1] !== 'lessons')) return null;
    return match[2] ? { page: 'lesson', lessonId: match[2] } : { page: match[1] };
  }

  function closedQuestion(value,reply='') {
    if(value?.kind!=='translation'||typeof value.prompt!=='string'||!Array.isArray(value.answers))return null;
    const prompt=bounded(value.prompt,240),answers=value.answers.filter(x=>typeof x==='string').map(x=>bounded(x,100)).filter(Boolean).slice(0,5);
    return prompt&&answers.length&&reply.includes(prompt)?{kind:'translation',prompt,answers}:null;
  }
  const recallKey=v=>String(v||'').normalize('NFKC').toLocaleLowerCase('de').replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
  const equivalents=[
    ['ein wasser bitte','ich hätte gern ein wasser','ich möchte ein wasser bitte','ich möchte ein wasser','ich hätte gern ein wasser bitte','ein glas wasser bitte','bitte ein glas wasser','ich möchte bitte ein wasser','ich möchte ein glas wasser bitte','ein wasser bitte schön'],
    ['einen kaffee bitte','eine tasse kaffee bitte','ich möchte einen kaffee bitte','ich hätte gern einen kaffee','einen kaffee hätte ich gern'],
    ['einen tee bitte','eine tasse tee bitte','ich möchte einen tee bitte','ich hätte gern einen tee'],
    ['guten morgen papa','guten morgen vater','guten morgen papi','morgen papa'],
    ['du wohnst hier','hier wohnst du'],['wir spielen heute','heute spielen wir']
  ];
  const phrase=v=>recallKey(v).replace(/[,،]/g,' ').replace(/\s+/g,' ').trim();
  function checkTranslation(pending,message){
    if(!pending||!message||/\?|ipucu|anlamı|neden|açıkla|bilmiyorum|yardım/i.test(message)||message.length>100)return null;
    if(pending.kind==='order'&&Number.isInteger(pending.item)&&pending.item>=0&&pending.item<3&&globalThis.MayaCafe){
      const result=globalThis.MayaCafe.assess(message,pending.item,pending.requireArticle);
      return result==='correct'?'correct':result==='unclear'?null:'unmatched';
    }
    const key=recallKey(message);
    if(pending.answers.some(x=>recallKey(x)===key))return 'correct';
    if(!pending.exact&&equivalents.some(group=>group.includes(phrase(message))&&pending.answers.some(a=>group.includes(phrase(a)))))return 'correct';
    return 'unmatched';
  }
  function cleanTurns(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(x => typeof x?.question === 'string' && typeof x?.reply === 'string')
      .map(x => ({ question: bounded(x.question, 600), reply: bounded(x.reply, 3000), ...(closedQuestion(x.pendingQuestion,x.reply)?{pendingQuestion:closedQuestion(x.pendingQuestion,x.reply)}:{}) }))
      .filter(x => x.question && x.reply).slice(-12);
  }
  function loadChat(store) { return cleanTurns(read(store, CHAT_KEY, [])); }
  function saveChat(store, turns) { const clean = cleanTurns(turns); store.setItem(CHAT_KEY, JSON.stringify(clean)); return clean; }
  function chatContext(turns, limit = 8, budget = 1000) {
    const result = [];
    let used = 0;
    for (const turn of cleanTurns(turns).slice(-limit).reverse()) {
      const row = { question: bounded(turn.question, 160), reply: bounded(turn.reply, 220) };
      const size = JSON.stringify(row).length;
      if (used + size > budget) break;
      used += size;
      result.unshift(row);
    }
    return result;
  }

  const core = { createWordReview, practiceStats, answerIndex, examOptionCount, normalizeQuizQuestion, attemptSummary, adaptiveStats, routeFor, parseRoute, loadChat, saveChat, chatContext, closedQuestion, checkTranslation, CHAT_KEY, PRIMARY, DEFAULT_SHORTCUTS, shortcuts, selectedRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  root.MayaCore = Object.freeze(core);
})(typeof window !== 'undefined' ? window : globalThis);
