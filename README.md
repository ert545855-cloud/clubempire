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
