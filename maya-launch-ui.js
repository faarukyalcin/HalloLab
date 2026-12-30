/* Maya Launch Polish UI: guest mini-demo, password help, hash routing,
   FSRS insights & balanced session planner, flashcard ratings, practice progress,
   and persistent chat history. */
(() => {
  'use strict';

  const core = window.MayaCore;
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

  function currentPage() { return window.mayaRouteState?.().page || 'home'; }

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
          const switcher=document.getElementById('da-switch-mode');
          if(switcher?.textContent.includes('Yeni hesap'))switcher.click();
        };
      }
      dialog.querySelector('.maya-modal-close').onclick = () => { dialog.close(); dialog.remove(); };
    };

    document.body.append(dialog);
    dialog.addEventListener('cancel', () => dialog.remove());
    render();
    dialog.showModal();
  }

  /* 2. One-time recovery code (no email provider or AI request required). */
  function openRecoveryDialog(create=false) {
    document.getElementById('maya-password-help')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'maya-password-help';
    dialog.className = 'maya-modal';
    dialog.innerHTML = `<header><div><small>MAYA · HESAP GÜVENLİĞİ</small><h2>${create?'Kurtarma kodu oluştur':'Şifreni sıfırla'}</h2></div><button type="button" class="maya-modal-close" aria-label="Kapat">×</button></header>`
      + (create?'<p>Mevcut şifrenle tek kullanımlık kurtarma kodu oluşturabilirsin. Yeni kod önceki kodu geçersiz kılar. Kodu güvenli bir yerde sakla.</p>':'<p>Daha önce profilinden aldığın tek kullanımlık kurtarma koduyla hesabına yeniden eriş. Kodun yoksa Maya yöneticisinden yardım iste.</p>')
      + `<form class="maya-recovery-form">${create?'':'<label>Kullanıcı adı<input name="username" autocomplete="username" required minlength="3" maxlength="32"></label><label>Kurtarma kodu<input name="code" autocomplete="off" required minlength="32" maxlength="32" spellcheck="false"></label>'}<label>${create?'Mevcut şifren':'Yeni şifren'}<input type="password" name="password" autocomplete="${create?'current-password':'new-password'}" required minlength="10" maxlength="128"></label><p role="status" class="maya-recovery-status"></p><div class="maya-demo-actions"><button type="submit" class="is-primary">${create?'Kodu oluştur / yenile':'Şifremi değiştir'}</button></div></form><div class="maya-recovery-result" hidden></div>`;
    document.body.append(dialog);
    let busy=false;
    const form=dialog.querySelector('form'),status=dialog.querySelector('.maya-recovery-status'),result=dialog.querySelector('.maya-recovery-result');
    const close = () => { if(!busy){dialog.close();dialog.remove();} };
    dialog.querySelector('.maya-modal-close').onclick = close;
    dialog.addEventListener('cancel', event=>{event.preventDefault();close();});
    form.onsubmit=async event=>{
      event.preventDefault();if(busy)return;
      busy=true;form.querySelector('button').disabled=true;status.textContent='İşlem yapılıyor…';
      try{
        const payload=Object.fromEntries(new FormData(form));
        const data=await window.DeutschAI.api(create?'/auth/recovery-code':'/auth/recover',{method:'POST',body:JSON.stringify(payload)});
        form.reset();form.hidden=true;result.hidden=false;
        if(create){const label=document.createElement('p');label.textContent='Bu kod yalnızca şimdi gösterilir. Kimseyle paylaşma.';const code=document.createElement('output');code.className='maya-recovery-code';code.textContent=String(data.code||'');result.append(label,code);}
        else result.textContent='Şifren değiştirildi. Artık yeni şifrenle giriş yapabilirsin. Eski oturumların kapatıldı.';
      }catch(error){status.textContent=String(error?.message||'İşlem tamamlanamadı. Tekrar dene.');}
      finally{busy=false;form.querySelector('button').disabled=false;}
    };
    dialog.showModal();
  }
  function openPasswordHelp(){openRecoveryDialog(false);}

  /* 3. Hash Routing (Back/Forward button + refresh preserves active page) */
  let routingReady = false;
  function setupHashRouting() {
    if (routingReady || !core || typeof window.setPage !== 'function' || typeof window.openLesson !== 'function') return;
    routingReady = true;
    const origSetPage = window.setPage, origOpenLesson = window.openLesson;
    let restoring = false;
    function stateRoute() { const state = window.mayaRouteState?.() || {page:'home'}; return core.routeFor(state.page,state.lessonId); }
    function commit(before) {
      const next=stateRoute(); if(restoring||!next||before===next||location.hash===next)return;
      history.pushState({mayaRoute:next},'',next);
    }
    window.setPage=function(...args){const before=stateRoute();const result=origSetPage.apply(this,args);commit(before);return result;};
    window.openLesson=function(...args){const before=stateRoute();const result=origOpenLesson.apply(this,args);commit(before);return result;};
    function applyHash() {
      const route=core.parseRoute(location.hash);
      const valid=route && (route.page!=='lesson'||window.mayaLessonExists?.(route.lessonId));
      const target=valid?route:{page:'home'};
      if(!valid){history.replaceState(null,'','#home');}
      if(stateRoute()===core.routeFor(target.page,target.lessonId))return;
      restoring=true;
      try{if(target.page==='lesson')origOpenLesson(target.lessonId);else origSetPage(target.page);}finally{restoring=false;}
    }
    window.addEventListener('hashchange',applyHash);
    window.addEventListener('popstate',applyHash);
    if(!location.hash)history.replaceState(null,'','#home');
    applyHash();
  }

  /* 4. FSRS Insights, Level Readiness, Recommended Session & Live AI Usage */
  const apiCache = new Map();
  function cachedApi(path) {
    const owner=window.DeutschAI?.user?.id;
    if(!owner||!window.DeutschAI?.ready)return Promise.resolve(null);
    const key=owner+'|'+path, cached=apiCache.get(key);
    if(cached&&Date.now()-cached.at<60000)return cached.promise;
    const promise=window.DeutschAI.api(path).then(data=>window.DeutschAI?.user?.id===owner?data:null).catch(()=>null);
    apiCache.set(key,{at:Date.now(),promise});
    return promise;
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
    panel.innerHTML = `<div class="maya-smart-head"><div><small>AKILLI ÖĞRENME MOTORU</small><h3>${esc(level)} hazırlığın ve bugünkü önerin</h3></div><span class="badge">Önerilen oturum · ${esc(session.totalMinutes)} dk</span></div>`
      + `<div class="maya-smart-metrics">`
      + `<div class="maya-smart-metric"><strong>${r.readinessPercent}%</strong><span>${esc(level)}${r.nextLevel ? ' → ' + esc(r.nextLevel) : ''} hazırlık</span></div>`
      + `<div class="maya-smart-metric"><strong>${summary.retentionEstimate === null ? '—' : summary.retentionEstimate + '%'}</strong><span>Akılda kalma tahmini</span></div>`
      + `<div class="maya-smart-metric"><strong>${dueCount}</strong><span>Tekrarı gelen konu</span></div>`
      + `<div class="maya-smart-metric"><strong>${leechCount}</strong><span>Zorlanılan konu</span></div>`
      + `</div>`
      + `<div class="maya-readiness-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.readinessPercent}"><i style="width:${r.readinessPercent}%"></i></div>`
      + `<div class="maya-session-steps">${session.steps.map(step => `<div class="maya-session-step"><div><b>${esc(step.topic)}</b><small>${esc(MODE_LABELS[step.mode] || step.mode)} · ${esc(SKILL_LABELS[step.skill] || step.skill)} · ${esc(step.minutes)} dk</small></div><button type="button" data-launch-route="${esc(step.route)}">Başla →</button></div>`).join('')}</div>`
      + `<div class="maya-usage-row" id="maya-usage-slot" hidden></div><p class="muted" id="maya-cloud-insights" hidden></p>`;

    const orders=window.MayaCafe.summary(getStore()).filter(x=>x.ready);
    if(orders.length){
      const steps=panel.querySelector('.maya-session-steps');
      steps.insertAdjacentHTML('afterbegin','<div class="maya-session-step"><div><b>Kafe tekrarı</b><small>'+orders.length+' sipariş · Yazma</small></div><button type="button" data-cafe-review>Başla →</button></div>');
      steps.querySelector('[data-cafe-review]').onclick=()=>window.mayaReviewCafe();
    }
    panel.querySelectorAll('[data-launch-route]').forEach(btn => {
      btn.onclick = () => window.setPage?.(btn.dataset.launchRoute);
    });

    if (page === 'home') {
      const slot = view.querySelector('[data-home-extras]');
      (slot || view).appendChild(panel);
    } else {
      view.appendChild(panel);
    }

    if (window.DeutschAI?.ready) {
      void cachedApi('/ai/usage').then(data => {
        const slot = panel.querySelector('#maya-usage-slot');
        if (!slot || !data || !slot.isConnected) return;
        const pct = Math.min(100, Math.round((Number(data.todayTokens) || 0) / Math.max(1, Number(data.dailyTokenBudget) || 120000) * 100));
        slot.hidden = false;
        slot.innerHTML = `<span>Günlük AI kullanımı: <strong>${pct}%</strong> (${Number(data.todayTokens || 0).toLocaleString('tr-TR')} token)</span><div class="maya-readiness-bar"><i style="width:${pct}%"></i></div>`;
      });
      if(page==='progress')void cachedApi('/learning/insights').then(data=>{
        const slot=panel.querySelector('#maya-cloud-insights');if(!slot?.isConnected||!data)return;
        slot.hidden=false;
        slot.textContent=`Buluta kayıtlı: ${Number(data.totalTopics)||0} konu · ${Number(data.dueCount)||0} tekrar · ${Number(data.leechCount)||0} zorlanılan konu`;
      });
    }
  }

  /* 5. The native word page renders maya-fsrs-ratings and records per-word reviews. */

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
    const correctCards = doneCards.filter(c => c.dataset.correct === 'true');
    const stats=core.practiceStats(cards.map(c=>c.dataset));
    const pct=stats.percent;
    const signature=[stats.total,stats.completed,stats.correct].join(':');
    if(bar.dataset.signature!==signature){bar.dataset.signature=signature;bar.innerHTML = `<div class="maya-practice-bar-top"><span>İlerleme: ${doneCards.length} / ${cards.length} soru</span><span>${correctCards.length} doğru</span></div><div class="maya-readiness-bar"><i style="width:${pct}%"></i></div>`;}

    // Add "Maya nedenini açıklasın" helper on answered wrong cards when logged in.
    for (const card of doneCards) {
      if(card.dataset.correct!=='false'||card.querySelector('.maya-explain-btn,.maya-explain-box'))continue;
      if (!window.DeutschAI?.ready || !window.deutschaiWeb?.geminiTutor) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'maya-explain-btn';
      btn.textContent = 'Maya neden yanlış açıklasın';
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = 'Maya açıklıyor…';
        try {
          const question=(window.deutschaiPracticeItems?.()||[]).find(q=>q.id===card.dataset.exercise);
          const promptText=question?.prompt||card.querySelector('p')?.textContent||'';
          const answerText=question?.answer||card.querySelector('.option.correct')?.textContent||'';
          const pickedText=card.querySelector('.option.wrong')?.textContent||[...card.querySelectorAll('.study-order-answer [data-token]')].map(n=>n.textContent).join(' ');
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

    const existing=document.getElementById('maya-practice-summary');
    if(existing&&stats.completed!==stats.total)existing.remove();
    if (stats.completed === stats.total && !existing) {
      const box = document.createElement('div');
      box.id = 'maya-practice-summary';
      box.className = 'maya-practice-summary';
      const acc=stats.accuracy;
      box.innerHTML = `<strong>Set tamamlandı! %${acc} başarı (${correctCards.length}/${cards.length})</strong><span style="font-size:13px">${acc >= 80 ? 'Harika gidiyorsun — bir sonraki konuya hazırsın.' : 'Zorlandığın sorular tekrar sırasına eklendi.'}</span>`;
      if(stats.wrong){const retry=document.createElement('button');retry.type='button';retry.className='btn ghost';retry.textContent='Yanlışlarımı tekrar et';retry.onclick=()=>window.mayaReviewWrong?.();box.append(retry);}
      list.after(box);
    }
  }

  /* 7. Chat model persistence is handled by index.html + MayaCore. */

  function tick() {
    setupHashRouting();
    renderSmartPanel();
    enhancePractice();
  }

  window.MayaLaunchUI = { openGuestDemo, openPasswordHelp, openRecoveryCode:()=>openRecoveryDialog(true), refresh: tick };

  document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view');
    if (view) {
      let queued=false;
      new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;tick();});}).observe(view,{childList:true,subtree:true});
    }
    tick();
  });
})();

