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
    chat: 'reply alanında kısa, doğal öğretmen cevabı; tek doğru cevaplı çeviri sorulduğunda pendingQuestion alanında soru ve kabul edilen cevapları ver, aksi halde null.',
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
    const instructions = window.MayaTeacher.prompt(input.profile, 'Yalnız geçerli JSON. Kullanıcının istediği şema öncelikli; aksi halde: '+taskFormats[task]);
    if (brokerReady()) {
      // Send context separately; the Worker owns the same shared teaching policy.
      const p=input.profile||{}, context=window.MayaTeacher.context(p);
      const suffix='\nYalnız geçerli JSON. İstekte özel şema yoksa: '+taskFormats[task];
      const head='Görev: '+task+'\n';const prompt=head+String(input.text||'').slice(0,Math.max(0,3000-head.length-suffix.length))+suffix;
      const response = await window.DeutschAI.api("/ai/generate", {
        method: "POST",
        body: JSON.stringify({
          task: prompt,
          jsonMode: true,
          profile: context,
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
            profile: window.MayaTeacher.context(input.profile),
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

