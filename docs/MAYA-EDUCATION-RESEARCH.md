# Maya: Bilimsel ve uyarlanabilir Almanca öğrenme mimarisi
**Araştırma ve ürün tasarım belgesi | 2 Aralık 2026 | Taslak v1**

## Öz ve araştırma sorusu
Türkçe konuşan yetişkinler için CEFR Pre-A1–C2 hedeflerini izleyen, kalıcı öğrenmeyi ve bağımsız iletişimi ölçen, düşük API tüketimli bir akıllı öğretmen nasıl tasarlanabilir? Önerimiz: öğretmen tarafından denetlenebilir müfredat grafiği + kanıt tabanlı öğrenci modeli + yerel alıştırma motoru + sınırlandırılmış üretken AI. Bu belge hedefli literatür taraması ve mühendislik tasarımıdır; sistematik derleme, klinik/akademik deney veya doğrulanmış etkinlik iddiası değildir.

## Bilimsel dayanak
- Council of Europe (2020), CEFR Companion Volume: eylem odaklı can-do hedefleri, Pre-A1, alımlama, üretim, etkileşim, aracılık ve fonolojik anlaşılabilirlik. https://book.coe.int/en/education-and-modern-languages/8150-common-european-framework-of-reference-for-languages-learning-teaching-assessment-companion-volume.html
- Nation (2007), The Four Strands. https://doi.org/10.2167/illt039.0 — anlam odaklı girdi/çıktı, biçim odaklı çalışma, akıcılık. Haftalık yaklaşık denge; kesin bireysel reçete değil.
- Kim & Webb (2022), The Effects of Spaced Practice on Second Language Learning. https://doi.org/10.1111/lang.12479 — 48 deney, 3411 katılımcı; aralıklı çalışma faydalı, uygun aralık görev ve gecikmeye bağlı.
- Norris & Ortega (2000), Effectiveness of L2 Instruction. https://doi.org/10.1111/0023-8333.00136 — açık ve odaklı öğretim yararlı; sonuç ölçümlerinin etkisi göz önünde tutulmalı.
- Lyster & Saito (2010), Oral Feedback in Classroom SLA. https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/abs/oral-feedback-in-classroom-sla/4999EE1C8379B2BF026B148EAF373CA1 — geri bildirim ve öğrencinin kendi düzeltmesini teşvik etme.
- Bryfonski & McKay (2019), TBLT Implementation and Evaluation. https://eric.ed.gov/?id=EJ1225836 — gerçek görevler üzerinden iletişim.
- Saito & Plonsky (2019), Effects of Second Language Pronunciation Teaching Revisited. https://doi.org/10.1111/lang.12345 — hedefli ses/vurgu öğretimi; kontrollü ve spontan üretim ayrımı.
- Nakanishi (2015), A Meta-Analysis of Extensive Reading Research. https://doi.org/10.1002/TESQ.157 — seviyeli kapsamlı okuma.
- Knowledge Tracing: A Survey. https://doi.org/10.1145/3569576 — öğrenci modelinin tahminleri, kalibre edilmiş kanıtla sınanmalı.
- Bastani ve ark. (2025), Generative AI without guardrails can harm learning. https://doi.org/10.1073/pnas.2422633122 — matematik bağlamında AI yardımı ile bağımsız öğrenme farklı sonuçlar; Almancaya doğrudan etki büyüklüğü aktarılamaz.
- UNESCO, Guidance for generative AI in education and research (2023). https://www.unesco.org/en/articles/guidance-generative-ai-education-and-research — insan özerkliği, veri mahremiyeti ve pedagojik denetim.
- Goethe-Institut sınav örnekleri: https://www.goethe.de/ins/de/en/prf/exc.html — sınav formatı referansı; içerik hakları ayrıca kontrol edilmeli.
- Gemini ses üretimi ve fiyatlandırma: https://ai.google.dev/gemini-api/docs/speech-generation ve https://ai.google.dev/gemini-api/docs/pricing — model/API sürümü, ses biçimi, kota ve maliyet dağıtım öncesi doğrulanmalı.

