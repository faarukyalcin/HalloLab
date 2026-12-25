# Maya — Cloudflare Workers + D1 Backend

Canlı Worker (`backend/src.js`), GitHub Pages üzerindeki Maya frontend'ine bağlıdır ve `api-config.js` yalnızca herkese açık Worker URL'sini içerir (hiçbir API anahtarı istemciye gönderilmez).

## Mimari
- `backend/src.js`: Kullanıcı oturumları (salt + HMAC pepper + PBKDF2), sabit zamanlı secret karşılaştırması, AES-GCM ile şifreli Gemini API anahtarı, CORS (`SITE_ORIGIN` + `EXTRA_ORIGINS`), D1 durum senkronizasyonu ve Gemini proxy / Live token.
- `backend/migrations/`: `users`, `sessions`, `user_states`, `app_settings`, `login_attempts`, `api_usage`, `activity_days`.
- `.github/workflows/nexora-update.yml`: `main` branch'inde `backend/src.js` güncellendiğinde testleri çalıştırıp Worker'ı migration gerektirmeden yayınlar.

## Önemli Endpoint'ler
- `GET /health` — Servis sağlık kontrolü.
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` — Hesap ve oturum yönetimi.
- `GET /state`, `PUT /state` — `expectedRevision` destekli cihazlar arası veri eşitleme.
- `GET /community` — Toplu sorgu (batch) ile optimize edilmiş üye listesi.
- `GET /learning/ledger`, `POST /learning/ledger` — Kalıcı öğretim defteri.
- `GET /learning/insights` — Senkronize `deutschai-mastery-v1` verisinden unutma eğrisi, öncelikli tekrar ve `leech` özeti.
- `GET /ai/status`, `GET /ai/usage`, `POST /ai/generate`, `POST /ai/greeting-audio`, `POST /ai/live-token` — Merkezi model yönetimli Gemini broker ve `api_usage` takibi.
- `POST /ai/tts` - Giriş gerektirir. `text` (1–650 karakter), `pace` (`normal`/`slow`), `language` (`de`/`mixed`); PCM base64 ve örnekleme hızı döndürür. Doğal sesler kullanıcı talebiyle üretir, aynı kayıt tekrar kullanılır.
- `POST /nexora/ai` — Nexora araçları için kimlik doğrulamalı ve oran limitli AI kapısı.

## Model Yapılandırması
Ortam değişkenleriyle (`wrangler.toml` veya Cloudflare dashboard) tek merkezden yönetilir:
- `GEMINI_TEXT_MODEL` (varsayılan: `gemini-2.5-flash`)
- `GEMINI_TTS_MODEL` (varsayılan: `gemini-3.1-flash-tts-preview`)
- `GEMINI_LIVE_MODEL` (varsayılan: `gemini-3.1-flash-live-preview`)
- `DAILY_TOKEN_BUDGET` (varsayılan: `120000`)
- `EXTRA_ORIGINS` (virgülle ayrılmış ek izinli origin listesi)

## Güvenlik Notları
- Kalıcı Gemini API anahtarı D1'de `ENCRYPTION_SECRET` ile AES-GCM şifreli tutulur.
- Tüm tarih sınırları ve kullanım kayıtları `Europe/Istanbul` saat dilimine göre hesaplanır.
- Upstream `429` ve zaman aşımı (`25s`, HTTP `504`) hataları doğru HTTP durum kodlarıyla istemciye aktarılır.

Doğal sesin yeni üretimleri hesap başına 20/saat ve 80/24 saat, uygulama genelinde 240/saat ile sınırlandırılır. Önbellek isabetlerinde yeni Gemini çağrısı ve kullanım kaydı yoktur; sabit selam ve doğrulanmış hazır Almanca metinler 7 gün, özel hesap sesleri hesap bazlı anahtarla 24 saat saklanabilir. Hesap sesleri genel erişime açılmaz; HTTP yanıtı `no-store` kullanır. Cloudflare önbelleği bölgeseldir, tahliye olabilir; limitler ve önbellek kesin maliyet garantisi değildir. Yetkili canlı ortamda yayın öncesi kısa bir gerçek ses testi gerekir.

### Hesap kurtarma

`POST /auth/recovery-code` (giriş ve mevcut şifre gerekir) ve `POST /auth/recover` (kullanıcı adı, tek kullanımlık kod, yeni şifre) mevcut D1 şemasını kullanır. Kodun yalnız SHA-256 özeti saklanır; kod yenileme ve tüketme işlemleri önceki kodu geçersiz kılar. Başarılı sıfırlama eski oturumları iptal eder. Ürün sürümü canlıya alınmadan Worker ve frontend aynı sürümle doğrulanmalıdır.

