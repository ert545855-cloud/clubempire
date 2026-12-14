// Development tracker shown in the admin panel. Statuses are updated by hand with each release:
// 'done' only after the feature is merged and tested, 'live' only after it is verified on the live server.
export type PhaseStatus='planned'|'in_progress'|'done'|'live'|'blocked';
export const ROADMAP:{id:number;title:string;status:PhaseStatus;done:string[];next:string[];blocker?:string}[]=[
 {id:1,title:'Teknik analiz ve dağıtım hataları',status:'in_progress',
  done:['Yönetim paneli, API ve Supabase kopyası incelendi','Dağıtım hatası bulundu: SUPABASE_DB_URL bir PostgreSQL bağlantı adresi değil','Şema yükleme betiği tırnak, boşluk ve "DATABASE_URL=" önekini temizleyip anlaşılır hata veriyor'],
  next:['SUPABASE_DB_URL gizli anahtarının Session pooler URI ile güncellenmesi','Canlı şema ve edge function dağıtımının doğrulanması'],
  blocker:'Supabase projesi bu oturuma bağlı hesapta değil; dağıtım yalnız GitHub Actions üzerinden yapılabiliyor.'},
 {id:2,title:'Güvenlik, yetkiler ve yönetici girişi',status:'done',
  done:['9 rollü yetki sistemi (Kurucu … Salt okunur)','Mevcut yöneticiler Kurucu olarak korundu','Her işlem sunucuda yetki kontrolünden geçiyor','Yönetici işlem kaydı ayrıntı alanıyla genişletildi','Ekip ve yetki yönetimi; son kurucu korunuyor'],
  next:['İki faktörlü doğrulama (TOTP)','Yönetici oturumlarını listeleme ve sonlandırma']},
 {id:3,title:'Profesyonel arayüz',status:'done',
  done:['Masaüstü yan menü, mobil menü','Açık ve koyu tema','Global arama','Bildirim merkezi (bekleyen işler)','Başarılı/başarısız işlem bildirimleri, yükleniyor durumları','Canlı sunucu durumu göstergesi'],next:[]},
 {id:4,title:'Kullanıcı ve sporcu yönetimi',status:'done',
  done:['Kontrol merkezi: kayıtlı/aktif/çevrim içi oyuncu, kulüpler, sporcular, maçlar, transferler, ekonomi, kayıp oranı, kuyruklar','Tarih aralığı ve CSV dışa aktarma','Kullanıcı arama, filtre, profil, satın alma ve transfer geçmişi','Ödül verme (limitli, tekrar korumalı), süreli/süresiz uzaklaştırma, bildirim, hile şüphesi','Sporcu düzenleme, toplu üretim, CSV içe aktarma, serbest havuza/kulübe taşıma, arşivleme'],
  next:['Boy, kilo, milliyet, kişilik gibi yeni sporcu alanları (şema değişikliği gerekiyor)']},
 {id:5,title:'Grafik ve varlık merkezi',status:'planned',done:[],next:['Supabase Storage kovaları ve yetkili yükleme','Sürüm geçmişi ve oyunda dinamik görsel'],blocker:'Storage kovaları için Supabase proje erişimi gerekiyor.'},
 {id:6,title:'Paket, mağaza ve ekonomi merkezi',status:'planned',done:[],next:['Panelden paket tanımı, olasılık doğrulama, test açılışı','Ekonomi parametreleri ve şüpheli hareketler']},
 {id:7,title:'Kulüpler, tesisler, transferler ve sponsorlar',status:'planned',done:[],next:[]},
 {id:8,title:'Lig, federasyon ve maç motoru yönetimi',status:'planned',done:[],next:[]},
 {id:9,title:'Etkinlik, görev ve bildirim sistemleri',status:'planned',done:[],next:[]},
 {id:10,title:'Canlı ayarlar ve dinamik mobil entegrasyon',status:'done',
  done:['Sürümlü ayarlar: taslak → yalnız yöneticilerde test → canlı; herhangi bir eski sürüme geri dönme','Acil bakım modu (test aşamasını atlar), oyunculara 503 ve bakım ekranı','Kayıt, transfer piyasası, paket, mağaza ve günlük ödül anahtarları sunucuda uygulanıyor','Minimum sürüm, zorunlu ve isteğe bağlı güncelleme','Özellik anahtarları: herkes, yalnız yöneticiler veya kademeli yüzde','Mobil: bakım ve güncelleme ekranları, kapalı piyasa bildirimleri (yeni APK ile)'],
  next:['Ekonomi ve maç motoru parametrelerinin bu sisteme bağlanması (6. ve 8. aşamalarla)']},
 {id:11,title:'Yapay zekâ yönetim asistanı',status:'planned',done:[],next:[],blocker:'Ücretli yapay zekâ servisi açık onay ve bütçe olmadan çalıştırılmayacak.'},
 {id:12,title:'Testler, alan adı ve canlı yayın',status:'in_progress',
  done:['Panel yigitoperasyon.store adresinde Hostinger Node.js sitesi olarak yayında; main dalına her gönderimde otomatik güncelleniyor','HTTPS (SSL) çalışıyor; www adresi ana alan adına yönlendiriliyor','Mevcut e-posta ve doğrulama DNS kayıtlarına dokunulmadı'],
  next:['Canlı API ile yönetici girişi ve uçtan uca test','Supabase dağıtımının (göç 038) doğrulanması']},
];
