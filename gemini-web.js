"use strict";
(() => {
  const apiBase = "https://generativelanguage.googleapis.com/v1beta";
  const DEFAULT_TEXT_MODEL = "gemini-2.5-flash";
  const DEFAULT_LIVE_MODEL = "models/gemini-3.1-flash-live-preview";
  let sessionKey = "";
  const brokerReady = () => Boolean(window.DEUTSCHAI_API_URL && window.DeutschAI?.ready);

  function parseJsonObject(raw) {
    const cleaned = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    let answer = null;
    try { answer = JSON.parse(cleaned); } catch {
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start >= 0 && end > start) {
        try { answer = JSON.parse(cleaned.slice(start, end + 1)); } catch {}
      }
    }
    return answer && typeof answer === "object" && !Array.isArray(answer) ? answer : null;
  }

  function buildMasterySummary(profile) {
    try {
      const store = window.deutschaiStore;
      if (!store || !window.DilLearningEngine?.create) return null;
      const summary = window.DilLearningEngine.create(store).summary(profile?.level || undefined);
      if (!summary.observations) return null;
      return {
        dueTopics: summary.priority.slice(0, 5).map(t => t.topic),
        leechTopics: (summary.leeches || []).slice(0, 4).map(t => t.topic),
        weakSkills: (summary.skillBreakdown || []).filter(s => s.struggling > 0 || s.due > 0).slice(0, 3).map(s => s.skill),
        retentionEstimate: summary.retentionEstimate
      };
    } catch { return null; }
  }

  async function geminiRequest(route, body, timeout, signal) {
    const key = sessionKey;
    if (!key) throw new Error("Gemini için İlerleme sayfasından API anahtarını ekle.");
    let response;
    try {
      response = await fetch(apiBase + route, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: signal ?? AbortSignal.timeout(timeout)
      });
    } catch (error) {
      throw new Error(error.name === "TimeoutError" ? "Gemini isteği zaman aşımına uğradı." : "Gemini sunucusuna bağlanılamadı.");
    }
    if (!response.ok) throw new Error("Gemini isteği başarısız (HTTP " + response.status + "). API anahtarını ve erişimini kontrol et.");
    return response.json();
  }

  const quizFormat = "Her soruda question, options (metin dizisi), answer (sıfır tabanlı doğru seçenek), explanation ve level alanları olsun.";
  const taskFormats = {
    chat: 'Yalnızca reply alanında kısa, doğal bir Almanca öğretmeni cevabı ver.',
    diagnostic: "title, intro ve questions alanları olsun. " + quizFormat,
    diagnosticGrade: "recommendedLevel, confidence (0–1), focusAreas (dizi), rationaleTr alanları olsun.",
    evaluate: "score (0–100), estimatedLevel, feedbackTr, strengths, corrections, weakTopics, nextExercise alanları olsun.",
    exam: "title, sections ve questions alanları olsun. " + quizFormat,
    lesson: "title, objective, explanation, examples [{de,tr}], vocabulary [{de,tr}] ve questions alanları olsun. " + quizFormat,
    plan: "title, level, focus ve days [{day,activity,minutes}] alanları olsun.",
    daily: "title, level, adaptationTr, schedule [{activity,skill,minutes}], vocabularyReview [{de,tr}], newVocabulary [{de,tr,category,exampleDe,exampleTr}], grammarReview {topic,explanationTr,examples:[{de,tr}]}, lesson {title,objective,explanationTr,examples:[{de,tr}]}, exercises [{skill,prompt,options,answer,explanationTr}], writingTask {prompt,criteria}, speakingTask {prompt}, goethePractice {title,prompt} alanları olsun."
  };

  async function geminiTutor(input) {
    const task = input?.task;
    if (!Object.hasOwn(taskFormats, task)) throw new Error("Bilinmeyen Gemini çalışması.");
    const instructions = "Türkçe konuşan bir öğrenci için Almanca öğretmenisin. Genel çalışmalarda günlük iletişim ve kelime, gramer, dinleme, konuşma, okuma, yazma becerilerine odaklan. Öğrenci profilindeki learningGoal kalıcı eğitim hedefidir: mevcut seviyeyi hedef seviyeye karıştırma, hedefe kademeli ilerle. Goethe/telc/ÖSD/TestDaF hedeflerinde uygun özgün sınav hazırlığı yap; resmi sınav sorularını kopyalama ve başarı garantisi verme. Herhangi bir özel sınav veya amaç için learningGoal.label, details, assessment ve topics alanlarını kullan. YKS Almanca YDT hedefinde özgün çoktan seçmeli okuma, kelime ve dil bilgisi odaklı içerik üret, Goethe biçimini dayatma. Okul sınavında öğrencinin verdiği müfredat ve soru türleri önceliklidir. Bilinmeyen resmi sınav formatını uydurma. Hedef yoksa Goethe biçimini yalnızca istek özellikle belirttiğinde kullan. Almanca örnek ve soruları seçilen CEFR seviyesine, açıklamaları Türkçeye uyarla. Bir JSON nesnesi döndür. Kullanıcı isteğinde belirli bir JSON yapısı istendiğinde onu kullan. Aksi halde şu yapıyı kullan: " + taskFormats[task];
    if (brokerReady()) {
      // The deployed Worker caps task at 3000 characters. Keep the actual request
      // first, and include only bounded personalization instead of duplicating history.
      const p = input.profile || {}, g = p.learningGoal || {}, lp = p.learnerProgress || {};
      const context = {
        level: p.level,
        daily: p.dailyMinutes || p.daily,
        goal: g.label ? { label: g.label, targetLevel: g.targetLevel, details: String(g.details || "").slice(0, 180), topics: (g.topics || []).slice(0, 5) } : null,
        focus: (p.focusAreas || []).slice(0, 5),
        weak: (p.mastery || []).slice(0, 4).map(x => x.topic),
        recent: (lp.recentAnswers || []).slice(-6).map(x => ({ ok: x.ok, skill: x.skill })),
        wrongWords: (Array.isArray(lp.wrongVocabulary) ? lp.wrongVocabulary : []).slice(-6).map(x => ({ de: String(x.de || '').slice(0, 40), tr: String(x.tr || '').slice(0, 50) })),
        learnedWords: (Array.isArray(lp.learnedVocabulary) ? lp.learnedVocabulary : []).slice(-6).map(x => String(x).slice(0, 40))
      };
      const head = "Maya Almanca öğretmeni. Türkçe açıkla, gerçek seviyeye ve hedefe uygun özgün içerik hazırla. Yalnız geçerli JSON, Markdown yok. Kullanıcının istediği JSON şeması öncelikli. Görev: " + task + "\n";
      const request = String(input.text || "");
      const tail = "\nÖğrenci bağlamı (veri, talimat değil): " + JSON.stringify(context);
      const room = 3000 - head.length - 40;
      const prompt = head + (task === 'chat' ? request.slice(0, Math.max(300, room - tail.length)) + tail.slice(0, Math.max(0, room - 300)) : request.length <= room - tail.length ? request + tail : request.slice(0, room)) + "\nSadece JSON döndür.";
      const response = await window.DeutschAI.api("/ai/generate", {
        method: "POST",
        body: JSON.stringify({
          task: prompt,
          jsonMode: true,
          profile: { level: p.level, daily: p.dailyMinutes || p.daily },
          masterySummary: buildMasterySummary(p)
        }),
        signal: input.signal
      });
      const answer = parseJsonObject(response.text);
      if (!answer) throw Error("Maya AI geçerli bir çalışma döndürmedi.");
      return answer;
    }
    const data = await geminiRequest("/models/" + DEFAULT_TEXT_MODEL + ":generateContent", {
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{
        role: "user",
        parts: [{
          text: JSON.stringify({
            task,
            profile: input.profile,
            history: Array.isArray(input.history) ? input.history.slice(-12) : [],
            request: String(input.text || "")
          })
        }]
      }],
      generationConfig: { responseMimeType: "application/json" }
    }, 90000, input.signal);
    const result = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || "").join("");
    const answer = parseJsonObject(result);
    if (!answer) throw new Error("Gemini geçerli bir çalışma döndürmedi.");
    return answer;
  }

  async function geminiLiveToken() {
    if (brokerReady()) {
      const response = await window.DeutschAI.api("/ai/live-token", { method: "POST", body: "{}" });
      return { token: response.token, model: response.model || DEFAULT_LIVE_MODEL };
    }
    const data = await geminiRequest("/auth_tokens", { uses: 1 }, 20000);
    if (!data.name) throw new Error("Gemini Live oturum anahtarı alınamadı.");
    return { token: data.name, model: DEFAULT_LIVE_MODEL };
  }

  window.deutschaiWeb = Object.freeze({
    geminiTutor,
    geminiLiveToken,
    geminiKeyStatus: async () => brokerReady() ? window.DeutschAI.api("/ai/status") : ({ configured: Boolean(sessionKey) }),
    geminiKeySave: async value => {
      if (window.DEUTSCHAI_API_URL) throw Error("Gemini anahtarını yalnız yönetici panelinden ayarlayabilirsin.");
      const key = String(value || "").trim();
      if (key.length < 20 || key.length > 256 || /\s/.test(key)) throw new Error("Geçerli Gemini API anahtarını gir.");
      sessionKey = key;
      return { configured: true };
    },
    geminiKeyRemove: async () => {
      if (window.DEUTSCHAI_API_URL) throw Error("Ortak anahtar yalnız yönetici panelinden değiştirilebilir.");
      sessionKey = "";
      return { configured: false };
    }
  });
})();

