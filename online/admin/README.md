# SPORTS DYNASTY · Canlı Oyun Yönetim Merkezi

Bağımsız bir web paneli. Mevcut `dynasty-api`'yi (Supabase Edge Function) ve oyunun Supabase veritabanını kullanır. Ayrı bir veritabanı veya API yoktur.

## Yayın (Render)
- Servis: `sports-dynasty-admin` (Node 22). Kaynak: `online/admin`, dal: `main`.
- Build komutu: `cd online/admin && npm test`. Start komutu: `cd online/admin && npm start`.
- Ortam değişkeni veya gizli anahtar gerekmez. Panelde Supabase anahtarı yoktur; tarayıcı yalnız oyuncu oturum jetonunu tutar.
- `server.js` yalnız panelin kendi dosyalarını sunar. Güvenlik başlıkları da burada eklenir: CSP, HSTS, X-Frame-Options ve nosniff.
- `GET /healthz` Render sağlık kontrolü içindir.
- Hostinger statik yayını için `npm run build` komutu `dist/` klasörünü üretir.

## Giriş ve roller
- Giriş, SPORTS DYNASTY oyun hesabıyla yapılır.
- Panel yalnız `dynasty.admin_roles` tablosunda rolü olan hesaplara açılır. `dynasty.ops_admins` tablosundaki eski yöneticiler de girebilir; onlar otomatik olarak **Kurucu** sayılır.
- Normal oyuncu hesapları panele erişemez.

| Rol | Yetkiler |
|---|---|
| Kurucu, Süper yönetici | Hepsi |
| Oyun yöneticisi | Görüntüleme, rapor, uzaklaştırma, bildirim, sporcu yazma, lig yaptırımı, duyuru ve etkinlik, topluluk moderasyonu |
| Ekonomi yöneticisi | Görüntüleme, rapor, para/altın ödülü, duyuru ve etkinlik |
| Grafik tasarım yöneticisi | Görüntüleme, rapor, sporcu yazma, görsel varlık |
| Moderatör | Görüntüleme, uzaklaştırma, işaretleme, bildirim, topluluk moderasyonu |
| Destek personeli | Görüntüleme, bildirim, duyuru ve etkinlik |
| Analist | Görüntüleme, rapor |
| Salt okunur | Görüntüleme |

Kurallar:
- Rol değişince üyenin oturumu kapanır.
- Kurucu ve süper yönetici rollerini yalnız kurucu verebilir.
- Son kurucunun yetkisi kaldırılamaz.
- Yönetici hesapları kullanıcı ekranından değiştirilemez.

## Sayfalar
- **Kontrol merkezi:**
  - Kayıtlı, günlük, haftalık, aylık ve çevrim içi oyuncu sayıları.
  - Kulüpler, sporcular, maçlar, transferler, paketler.
  - Ekonomi toplamları ve kayıp oranı.
  - Bekleyen işler ve oyun döngüsünün durumu.
  - Tarih aralığı seçimi ve CSV (Excel) dışa aktarma.
- **Kullanıcılar:**
  - Arama ve filtreler: çevrim içi, yeni, askıda, hile şüphesi.
  - Profil: kulüpler, bakiye, satın almalar, transferler, başarımlar, finans hareketleri, yönetici kaydı.
  - İşlemler:
    - Ödül: tek seferde en fazla 5.000 altın ve 10.000.000 ₺; aynı istek iki kez işlenmez.
    - Süreli ya da süresiz uzaklaştırma; süreli olanlar süre bitince otomatik kalkar.
    - Bildirim gönderme; aynı mesaj 10 dakika içinde tekrar gönderilemez.
    - Hile şüphesi işaretleme.
- **Sporcu arşivi:**
  - Kart görünümü ve düzenleme.
  - Serbest havuza ya da kulübe taşıma. Oyuncu kadroları panelden taşınamaz.
  - Arşivleme ve başarısız portreyi yeniden kuyruğa alma.
- **Sporcu stüdyosu:**
  - Canlı kart önizlemesiyle tek sporcu oluşturma.
  - Toplu üretim (en fazla 50).
  - CSV içe aktarma; satırlar yazılmadan önce doğrulanır.
- **Duyurular:**
  - Oyunun ana ekranının üstünde görünen duyurular. Türler: bilgi, etkinlik, güncelleme, bakım.
  - Başlangıç ve bitiş zamanı (en fazla 60 gün) ve sabitleme seçeneği.
  - İsteğe bağlı olarak herkesin gelen kutusuna bildirim gönderilir; bu en fazla saatte bir kez yapılabilir.
  - Okunma sayısı ve yayından kaldırma.