## Mevcut sistem denetimi
İncelenen commit: fe42eb54a5ec12ca635688830c659b902d96dccc. curriculum-engine.js: 53 düğüm; A1 14, A2 10, B1 9, B2 8, C1 6, C2 6. 23 gramer, 6 kelime, 24 diğer beceri düğümü. maya-foundations.js: 6 A1 paketi; kapsamlı A1–C2 kursu değil. learning-engine.js: bağımsız/yardımlı kanıt ayrımı ve tekrar; aynı soru tekrarı yeni kanıt sayılmıyor ama gecikmeli hatırlama ile yeni bağlama aktarım ayrı izlenmiyor. index.html: aynı gün kelime tekrarında aşırı aralık artışı; kart öz bildirimi ve gerçek hatırlama aynı kayıt işlevinde; sesli/yazılı/dinleme etkinliklerinin bağımsız beceri kanıtı eksik. Birçok akış ana HTML içinde. Gemini TTS önbelleği hesap bazlı ve geçici; ortak onaylı içerik için kalıcı ses arşivi yok. Son kod testleri başarılı; kullanıcı etkinliği, iPhone ve API maliyeti ölçülmedi.

## Hedef mimari
1. Curriculum graph: sürümlü can-do kimliği, CEFR referansı, beceri, iletişim işlevi, önkoşul, kelime/gramer hedefleri, örnekler, rubrik, kaynak/lisans, denetim durumu. Genel Almanca ortak çekirdek; Goethe, YDT ve mesleki hedefler ayrı sınav/uygulama katmanları.
2. Content registry: versioned canonical packs; tanıtım/örnek, yönlendirmeli, yeni bağlamlı bağımsız ve gecikmeli test öğeleri ayrı ID'li. İçerik uzmanı doğrulaması ve otomatik şema/cevap anahtarı testleri olmadan kanonik yayımlama yok.
3. Student evidence: attemptId, learner scope, objectiveId, itemId, contentVersion, mode, timestamp, assistance, firstAttempt, correct or rubric, evaluator/version, confidence, latency bucket. Ham ses varsayılan olarak tutulmaz. Kişisel veri en aza indirilir. Tekrar denemeleri ve yeni örnekler ayrı değerlendirilir.
4. Local pedagogy: hatırlama, cümle dizme, dikte, boşluk, okuma anlama, yerel cevap varyantları. Hata sınıfları: artikel/cinsiyet, hâl, fiil çekimi, V2/yan cümle, kelime seçimi, imla, fonoloji. Bir hatadan kesin teşhis yapılmaz; yeni kısa sondajla hipotez doğrulanır.
5. Autopilot: yarım işi sürdür, vadesi gelen tekrarları bütçeyle sınırla, eksik önkoşulu öğret, yeni beceri seç, destekli uygulama, bağımsız aktarım, kişisel görev ve gecikmeli tekrar. Aynı başarısız düğümde kilitlenme yok. Öğrenci istediğinde rotayı değiştirebilir.
6. AI layer: açıklama, seçici hata analizi, yeni soru taslağı, açık üretim geri bildirimi, gerçek hayat konuşması, doğal ses. Şema ve sınır denetimi, bir geçici hata tekrarı, kota kesici, idempotent istek, kullanıcı/konu/sürüm ayrımı. Öğrencinin yanıtı talimat değil veridir; sınavda öğretmen cevap vermez.
7. Natural speech: onaylı sabit metin için metin+dil+ses+hız+model sürümü ile ortak önbellek; kişisel metinler hesap bazında. Ses arşivi ve ön üretim yalnız onaylı içerik için. Modelin metne sadakati, ses biçimi, kesinti ve telaffuz doğruluğu test edilmeli. Eski tarayıcı sesi kullanılmaz; sorun halinde açık hata ve yeniden dene. TTS telaffuz öğretir ancak tek başına öğrencinin telaffuzunu ölçmez.

## Başlangıç ders protokolü
Örnek: A1 kafede sipariş. Hedef: basit bir içecek istemek ve garsonun sorusunu anlamak. (1) 5-8 hedef kelimeyi artikelleri ve sesleriyle tanıt. (2) Türkçeden Almancaya aktif hatırlama. (3) kısa anlaşılır diyalog. (4) kural ve örnek. (5) cümle kurma. (6) farklı örneklerle yardımsız yazılı/dinleme görevi. (7) rol oyunu. (8) 1-3-7-14 günlük başlangıç tekrar adayları, başarı ve zamanla ayarlanan aralıklar. Bu sayılar deneme parametresidir. Öğrenci her derste tüm etkinliklere zorlanmaz; seviye/hedef/zaman seçer.

