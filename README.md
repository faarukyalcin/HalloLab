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
node --test backend/nexora.test.mjs backend/api.test.mjs backend/recovery.test.mjs tests/learning-model.test.mjs tests/launch-polish.test.mjs tests/maya-core.test.mjs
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
- `node --test backend/nexora.test.mjs backend/api.test.mjs backend/recovery.test.mjs tests/learning-model.test.mjs tests/launch-polish.test.mjs tests/maya-core.test.mjs` ile yerel test; GitHub Actions ayrıca izole Chromium akışlarını doğrular.

### Maya Voice & Teacher

- `maya-teacher.js`: güncel seviye, hedef, zayıf konular ve sınırlı öğrenci bağlamı için yazılı/sesli ortak öğretmen politikası. Sesli araç yönergeleri kendi modunda kalır.
- `maya-speech.js` ve `POST /ai/tts`: yalnız öğrenci dinleme istediğinde doğal Almanca sesi; sohbet yanıtı için Türkçe/Almanca seslendirme. Çevrimdışı misafir modunda cihaz sesi ayrı etiketlenir.
- Aynı metin, dil, tempo ve model için önbellek; kişisel metinler hesap bazında ayrılır. Hazır eğitim metinleri ve sabit selam ortak önbelleğe uygundur. Yeni sesler oran limitlidir, otomatik ücretli tekrar yoktur.
- Yerel testler sahte PCM ve Gemini cevabı kullanır. Gerçek Gemini ses kalitesi, Cloudflare önbelleği ve Worker/Pages dağıtımı yayın öncesinde doğrulanmalıdır. Sesli hazır müfredat paketleri bu doğrulamadan önce otomatik seviye geçişine dahil edilmez.
### Navigation

- Five primary destinations: Home, Learn, Maya AI, Program, Progress. Learning subpages remain available in the Learn hub and the menu.
- Hash routes (including #learn and #maya) support direct links, refresh and browser history. The Maya AI hub opens text chat; live voice requires an explicit click.
- Four customizable mobile shortcuts plus the fixed Maya AI button; existing custom selections are retained. Suggested chat prompts fill the draft without making a paid request.
- Nexora and profile remain accessible from the menu.\r\n