# Club Empire – Alpha 0.1
Türkçe, mobil uyumlu çok branşlı başkanlık simülasyonu. Kurgusal isimler ve özgün SVG çizimler kullanılır. Bağımlılık gerektirmez.

## Çalıştır
Node 22 ile npm test. Python 3 ile npm start, http://localhost:8080. Statik web sunucusuna kök klasörü yükle.

## İlk kapsam
Üç başlangıç senaryosu; futbol, basketbol, taktik FPS ve voleybol; 10 takımlı 18 haftalık ligler; transferler, personel, kredi, sponsor, bilet geliri, 6 tesis ve inşaat süreleri; iki sezonda bir seçim, sezon ödülleri, yerel kayıt ve JSON dışa aktarım. Görseller özgün, stilize vektör illüstrasyonlardır (gerçek 3D modeller değil).
## Sırada
Gerçek cihaz ve tarayıcı QA, mali denge, ayrı branş bütçeleri, daha ayrıntılı e-spor kuralları, rakip yönetim AI, kongre adayları ve vaatleri, canlı maç ekranı, gerçek 3D kampüs, kayıt içe aktarımı ve bulut kayıt, Android/iOS paketleri. Scout ve mali personel seviyelerinin tüm etki mekanikleri henüz yoktur.

## Alpha 0.2
Altı branş, sekiz tesis, kampüs haritası, karar olayları, seçim kampanyası, branş yatırım öncelikleri, kayıt içe aktarma ve animasyonlu temsili maç özeti. Gerçek 3D ve tam canlı maç motoru henüz yoktur.

## Alpha 0.3
FM-inspired original premium interface, tactical football simulation (five-minute ticks, actual league result), squad formations, transfer profiles and negotiation, shortlist/search, cash-history chart, campus map hotspots, goals with one-time rewards, trophy room, original SVG portraits and venue art. Concept screenshots are design references, not the shipped screens; 3D and photorealistic assets are still pending. Other sports retain weekly simulation.

## Alpha 0.4
All six sports have interactive live score simulation; training, fitness, injuries, morale, substitutions. Procedural 3D perspective canvas campus and match scenes with animated block-style models (not photorealistic, not full physics). Only one branch can be played live per week; others simulate when the result is committed. No licensed assets or real athlete portraits.

## Alpha 0.5
Articulated procedural athlete limbs, crowd geometry, camera angles, illustrative ball velocity/gravity, locally synthesized crowd/whistle and optional device TTS goal commentary, persistent rival investments, negotiated transfer fee/wage/duration, academy promotions. Match score still comes from the tactical statistical engine; visuals are a representation, not a full physical football simulation. No photorealistic mesh assets yet.

## Alpha 0.6
Optional hardware WebGL2 renderer with original skinned skeletal athlete meshes, textured surfaces, lighting, shadows, instanced crowd and campus. Canvas fallback remains available. `npm install` then `npm run build` bundles the renderer offline and exports a reusable GLB athlete rig. Football live shots use a deterministic fixed-step trajectory, gravity, bounce, goal-plane and keeper checks. Other sports remain abstract simulations. This is a low-poly original implementation, not FM26-quality scanned art or a full 22-player collision/tactics solver.

## Alpha 0.7
Four selectable football formations, spatial pass/interception phases with deterministic paths, passing and interception counters, formation-driven WebGL positions, proximity avoidance and improved original low-poly facial geometry. This is still a hybrid tactical simulation, not a fully physical continuous match engine or photorealistic scanned characters.

## Alpha 0.8
Adds nine new branches with abstract head-to-head series, fictional region selection, league-tier indicator and cup/play-off qualification, three-round cup simulation, preseason camps, six commercial assets, separate personal accounts/properties/network/federation election, and WebGL rain/snow/night rendering. Regions and tiers do not yet have distinct leagues or full schedules. National teams, real transfer windows, unique motorsport/individual-sport rules, real asset models and ceremonies remain future work.

