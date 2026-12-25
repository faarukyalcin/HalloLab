"use strict";
window.NexoraSession = (() => {
  function read() {
    try {
      const s = JSON.parse(sessionStorage.getItem("deutschai:auth:v2") || "null");
      const p = localStorage.getItem("deutschai:remember-login") === "1"
        ? JSON.parse(localStorage.getItem("deutschai:remembered-session:v1") || "null")
        : null;
      return [s, p].find(v => v && typeof v.token === "string" && (!v.expiresAt || v.expiresAt > Date.now())) || null;
    } catch { return null; }
  }
  function verifiedBase() {
    if (!window.DEUTSCHAI_API_URL) throw Error("API adresi yapılandırılmadı.");
    const base = new URL(window.DEUTSCHAI_API_URL);
    const localDev = base.protocol === "http:" && (base.hostname === "localhost" || base.hostname === "127.0.0.1");
    if (base.protocol !== "https:" && !localDev) throw Error("API adresi doğrulanamadı.");
    return base;
  }
  async function ai(mode, text) {
    const s = read();
    if (!s) throw Error("Önce Maya hesabına giriş yap.");
    const base = verifiedBase();
    const r = await fetch(new URL("/nexora/ai", base), {
      method: "POST",
      cache: "no-store",
      headers: { "Authorization": "Bearer " + s.token, "Content-Type": "application/json" },
      body: JSON.stringify({ mode, text })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(r.status === 401 ? "Maya oturumun sona erdi." : r.status === 404 ? "Nexora API henüz yayınlanmadı." : j.error || "AI isteği başarısız");
    return j.text;
  }
  return { ai };
})();
