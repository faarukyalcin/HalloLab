# Maya

Maya, Türkçe konuşanlar için yapay zekâ destekli, **FSRS esinli adaptif tekrarlı** ve **canlı sesli konuşma** özellikli Almanca öğrenme uygulamasıdır.

**Canlı uygulama:** https://faarukyalcin.github.io/HalloLab/

## Öne Çıkan Özellikler
- **Kişisel Almanca öğretmeni (Maya):** Yazılı ve canlı sesli konuşma pratiği; öğrencinin hedefini, seviyesini ve geçmişini takip eder.
- **Adaptif öğrenme motoru (`learning-engine.js` & `curriculum-engine.js`):** Unutma eğrisi, aralıklı tekrar (`Unuttum / Zor / İyi / Kolay`), tekrar eden hatalı konu (`leech`) tespiti, süre bütçeli oturum planlayıcı ve seviye geçiş hazırlığı.
- **Hızlı başlangıç:** Kayıtsız "Önce dene" mini demosu ve yeni hesaplar için 3 adımlık hızlı kurulum.
- **Esnek çalışma modları:** Dersler, kelime kartları, gramer, alıştırmalar, yazma & konuşma, seviye tespiti ve isteğe bağlı sınav hazırlığı (Goethe, YDT vb.).
- **Güvenli bulut senkronizasyonu:** Cloudflare Workers + D1 altyapısı; Gemini API anahtarı yalnızca sunucuda AES-GCM ile şifreli saklanır.
- **PWA desteği:** Telefona ve masaüstüne uygulama olarak yüklenebilir.

## Yerel Çalıştırma
Canlı API CORS ayarı `http://localhost:5173` portuna izin verir. Uygulamayı yerel olarak açmak için:

```bash
python -m http.server 5173
```

Ardından tarayıcıda `http://localhost:5173` adresini açın.

## Testler
Node 22 ile tüm API ve öğrenme modeli testlerini çalıştırmak için:

```bash
node --test backend/nexora.test.mjs backend/api.test.mjs backend/recovery.test.mjs backend/speech.test.mjs tests/learning-model.test.mjs tests/launch-polish.test.mjs tests/maya-core.test.mjs tests/maya-voice.test.mjs
```

## Mimari & Backend
- Frontend: Statik HTML/CSS/JS (GitHub Pages)
- Backend: Cloudflare Workers + D1 (`backend/src.js`, detaylar için [backend/README.md](backend/README.md))
- AI & Ses: Google Gemini (sunucu proxy üzerinden, kullanıcı başına oran limitleri ve günlük kullanım takibi ile)

## Maya Core — doğrulanmış öğrenme akışı

- Kelime kartlarının tekrar aralığı her kelime için ayrı saklanır; test cevapları ve öz değerlendirmeler birbirinden ayrılır. Eski öğrenme kayıtları korunur.
- Hesaba özel sohbet geçmişi, kesilen bağlantılar için kalıcı senkronizasyon kuyruğu ve öğrenme bağlamı.
- 41 hazır müfredat paketi (246 soru); uygun yeni derslerde model çağrısı yerine yerel içerik seçilir. Sesli dinleme paketleri doğal ses entegrasyonu doğrulanana kadar otomatik açılmaz.
- Profil ekranından mevcut şifreyle tek kullanımlık kurtarma kodu üretilebilir. Kaybolursa yöneticiden yardım alın; e-posta servisi kullanılmaz. Kod yenilenince önceki kod ve kullanıldığında eski oturumlar geçersiz olur.
- `node --test backend/nexora.test.mjs backend/api.test.mjs backend/recovery.test.mjs backend/speech.test.mjs tests/learning-model.test.mjs tests/launch-polish.test.mjs tests/maya-core.test.mjs tests/maya-voice.test.mjs` ile yerel test; GitHub Actions ayrıca izole Chromium akışlarını doğrular.

### Maya Voice & Teacher