## Alfa 0.9 – FM tarzı futbol motoru ve yeni arayüz
**Oynanış**
- Her futbolcuda Football Manager tarzı 1–20 özellikler: 13 teknik, 14 zihinsel, 8 fiziksel ve 9 kalecilik özelliği; mevki uyumu, potansiyel ve tercih edilen ayak.
- 8 diziliş, her mevki için rol ve görev (Savunma / Destek / Hücum), 12 takım talimatı (mentalite, pas stili, tempo, genişlik, hücum yönü, pres, savunma hattı, müdahale, top kazanınca/kaybedince, ofsayt taktiği, zaman geçirme) ve taktik uyumu.
- Dakika dakika maç motoru (`src/football/match.js`): paslar, uzun toplar, çalımlar, ara pasları, ortalar, şutlar, xG, kaleci kurtarışları, kornerler, serbest vuruşlar, penaltılar, ofsaytlar, kartlar, sakatlıklar, yorgunluk, ev sahibi avantajı, moral, hava durumu, oyuncu reytingleri ve maçın oyuncusu.
- Rakip teknik direktör yapay zekâsı (mentalite ve oyuncu değişiklikleri), devre arası takım konuşması ve yardımcı antrenör önerileri.
- Hızlı sonuç ile canlı maç aynı motoru kullanır; lig sonucu her zaman motorun skorudur.
- Haftalık antrenman gelişimi, yaş düşüşü, piyasa değeri, sezon ve kariyer istatistikleri, kırmızı kart cezası, maç sakatlıkları.
- Ayar değerleri (`TUNE`) yüzlerce maçlık simülasyonla ayarlandı: maç başına ortalama yaklaşık 3 gol, takım başına yaklaşık 15 şut, beraberlik oranı yaklaşık %22. Kontrol testleri `test/football.test.js` içindedir.

**Arayüz**
- `src/app.js` ekranlara bölündü: `src/ui/` (yardımcılar, durum, kayıt) ve `src/screens/` (her ekran ayrı dosya).
- Yeni ekranlar: Kadro, Oyuncu profili, Taktik tahtası, Maç günü, Maç merkezi, Maç raporu, Haftalık özet, Ayarlar.
- Mobilde 5 sekmeli alt menü ve “Daha fazla” paneli; masaüstünde gruplanmış yan menü.
- Tarayıcı `confirm/alert` pencereleri yerine uygulama içi onay pencereleri ve bildirim balonları (`aria-live`).
- Açık/koyu tema, yazı boyutu, maç hızı ayarları.
- 3 kayıt yuvası, her hafta öncesi otomatik yedek ve “geçen haftaya dön”.
- PWA: `manifest.webmanifest` ve çevrimdışı çalışma için `sw.js`.

**Geliştirme**
- `npm run format` (Prettier), CI'da format ve sözdizimi kontrolü; mobil duman testi yeni ekranları dolaşır.

