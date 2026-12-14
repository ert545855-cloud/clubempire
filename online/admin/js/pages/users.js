// Users: search and filters, profile drawer with clubs, balances, purchases, transfers, achievements,
// ledger and the admin log, plus audited actions (reward, suspend, notify, cheat flag).
import {api,ADMIN,uuid} from '../api.js';
import {h,icon,num,money,date,dateTime,ago,skeleton,empty,errorBox,act,dialog,drawer,toast,SPORTS} from '../ui.js';

const STATUS=[['all','Tümü'],['online','Çevrim içi'],['new','Son 7 gün'],['suspended','Askıda'],['flagged','Hile şüphesi']];
export default async function users(main,ctx,params){
 let status=params.get('status')||'all',page=0;
 const q=h('input',{type:'search',placeholder:'Kullanıcı adı veya şirket',value:params.get('q')||'','aria-label':'Kullanıcı ara'});
 const chips=h('div',{class:'chips',role:'tablist'});
 const list=h('div',{class:'stack'}),more=h('button',{class:'ghost',hidden:true,text:'Daha fazla',onclick:()=>{page++;load(true)}});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Kullanıcılar'}),h('p',{class:'muted',text:'Hesaplar, kulüpler ve bakiyeler. Kritik işlemler gerekçe ister ve kayda geçer.'}))),
  h('section',{class:'panel'},h('div',{class:'filters'},h('label',{class:'search-field'},icon('search'),q),chips),list,more));
 const drawChips=()=>chips.replaceChildren(...STATUS.map(([v,l])=>h('button',{role:'tab','aria-selected':String(v===status),class:'chip'+(v===status?' on':''),text:l,onclick:()=>{status=v;page=0;drawChips();load()}})));
 drawChips();
 let t=0;q.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(()=>{page=0;load()},300)});
 const table=h('table',{class:'table'},h('thead',{},h('tr',{},['Oyuncu','Şirket','Kulüp','Bakiye','Altın','Son görülme','Kayıt',''].map(c=>h('th',{text:c})))),h('tbody',{}));
 async function load(append=false){
  if(!append)list.replaceChildren(skeleton(5));
  try{const d=await api(ADMIN+'/users?status='+status+'&page='+page+(q.value.trim()?'&q='+encodeURIComponent(q.value.trim()):''));
   const body=table.querySelector('tbody');if(!append)body.replaceChildren();
   for(const u of d.users)body.append(h('tr',{class:'clickable',tabindex:0,onclick:()=>profile(u.id),onkeydown:e=>{if(e.key==='Enter')profile(u.id)}},
    h('td',{},h('div',{class:'who'},h('span',{class:'avatar',text:(u.username||'?').slice(0,2).toUpperCase()}),h('div',{},h('strong',{text:u.username||'Profil yok'}),h('div',{class:'tags'},u.online&&h('span',{class:'tag green',text:'Çevrim içi'}),u.suspended&&h('span',{class:'tag red',text:u.suspended_until?'Askıda · '+date(u.suspended_until):'Süresiz askıda'}),u.flagged&&h('span',{class:'tag amber',text:'Hile şüphesi'}),u.admin_role&&h('span',{class:'tag gold',text:'Yönetici'}))))),
    h('td',{text:u.company||'—'}),h('td',{text:num(u.clubs)}),h('td',{class:'num',text:u.cash?money(u.cash):'—'}),h('td',{class:'num',text:u.gold?num(u.gold):'—'}),
    h('td',{text:ago(u.last_seen_at)}),h('td',{text:date(u.created_at)}),h('td',{},icon('move',16))));
   list.replaceChildren(d.users.length||append?h('div',{class:'table-wrap'},table):empty('Kullanıcı bulunamadı','Aramayı veya filtreyi değiştir.'));
   more.hidden=!d.hasMore;
  }catch(e){list.replaceChildren(errorBox(e,()=>load()))}
 }
 async function profile(id){
  const dr=drawer('Kullanıcı profili',()=>history.replaceState(null,'','#/users'+(status!=='all'?'?status='+status:'')));
  history.replaceState(null,'','#/users?id='+id);
  const render=async()=>{dr.body.replaceChildren(skeleton(8));
   let d;try{d=await api(ADMIN+'/users/'+id)}catch(e){dr.body.replaceChildren(errorBox(e,render));return}
   const u=d.user;dr.setTitle(u.username||'Kullanıcı');
   const protectedAdmin=!!u.admin_role||u.id===ctx.me.userId;
   const btn=(label,ic,perm,fn,cls='ghost')=>ctx.can(perm)&&!protectedAdmin?h('button',{class:cls,onclick:fn},icon(ic,16),label):null;
   dr.body.replaceChildren(
    h('section',{class:'profile-hero'},h('span',{class:'avatar lg',text:(u.username||'?').slice(0,2).toUpperCase()}),h('div',{},h('h3',{text:u.username||'Profil kurulmamış'}),
     h('p',{class:'muted',text:(u.company||'Şirket yok')+(u.country?' · '+u.country:'')+(u.level?' · Holding seviyesi '+u.level:'')}),
     h('div',{class:'tags'},h('span',{class:'tag '+(u.online?'green':''),text:u.online?'Çevrim içi':'Son görülme: '+ago(u.last_seen_at)}),u.suspended&&h('span',{class:'tag red',text:u.suspended_until?'Askıda · '+dateTime(u.suspended_until)+' bitiş':'Süresiz askıda'}),u.verified&&h('span',{class:'tag blue',text:'Doğrulanmış şirket'}),u.admin_role&&h('span',{class:'tag gold',text:'Yönetici hesabı'}),u.flag_note&&h('span',{class:'tag amber',text:'Hile şüphesi'})))),
    protectedAdmin&&h('p',{class:'note',text:'Yönetici hesapları ve kendi hesabın bu ekrandan değiştirilemez. Yetkiyi önce Ekip ve yetkiler sayfasından kaldır.'}),
    u.flag_note&&h('p',{class:'note amber',text:'İşaret notu: '+u.flag_note}),
    h('div',{class:'actions'},
     btn('Ödül ver','gift','economy.grant',reward,'gold'),
     u.suspended?btn('Uzaklaştırmayı kaldır','check','users.moderate',unsuspend):btn('Uzaklaştır','ban','users.moderate',suspend,'danger-ghost'),
     btn('Bildirim gönder','send','users.notify',notify),
     btn(u.flag_note?'İşareti kaldır':'Hile şüphesi işaretle','flag','users.moderate',flag)),
    h('dl',{class:'facts'},
     fact('Hesap oluşturma',dateTime(u.created_at)),fact('Son giriş / etkinlik',dateTime(u.last_seen_at)),fact('Son 30 günde aktif gün',num(u.active_days)),
     fact('Nakit',u.cash?money(u.cash):'—'),fact('Altın',u.gold?num(u.gold):'—'),fact('Borç',u.debt?money(u.debt):'—'),
     fact('Taraftar',u.fans?num(u.fans):'—'),fact('İtibar',u.reputation??'—'),fact('E-posta doğrulama','Oyun hesabı e-posta doğrulaması kullanmıyor')),
    section('Kulüpler',d.clubs.length?h('div',{class:'mini-list'},d.clubs.map(c=>h('a',{class:'mini',href:'#/athletes?club='+c.id},h('strong',{text:c.name}),h('small',{class:'muted',text:(SPORTS[c.sport]||c.sport)+' · '+c.division+'. lig · '+c.squad+' sporcu'})))):empty('Kulüp yok')),
    section('Satın alma ve paketler',rows(d.purchases,p=>[p.sku,p.gold?num(p.gold)+' altın':'Market',dateTime(p.created_at)])),
    section('Transferler',rows(d.transfers,t=>[t.athlete,(t.bought?'Aldı · ':'Sattı · ')+(t.bought?t.seller:t.buyer),money(t.price),dateTime(t.created_at)])),
    section('Başarımlar ('+d.achievements.length+')',d.achievements.length?h('div',{class:'tags wrap'},d.achievements.map(a=>h('span',{class:'tag',text:a.code}))):empty('Başarım yok')),
    section('Son finans hareketleri',rows(d.ledger,l=>[l.kind,money(l.amount),money(l.balance_after),dateTime(l.created_at)])),
    section('Yönetici işlem kaydı',rows(d.log,l=>[l.action,l.reason,l.admin||'—',dateTime(l.created_at)])));
  };
  const call=(path,body,msg)=>act(null,()=>api(ADMIN+'/users/'+id+path,body),msg).then(r=>{if(r){render();load()}});
  async function reward(){const v=await dialog({title:'Ödül ver',text:'Tek seferde en fazla 5.000 altın ve 10.000.000 ₺. İşlem kayda geçer ve oyuncuya bildirim gider.',confirm:'Ödülü ver',
   fields:[{name:'gold',label:'Altın',type:'number',value:0,min:0,max:5000},{name:'cash',label:'Oyun parası (₺)',type:'number',value:0,min:0,max:10000000}]});
   if(v)call('/reward',{requestId:uuid(),gold:Number(v.gold||0),cash:String(Math.round(Number(v.cash||0))*100),reason:v.reason},'Ödül verildi')}
  async function suspend(){const v=await dialog({title:'Hesabı uzaklaştır',text:'Oyuncunun açık oturumları kapanır. Süreli uzaklaştırma süre bitince otomatik kalkar.',danger:true,confirm:'Uzaklaştır',
   fields:[{name:'days',label:'Süre',type:'select',value:'7',options:[{value:'1',label:'1 gün'},{value:'3',label:'3 gün'},{value:'7',label:'7 gün'},{value:'30',label:'30 gün'},{value:'',label:'Süresiz'}]}]});
   if(v)call('/suspend',{days:v.days?Number(v.days):null,reason:v.reason},'Hesap uzaklaştırıldı')}
  async function unsuspend(){const v=await dialog({title:'Uzaklaştırmayı kaldır',confirm:'Kaldır'});if(v)call('/unsuspend',{reason:v.reason},'Hesap yeniden açıldı')}
  async function notify(){const v=await dialog({title:'Oyuncuya bildirim',text:'Oyun içi gelen kutusuna düşer. Aynı mesaj 10 dakika içinde tekrar gönderilemez.',confirm:'Gönder',fields:[{name:'body',label:'Mesaj',type:'textarea',required:true,min:3,max:500}]});
   if(v)call('/notify',{body:v.body,reason:v.reason},'Bildirim gönderildi')}
  async function flag(){const on=!dr.body.querySelector('.note.amber');const v=await dialog({title:on?'Hile şüphesi işaretle':'İşareti kaldır',confirm:on?'İşaretle':'Kaldır',fields:[{name:'note',label:on?'Şüphe notu (ekip görür)':'Kapanış notu',type:'textarea',required:true,min:3,max:500}]});
   if(v)call('/flag',{flagged:on,note:v.note,reason:v.reason},on?'Hesap işaretlendi':'İşaret kaldırıldı')}
  render();
 }
 const fact=(k,v)=>h('div',{},h('dt',{text:k}),h('dd',{text:String(v)}));
 const section=(t,c)=>h('section',{class:'sub'},h('h3',{text:t}),c);
 const rows=(list,fn)=>list.length?h('table',{class:'table compact'},h('tbody',{},list.map(r=>h('tr',{},fn(r).map(c=>h('td',{text:String(c??'—')})))))):empty('Kayıt yok');
 await load();
 if(params.get('id'))profile(params.get('id'));
}
