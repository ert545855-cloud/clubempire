// Economy centre: money in circulation, sources and sinks, gold issued, live-ops reward usage and events.
import {api,ADMIN} from '../api.js';
import {h,icon,num,money,dateTime,skeleton,empty,errorBox,act,dialog,lineChart} from '../ui.js';

const KIND={season_reward:'Sezon sıralama ödülü',season_award:'Sezon sonu ödülleri',continental_prize:'Kıta Kupası primleri',season_pass:'Sezon kartı (ücretsiz yol)',event_reward:'Etkinlik ödülleri',daily_reward:'Günlük giriş ödülü',alliance_create:'İttifak kurma',training:'Antrenman',transfer:'Transfer',contract_renewal:'Sözleşme yenileme',scouting:'Scout',cup_reward:'Haftalık kupa ödülü',operating_income:'İşletme geliri'};
const GOLD={daily_login:'Günlük giriş',weekly:'Haftalık görevler',alliance:'İttifak hedefleri',achievement:'Başarımlar'};
const METRIC={league_wins:'Resmî galibiyet',goals:'Resmî gol',clean_sheet:'Gol yemeden galibiyet',big_win:'3 farklı galibiyet',derby_win:'Derbi galibiyeti',friendlies:'Dostluk maçı',training:'Antrenman',signing:'Transfer',facility:'Tamamlanan tesis',post:'Topluluk paylaşımı'};
const local=d=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,16)};
export default async function economy(main,ctx,params){
 let days=Number(params.get('days'))||7;const canPublish=ctx.can('content.publish');
 const range=h('div',{class:'chips',role:'tablist'}),body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Ekonomi merkezi'}),h('p',{class:'muted',text:'Oyundaki para ve altının nereden girip nereye çıktığı, canlı içerik ödüllerinin kullanımı ve etkinlik takvimi.'})),
  h('div',{class:'toolbar'},range,canPublish&&h('button',{class:'gold',onclick:()=>createEvent()},icon('plus',16),'Etkinlik planla'))),body);
 const drawRange=()=>range.replaceChildren(...[1,7,30,90].map(n=>h('button',{role:'tab','aria-selected':String(n===days),class:'chip'+(n===days?' on':''),text:n===1?'24 saat':n+' gün',onclick:()=>{days=n;drawRange();load()}})));drawRange();
 const stat=(v,l)=>h('div',{},h('strong',{text:v}),h('small',{class:'muted',text:l}));
 async function load(){body.replaceChildren(skeleton(6));
  let d;try{d=await api(ADMIN+'/economy?days='+days)}catch(e){body.replaceChildren(errorBox(e,load));return}
  const t=d.totals,net=BigInt(t.net_flow);
  body.replaceChildren(
   h('section',{class:'live-strip support-stats'},stat(money(t.cash),'dolaşımdaki nakit'),stat(num(t.gold),'dolaşımdaki altın'),stat(money(t.debt),'toplam borç'),stat((net>=0n?'+':'')+money(t.net_flow),'net akış ('+(days===1?'24 saat':days+' gün')+')'),stat(num(d.live.pass_active),'aktif premium sezon kartı'),stat(num(d.live.alliances)+' / '+num(d.live.alliance_members),'ittifak / üye')),
   d.daily.length>1?h('section',{class:'panel'},h('h2',{text:'Günlük para girişi ve çıkışı (bin ₺)'}),lineChart(d.daily.map(x=>x.day.slice(5)),[{label:'Giriş',values:d.daily.map(x=>Math.round(Number(x.inflow)/100000)),cls:'green'},{label:'Çıkış',values:d.daily.map(x=>Math.round(Number(x.outflow)/100000)),cls:'gold'}])):null,
   h('div',{class:'grid-2'},
    h('section',{class:'panel'},h('h2',{text:'Para kaynakları ve harcamalar'}),d.flows.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Kalem','Giriş','Çıkış','İşlem'].map(c=>h('th',{text:c})))),
     h('tbody',{},d.flows.map(f=>h('tr',{},h('td',{text:KIND[f.kind]||f.kind}),h('td',{class:'pos',text:money(f.inflow)}),h('td',{class:'neg',text:money(f.outflow)}),h('td',{text:num(f.moves)})))))):empty('Bu aralıkta hareket yok')),
    h('section',{class:'panel'},h('h2',{text:'Dağıtılan altın'}),d.gold.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Kaynak','Altın','Talep'].map(c=>h('th',{text:c})))),
     h('tbody',{},d.gold.map(g=>h('tr',{},h('td',{text:GOLD[g.source]||g.source}),h('td',{text:num(g.gold)}),h('td',{text:num(g.claims)})))))):empty('Bu aralıkta altın dağıtılmadı'),
     h('p',{class:'muted small',text:'Sezon kartı: '+num(d.live.pass_free)+' ücretsiz, '+num(d.live.pass_premium)+' premium ödül · Etkinlik ödülü: '+num(d.live.event_claims)}))),
   h('section',{class:'panel'},h('h2',{text:'En zengin 10 şirket'}),h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Şirket','Başkan','Nakit','Altın','Borç'].map(c=>h('th',{text:c})))),
    h('tbody',{},d.richest.map(r=>h('tr',{},h('td',{},h('strong',{text:r.name})),h('td',{text:r.username||'—'}),h('td',{text:money(r.cash)}),h('td',{text:num(r.gold)}),h('td',{text:money(r.debt)}))))))),
   h('section',{class:'panel'},h('h2',{text:'Etkinlikler (son 30 gün ve planlananlar)'}),d.events.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Etkinlik','Ölçüt','Zaman','Basamaklar','Katılım',''].map(c=>h('th',{text:c})))),
    h('tbody',{},d.events.map(e=>{const now=Date.now(),st=e.cancelled_at?'İptal':Date.parse(e.ends_at)<=now?'Bitti':Date.parse(e.starts_at)>now?'Planlandı':'Canlı';
     return h('tr',{},h('td',{},h('strong',{text:e.title}),e.auto?h('span',{class:'tag',text:'Otomatik'}):null,h('span',{class:'tag '+(st==='Canlı'?'green':st==='İptal'?'red':''),text:st})),h('td',{text:METRIC[e.metric]||e.metric}),h('td',{text:dateTime(e.starts_at)+' → '+dateTime(e.ends_at)}),
      h('td',{text:e.tiers.map(t=>t.need+': ◆'+t.gold+' + '+money(t.cash)).join(' · ')}),h('td',{text:num(e.players)+' oyuncu · '+num(e.claims)+' ödül'}),
      h('td',{},canPublish&&!e.auto&&!e.cancelled_at&&Date.parse(e.ends_at)>now?h('button',{class:'ghost small',onclick:()=>cancelEvent(e)},icon('x',14),'İptal et'):null))})))):empty('Etkinlik yok')),
  );
 }
 async function createEvent(){
  const start=new Date(Date.now()+3600000),end=new Date(start.getTime()+3*86400000);
  const v=await dialog({title:'Etkinlik planla',text:'İlerleme oyuncunun gerçek kayıtlarından ölçülür. En fazla 14 gün; basamak hedefleri artan sırada olmalı. Nakit ₺ olarak girilir (en fazla 100.000 ₺).',confirm:'Planla',
   fields:[{name:'title',label:'Başlık',required:true,min:3,max:60},{name:'description',label:'Açıklama',type:'textarea',max:300,value:''},
    {name:'metric',label:'Ölçüt',type:'select',value:'goals',options:Object.entries(METRIC).map(([value,label])=>({value,label}))},
    {name:'startsAt',label:'Başlangıç',type:'datetime-local',value:local(start),required:true},{name:'endsAt',label:'Bitiş',type:'datetime-local',value:local(end),required:true},
    {name:'tiers',label:'Basamaklar (hedef:altın:nakit:xp, virgülle)',value:'3:10:2500:15, 8:20:5000:30, 15:35:10000:50',required:true,hint:'Örnek: 3:10:2500:15 → 3 hedefte 10 altın, 2.500 ₺, 15 sezon kartı XP'}]});
  if(!v)return;
  const tiers=v.tiers.split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const [need,gold,cash,xp]=x.split(':').map(y=>y.trim());return {need:Number(need),gold:Number(gold),cash:String(Math.round(Number(cash??0)*100)),xp:Number(xp??0)}});
  if(await act(null,()=>api(ADMIN+'/events',{title:v.title.trim(),description:v.description.trim(),metric:v.metric,startsAt:new Date(v.startsAt).toISOString(),endsAt:new Date(v.endsAt).toISOString(),tiers,reason:v.reason}),'Etkinlik planlandı'))load();
 }
 async function cancelEvent(e){const v=await dialog({title:'Etkinliği iptal et',text:'"'+e.title+'" oyundan kalkar; alınmış ödüller geri alınmaz.',confirm:'İptal et',danger:true});if(!v)return;
  if(await act(null,()=>api(ADMIN+'/events/'+e.id+'/cancel',{reason:v.reason}),'Etkinlik iptal edildi'))load()}
 await load();
}