## Alfa 0.10 – Yatay ekran ve uğraştıran transfer sistemi
**Yatay ekran**
- Oyun yatay oynanır: PWA manifesti ve Android paketi yatay ekrana kilitli; telefon dikey tutulursa "telefonunu çevir" ekranı çıkar (Ayarlar'dan dikeye izin verilebilir).
- Yatay telefonlarda kompakt yan menü, yatay taktik sahası (kale solda, hücum sağa), yan yana maç merkezi (3D sahne + olaylar/istatistik), iki sütunlu transfer ve profil ekranları.

**Transfer sistemi** (`src/football/transfers.js`)
- Transfer dönemleri: yaz (1–4. hafta) ve kış (9–10. hafta). Dönem kapanınca bitmemiş görüşmeler çöker.
- Scout ağı: oyuncu özellikleri scout izledikçe daralan aralıklarla görünür; %60'ta scout notu, %70'te karakter (hırs, sadakat, profesyonellik, sakatlık eğilimi). Scout sayısı scout ekibi seviyesine bağlı; scout başına haftalık masraf.
- Kulüp pazarlığı: bonservis, taksit (1–3 sezon), 10 maç bonusu, sonraki satıştan pay ve takas oyuncusu. Kulüp **gelecek hafta** yanıt verir: kabul, karşı teklif ya da ret. Kilit oyuncular için çok daha fazla istenir; çok düşük teklifler kulübü kızdırır, üç başarısız denemede görüşme dönem boyunca kapanır.
- Menajerle kişisel şartlar: maaş, süre, imza parası, menajer ücreti, serbest kalma maddesi ve kadro rolü sözü. Menajerin sabrı 3; bazen düşünmek için bir hafta ister.
- Sağlık kontrolü sakatlık riski çıkarabilir; riski alıp almamak senin kararın.
- Rakip kulüpler görüşmenin ortasında araya girebilir; teklifini yükseltmezsen oyuncu rakibe gider. Yapay zekâ kulüpler piyasadan kendi transferlerini yapar.
- Yönetimin ayırdığı ayrı transfer ve maaş bütçesi, aralarında aktarım, yönetimden ek bütçe talebi, satışların %50'si bütçeye döner, taksit ödemeleri sezon başında.
- Oyuncularına gelen teklifler: kabul, %10/%25/%50 fazlasını isteme ya da ret. Transfer listesi, ayrılmak isteyen oyuncular, ödenince reddedilemeyen serbest kalma maddeleri.
- Sözleşmeler: sezon sonunda biten sözleşmeler yenilenmezse oyuncu bedelsiz ayrılır ve serbest oyuncu piyasasına düşer. Tutulmayan rol sözleri moral çöküşü ve ayrılık isteği getirir.
- Her sezon altyapıdan genç oyuncu alımı; milli aralar (6. ve 13. hafta): milli takım çağrıları, yorgunluk, sakatlık riski, milli maç ve gol sayısı.

**Kiralık oyuncular**
- Kiralık alma: pazardaki oyuncuya "Kirala" ile süre (devre arasına ya da sezon sonuna kadar), maaş payı (%25–100), kiralama bedeli, satın alma opsiyonu ya da zorunlu satın alma ve forma süresi sözü teklif edilir. Kulüp gelecek hafta yanıt verir, sonra oyuncu ikna edilir ve sağlık kontrolüyle kiralık tamamlanır. Kilit oyuncular kiralık verilmez; gençler için kulüpler forma süresi ister.
- Kiralık oyuncu satılamaz, sözleşmesi yenilenemez; süre bitince kulübüne döner. Opsiyon transfer döneminde kullanılabilir, zorunlu alım süre sonunda otomatik gerçekleşir. Söz verilen forma süresi tutulmazsa kulüp oyuncuyu geri çağırır.
- Kiraya verme: kiralık listesine konan oyunculara (ve az oynayan gençlere) teklif gelir. Kiralıktaki oyuncu orada oynar, gelişir, maaşın bizim payı ödenir; süre sonunda maç, gol ve ortalama reytingiyle döner. Geri çağırma maddesi varsa kış döneminde geri çağrılabilir.

## Alfa 0.11 – FM dünyası
- **Açılış:** Swipeverse ve Odd Sparrow Studios logolarıyla açılış, ardından FM tarzı ana menü (devam et, yeni kariyer, kariyer yükle, ayarlar).
- **Lig sistemi:** Süper Lig ve 1. Lig, 20'şer takım, 38 haftalık sezon; her sezon 3 takım yükselir, 3 takım düşer. Rakiplerin kalıcı kadroları yaşlanır, gelişir, emekli olur, altyapıdan oyuncu alır ve transfer yapar; rakibe satılan oyuncu onların kadrosuna geçer, rakiplerin satılık oyuncuları pazara düşer.
- **Kupalar:** Futbol kupaları gerçek maç motoruyla oynanır; beraberlikte penaltılar, her tur için maç raporu.
- **Kayıt boyutu:** Eski raporlar, görüşmeler ve scout verisi budanır; kayıt sezonlar boyunca ~250–270 KB'ta kalır.
- **Antrenman:** Haftalık odak (genel, hücum, savunma, fiziksel, taktik, duran top, maç hazırlığı), yoğunluk, oyuncuya özel çalışma ve yeni mevki eğitimi. Kaptan, penaltıcı, kornerci ve serbest vuruşçu seçimi maç motorunda kullanılır.
- **Medya ve oyuncu yönetimi:** Haftalık basın toplantısı (takım/oyuncu morali, taraftar, rakip motivasyonu), oyuncuyla birebir konuşmalar, maç öncesi takım konuşması.
- **Teknik ekip:** Yardımcı antrenör, hücum/savunma/kaleci antrenörü, kondisyoner, baş scout ve fizyoterapist; 1–20 özellikler, maaş, sözleşme, işe alma pazarı ve gerçek etkiler.
- **2D maç görünümü:** Motorun her dakikadaki gerçek aksiyonları (kimde top, nerede, ne yaptı) dizilişlere göre 2D sahada oynatılır; 3D görünüm isteğe bağlı.

**Henüz yok**
- İngilizce dil seçeneği, futbol dışı branşlarda FM seviyesinde motor, bulut kayıt (hangi servisin kullanılacağına karar verilmeli).
