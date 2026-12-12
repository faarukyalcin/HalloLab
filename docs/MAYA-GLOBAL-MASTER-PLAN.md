# MAYA AI Global — Ana geliştirme ve kalite planı
Durum: 12 Aralık 2026 — Tasarım / Faz 0. Üretime alınmadı.
Karar: mevcut main ve Cloudflare üretimi korunur; maya-global dalında eklemeli geliştirme.

## 1. Ürün hedefi ve kapsam
- 50+ dil uzun vadeli hedef; katalog üyeliği yayın izni değildir. İlk dalga DE, EN, TR, FR, ES, IT; ikinci dalga RU, PT, AR, JA, KO, ZH; üçüncü dalga HI, PL, EL, SV, UK, NL, ID, FA. Mandarin yazı varyantları Hans ve Hant ayrı; ses bölgesi ayrıca seçilir.
- Arayüz dili, açıklama dili, hedef dil, bölge ve ses ayrı kavramlar. Her kullanıcının birden fazla kursu olabilir. İlk sürümde başlangıç yönleri Türkçe açıklama ile mevcut Almanca ve yeni İngilizce; diğer yönler kalite kapısından sonra açılır. Aynı dilde ileri seviye immersion ileride ayrı moddur.
- Mevcut Aurora/Future Lab görsel kimliği, giriş, profil, roller, rozet, topluluk, canlı Maya korunur. Kullanıcıdan ortak API anahtarı istenmez.
- Web/PWA ve mobil tarayıcı ortak API; native mağaza uygulamaları bu faza dahil değil.
- Resmi sertifika, kusursuz AI doğruluğu, tüm dillerde ses desteği taahhüt edilmez.

## 2. Mevcut kod denetimi
- curriculum-engine.js: yalnız de paketi; 6 seviyede konu grafiği. Varsayılan gramer önceliği sıfırdan başlayanlar için değiştirilmelidir.
- learning-engine.js: dil ekli depolama anahtarı mevcut; eski Almanca anahtarı korunmalı; Türkçe lowercasing, sınırlı konu/event kayıtları ve serbest metin konu kimlikleri global ölçeğe uygun değil.
- deutschai-personalization.js: Almanca amaçlar, sınavlar ve planlara sabitlenmiş.
- backend/src.js: Türkçe açıklama / Almanca öğretmeni sabit prompt, kullanıcı durum bucket'ları ve öğretim ledger'ı. Kayıtlar kurs bağlamına ayrılmalı; kullanıcı durum revizyonu korunmalı.
- index.html / felkan.html: büyük monolitler; yerelleştirme ve öğretmen bağlantıları ayrı modüllere çıkarılmalı. İlk fazda mevcut dosyalar değiştirilmez.
- D1 mevcut users, sessions, user_states, app_settings, api_usage korunur. Kurucu kontrolü main'deki son düzeltmeyle birlikte korunur.

## 3. Mimari kararları
- Dil kayıt defteri: BCP 47, script, direction, durum, yayın dalgası. Locale çeviri anahtarları sürümlü; CSS logical properties, HTML lang/dir, karışık metin için bdi/dir=auto, ekran okuyucu desteği.
- Kurs kimliği: açıklama dili + hedef dil; kullanıcı verisi user_id + enrollment_id ile ayrılır. Hedef dil öğrenme kanıtı hedef dil bazında paylaşılabilir, ders akışı enrollment bazında tutulur. Kurs geçişi asla başka kurs verisini silmez.
- Content pack: packId, targetLanguage, explanationLanguage, version, nodeId, prerequisites, level, skill, outcome, rubric, exerciseIds, reviewStatus, licensing/provenance.
- Immutable yayınlanan içerik sürümleri; taslak/review/published/withdrawn geçişleri; rollback önceki sürüme pointer değişimi.
- UI localize, curriculum, assessment, learner state, AI gateway, speech adapters, admin, observability modülleri ayrı; no direct API secret in browser.
- Yeni sunucu route'ları /v2 altında; auth her route'ta, server-side enrollment ownership, schema validation, idempotent event IDs, rate limits. Pilot flag default false; üretimden ayrı D1/Worker.
- Öğrenci profilini istemciden gelen userId değil oturum belirler. Yetki bilgisi rozet görünümünden bağımsızdır.

