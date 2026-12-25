/* Maya Launch Polish UI: guest mini-demo, password help, hash routing,
   FSRS insights & balanced session planner, flashcard ratings, practice progress,
   and persistent chat history. */
(() => {
  'use strict';

  const ROUTABLE_PAGES = ['home', 'lessons', 'program', 'placement', 'words', 'grammar', 'practice', 'exam', 'writing', 'progress'];
  const CHAT_KEY = 'maya-chat-history-v1';
  const DEMO_CARDS = [
    { de: 'Hallo!', tr: 'Merhaba!', ex: 'Hallo, ich heiße Deniz.', exTr: 'Merhaba, benim adım Deniz.' },
    { de: 'Danke schön!', tr: 'Çok teşekkür ederim!', ex: 'Danke schön für deine Hilfe.', exTr: 'Yardımın için çok teşekkür ederim.' },
    { de: 'Wie geht’s?', tr: 'Nasılsın?', ex: 'Hallo! Wie geht’s dir heute?', exTr: 'Merhaba! Bugün nasılsın?' }
  ];
  const MODE_LABELS = {
    review: 'Tekrar',
    remediate: 'Temel güçlendirme',
    teach: 'Yeni konu',
    practice: 'Pekiştirme',
    assessment: 'Değerlendirme'
  };
  const SKILL_LABELS = {
    grammar: 'Gramer',
    vocabulary: 'Kelime',
    reading: 'Okuma',
    listening: 'Dinleme',
    writing: 'Yazma',
    speaking: 'Konuşma',
    general: 'Genel'
  };

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function speakDe(text) {
    if (!('speechSynthesis' in window) || !text) return false;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.92;
      const v = speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith('de'));
      if (v) u.voice = v;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      return true;
    } catch { return false; }
  }

  function currentPage() {
    return document.querySelector('#nav [aria-current="page"]')?.dataset.page
      || (location.hash.slice(1).split('/')[0] || 'home');
  }

  function getStore() {
    return window.deutschaiStore || window.localStorage;
  }

  function safeJson(key, fallback) {
    try { return JSON.parse(getStore().getItem(key) || 'null') ?? fallback; } catch { return fallback; }
  }

  /* 1. Interactive Guest Mini-Demo (try Maya before signup!) */
  function openGuestDemo() {
    document.getElementById('maya-guest-demo')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'maya-guest-demo';
    dialog.className = 'maya-modal';
    let index = 0;
    let flipped = false;
    let stage = 'cards'; // cards | quiz | done
    let quizPicked = null;

    const render = () => {
      if (stage === 'cards') {
        const card = DEMO_CARDS[index];
        dialog.innerHTML = `<header><div><small>MAYA · HIZLI DENEME (${index + 1}/${DEMO_CARDS.length})</small><h2>İlk 3 Almanca kartın</h2></div><button type="button" class="maya-modal-close" aria-label="Kapat">×</button></header>`
          + `<button type="button" class="maya-demo-card" id="maya-demo-flip">`
          + `<strong lang="${flipped ? 'tr' : 'de'}">${esc(flipped ? card.tr : card.de)}</strong>`
          + (flipped ? `<span lang="de">${esc(card.ex)}</span><small>${esc(card.exTr)}</small>` : '<small>Anlamını ve örnek cümleyi görmek için dokun</small>')
          + `</button>`
          + `<div class="maya-demo-actions">`
          + `<button type="button" id="maya-demo-listen">Dinle</button>`
          + `<button type="button" class="is-primary" id="maya-demo-next">${index < DEMO_CARDS.length - 1 ? 'Sonraki kart →' : 'Mini testi dene →'}</button>`
          + `</div>`;
        dialog.querySelector('#maya-demo-flip').onclick = () => { flipped = !flipped; render(); };
        dialog.querySelector('#maya-demo-listen').onclick = () => {
          if (!speakDe(flipped ? card.ex : card.de)) {
            dialog.querySelector('#maya-demo-listen').textContent = 'Ses desteklenmiyor';
          }
        };
        dialog.querySelector('#maya-demo-next').onclick = () => {
          if (index < DEMO_CARDS.length - 1) { index++; flipped = false; }
          else { stage = 'quiz'; }
          render();
        };
      } else if (stage === 'quiz') {
        const options = [
          { text: 'Danke schön!', ok: true },
          { text: 'Bis bald!', ok: false },
          { text: 'Guten Morgen!', ok: false }
        ];
        dialog.innerHTML = `<header><div><small>MAYA · HIZLI TEST</small><h2>“Çok teşekkür ederim!” nasıl denir?</h2></div><button type="button" class="maya-modal-close" aria-label="Kapat">×</button></header>`
          + `<div class="maya-demo-quiz">${options.map((o, i) => `<button type="button" data-i="${i}" class="${quizPicked === i ? (o.ok ? 'is-ok' : 'is-no') : (quizPicked !== null && o.ok ? 'is-ok' : '')}" lang="de">${esc(o.text)}</button>`).join('')}</div>`
          + (quizPicked !== null ? `<p style="font-size:13px;margin:12px 0 0;color:${options[quizPicked].ok ? '#6ee7b7' : '#fda4af'}">${options[quizPicked].ok ? 'Harika! İlk kelimelerini bile hatırladın.' : 'Doğru cevap: “Danke schön!” — Maya tam böyle tekrarlarla öğretir.'}</p>` : '')
          + `<div class="maya-demo-actions"><button type="button" id="maya-demo-back">← Kartlar</button><button type="button" class="is-primary" id="maya-demo-signup">Ücretsiz hesap aç</button></div>`;
        dialog.querySelectorAll('[data-i]').forEach(btn => {
          btn.onclick = () => { quizPicked = Number(btn.dataset.i); render(); };
        });
        dialog.querySelector('#maya-demo-back').onclick = () => { stage = 'cards'; index = 0; flipped = false; render(); };
        dialog.querySelector('#maya-demo-signup').onclick = () => {
          dialog.close();
          dialog.remove();
          document.getElementById('da-switch-mode')?.click();
        };
      }
      dialog.querySelector('.maya-modal-close').onclick = () => { dialog.close(); dialog.remove(); };
    };

    document.body.append(dialog);
    dialog.addEventListener('cancel', () => dialog.remove());
    render();
    dialog.showModal();
  }

  /* 2. Honest Password Recovery Guidance Dialog */
  function openPasswordHelp() {
    document.getElementById('maya-password-help')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'maya-password-help';
    dialog.className = 'maya-modal';
    dialog.innerHTML = `<header><div><small>MAYA · HESAP DESTEĞİ</small><h2>Şifreni mi unuttun?</h2></div><button type="button" class="maya-modal-close" aria-label="Kapat">×</button></header>`
      + `<p style="font-size:14px;line-height:1.6;color:#d8d0f2;margin:0 0 12px">Otomatik e-posta ile sıfırlama henüz aktif değil. Hesabına erişemiyorsan kullanıcı adınla birlikte Maya yöneticisiyle iletişime geçebilirsin; parolan güvenle yenilenir.</p>`
      + `<p style="font-size:12px;line-height:1.5;color:#afa6cc;margin:0 0 14px">Güvenlik nedeniyle sohbetlerde veya herkese açık alanlarda şifre paylaşma.</p>`
      + `<div class="maya-demo-actions"><button type="button" class="is-primary" id="maya-pw-ok">Anladım</button></div>`;
    document.body.append(dialog);
    const close = () => { dialog.close(); dialog.remove(); };
    dialog.querySelector('.maya-modal-close').onclick = close;
    dialog.querySelector('#maya-pw-ok').onclick = close;
    dialog.addEventListener('cancel', () => dialog.remove());
    dialog.showModal();
  }

  /* 3. Hash Routing (Back/Forward button + refresh preserves active page) */
  let routingReady = false;
  function setupHashRouting() {
    if (routingReady || typeof window.setPage !== 'function') return;
    routingReady = true;
    const origSetPage = window.setPage;
    let syncingFromHash = false;

    window.setPage = function (p) {
      const next = p === 'ai' ? 'live' : p;
      const result = origSetPage.apply(this, arguments);
      if (!syncingFromHash && ROUTABLE_PAGES.includes(next)) {
        const target = '#' + next;
        if (location.hash !== target) {
          try { history.pushState({ mayaPage: next }, '', target); } catch { location.hash = next; }
        }
      }
      return result;
    };

    const applyHash = () => {
      const raw = location.hash.slice(1).split('/')[0];
      if (!ROUTABLE_PAGES.includes(raw) || raw === currentPage()) return;
      syncingFromHash = true;
      try { origSetPage(raw); } finally { syncingFromHash = false; }
    };

    window.addEventListener('hashchange', applyHash);
    window.addEventListener('popstate', applyHash);

    // Restore initial hash after auth initializes.
    const initial = location.hash.slice(1).split('/')[0];
    if (ROUTABLE_PAGES.includes(initial) && initial !== 'home') {
      setTimeout(applyHash, 180);
    }
  }

  /* 4. FSRS Insights, Level Readiness, Recommended Session & Live AI Usage */
  let usageCache = null;
  let usageInflight = false;

  async function loadUsage() {
    if (usageCache && Date.now() - usageCache.at < 60_000) return usageCache.data;
    if (usageInflight || !window.DeutschAI?.ready || typeof window.DeutschAI?.api !== 'function') return null;
    usageInflight = true;
    try {
      const data = await window.DeutschAI.api('/ai/usage');
      usageCache = { at: Date.now(), data };
      return data;
    } catch { return null; }
    finally { usageInflight = false; }
  }

  function renderSmartPanel() {
    const page = currentPage();
    if (page !== 'home' && page !== 'progress') return;
    const view = document.getElementById('view');
    if (!view || !window.DilLearningEngine?.create || !window.DilCurriculum?.recommendSession) return;
    if (view.querySelector('#maya-smart-panel')) return;

    const appState = safeJson('deutschai-online-v1', {});
    const level = appState.level || 'A1';
    const goal = safeJson('deutschai-learning-goal-v1', null);
    const minutes = Math.max(10, Math.min(90, Number(appState.daily || goal?.dailyMinutes || 20)));
    const engine = window.DilLearningEngine.create(getStore());
    const summary = engine.summary(level);
    const session = window.DilCurriculum.recommendSession({
      language: 'de',
      level,
      evidence: summary.topics,
      goal,
      minutes
    });
    const r = session.readiness;
    const dueCount = summary.topics.filter(t => t.due).length;
    const leechCount = (summary.leeches || []).length;

    const panel = document.createElement('section');
    panel.id = 'maya-smart-panel';
    panel.className = 'maya-smart-panel';
    panel.innerHTML = `<div class="maya-smart-head"><div><small>AKILLI ÖĞRENME MOTORU</small><h3>${esc(level)} hazırlığın ve bugünkü önerin</h3></div><span class="badge">${esc(session.totalMinutes)} dk plan</span></div>`
      + `<div class="maya-smart-metrics">`
      + `<div class="maya-smart-metric"><strong>${r.readinessPercent}%</strong><span>${esc(level)}${r.nextLevel ? ' → ' + esc(r.nextLevel) : ''} hazırlık</span></div>`
      + `<div class="maya-smart-metric"><strong>${summary.retentionEstimate === null ? '—' : summary.retentionEstimate + '%'}</strong><span>Akılda kalma tahmini</span></div>`
      + `<div class="maya-smart-metric"><strong>${dueCount}</strong><span>Tekrarı gelen konu</span></div>`
      + `<div class="maya-smart-metric"><strong>${leechCount}</strong><span>Zorlanılan konu</span></div>`
      + `</div>`
      + `<div class="maya-readiness-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.readinessPercent}"><i style="width:${r.readinessPercent}%"></i></div>`
      + `<div class="maya-session-steps">${session.steps.map(step => `<div class="maya-session-step"><div><b>${esc(step.topic)}</b><small>${esc(MODE_LABELS[step.mode] || step.mode)} · ${esc(SKILL_LABELS[step.skill] || step.skill)} · ${esc(step.minutes)} dk</small></div><button type="button" data-launch-route="${esc(step.route)}">Başla →</button></div>`).join('')}</div>`
      + `<div class="maya-usage-row" id="maya-usage-slot" hidden></div>`;

    panel.querySelectorAll('[data-launch-route]').forEach(btn => {
      btn.onclick = () => window.setPage?.(btn.dataset.launchRoute);
    });

    if (page === 'home') {
      const overview = view.querySelector('.maya-overview');
      if (overview) overview.appendChild(panel);
      else view.appendChild(panel);
    } else {
      view.appendChild(panel);
    }

    if (window.DeutschAI?.ready) {
      void loadUsage().then(data => {
        const slot = panel.querySelector('#maya-usage-slot');
        if (!slot || !data || !slot.isConnected) return;
        const pct = Math.min(100, Math.round((Number(data.todayTokens) || 0) / Math.max(1, Number(data.dailyTokenBudget) || 120000) * 100));
        slot.hidden = false;
        slot.innerHTML = `<span>Günlük AI kullanımı: <strong>${pct}%</strong> (${Number(data.todayTokens || 0).toLocaleString('tr-TR')} token)</span><div class="maya-readiness-bar"><i style="width:${pct}%"></i></div>`;
      });
    }
  }

  /* 5. Flashcard FSRS Rating Bar on words page */
  let cardShownAt = Date.now();
  function enhanceFlashcards() {
    if (currentPage() !== 'words') return;
    const view = document.getElementById('view');
    const controls = view?.querySelector('.flash-controls');
    if (!controls || view.querySelector('.maya-fsrs-ratings')) return;
    const listenBtn = controls.querySelector('[data-vocab]');
    if (!listenBtn) return; // Only show ratings once the answer side is flipped open!
    const vocabIndex = Number(listenBtn.dataset.vocab);
    const appState = safeJson('deutschai-online-v1', {});
    const level = appState.level || 'A1';
    cardShownAt = cardShownAt || Date.now();

    const bar = document.createElement('div');
    bar.className = 'maya-fsrs-ratings';
    bar.innerHTML = [
      ['again', 'Unuttum', 'Bugün tekrar', false, 18000],
      ['hard', 'Zor', 'Kısa aralık', true, 16000],
      ['good', 'İyi', 'Normal aralık', true, 6000],
      ['easy', 'Kolay', 'Uzun aralık', true, 2500]
    ].map(([id, label, hint]) => `<button type="button" class="rate-${id}" data-rate="${id}"><span>${label}</span><small>${hint}</small></button>`).join('');

    const feedback = document.createElement('div');
    feedback.className = 'maya-fsrs-feedback';
    feedback.setAttribute('aria-live', 'polite');

    bar.querySelectorAll('[data-rate]').forEach(btn => {
      btn.onclick = () => {
        const rate = btn.dataset.rate;
        const ok = rate !== 'again';
        const responseMs = Math.max(500, Math.min(30000, Date.now() - cardShownAt));
        const adjustedMs = rate === 'easy' ? 2500 : rate === 'hard' ? 19000 : responseMs;
        if (window.DilLearningEngine?.create) {
          const engine = window.DilLearningEngine.create(getStore());
          engine.record({
            id: `card-${vocabIndex}-${Date.now()}`,
            questionKey: `vocab-${vocabIndex}-${new Date().toISOString().slice(0, 10)}`,
            nodeId: `de:${level.toLowerCase()}-vocab`,
            topic: `${level} kelime tekrar`,
            level,
            skill: 'vocabulary',
            correct: ok,
            assisted: rate === 'hard',
            responseMs: adjustedMs
          });
          const s = engine.summary(level).topics.find(t => t.nodeId === `de:${level.toLowerCase()}-vocab`);
          feedback.textContent = ok
            ? `Kaydedildi · sonraki tekrar yaklaşık ${s?.intervalDays ?? 1} gün sonra.`
            : 'Kaydedildi · bu kelime yakında tekrar karşına çıkacak.';
        }
        cardShownAt = Date.now();
        bar.querySelectorAll('button').forEach(b => { b.disabled = true; });
      };
    });

    controls.after(bar, feedback);
  }

  /* 6. Practice Progress Bar + End Summary + "Maya nedenini açıklasın" */
  function enhancePractice() {
    if (currentPage() !== 'practice') return;
    const list = document.getElementById('questions');
    if (!list) return;
    const cards = [...list.querySelectorAll('.question')];
    if (!cards.length) return;

    let bar = document.getElementById('maya-practice-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'maya-practice-bar';
      bar.className = 'maya-practice-bar';
      list.before(bar);
    }

    const doneCards = cards.filter(c => c.dataset.done === '1');
    const correctCards = doneCards.filter(c => c.querySelector('.option.right') || c.querySelector('.feedback')?.textContent?.includes('Doğru'));
    const pct = Math.round((doneCards.length / cards.length) * 100);
    bar.innerHTML = `<div class="maya-practice-bar-top"><span>İlerleme: ${doneCards.length} / ${cards.length} soru</span><span>${correctCards.length} doğru</span></div><div class="maya-readiness-bar"><i style="width:${pct}%"></i></div>`;

    // Add "Maya nedenini açıklasın" helper on answered wrong cards when logged in.
    for (const card of doneCards) {
      if (card.querySelector('.maya-explain-btn') || !card.querySelector('.option.wrong')) continue;
      if (!window.DeutschAI?.ready || !window.deutschaiWeb?.geminiTutor) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'maya-explain-btn';
      btn.textContent = 'Maya neden yanlış açıklasın';
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = 'Maya açıklıyor…';
        try {
          const promptText = card.querySelector('p')?.textContent || '';
          const answerText = card.querySelector('.option.right')?.textContent || '';
          const pickedText = card.querySelector('.option.wrong')?.textContent || '';
          const appState = safeJson('deutschai-online-v1', {});
          const res = await window.deutschaiWeb.geminiTutor({
            task: 'chat',
            profile: { level: appState.level || 'A1' },
            text: `Öğrenci şu Almanca soruda "${pickedText}" seçti ama doğru cevap "${answerText}". Soru: "${promptText}". Neden yanlış olduğunu 2-3 kısa Türkçe cümleyle açıkla.`
          });
          const box = document.createElement('div');
          box.className = 'maya-explain-box';
          box.textContent = String(res?.reply || 'Açıklama alınamadı.');
          btn.after(box);
          btn.remove();
        } catch {
          btn.disabled = false;
          btn.textContent = 'Tekrar dene: Maya açıklasın';
        }
      };
      card.append(btn);
    }

    if (doneCards.length === cards.length && !document.getElementById('maya-practice-summary')) {
      const box = document.createElement('div');
      box.id = 'maya-practice-summary';
      box.className = 'maya-practice-summary';
      const acc = Math.round((correctCards.length / cards.length) * 100);
      box.innerHTML = `<strong>Set tamamlandı! %${acc} başarı (${correctCards.length}/${cards.length})</strong><span style="font-size:13px">${acc >= 80 ? 'Harika gidiyorsun — bir sonraki konuya hazırsın.' : 'Zorlandığın sorular tekrar sırasına eklendi.'}</span>`;
      list.after(box);
    }
  }

  /* 7. Persistent Maya Overview Chat History */
  let chatBooted = false;
  function setupChatPersistence() {
    if (chatBooted) return;
    const log = document.querySelector('.maya-chat-log');
    if (!log) return;
    chatBooted = true;
    const saved = safeJson(CHAT_KEY, []);
    if (Array.isArray(saved) && saved.length && !log.childElementCount) {
      for (const entry of saved.slice(-8)) {
        if (!entry?.speaker || !entry?.text) continue;
        const p = document.createElement('p');
        const strong = document.createElement('strong');
        strong.textContent = entry.speaker;
        p.append(strong, document.createTextNode(entry.text));
        log.append(p);
      }
      log.hidden = false;
    }
    const saveLog = () => {
      const items = [...log.querySelectorAll('p')].map(p => ({
        speaker: p.querySelector('strong')?.textContent || '',
        text: (p.textContent || '').replace(p.querySelector('strong')?.textContent || '', '').trim()
      })).filter(x => x.speaker && x.text).slice(-10);
      try { getStore().setItem(CHAT_KEY, JSON.stringify(items)); } catch {}
    };
    new MutationObserver(saveLog).observe(log, { childList: true });
  }

  function tick() {
    setupHashRouting();
    renderSmartPanel();
    enhanceFlashcards();
    enhancePractice();
    setupChatPersistence();
  }

  window.MayaLaunchUI = { openGuestDemo, openPasswordHelp, refresh: tick };

  document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view');
    if (view) {
      new MutationObserver(() => queueMicrotask(tick)).observe(view, { childList: true, subtree: true });
    }
    setTimeout(tick, 220);
  });
})();
