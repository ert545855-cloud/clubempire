// Admin team and role matrix. Founder and super admin can grant roles; the last founder is protected.
import {api,ADMIN} from '../api.js';
import {h,icon,ago,date,skeleton,errorBox,act,dialog,empty} from '../ui.js';

const PERM={view:'Görüntüleme',export:'Rapor dışa aktarma','users.moderate':'Uzaklaştırma ve işaretleme','users.notify':'Oyuncuya bildirim','economy.grant':'Para ve altın ödülü','athletes.write':'Sporcu oluşturma ve düzenleme','assets.write':'Görsel varlık yönetimi','team.manage':'Yetki verme','sanctions.decide':'Lig yaptırımı kararı','config.edit':'Canlı ayar taslağı','config.publish':'Canlı ayar yayını ve bakım modu','support.handle':'Destek taleplerini yanıtlama','content.publish':'Duyuru ve etkinlik yayını','community.moderate':'Topluluk moderasyonu'};
export default async function team(main,ctx){
 const body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Ekip ve yetkiler'}),h('p',{class:'muted',text:'Yönetim paneline yalnız burada rolü olan hesaplar girebilir. Rol değişince üyenin oturumu kapanır.'})),
  h('div',{class:'toolbar'},ctx.can('team.manage')&&h('button',{class:'gold',onclick:()=>edit()},icon('plus',16),'Yetki ver'))),body);
 let roles=[];
 async function load(){body.replaceChildren(skeleton(4));
  try{const d=await api(ADMIN+'/team');roles=d.roles;
   body.replaceChildren(
    h('section',{class:'panel'},h('h2',{text:'Ekip ('+d.members.length+')'}),d.members.length?h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Üye','Rol','Yetkiyi veren','Tarih','Son görülme',''].map(c=>h('th',{text:c})))),
     h('tbody',{},d.members.map(m=>h('tr',{},h('td',{},h('strong',{text:m.username||'Profil yok'}),m.id===ctx.me.userId?h('span',{class:'tag gold',text:'Sen'}):null),h('td',{},h('span',{class:'role '+m.role,text:roles.find(r=>r.role===m.role)?.label||m.role})),
      h('td',{text:m.granted_by||'—'}),h('td',{text:date(m.created_at)}),h('td',{text:ago(m.last_seen_at)}),
      h('td',{},ctx.can('team.manage')&&m.id!==ctx.me.userId&&m.username?h('button',{class:'ghost small',onclick:()=>edit(m)},icon('edit',14),'Değiştir'):null)))))):empty('Ekip boş')),
    h('section',{class:'panel'},h('h2',{text:'Rol ve yetki tablosu'}),h('div',{class:'table-wrap'},h('table',{class:'table matrix'},h('thead',{},h('tr',{},h('th',{text:'Rol'}),Object.values(PERM).map(p=>h('th',{text:p})))),
     h('tbody',{},roles.map(r=>h('tr',{},h('th',{},h('span',{class:'role '+r.role,text:r.label})),Object.keys(PERM).map(p=>h('td',{class:'c'},r.permissions.includes(p)?icon('check',16):h('span',{class:'dim',text:'—'})))))))))
   );
  }catch(e){body.replaceChildren(errorBox(e,load))}}
 async function edit(m){
  const v=await dialog({title:m?m.username+' yetkisi':'Yetki ver',text:'Kurucu ve süper yönetici rollerini yalnız kurucu verebilir. Son kurucunun yetkisi kaldırılamaz.',confirm:'Kaydet',danger:false,
   fields:[...(m?[]:[{name:'username',label:'Kullanıcı adı',type:'text',required:true,min:3,max:32}]),{name:'role',label:'Rol',type:'select',value:m?.role||'read_only',options:[...roles.map(r=>({value:r.role,label:r.label})),...(m?[{value:'',label:'Yetkiyi kaldır'}]:[])]}]});
  if(!v)return;
  const r=await act(null,()=>api(ADMIN+'/team',{username:m?m.username:v.username.trim(),role:v.role||null,reason:v.reason}),'Yetki güncellendi');if(r)load();
 }
 await load();
}