## 4. Eğitim bilimi ve ders döngüsü
- Pre-A1 + A1–C2, CEFR can-do hedefleri; dilbilgisi öğretim sırası dile özgü. Dört beceri ayrı ölçülür; etkileşim, arabuluculuk ve kültürel bağlam dahil.
- Tanıma -> anlam -> aktif hatırlama -> bağlamda kullanım -> bağımsız üretim -> gecikmeli tekrar. İlk derslerde sık kullanılan kelimeler, kısa kalıplar, ses ve anlam; alfabe eğitimi sadece gerekli olduğu yerde.
- 10–20 dakikalık önerilen ders: önce bekleyen tekrar, küçük yeni hedef, örnek, bağımsız pratik, çıkış değerlendirmesi. Kullanıcının süresine göre esnek.
- Her dilde fonoloji, yazı, morfoloji, sözdizimi, hitap/register ve kullanım notları. Japoncada kana/kanji ve nezaket; Arapçada standart/lehçe ayrımı; Mandarin tonları ve script; Türkçede ekler ve ünlü uyumu; Almancada artikeller/haller.
- Aktif hatırlama ve aralıklı tekrar; örnek ilk aralıklar 1/3/7/14 gün, veriyle kalibre edilecek. Yardımlı cevap bağımsız başarı değildir. Öğretildi, tanındı, bağımsız kullanıldı ve pekişti farklı durumlar.
- Seviye ölçümünde beceri başına yeterli kanıt, ayrı güven düzeyi, konuşma/yazmada rubrik ve gerektiğinde insan değerlendirmesi. AI kendi başına resmi CEFR belgesi veremez.
- Yeni soru üretimi: kontrollü şema, beklenen cevaplar, alternatif doğru yanıt, açıklama, zorluk ve öğrenme hedefi. Dil uzmanı örneklem incelemesi; belirsiz cevapta ceza yok.
- Görsel kelime kartı: lisanslı/orijinal içerik, alternatif metin, anlam ayrımı, ses; soyut sözcüklerde bağlam, zorunlu görsel değil.

## 5. Dil ve sınav paketleri
Her kurs yönünde önce Pre-A1/A1, sonra A2, B1, B2, C1, C2. Her seviye ayrı yayın kararı.
DE: Goethe/telc/ÖSD/TestDaF; EN: IELTS/TOEFL/Cambridge/YKS-Dil/YDS; FR: DELF/DALF; ES: DELE/SIELE; IT: CILS/CELI; TR: TYS; JA: JLPT; KO: TOPIK; ZH: HSK. Resmi format güncel kaynakla doğrulanır. Telifli soru bankası kopyalanmaz. Sınav ölçekleri otomatik olarak CEFR eşitlenmez.

## 6. Veri ve geçiş
- Önce D1 yedeği ve geri yükleme provası; kişisel veriyi test ortamına taşımadan anonim fixture.
- Yeni tablolar: enrollments, learning_events, mastery_state, course_release, content_review. Kimlikler ve FK ile izolasyon. Şema taslağı ayrıca hazırlanır ve üretim migration'ı değildir.
- Almanca eski kayıtları olduğu gibi bırak; Türkçe->Almanca enrollment'ına deterministik eşleme. Bilinmeyen kayıtları işaretle, uydurma kanıt ekleme. Önce shadow read, sonra karşılaştırma, ardından opt-in; geçiş tekrar çalışınca veri çoğalmamalı.
- Sayım, kullanıcı başına hash/örneklem, rozet ve yetki kontrolü; eşleşmeyen kayıt sıfır olmadan geçiş yok. Geri dönüşte eski bucket'lar silinmez.
- Event ve aggregate retention, KVKK/GDPR değerlendirmesi, veri erişim/silme, sesin saklanmaması varsayılanı, açık amaç bildirimi. Yaş ve ülke gereksinimleri yayından önce hukuk incelemesi.

## 7. AI ve ses
- Tek gateway, dil ve beceri bazlı prompt şablonu; hedef ve açıklama dili sunucu tarafından doğrulanır, kullanıcı girdisi öğretim talimatı sayılmaz.
- Sağlayıcı adapter, model sürümü, JSON output doğrulama, timeout/retry/jitter/circuit breaker. Başarısızlıkta hazır onaylı ders veya açıklanmış tekrar; yanlış cevap uydurma.
- Cache anahtarı model+prompt version+pack version+locale+hedef+seviye+görev. Kişisel içerik ortak cache'e girmez. İstekleri birleştir, uzun geçmiş yerine minimum öğrenci özeti gönder.
- Live ses: model/locale yetenek matrisi, ephemeral token, oturum süre/kota sınırı, bağlantı durumu, mikrofon izni, metin alternatifi. Ses sağlayıcısının destek listesi öğrenme kalitesi kanıtı değildir.
- Kullanıcı/gün bütçesi, toplam aylık bütçe, maliyet tahmini vs gerçekleşen sayaç; ucuz model yeterliyse güçlü modele çıkma. Model fiyatları yayından önce güncel doğrulanır.

