// SPORTS DYNASTY live operations centre: shell, sign-in, routing, global search, notification centre,
// live server status and theme. Pages live in ./pages/*.js and receive a context object.
import {api,ADMIN,session,health,ApiError} from './api.js';
import {h,$,icon,toast,ago,num} from './ui.js';
import dashboard from './pages/dashboard.js';
import users from './pages/users.js';
import athletes from './pages/athletes.js';
import studio from './pages/studio.js';
import team from './pages/team.js';
import audit from './pages/audit.js';
import roadmap from './pages/roadmap.js';
import liveConfig from './pages/live-config.js';
import support from './pages/support.js';
import updates from './pages/updates.js';
import store from './pages/store.js';
import announcements from './pages/announcements.js';
import moderation from './pages/moderation.js';
import economy from './pages/economy.js';

const PAGES=[
 {id:'dashboard',label:'Kontrol merkezi',icon:'grid',group:'Operasyon',render:dashboard},
 {id:'users',label:'Kullanıcılar',icon:'users',group:'Operasyon',render:users},
 {id:'support',label:'Destek merkezi',icon:'send',group:'Operasyon',render:support},
 {id:'announcements',label:'Duyurular',icon:'bell',group:'Operasyon',render:announcements},
 {id:'moderation',label:'Moderasyon merkezi',icon:'flag',group:'Operasyon',render:moderation},
 {id:'economy',label:'Ekonomi merkezi',icon:'coin',group:'Operasyon',render:economy},
 {id:'athletes',label:'Sporcu arşivi',icon:'card',group:'Oyun içeriği',render:athletes},
 {id:'studio',label:'Sporcu stüdyosu',icon:'plus',group:'Oyun içeriği',render:studio,perm:'athletes.write'},
 {id:'store',label:'Paket stüdyosu',icon:'gift',group:'Oyun içeriği',render:store},
 {id:'live',label:'Canlı ayarlar',icon:'bolt',group:'Sistem',render:liveConfig},
 {id:'team',label:'Ekip ve yetkiler',icon:'shield',group:'Sistem',render:team},
 {id:'audit',label:'İşlem kayıtları',icon:'log',group:'Sistem',render:audit},
 {id:'roadmap',label:'Geliştirme takibi',icon:'map',group:'Sistem',render:roadmap},
 {id:'updates',label:'Oyun güncellemeleri (OTA)',icon:'upload',group:'Sistem',render:updates,perm:'team.manage'},
];
const ctx={me:null,can:p=>!!ctx.me?.permissions.includes(p),go,refreshBadges};

// ---------- theme ----------
const THEME='sd-admin-theme';
function applyTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem(THEME,t)}catch{}const b=$('#theme');if(b){b.replaceChildren(icon(t==='dark'?'sun':'moon'));b.setAttribute('aria-label',t==='dark'?'Açık temaya geç':'Koyu temaya geç')}}
let stored=null;try{stored=localStorage.getItem(THEME)}catch{}
applyTheme(stored||(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'));

// ---------- sign-in ----------
function showLogin(message){
 $('#app').hidden=true;$('#login').hidden=false;
 if(message)$('#login-msg').textContent=message;
}
session.onExpired(()=>showLogin('Oturum sona erdi. Yeniden giriş yap.'));
$('#auth').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),d=new FormData(f);b.disabled=true;$('#login-msg').textContent='Yetki kontrol ediliyor…';
 try{
  const r=await api('/auth/login',{email:String(d.get('email')),password:String(d.get('password'))});
  session.set(r.token);await start();f.reset();
 }catch(err){session.set(null);$('#login-msg').textContent=err.message}
 finally{b.disabled=false}
});
async function start(){
 const access=await api(ADMIN+'/access');
 if(!access.allowed){await api('/auth/logout',{}).catch(()=>{});session.set(null);throw new ApiError('Bu hesabın yönetim paneline erişim yetkisi yok.',403)}
 ctx.me=await api(ADMIN+'/me');
 $('#login').hidden=true;$('#app').hidden=false;
 $('#me-name').textContent=ctx.me.username||'Yönetici';$('#me-role').textContent=ctx.me.roleLabel;
 buildNav();route();refreshBadges();
}
$('#logout').addEventListener('click',async()=>{try{await api('/auth/logout',{})}catch{}session.set(null);ctx.me=null;showLogin('Oturum kapatıldı.')});

// ---------- navigation ----------
function buildNav(){
 const nav=$('#nav');nav.replaceChildren();let group='';
 for(const p of PAGES){if(p.perm&&!ctx.can(p.perm))continue;if(p.group!==group){group=p.group;nav.append(h('p',{class:'nav-group',text:group}))}
  nav.append(h('a',{href:'#/'+p.id,class:'nav-link',dataset:{page:p.id}},icon(p.icon),h('span',{text:p.label})))}
}
function go(id,params=''){location.hash='#/'+id+(params?'?'+params:'')}
async function route(){
 if(!ctx.me)return;
 const [path,query]=location.hash.slice(2).split('?'),page=PAGES.find(p=>p.id===path&&(!p.perm||ctx.can(p.perm)))??PAGES[0];
 document.querySelectorAll('.nav-link').forEach(a=>a.classList.toggle('active',a.dataset.page===page.id));
 document.body.classList.remove('nav-open');
 const main=$('#main');main.replaceChildren();main.focus({preventScroll:true});window.scrollTo(0,0);
 document.title=page.label+' · SPORTS DYNASTY Yönetim';
 try{await page.render(main,ctx,new URLSearchParams(query||''))}catch(e){main.append(h('div',{class:'empty error'},h('strong',{text:'Sayfa açılamadı'}),h('p',{text:e.message})))}
}
addEventListener('hashchange',route);
$('#menu').addEventListener('click',()=>document.body.classList.toggle('nav-open'));
$('#theme').addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));

