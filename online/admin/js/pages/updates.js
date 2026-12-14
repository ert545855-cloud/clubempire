import {api,ADMIN} from '../api.js';
import {h,icon,dateTime,skeleton,errorBox,act,dialog,empty} from '../ui.js';
const LABEL={preview:'Test yayını',promote:'Canlı yayın',rollback:'Geri alma'};
const status=r=>r.status!=='completed'?(r.status==='queued'?'Sırada':'Çalışıyor'):r.conclusion==='success'?'Başarılı':r.conclusion==='cancelled'?'İptal':'Başarısız';
export default async function updates(main){
 const body=h('div',{class:'stack'}),refresh=h('button',{class:'ghost',onclick:()=>load()},icon('refresh',16),'Yenile');
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Oyun güncellemeleri (OTA)'}),h('p',{class:'muted',text:'Test kanalına paket oluştur, cihazda doğrula, aynı paketi canlıya aktar. APK yalnız yerel altyapı değişirse gerekir.'})),h('div',{class:'toolbar'},refresh)),body);
 async function send(op,run){
  const v=await dialog({title:op==='preview'?'Test kanalına yayınla':op==='promote'?'Test edilmiş paketi canlıya aktar':'Son canlı yayını geri al',text:op==='preview'?'Ana daldaki kod otomatik testlerden geçtikten sonra test kanalına gönderilir.':op==='promote'?'#'+run.id+' numaralı paketi test cihazında doğruladığını onayla. Bu paket uyumlu canlı APK’lara ulaşacak.':'#'+run.id+' canlı paketini önceki uyumlu pakete veya gömülü sürüme geri al. Sunucu veritabanı geri alınmaz.',danger:op!=='preview',confirm:op==='preview'?'Test yayını başlat':op==='promote'?'Onayla ve canlıya aktar':'Geri al'});
  if(!v)return;
  const r=await act(null,()=>api(ADMIN+'/updates',{operation:op,reason:v.reason,confirm:true,...(run?{runId:String(run.id)}:{})}),'Yayın işi kabul edildi; tamamlandıktan sonra durumunu yenile.');if(r)load();
 }
 async function load(){
  body.replaceChildren(skeleton(4));
  try{const d=await api(ADMIN+'/updates'),active=d.runs.some(r=>r.status!=='completed');
   body.replaceChildren(h('section',{class:'panel'},h('div',{class:'row-between'},h('h2',{text:'Yayın merkezi'}),h('span',{class:'tag '+(d.configured?'done':'blocked'),text:d.configured?'GitHub bağlı':'Bağlantı gerekli'})),h('p',{class:'muted',text:d.configured?'Expo bağlantısı ve paket uyumluluğu yayın işi sırasında doğrulanır. Başarılı yayın, tüm cihazların indirdiği anlamına gelmez.':'Sunucu tarafında DYNASTY_GITHUB_OTA_TOKEN tanımlanmadan yayın başlatılamaz.'}),h('button',{class:'gold',disabled:!d.configured||active,onclick:()=>send('preview')},icon('upload',16),'Test kanalına yeni güncelleme'),active&&h('p',{class:'note amber',text:'Devam eden yayın işi var. Yeni iş başlatmadan önce tamamlanmasını bekle.'})),
    h('section',{class:'panel'},h('h2',{text:'Yayın geçmişi'}),d.runs.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['İş','Kanal/işlem','Durum','Tarih','Kod','İşlem'].map(x=>h('th',{text:x})))),h('tbody',{},d.runs.map(r=>h('tr',{},h('td',{},h('a',{href:r.url,target:'_blank',rel:'noopener noreferrer',text:'#'+r.id})),h('td',{text:LABEL[r.operation]||r.operation}),h('td',{},h('span',{class:'tag '+(r.conclusion==='success'?'done':r.status==='completed'?'blocked':'in_progress'),text:status(r)})),h('td',{text:dateTime(r.createdAt)}),h('td',{text:r.sha.slice(0,8)}),h('td',{},r.conclusion==='success'&&r.operation==='preview'?h('button',{class:'gold small',disabled:active,onclick:()=>send('promote',r)},'Canlıya aktar'):r.conclusion==='success'&&r.operation==='promote'?h('button',{class:'danger small',disabled:active,onclick:()=>send('rollback',r)},'Geri al'):null)))))):empty('Henüz OTA yayını yok','İlk test yayını burada görünecek.')));
  }catch(e){body.replaceChildren(errorBox(e,load))}
 }
 await load();
}