## 8. Kullanıcı arayüzü
- Karşılama -> açıklama/arayüz/öğrenme dili -> amaç -> sıfırdan veya seviye tespit -> kurs özeti.
- Kurs değiştirici, ayrı ilerleme, kaldığı yerden devam, offline hazır tekrar, erişilebilir klavye, odak, altyazı, azaltılmış hareket. Yeni kurs seçimi eski kursu silmez.
- Maya ile çalış: ekran konusu, hedef ve seviyeyi gönderir. Sohbet/konuşma bir dersin bağlamını korur; yeni soru sayfadan çıkartmaz.
- Yönetim: içerik taslağı, dil uzmanı incelemesi, sürüm, yayın, geri çekme, hata bildirimi. Sadece kurucu ortak API anahtarı değiştirebilir/silebilir. Yönetici diğer mevcut izinleri korur.

## 9. Test ve yayın kapıları
- Otomatik: dil kodları, script/RTL, kurs anahtarı, yetki, migration idempotence, event duplicate, kullanıcı/kurs izolasyonu, yanlış JSON, API hatası, budget enforcement.
- E2E: ilk login, eski kullanıcı, tekrar login, iki cihaz çakışması, iki dil, sıfırdan ders, sınav, mobil mikrofon, offline, yöneticinin PUT/DELETE 403 ve kurucunun yetkisi.
- İçerik: her kurs için onaylı gold set; kabul edilen alternatifler, kültür, telaffuz ve örnekler. Pilot hedef: kritik hata 0, inceleme örnekleminde >=%98 doğru cevap/öğretim; örneklem büyüklüğü ve hata güven aralığı raporlanır. AI değerlendirme insanlarla karşılaştırılır.
- UI: WCAG 2.2 AA hedefi, 320px–desktop, klavye/ekran okuyucu, RTL, taşma, uzun metinler. Performans hedefleri: p75 LCP <=2.5s, INP <=200ms, CLS <=0.1; gerçek cihaz/bağlantıda ölç.
- Güvenlik: rol yükseltme, IDOR, XSS, injection, CSRF/CORS/oturum, veri silme, gizli anahtar logları, API kota kaçışı. Kritik/yüksek açık sıfır yayın şartı.
- Yayın: staging -> iç test -> opt-in pilot -> aşamalı trafik -> genel yayın. Hata oranı veya veri bütünlüğü kötüleşirse flag kapat, önceki içerik/worker sürümüne dön.
- Her metrik başlangıç hedefidir; ölçülmeden başarı ilan edilmez.

## 10. Faz sırası ve teslimler
0. Ayrı dal, mimari karar, dil kontratı, unit test.
1. Staging altyapı ve veri sözleşmeleri; legacy uyum ve güvenlik regresyonları.
2. Kurs/profile API, güvenli state migration ve kullanıcı arayüzü altyapısı.
3. TR->DE regresyon ve TR->EN Pre-A1/A1 pilot içerik, öğrenme/assessment döngüsü.
4. Ses, cache, kota, maliyet, kalite gözlemi, admin yayın kontrolleri.
5. Pilot ve erişilebilirlik/güvenlik/performance kabul testleri.
6. Diğer birinci dalga kursları, sonra ikinci/üçüncü dalga. Her dil-seviye-kurs yönü ayrı kalite kapısı.
Bağımlılıklar: staging Cloudflare erişimi, uzman içerik incelemesi, cihaz testleri, ses sağlayıcısı ve maliyet bütçesi. Tarih ve ekip kapasitesi henüz belirlenmedi.

## Referanslar
- CEFR Companion Volume ve descriptors: https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors
- CEFR action-oriented: https://www.coe.int/en/web/common-european-framework-reference-languages/key-concepts
- W3C lang: https://www.w3.org/International/docs/bp-html-lang/
- W3C RTL: https://www.w3.org/International/docs/bp-html-bidi/
- İkinci dil kelime öğrenme araştırması: https://eric.ed.gov/?id=EJ1251020
- Gemini Live dil/model bilgisi: https://docs.cloud.google.com/gemini/platform/models/live-api/configure-language-voice

## Mevcut durum
Bu belge planı tanımlar. Dil katalog kontratı ve saf birim testleri eklendi; web entegrasyonu, migration, içerik, gerçek ses, test ortamı ve canlı yayın tamamlanmadı.
