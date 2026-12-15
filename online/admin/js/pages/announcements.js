// Announcements: shown at the top of the game's home screen; optionally sent to every inbox (once an hour at most).
import {api,ADMIN} from '../api.js';
import {h,icon,num,dateTime,skeleton,empty,errorBox,act,dialog} from '../ui.js';

const KIND={info:'Bilgi',event:'Etkinlik',update:'Güncelleme',maintenance:'Bakım'};
const STATUS={live:'Yayında',scheduled:'Planlandı',ended:'Bitti',cancelled:'İptal'};
const local=d=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,16)};
export default async function announcements(main,ctx){
 const canPublish=ctx.can('content.publish'),body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Duyurular'}),h('p',{class:'muted',text:'Oyunun ana ekranının üstünde görünür. Oyuncu kapatınca bir daha gösterilmez; sabitlenen duyuru süresi bitene kadar kalır.'})),
  h('div',{class:'toolbar'},canPublish&&h('button',{class:'gold',onclick:()=>create()},icon('plus',16),'Yeni duyuru'))),body);
 let cooldown=60;
 async function load(){body.replaceChildren(skeleton(4));
  try{const d=await api(ADMIN+'/announcements');cooldown=d.notifyCooldownMinutes;
   if(!d.announcements.length){body.replaceChildren(empty('Duyuru yok','İlk duyuruyu oluştur: bakım, etkinlik ya da güncelleme haberi.'));return}
   body.replaceChildren(h('section',{class:'panel'},h('div',{class:'table-wrap'},h('table',{class:'table'},
    h('thead',{},h('tr',{},['Duyuru','Tür','Durum','Yayın','Okuyan','Yazan',''].map(c=>h('th',{text:c})))),
    h('tbody',{},d.announcements.map(a=>h('tr',{},
     h('td',{},h('strong',{text:a.title}),a.pinned?h('span',{class:'tag gold',text:'Sabit'}):null,a.notified?h('span',{class:'tag',text:'Bildirim gitti'}):null,h('p',{class:'muted small',text:a.body.slice(0,140)})),
     h('td',{text:KIND[a.kind]||a.kind}),h('td',{},h('span',{class:'tag '+(a.status==='live'?'green':a.status==='cancelled'?'red':''),text:STATUS[a.status]})),
     h('td',{text:dateTime(a.starts_at)+' → '+dateTime(a.ends_at)}),h('td',{text:num(a.reads)}),h('td',{text:a.author||'—'}),
     h('td',{},canPublish&&(a.status==='live'||a.status==='scheduled')?h('button',{class:'ghost small',onclick:()=>cancel(a)},icon('x',14),'Yayından kaldır'):null))))))));
  }catch(e){body.replaceChildren(errorBox(e,load))}}
 async function create(){
  const now=new Date(),later=new Date(now.getTime()+3*86400000);
  const v=await dialog({title:'Yeni duyuru',text:'Herkese bildirim seçilirse tüm oyuncuların gelen kutusuna da düşer ('+cooldown+' dakikada en fazla bir kez).',confirm:'Yayınla',
   fields:[{name:'title',label:'Başlık',required:true,min:3,max:80},{name:'body',label:'Metin',type:'textarea',required:true,min:3,max:1000},
    {name:'kind',label:'Tür',type:'select',value:'info',options:Object.entries(KIND).map(([value,label])=>({value,label}))},
    {name:'startsAt',label:'Başlangıç',type:'datetime-local',value:local(now),required:true},{name:'endsAt',label:'Bitiş (en fazla 60 gün)',type:'datetime-local',value:local(later),required:true},
    {name:'pinned',label:'Sabitle',type:'select',value:'no',options:[{value:'no',label:'Hayır, oyuncu kapatabilir'},{value:'yes',label:'Evet, süre bitene kadar kalsın'}]},
    {name:'notify',label:'Herkese bildirim',type:'select',value:'no',options:[{value:'no',label:'Hayır'},{value:'yes',label:'Evet, gelen kutusuna da gönder'}]}]});
  if(!v)return;
  const r=await act(null,()=>api(ADMIN+'/announcements',{title:v.title.trim(),body:v.body.trim(),kind:v.kind,startsAt:new Date(v.startsAt).toISOString(),endsAt:new Date(v.endsAt).toISOString(),pinned:v.pinned==='yes',notify:v.notify==='yes',reason:v.reason}),r=>'Duyuru yayınlandı'+(r.notified?' · '+num(r.notified)+' oyuncuya bildirim':''));
  if(r)load();
 }
 async function cancel(a){const v=await dialog({title:'Duyuruyu kaldır',text:'"'+a.title+'" oyunda artık görünmeyecek.',confirm:'Kaldır',danger:true});if(!v)return;
  if(await act(null,()=>api(ADMIN+'/announcements/'+a.id+'/cancel',{reason:v.reason}),'Duyuru kaldırıldı'))load()}
 await load();
}