- `maya-teacher.js`: güncel seviye, hedef, zayıf konular ve sınırlı öğrenci bağlamı için yazılı/sesli ortak öğretmen politikası. Sesli araç yönergeleri kendi modunda kalır.
- `maya-speech.js` ve `POST /ai/tts`: yalnız öğrenci dinleme istediğinde doğal Almanca sesi; sohbet yanıtı için Türkçe/Almanca seslendirme. Çevrimdışı misafir modunda cihaz sesi ayrı etiketlenir.
- Aynı metin, dil, tempo ve model için önbellek; kişisel metinler hesap bazında ayrılır. Hazır eğitim metinleri ve sabit selam ortak önbelleğe uygundur. Yeni sesler oran limitlidir, otomatik ücretli tekrar yoktur.
- Yerel testler sahte PCM ve Gemini cevabı kullanır. Gerçek Gemini ses kalitesi, Cloudflare önbelleği ve Worker/Pages dağıtımı yayın öncesinde doğrulanmalıdır. Sesli hazır müfredat paketleri bu doğrulamadan önce otomatik seviye geçişine dahil edilmez.

### Navigasyon

- Beş ana hedef: Ana sayfa, Öğren, Maya AI, Program, İlerleme. Öğrenme alt sayfalarına Öğren ve menü üzerinden erişilir.
- #learn ve #maya dahil hash rotaları; doğrudan bağlantı, yenileme ve tarayıcı geçmişi desteği. Maya AI çalışma alanında yazılı sohbet açıktır; canlı ses ayrı bir tıklama gerektirir.
- Dört özelleştirilebilir mobil kısayol ve sabit Maya AI düğmesi; önceki özel seçimler korunur. Önerilen sohbet mesajları, ücretli bir çağrı yapmadan taslağa eklenir.
- Nexora ve profil menüden erişilebilir.

### Frontend mimarisi ve yayın kontrolü

- `maya-auth-base.css`, `maya-auth-profile.css`, `maya-auth-onboarding.css`: eski gömülü hesap görünümlerini ayrı, önbelleklenebilir CSS alanlarına taşır. Profil ve onboarding stilleri kendi görünümü etkinleştiğinde uygulanır. Eski öncelikler görsel gerileme yaratmamak için korunmuştur.
- `maya-study-app.js`, `maya-study-runtime.js`, `maya-live-app.js`: ana sayfa ve sesli öğretmen çalışma kodu HTML dışına taşınmıştır; klasik script yükleme sırası korunur.
- Sesli öğretmen ayarları Otomatik/Uyumluluk modları ile yönetilir; kullanıcıdan model adı ve anahtar istenmez.
- Kayıt aydınlatması v2, veri sorumlusu tarafından sağlanan kimlik/iletişim bilgilerini gösterir. Metin giriş ve profil üzerinden kayıtsız/yeniden onay gerektirmeden okunabilir; yeni kayıt için sunucu geçerli sürümü ve okuma teyidini birlikte doğrular.

**Yayın kapısı:** Bu dal üretimde değildir. KVKK metni için veri envanteri, gerçek saklama/silme süreleri, başvurunun usulü ve yurt dışı aktarım şartları sorumlu tarafından teyit edilmeli; veri işleme ve hizmet sağlayıcı sözleşmeleri incelenmelidir. Bu kod değişikliği tek başına hukuki uygunluk belgesi değildir. Worker ile Pages sürümleri eşleştirilmeli; kısa sürüm uyuşmazlığında yeni kayıt reddedilir ve yenileme uyarısı gösterilir. Mevcut hesaplar tekrar kayıt olmak zorunda değildir. Önce izole test ortamında kayıt, eski hesap girişi, kurtarma, doğal ses üretimi/önbellek ve yetkiler doğrulanmalı; üretim değişikliklerinden önce D1 yedekleme ve geri dönüş planı hazırlanmalıdır.
