// Control centre: live game metrics for a date range, daily activity, sports split, economy and queues.
import {api,ADMIN,download} from '../api.js';
import {h,icon,num,money,ago,dateTime,lineChart,sparkline,countUp,skeleton,errorBox,act,SPORTS} from '../ui.js';

const iso=d=>d.toISOString().slice(0,10);
export default async function dashboard(main,ctx){
 const to=new Date(),from=new Date(Date.now()-29*864e5);
 const fromIn=h('input',{type:'date',value:iso(from),max:iso(to),'aria-label':'Başlangıç tarihi'}),toIn=h('input',{type:'date',value:iso(to),max:iso(to),'aria-label':'Bitiş tarihi'});
 const body=h('div',{class:'stack'});
 const exportBtn=ctx.can('export')&&h('button',{class:'ghost',onclick:e=>act(e.currentTarget,()=>download(ADMIN+'/dashboard.csv?from='+fromIn.value+'&to='+toIn.value,'rapor.csv'),'Rapor indirildi')},icon('download'),'CSV / Excel');
 main.append(h('header',{class:'page-head'},
  h('div',{},h('h1',{text:'Kontrol merkezi'}),h('p',{class:'muted',text:'Oyunun canlı durumu. Sayılar her açılışta veritabanından hesaplanır.'})),
  h('div',{class:'toolbar'},h('label',{class:'range'},fromIn,h('span',{text:'–'}),toIn),h('button',{class:'ghost',onclick:()=>load()},icon('refresh'),'Yenile'),exportBtn)),body);
 fromIn.onchange=toIn.onchange=()=>load();

 async function load(){
  body.replaceChildren(skeleton(6));
  let d;try{d=await api(ADMIN+'/dashboard?from='+fromIn.value+'&to='+toIn.value)}catch(e){body.replaceChildren(errorBox(e,load));return}
  const m=d.metrics,days=d.daily,series=k=>days.map(r=>r[k]);
  const churn=m.churn_base?Math.round(m.churned/m.churn_base*100):0;
  const kpi=(label,value,{fmt=num,note,spark,tone='gold',href}={})=>{const v=h('strong',{class:'kpi-value'});countUp(v,Number(value),fmt);
   return h(href?'a':'div',{class:'kpi '+tone,href},h('span',{class:'kpi-label',text:label}),v,note&&h('span',{class:'kpi-note',text:note}),spark&&sparkline(spark,tone))};
  const live=h('section',{class:'live-strip'},
   h('div',{class:'pulse-wrap'},h('span',{class:'pulse'}),h('div',{},h('strong',{text:num(m.online)+' oyuncu çevrim içi'}),h('small',{class:'muted',text:'Son 5 dakikada etkin'}))),
   h('div',{},h('strong',{text:num(m.matches_live)}),h('small',{class:'muted',text:'canlı maç'})),
   h('div',{},h('strong',{text:num(m.portrait_queue)}),h('small',{class:'muted',text:'portre kuyruğu'})),
   h('div',{},h('strong',{text:d.worker?.last_started_at?ago(d.worker.last_started_at):'—'}),h('small',{class:'muted',text:d.worker?.last_error?'Oyun döngüsü hatası: '+d.worker.last_error:'oyun döngüsünün son çalışması'})));
  body.replaceChildren(live,
   h('section',{class:'kpis'},
    kpi('Kayıtlı kullanıcı',m.users_total,{note:'+'+num(m.users_new)+' bu aralıkta',spark:series('signups')}),
    kpi('Günlük aktif',m.dau,{note:'Haftalık '+num(m.wau)+' · Aylık '+num(m.mau),spark:series('active'),tone:'green'}),
    kpi('Aktif kulüp',m.clubs_active,{note:num(m.clubs_ai)+' yapay zekâ kulübü',tone:'blue'}),
    kpi('Sporcu',m.athletes,{note:num(m.free_agents)+' serbest oyuncu',href:'#/athletes',tone:'blue'}),
    kpi('Biten maç',m.matches_finished,{note:'Bu aralıkta',spark:series('matches'),tone:'green'}),
    kpi('Transfer',m.transfers,{note:money(m.transfer_volume)+' hacim',spark:series('transfers')}),
    kpi('Paket / market işlemi',m.packs_opened,{note:num(m.shop_orders)+' altın mağaza siparişi'}),
    kpi('Kayıp oranı',churn,{fmt:v=>'%'+v,note:num(m.churned)+' oyuncu 14 gündür yok',tone:churn>40?'red':'green'})),
   h('div',{class:'cols'},
    h('section',{class:'panel span2'},h('div',{class:'panel-head'},h('h2',{text:'Günlük etkinlik'}),h('span',{class:'muted',text:dateTime(d.from)+' – '+dateTime(d.to)})),
     lineChart(days.map(r=>r.day),[{label:'Aktif oyuncu',values:series('active'),cls:'green'},{label:'Yeni kayıt',values:series('signups'),cls:'gold'},{label:'Transfer',values:series('transfers'),cls:'blue'}])),
    h('section',{class:'panel'},h('div',{class:'panel-head'},h('h2',{text:'Ekonomi'})),
     h('dl',{class:'econ'},
      h('div',{},h('dt',{text:'Oyundaki toplam para'}),h('dd',{text:money(m.cash_total)})),
      h('div',{},h('dt',{text:'Toplam altın'}),h('dd',{text:num(m.gold_total)})),
      h('div',{},h('dt',{text:'Toplam borç'}),h('dd',{class:'red',text:money(m.debt_total)})),
      h('div',{},h('dt',{text:'Transfer hacmi'}),h('dd',{text:money(m.transfer_volume)}))),
     h('p',{class:'muted small',text:'Bakiyeler sunucuda hesaplanır; panelden yalnız limitli ve kayıtlı ödül verilebilir.'}))),
   h('div',{class:'cols'},
    h('section',{class:'panel'},h('div',{class:'panel-head'},h('h2',{text:'Branşlara göre kulüpler'})),sportBars(d.bySport)),
    h('section',{class:'panel span2'},h('div',{class:'panel-head'},h('h2',{text:'Bekleyen işler'})),
     h('div',{class:'queue'},
      queue('Destek talebi',m.support_open??0,'Ekipten cevap bekliyor','#/support'),
      queue('Bekleyen şikâyet',m.reports_pending,'Topluluk ve sesli sohbet raporları'),
      queue('Lig yaptırımı',m.sanctions_pending,'Onay veya ret bekliyor'),
      queue('Başarısız portre',m.portrait_failed,'Sporcu arşivinden yeniden kuyruğa alınabilir','#/athletes?portrait=failed'),
      queue('Hile şüphesi',m.flagged,'İşaretlenmiş hesaplar','#/users?status=flagged'),
      queue('Askıdaki hesap',m.users_suspended,'Süreli olanlar süre bitince otomatik açılır','#/users?status=suspended'),
      queue('Portre üretim kuyruğu',m.portrait_queue,'Üretim bütçe onayıyla çalışır')))));
 }
 const queue=(t,n,s,href)=>h(href&&n?'a':'div',{class:'q-item'+(n?' hot':''),href:n?href:undefined},h('strong',{text:num(n)}),h('div',{},h('span',{text:t}),h('small',{class:'muted',text:s})));
 function sportBars(rows){const max=Math.max(1,...rows.map(r=>r.players+r.ai));
  // Widths go through the CSSOM, which the panel's CSP allows (inline style attributes are blocked).
  const seg=(cls,v)=>{const i=h('i',{class:cls});i.style.width=(v/max*100)+'%';return i};
  return h('div',{class:'bars'},rows.map(r=>h('div',{class:'bar-row'},h('span',{text:SPORTS[r.sport]||r.sport}),h('div',{class:'bar'},seg('b-players',r.players),seg('b-ai',r.ai)),h('small',{text:num(r.players)+' / '+num(r.ai)}))),
   h('p',{class:'legend'},h('span',{class:'key gold',text:'Oyuncu kulübü'}),h('span',{class:'key blue',text:'Yapay zekâ'})));
 }
 await load();
}