// ---------- global search ----------
let searchTimer=0,searchSeq=0;
const results=$('#search-results');
$('#search').addEventListener('input',e=>{clearTimeout(searchTimer);const q=e.target.value.trim();if(q.length<2){results.hidden=true;return}searchTimer=setTimeout(()=>search(q),250)});
$('#search').addEventListener('keydown',e=>{if(e.key==='Escape'){results.hidden=true;e.target.blur()}if(e.key==='ArrowDown'){results.querySelector('a')?.focus();e.preventDefault()}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#search').focus()}});
document.addEventListener('click',e=>{if(!e.target.closest('.search'))results.hidden=true});
async function search(q){
 const seq=++searchSeq;
 try{const r=await api(ADMIN+'/search?q='+encodeURIComponent(q));if(seq!==searchSeq)return;
  const groups=[['Kullanıcılar',r.users.map(u=>({t:u.username||'Profil yok',s:(u.company||'Şirket yok')+(u.suspended?' · askıda':''),href:'#/users?id='+u.id}))],
   ['Kulüpler',r.clubs.map(c=>({t:c.name,s:(c.ai?'Yapay zekâ · ':'')+({football:'Futbol',basketball:'Basketbol',esports:'E-spor',boxing:'Boks'}[c.sport]||c.sport),href:'#/athletes?club='+c.id}))],
   ['Sporcular',r.athletes.map(a=>({t:a.name+' · '+a.rating,s:a.position+' · '+(a.club||'Serbest'),href:'#/athletes?id='+a.id}))]];
  results.replaceChildren(...groups.filter(g=>g[1].length).map(([title,items])=>h('div',{class:'sr-group'},h('p',{text:title}),items.map(i=>h('a',{href:i.href,onclick:()=>{results.hidden=true;$('#search').value=''}},h('strong',{text:i.t}),h('small',{text:i.s}))))));
  if(!results.children.length)results.append(h('p',{class:'sr-empty',text:'Sonuç yok'}));
  results.hidden=false;
 }catch(e){toast(e.message,'error')}
}

// ---------- notification centre (pending work) ----------
async function refreshBadges(){
 if(!ctx.me)return;
 try{const [d,lc]=await Promise.all([api(ADMIN+'/dashboard'),api(ADMIN+'/live-config').catch(()=>null)]);const m=d.metrics;
  const items=[
   {n:m.support_open??0,t:'Cevap bekleyen destek talebi',href:'#/support'},{n:m.reports_pending,t:'Bekleyen şikâyet',href:'#/moderation'},{n:m.sanctions_pending,t:'Onay bekleyen lig yaptırımı',href:'#/dashboard'},
   {n:m.portrait_failed,t:'Başarısız portre üretimi',href:'#/athletes?portrait=failed'},{n:m.flagged,t:'Hile şüphesiyle işaretli hesap',href:'#/users?status=flagged'},
   {n:m.users_suspended,t:'Askıdaki hesap',href:'#/users?status=suspended'},
   {n:lc?.live?.config?.maintenance?.enabled?1:0,t:'Bakım modu açık: oyuncular giremiyor',href:'#/live'},{n:lc?.testing?1:0,t:'Testte bekleyen ayar sürümü',href:'#/live'}].filter(i=>i.n>0);
  const total=items.reduce((a,i)=>a+i.n,0);$('#bell-count').textContent=total>99?'99+':String(total);$('#bell-count').hidden=!total;
  $('#notif-list').replaceChildren(...(items.length?items.map(i=>h('a',{href:i.href,class:'notif',onclick:()=>$('#notif').hidden=true},h('strong',{text:num(i.n)}),h('span',{text:i.t}))):[h('p',{class:'muted',text:'Bekleyen iş yok.'})]));
  $('#notif-time').textContent='Güncellendi: '+ago(d.generatedAt);
 }catch{}
}
$('#bell').addEventListener('click',()=>{const p=$('#notif');p.hidden=!p.hidden;if(!p.hidden)refreshBadges()});
setInterval(refreshBadges,60000);

// ---------- live server status ----------
async function status(){
 const s=await health(),pill=$('#status');pill.className='status '+(s.ok?(s.ms>1500?'slow':'up'):'down');
 pill.querySelector('span').textContent=s.ok?'Sunucu çalışıyor · '+s.ms+' ms':'Sunucuya ulaşılamıyor';
 pill.title=s.ok?'Şema sürümü '+s.schema:'API sağlık kontrolü başarısız';
}
status();setInterval(status,30000);

// ---------- boot ----------
if(session.token)start().catch(e=>{session.set(null);showLogin(e.status===401?'Oturum sona erdi.':e.message)});else showLogin('');