- **Moderasyon merkezi:**
  - Şikâyet edilen topluluk paylaşımları ve sohbet mesajları, en çok şikâyet edilen başta.
  - Şikâyet edilen haber yorumları.
  - İttifaklar: yeniden adlandırma, tanıtımı silme, dağıtma; üyelere bildirim gider.
  - Son kararlar listesi.
- **Ekonomi merkezi:**
  - Dolaşımdaki nakit, altın ve borç; seçilen aralıktaki net akış.
  - Günlük giriş ve çıkış grafiği; kalem bazında kaynaklar ve harcamalar.
  - Dağıtılan altın; sezon kartı, etkinlik ve ittifak kullanımı.
  - En zengin şirketler.
  - Etkinlik planlama ve iptal: ölçüt beyaz listeden seçilir, süre en fazla 14 gün, basamaklar artan sırada.
- **Ekip ve yetkiler:** rol verme ve kaldırma, rol/yetki tablosu.
- **İşlem kayıtları:** her yönetici işlemi gerekçesi ve ayrıntısıyla. Kayıtlar silinemez.
- **Geliştirme takibi:** 12 aşamanın gerçek durumu.

Ek özellikler: global arama (Ctrl K), bildirim merkezi, canlı sunucu durumu, açık ve koyu tema, mobil menü.

## API (`/api/v1/operations/admin/...`, `Authorization: Bearer <oturum>`)
| Yöntem ve yol | Yetki | Açıklama |
|---|---|---|
| GET `access`, `me` | herkes | Rol ve yetkiler |
| GET `dashboard?from&to` | view | Göstergeler, günlük seri, branş dağılımı |
| GET `dashboard.csv?from&to` | export | CSV rapor; işlem kayda geçer |
| GET `search?q` | view | Kullanıcı, kulüp ve sporcu arama |
| GET `users?q&status&page`, `users/:id` | view | Liste ve profil |
| POST `users/:id/reward` `{requestId,gold,cash,reason}` | economy.grant | Limitli ödül |
| POST `users/:id/suspend` `{days\|null,reason}`, `unsuspend` | users.moderate | Uzaklaştırma |
| POST `users/:id/flag` `{flagged,note,reason}` | users.moderate | Hile şüphesi |
| POST `users/:id/notify` `{body,reason}` | users.notify | Gelen kutusu bildirimi |
| GET/POST `team` `{username,role\|null,reason}` | view / team.manage | Ekip ve roller |
| GET `audit?q&page` | view | İşlem kayıtları |
| GET/POST `athletes/:id` | view / athletes.write | Sporcu ayrıntısı ve düzenleme |
| POST `athletes/bulk` `{requestId,mode,generate\|rows,reason}` | athletes.write | Toplu üretim ve içe aktarma |
| POST `athletes/:id/move` `{clubId\|null}`, `athletes/:id/archive` | athletes.write | Taşıma ve arşiv |
| GET/POST `character-studio` | view / athletes.write | Tek sporcu (mevcut) |
| GET `roadmap` | view | Geliştirme takibi |
| GET `announcements`; POST `announcements` `{title,body,kind,pinned,notify,startsAt?,endsAt,reason}`, `announcements/:id/cancel` | view / content.publish | Duyurular |
| GET `moderation`; POST `moderation/community/:id`, `moderation/news/:id` `{action:hide\|dismiss,reason}` | view / community.moderate | Şikâyet kararları |
| POST `moderation/alliances/:id` `{action:rename\|clear_description\|disband,...,reason}` | community.moderate | İttifak moderasyonu |
| GET `economy?days=1\|7\|30\|90` | view | Ekonomi merkezi |
| POST `events` `{metric,title,description,startsAt,endsAt,tiers,reason}`, `events/:id/cancel` | content.publish | Etkinlik takvimi |

## Test
- `npm test` (panel): modüllerin sözdizimini, import yollarını ve sunucu beyaz listesini kontrol eder.
- API testleri:
  - Rol tablosu.
  - Gerçek veritabanında rol, yetki ve uzaklaştırma testi.
  - HTTP smoke: normal oyuncu erişemez, ödül limiti ve tekrar koruması, moderatör sınırları, uzaklaştırma, bildirim tekrarı, toplu ve CSV sporcu, arşiv, işlem kaydı.
