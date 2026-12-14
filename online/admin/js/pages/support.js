// Support desk: queue with SLA stats, filters, ticket drawer with the conversation, internal notes,
// canned replies, priority / assignment / status and the player's context (balances, orders, other tickets).
import {api,ADMIN} from '../api.js';
import {h,icon,num,money,date,dateTime,ago,skeleton,empty,errorBox,act,dialog,drawer,toast} from '../ui.js';

const STATUS={open:'Ekipte',waiting_player:'Oyuncu bekleniyor',resolved:'Çözüldü',closed:'Kapandı'};
const PRIORITY={urgent:'Acil',high:'Yüksek',normal:'Normal',low:'Düşük'};
const TABS=[['active','Aktif'],['open','Ekipte'],['waiting_player','Oyuncu bekleniyor'],['resolved','Çözüldü'],['closed','Kapandı'],['all','Tümü']];
export default async function support(main,ctx,params){
 let status=params.get('status')||'active',mine=false,page=0;const canHandle=ctx.can('support.handle');
 const q=h('input',{type:'search',placeholder:'Başlık veya kullanıcı','aria-label':'Taleplerde ara'}),cat=h('select',{'aria-label':'Konu'},h('option',{value:'',text:'Tüm konular'}));
 const chips=h('div',{class:'chips',role:'tablist'}),stats=h('section',{class:'live-strip support-stats'}),list=h('div',{class:'stack'});
 const mineBtn=h('button',{class:'chip',text:'Bana atananlar',onclick:()=>{mine=!mine;mineBtn.classList.toggle('on',mine);page=0;load()}});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Destek merkezi'}),h('p',{class:'muted',text:'Oyuncu talepleri öncelik sırasıyla. Oyuncuya giden her cevap bildirim olarak düşer; iç notları oyuncu görmez.'}))),
  stats,h('section',{class:'panel'},h('div',{class:'filters'},h('label',{class:'search-field'},icon('search'),q),cat,mineBtn),chips,list));
 const drawChips=()=>chips.replaceChildren(...TABS.map(([v,l])=>h('button',{role:'tab','aria-selected':String(v===status),class:'chip'+(v===status?' on':''),text:l,onclick:()=>{status=v;page=0;drawChips();load()}})));drawChips();
 let t=0;q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{page=0;load()},300)};cat.onchange=()=>{page=0;load()};
 let canned=[],categories={};
 async function load(){
  list.replaceChildren(skeleton(5));
  const p=new URLSearchParams({status,page:String(page)});if(cat.value)p.set('category',cat.value);if(mine)p.set('mine','1');if(q.value.trim())p.set('q',q.value.trim());
  let d;try{d=await api(ADMIN+'/support?'+p)}catch(e){list.replaceChildren(errorBox(e,load));return}
  canned=d.canned;categories=d.categories;
  if(cat.options.length===1)cat.append(...Object.entries(d.categories).map(([k,v])=>h('option',{value:k,text:v})));
  const st=d.stats;
  stats.replaceChildren(stat(st.open,'ekipte bekleyen'),stat(st.urgent,'acil / yüksek öncelik'),stat(st.unassigned,'atanmamış'),stat(st.waiting,'oyuncu cevabı bekleniyor'),
   stat(st.median_first_response_min===null?'—':fmtMin(st.median_first_response_min),'ilk cevap süresi (medyan, 30 gün)'),stat(st.rating?st.rating+' / 5':'—','memnuniyet (30 gün)'));
  if(!d.tickets.length){list.replaceChildren(empty('Talep yok','Bu filtrede bekleyen talep bulunmuyor.'));return}
  list.replaceChildren(h('div',{class:'stack'},h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['','Talep','Oyuncu','Konu','Durum','Atanan','Güncelleme'].map(c=>h('th',{text:c})))),
   h('tbody',{},d.tickets.map(x=>h('tr',{class:'clickable',tabindex:0,onclick:()=>open(x.id),onkeydown:e=>{if(e.key==='Enter')open(x.id)}},
    h('td',{},h('span',{class:'prio '+x.priority,title:PRIORITY[x.priority],'aria-label':PRIORITY[x.priority]+' öncelik'})),
    h('td',{},h('strong',{text:x.subject}),x.staff_unread&&h('span',{class:'tag gold',text:'Yeni'}),h('div',{class:'muted small',text:x.messages+' mesaj'})),
    h('td',{text:x.username||'—'}),h('td',{text:d.categories[x.category]||x.category}),h('td',{},h('span',{class:'tag '+(x.status==='open'?'gold':x.status==='resolved'?'done':''),text:STATUS[x.status]})),
    h('td',{text:x.assignee||'—'}),h('td',{text:ago(x.updated_at)})))))),
   d.hasMore?h('button',{class:'ghost',text:'Daha fazla',onclick:()=>{page++;load()}}):null));
 }
 const stat=(v,l)=>h('div',{},h('strong',{text:typeof v==='number'?num(v):v}),h('small',{class:'muted',text:l}));
 async function open(id){
  const dr=drawer('Destek talebi',()=>load());
  const render=async()=>{dr.body.replaceChildren(skeleton(6));
   let d;try{d=await api(ADMIN+'/support/'+id)}catch(e){dr.body.replaceChildren(errorBox(e,render));return}
   const t=d.ticket;dr.setTitle(t.subject);
   const update=async(change,label)=>{const v=await dialog({title:label,confirm:'Kaydet'});if(!v)return;const r=await act(null,()=>api(ADMIN+'/support/'+id+'/update',{...change,reason:v.reason}),'Talep güncellendi');if(r)render()};
   const prio=h('select',{'aria-label':'Öncelik',disabled:!canHandle,onchange:e=>update({priority:e.target.value},'Önceliği değiştir')},Object.entries(PRIORITY).map(([k,v])=>h('option',{value:k,selected:k===t.priority,text:v+' öncelik'})));
   const status=h('select',{'aria-label':'Durum',disabled:!canHandle,onchange:e=>update({status:e.target.value},'Durumu değiştir')},Object.entries(STATUS).map(([k,v])=>h('option',{value:k,selected:k===t.status,text:v})));
   const text=h('textarea',{rows:5,maxlength:2000,placeholder:'Oyuncuya cevap yaz…','aria-label':'Cevap'});
   const internal=h('input',{type:'checkbox'});
   const cannedSel=h('select',{'aria-label':'Hazır cevap',onchange:e=>{const c=canned.find(x=>x.id===e.target.value);if(c){text.value=(text.value?text.value+'\n\n':'')+c.body;text.focus()}e.target.value=''}},h('option',{value:'',text:'Hazır cevap ekle'}),canned.map(c=>h('option',{value:c.id,text:c.title})));
   const send=(next)=>async e=>{const body=text.value.trim();if(!body){toast('Cevap boş olamaz','error');return}
    const r=await act(e.currentTarget,()=>api(ADMIN+'/support/'+id+'/reply',{body,internal:internal.checked,...(next&&!internal.checked?{status:next}:{})}),internal.checked?'İç not eklendi':'Cevap gönderildi');if(r)render()};
   dr.body.replaceChildren(
    h('div',{class:'ticket-meta'},h('span',{class:'tag '+(t.status==='open'?'gold':''),text:STATUS[t.status]}),h('span',{class:'tag',text:categories[t.category]||d.categories[t.category]}),h('span',{class:'muted small',text:'Açıldı '+dateTime(t.created_at)+(t.first_response_at?' · ilk cevap '+fmtMin(Math.round((new Date(t.first_response_at)-new Date(t.created_at))/60000)):'')+(t.context?.appVersion?' · sürüm '+t.context.appVersion:'')+(t.context?.platform?' · '+t.context.platform:'')}),t.rating&&h('span',{class:'tag green',text:'★ '+t.rating})),
    canHandle&&h('div',{class:'actions'},prio,status,h('button',{class:'ghost small',onclick:()=>update({assignee:'me'},'Talebi üzerine al')},icon('users',14),t.assignee?'Atanan: '+t.assignee:'Üzerime al')),
    h('section',{class:'player-card-mini'},h('div',{class:'row-between'},h('a',{href:'#/users?id='+t.user_id,class:'who'},h('span',{class:'avatar',text:(t.username||'?').slice(0,2).toUpperCase()}),h('div',{},h('strong',{text:t.username||'Profil yok'}),h('small',{class:'muted',text:(t.company||'Şirket yok')+' · kayıt '+date(t.player_since)}))),t.suspended&&h('span',{class:'tag red',text:'Askıda'})),
     h('dl',{class:'facts'},h('div',{},h('dt',{text:'Nakit'}),h('dd',{text:t.cash?money(t.cash):'—'})),h('div',{},h('dt',{text:'Altın'}),h('dd',{text:t.gold?num(t.gold):'—'})),h('div',{},h('dt',{text:'Diğer talepleri'}),h('dd',{text:String(d.otherTickets.length)}))),
     d.orders.length?h('details',{},h('summary',{text:'Son satın almalar ('+d.orders.length+')'}),h('ul',{class:'plain'},d.orders.map(o=>h('li',{text:o.sku+(o.gold?' · '+o.gold+' altın':'')+' · '+dateTime(o.created_at)})))):null),
    h('div',{class:'thread'},d.messages.map(m=>h('article',{class:'msg '+(m.internal?'internal':m.staff?'staff':'player')},h('header',{},h('strong',{text:m.internal?'İç not · '+(m.author||''):m.staff?'Destek · '+(m.author||''):(m.author||'Oyuncu')}),h('time',{class:'muted small',text:dateTime(m.created_at)})),h('p',{text:m.body})))),
    canHandle&&t.status!=='closed'?h('section',{class:'composer'},h('div',{class:'row-between'},cannedSel,h('label',{class:'switch'},internal,h('span',{class:'track'}),h('span',{text:'İç not (oyuncu görmez)'}))),text,
     h('div',{class:'actions'},h('button',{class:'gold',onclick:send(null)},icon('send',16),'Gönder'),h('button',{class:'ghost',onclick:send('resolved')},icon('check',16),'Gönder ve çözüldü işaretle'))):
     t.status==='closed'?h('p',{class:'note',text:'Talep kapalı. Gerekirse durumdan yeniden açabilirsin.'}):h('p',{class:'note',text:'Cevap yazma yetkin yok.'}));
   dr.body.querySelector('.thread')?.lastElementChild?.scrollIntoView({block:'nearest'});
  };
  render();
 }
 await load();
 if(params.get('id'))open(params.get('id'));
}
const fmtMin=m=>m<60?m+' dk':m<1440?Math.round(m/60)+' sa':Math.round(m/1440)+' gün';
