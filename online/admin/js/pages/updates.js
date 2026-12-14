import {api,ADMIN} from '../api.js';
import {h,icon,dateTime,skeleton,errorBox,act,dialog,empty} from '../ui.js';
const short=x=>String(x||'').slice(0,12);
export default async function updates(main){
 const body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Oyun güncellemeleri (OTA)'}),h('p',{class:'muted',text:'Kendi sunucumuz · GitHub testleri → hazır paket → test cihazı → canlı yayın.'})),h('button',{class:'ghost',onclick:()=>load()},icon('refresh',16),'Yenile')),body);
 async function publish(operation,candidate,runtimeVersion){
  const v=await dialog({title:operation==='preview'?'Test kanalına al':operation==='promote'?'Canlıya yayınla':operation==='rollback'?'Önceki pakete dön':'Gömülü APK sürümüne dön',text:operation==='promote'?'Bu paketi test APK’sında açtığını ve doğruladığını onayla.':operation==='embedded'?'Bu işlem OTA kodunu geri alır; oyun verileri ve sunucu işlemleri geri alınmaz.':'Uyumlu cihazlar güncellemeyi sonraki açılışta alır. Oyun kayıtları silinmez.',confirm:'Onayla',danger:operation!=='preview'});
  if(!v)return;
  const r=await act(null,()=>api(ADMIN+'/updates',{operation,runtimeVersion,candidateId:candidate||null,reason:v.reason,confirm:true}),'Yayın kaydedildi. Cihazda indirme ayrıca doğrulanmalıdır.');if(r)load();
 }
 async function load(){
  body.replaceChildren(skeleton(4));
  try{const d=await api(ADMIN+'/updates');
   const latest=(channel,runtime)=>d.channels.find(x=>x.channel===channel&&x.runtime_version===runtime);
   body.replaceChildren(h('section',{class:'panel'},h('div',{class:'row-between'},h('h2',{text:'Özel OTA servisi'}),h('span',{class:'tag '+(d.configured?'done':'blocked'),text:d.configured?'İmzalama altyapısı hazır':'İmzalama kurulumu bekleniyor'})),h('p',{class:'muted',text:'Expo EAS hesabı kullanılmaz. Paketler CI tarafından Supabase Storage’a yüklenir. Yönetici yalnız hazır paketleri seçebilir.'})),
   h('section',{class:'panel'},h('h2',{text:'Testlerden geçen paketler'}),d.candidates.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Kod','Uyumlu altyapı','Tarih','Test / Canlı','İşlem'].map(x=>h('th',{text:x})))),h('tbody',{},d.candidates.map(c=>{
    const test=latest('preview',c.runtime_version),live=latest('production',c.runtime_version),tested=test?.candidate_id===c.id,active=live?.candidate_id===c.id,previous=d.history.some(r=>r.channel==='production'&&r.candidate_id===c.id);
    return h('tr',{},h('td',{},h('strong',{text:short(c.commit_sha)}),h('p',{class:'muted small',text:c.note||''})),h('td',{text:short(c.runtime_version.replace('dynasty-',''))}),h('td',{text:dateTime(c.created_at)}),h('td',{text:(tested?'Testte':'Hazır')+(active?' · Canlıda':'')}),h('td',{},h('div',{class:'toolbar'},h('button',{class:'ghost small',disabled:!d.configured||tested,onclick:()=>publish('preview',c.id,c.runtime_version)},'Teste al'),tested&&!active&&h('button',{class:'gold small',disabled:!d.configured,onclick:()=>publish('promote',c.id,c.runtime_version)},'Canlıya al'),previous&&!active&&h('button',{class:'danger small',disabled:!d.configured,onclick:()=>publish('rollback',c.id,c.runtime_version)},'Geri dön'),active&&h('button',{class:'danger small',disabled:!d.configured,onclick:()=>publish('embedded',null,c.runtime_version)},'APK sürümüne dön'))))
   })))):empty('Hazır paket yok','İlk GitHub OTA hazırlama işi başarıyla tamamlanınca burada görünür.')),
   h('section',{class:'panel'},h('h2',{text:'Yayın geçmişi'}),d.history.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Kanal','İşlem','Güncelleme','Tarih','Gerekçe'].map(x=>h('th',{text:x})))),h('tbody',{},d.history.map(r=>h('tr',{},h('td',{text:r.channel==='preview'?'Test':'Canlı'}),h('td',{text:({preview:'Teste alındı',promote:'Canlıya alındı',rollback:'Geri alındı',embedded:'APK sürümüne dönüldü'})[r.operation]||r.operation}),h('td',{text:short(r.id)}),h('td',{text:dateTime(r.created_at)}),h('td',{text:r.note})) )))):empty('Yayın geçmişi boş')));
  }catch(e){body.replaceChildren(errorBox(e,load))}
 }
 await load();
}