## Ölçüm ve geçiş ilkeleri
Öğretim sırasında yanlış cevap teşhis fırsatıdır. Yardımlı başarı, öz bildirim, anında tekrar, bağımsız yeni madde, gecikmeli hatırlama ve gerçek görev başarısını ayrı tut. Örnek pilot eşiği: en az 5 farklı bağımsız madde, en az %80, 24 saat sonrasında yeni aktarım/hatırlama kontrolü; bu eşik CEFR resmi geçme notu değildir ve pilotta kalibre edilir. Bütün seviyeyi tek oranla ilan etme. Ayrı beceri profilleri, insan rubriğiyle uyum ve belirsizlik. Açık yazı/konuşmada amaç, içerik, anlaşılabilirlik, doğruluk, çeşitlilik ve akıcılığı göreve uygun değerlendirme. ASR metni tek başına fonem veya telaffuz skoru değildir.

## API ve akıcılık bütçesi
Hedef: kontrollü alıştırma, hatırlama, tekrar planlama ve doğru/yanlış kontrolünde sıfır üretken çağrı. İlk kişisel paket başına en fazla bir normal üretim; hatalı pakette eski paket korunur, sınırlı yeniden deneme. Bir oturumda hata kümeleri bir arada analiz edilir. Temel ders ve sesler sürümlü depolanır; kişisel içerik ayrı. Token, çağrı, gecikme, hata, cache hit, başarılı ders başına maliyet anonim/özet ölçülür. Düşük kota durumunda yerel eğitime devam edilir; kalite/mahremiyet kontrolü olmadan ortak önbelleğe öğrenci metni yazılmaz. Mevcut Liquid Glass görsel sistemine müdahale edilmez. Mobilde yalnız aktif alan güncellenir.

## Uygulama sırası ve kabul kriterleri
P0 — kanıt/tekrar: geriye uyumlu veri, öz bildirimden doğrulanmış hatırlama ayrımı; aynı gün tekrar şişirmesin, başarısız cevap kısa tekrar, geri yükleme ve sınır testleri.
P1 — A1 dikey dilim: Pre-A1 giriş ve A1 can-do görevleri; her hedefte girdi/çıktı, bağımsız değerlendirme ve tekrar; iki uzman/öğretmen denetimi önerilir. Tüm ses butonları AI; gerçek hesap ile konuşma/dinleme ve hata durumu testi. Sonra A2–C2 paketleri seviye seviye.
P2 — hata teşhisi ve Autopilot: aynı hatayı örnek değiştirerek düzeltme, farklı becerilere geçiş, vadesi gelen tekrarların gün içi bütçesi; kesintiden sonra ilerleme korunmalı.
P3 — ölçme: bağımsız dinleme, yazma, konuşma, görev temelli rubrikler; sınav rotaları ayrı; uzman değerlendirmesi ve kalibrasyon.
P4 — öğrenci pilotu: gönüllü katılımcı, ön test/son test + 7/30 günlük gecikmeli test, mevcut Maya ile karşılaştırma; mümkünse rastgele atama, eşdeğer başlangıç, aynı çalışma süresi, kör insan puanlaması. Örneklem büyüklüğü güç analiziyle. Birincil metrik bağımsız yeni görev başarısı; ikincil kalıcılık, hata tekrar oranı, bırakma, API maliyeti, performans ve eşitlik. Başarı iddiası pilot verisinden önce yok.

## Karar
Maya 3.0 için hibrit mimari seçildi. İlk sınırlı kod değişikliği: yerel aktif hatırlama temelli tekrar politikası ve yazılı vade tekrarı. Tam akademik müfredat ve tüm beceriler henüz tamamlanmış sayılmaz. Yayın öncesinde yeni testler, gerçek Gemini/Worker, iOS ve veri geçişi doğrulanır.
