/* Maya ↔ Felkan bridge; no API key is exposed to the browser. */
(() => {
  'use strict';
  const apiBase = String(window.DEUTSCHAI_API_URL || '').replace(/\/$/, '');

  function readAuth() {
    try {
      const session = JSON.parse(sessionStorage.getItem('deutschai:auth:v2') || 'null');
      const remembered = localStorage.getItem('deutschai:remember-login') === '1'
        ? JSON.parse(localStorage.getItem('deutschai:remembered-session:v1') || 'null')
        : null;
      return [session, remembered].find(v => v && typeof v.token === 'string' && (!v.expiresAt || v.expiresAt > Date.now())) || null;
    } catch { return null; }
  }

  let auth = readAuth();
  const userId = auth?.user?.id || 'guest';
  const scope = key => 'deutschai:user:' + userId + ':' + key;

  let pendingFelkanValue = null;
  let felkanRevision = null;
  let syncTimer = null;

  async function flushFelkanData(keepalive = false) {
    if (pendingFelkanValue === null) return;
    auth = readAuth();
    if (!auth?.token || !apiBase) return;
    const raw = pendingFelkanValue;
    pendingFelkanValue = null;
    const send = async expectedRevision => {
      const payload = { bucket: 'felkan_data', data: { raw } };
      if (expectedRevision !== null) payload.expectedRevision = expectedRevision;
      return fetch(apiBase + '/state', {
        method: 'PUT',
        keepalive,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + auth.token },
        body: JSON.stringify(payload)
      });
    };
    try {
      let res = await send(felkanRevision);
      if (res.status === 409) {
        // Refresh current revision once to avoid silently failing after another tab updated state.
        const stateRes = await fetch(apiBase + '/state', {
          headers: { 'Authorization': 'Bearer ' + auth.token },
          cache: 'no-store'
        });
        if (stateRes.ok) {
          const json = await stateRes.json().catch(() => null);
          felkanRevision = Number(json?.buckets?.felkan_data?.revision ?? 0);
          res = await send(felkanRevision);
        }
      }
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (Number.isInteger(json?.revision)) felkanRevision = json.revision;
      }
    } catch (error) {
      // Restore pending value for next attempt if still on the page.
      if (!keepalive && pendingFelkanValue === null) pendingFelkanValue = raw;
      console.warn('Maya eşitleme başarısız', error);
    }
  }

  window.addEventListener('pagehide', () => {
    clearTimeout(syncTimer);
    void flushFelkanData(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(syncTimer);
      void flushFelkanData(true);
    }
  });

  const storage = {
    getItem(key) { return localStorage.getItem(scope(key)); },
    setItem(key, value) {
      const str = String(value);
      localStorage.setItem(scope(key), str);
      if (key === 'felkan_data' && apiBase) {
        pendingFelkanValue = str;
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => { void flushFelkanData(false); }, 900);
      }
    },
    removeItem(key) { localStorage.removeItem(scope(key)); }
  };

  window.FelkanStorage = storage;
  window.FelkanSpeechAPI={
    get user(){return readAuth()?.user||null;},get ready(){return Boolean(apiBase&&readAuth()?.token);},
    async api(route,options={}){const session=readAuth();if(route!=='/ai/tts'||!apiBase||!session?.token)throw Error('Önce Maya hesabına giriş yapmalısın.');
      const response=await fetch(apiBase+route,{...options,cache:'no-store',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.token}}),data=await response.json().catch(()=>({}));
      if(readAuth()?.user?.id!==session.user?.id)throw Error('Oturum değişti.');if(!response.ok)throw Error(data.error||'Maya sesi alınamadı.');return data;}
  };
  window.FelkanBridge = {
    get user() { auth = readAuth(); return auth?.user || null; },
    async liveToken() {
      auth = readAuth();
      if (!apiBase || !auth?.token) throw Error('Önce Maya hesabına giriş yapmalısın');
      const response = await fetch(apiBase + '/ai/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + auth.token },
        body: '{}'
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 429 || /\b429\b|RESOURCE_EXHAUSTED/.test(result.error || '')) {
        throw Error('Gemini ses kotası veya oturum sınırı doldu (429).');
      }
      if (!response.ok) throw Error(result.error || 'Maya sesli bağlantı kurulamadı');
      return result.token;
    },
    navigate(page) {
      const allowed = ['home', 'learn', 'maya', 'lessons', 'program', 'grammar', 'words', 'practice', 'writing', 'exam', 'placement', 'progress', 'community', 'profile'];
      if (!allowed.includes(page)) return false;
      if (window.parent !== window) {
        try {
          if (typeof window.parent.DeutschAI?.openStudySection === 'function') return window.parent.DeutschAI.openStudySection(page);
          if (typeof window.parent.setPage === 'function') {
            window.parent.setPage(page);
            return window.parent.document.querySelector('#nav [aria-current="page"]')?.dataset.page === page;
          }
        } catch { /* postMessage fallback for isolated frames */ }
        window.parent.postMessage({ type: 'deutschai:navigate', page }, window.location.origin);
        return false; // No verified completion in the fallback path.
      }
      window.location.href = './?open=' + encodeURIComponent(page);
      return true;
    },
    generate(page) {
      const allowed = ['lessons', 'placement', 'words', 'grammar', 'practice', 'exam', 'writing', 'progress'];
      if (!allowed.includes(page)) return false;
      if (window.parent !== window) {
        try {
          if (typeof window.parent.deutschaiRegenerateSection === 'function') return window.parent.deutschaiRegenerateSection(page);
        } catch (error) { console.warn('Maya çalışma başlatamadı', error); }
        window.parent.postMessage({ type: 'deutschai:generate', page }, window.location.origin);
        return true;
      }
      return typeof window.deutschaiRegenerateSection === 'function' && window.deutschaiRegenerateSection(page);
    },
    appContext() {
      let state = {}, plan = null, preferences = null, mastery = null;
      try { state = JSON.parse(storage.getItem('deutschai-online-v1') || '{}'); } catch {}
      try { plan = JSON.parse(storage.getItem('deutschai-felcan-week-v1') || 'null'); } catch {}
      try { preferences = JSON.parse(storage.getItem('deutschai-felcan-settings-v1') || 'null'); } catch {}
      try {
        if (window.DilLearningEngine?.create) {
          mastery = window.DilLearningEngine.create(storage).summary(state.level || 'A1');
        }
      } catch {}
      const day = (new Date().getDay() + 6) % 7;
      let current = null;
      try { current = window.parent !== window ? window.parent.DeutschAI?.getLearningSummary() : null; } catch {}
      let teacherContext=null;try{teacherContext=window.parent!==window?window.parent.mayaTeacherContext?.():null;}catch{}
      teacherContext=teacherContext||window.MayaTeacher.context({...current,level:current?.level||state.level,daily:current?.dailyMinutes||state.daily,learningGoal:current?.learningGoal});
      return {
        teacherContext,currentLearning: current,
        studyPreferences: preferences ? { minutes: preferences.minutes, goal: preferences.goal, focus: preferences.focus } : null,
        weeklyPlan: plan?.days?.[day] ? { week: plan.week, today: plan.days[day] } : null,
        masteryFocus: mastery ? {
          retentionEstimate: mastery.retentionEstimate,
          dueTopics: mastery.priority.slice(0, 4).map(t => t.topic),
          leechTopics: (mastery.leeches || []).slice(0, 3).map(t => t.topic),
          weakSkills: (mastery.skillBreakdown || []).slice(0, 3).map(s => s.skill)
        } : null,
        user: auth?.user?.firstName || '',
        level: state.level || 'A1',
        daily: state.daily || 20,
        completedLessons: Array.isArray(state.completed) ? state.completed.length : 0,
        wrongWords: (state.wrongWords || []).slice(0, 10),
        grammarDone: state.grammarDone || {}
      };
    }
  };
})();

