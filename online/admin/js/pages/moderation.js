// Moderation centre: reported community posts and chat, reported news comments, alliance names.
import {api,ADMIN} from '../api.js';
import {h,icon,num,dateTime,ago,skeleton,empty,errorBox,act,dialog} from '../ui.js';

const TABS=[['community','Topluluk şikâyetleri'],['news','Haber yorumları'],['alliances','İttifaklar'],['log','Son kararlar']];
const REASON={spam:'Spam',abuse:'Hakaret / taciz',threat:'Tehdit',other:'Diğer'};
const ACTION={moderation_hide:'Gizlendi',moderation_dismiss:'Şikâyet reddedildi',moderation_alliance_rename:'İttifak yeniden adlandırıldı',moderation_alliance_disband:'İttifak dağıtıldı',moderation_alliance_clear_description:'İttifak tanıtımı silindi'};
export default async function moderation(main,ctx,params){
 let tab=params.get('tab')||'community';const canMod=ctx.can('community.moderate');
 const chips=h('div',{class:'chips',role:'tablist'}),stats=h('section',{class:'live-strip support-stats'}),list=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Moderasyon merkezi'}),h('p',{class:'muted',text:'Oyuncu şikâyetleri en çok bildirilenden başlayarak. Her karar gerekçesiyle işlem kaydına yazılır.'}))),stats,h('section',{class:'panel'},chips,list));
 let d=null;
 const drawChips=()=>chips.replaceChildren(...TABS.map(([v,l])=>h('button',{role:'tab','aria-selected':String(v===tab),class:'chip'+(v===tab?' on':''),text:l+(d&&v!=='log'?' ('+(d[v]?.length??0)+')':''),onclick:()=>{tab=v;drawChips();draw()}})));
 const stat=(v,l)=>h('div',{},h('strong',{text:num(v)}),h('small',{class:'muted',text:l}));
 async function load(){list.replaceChildren(skeleton(5));
  try{d=await api(ADMIN+'/moderation')}catch(e){list.replaceChildren(errorBox(e,load));return}
  stats.replaceChildren(stat(d.community.length,'bekleyen topluluk içeriği'),stat(d.community.reduce((n,x)=>n+x.reports,0),'toplam şikâyet'),stat(d.news.length,'bekleyen haber yorumu'),stat(d.alliances.length,'ittifak'),stat(d.alliances.reduce((n,x)=>n+x.members,0),'ittifak üyesi'),stat(d.log.length,'son karar'));
  drawChips();draw();
 }
 const reasons=s=>(s||'').split(' · ').map(r=>REASON[r]||r).join(', ');
 function draw(){
  if(!d)return;
  if(tab==='community'){if(!d.community.length)return list.replaceChildren(empty('Bekleyen şikâyet yok','Topluluk temiz görünüyor.'));
   list.replaceChildren(...d.community.map(x=>h('article',{class:'mod-card'},
    h('div',{class:'mod-head'},h('strong',{text:x.username||'Profil yok'}),h('span',{class:'tag red',text:num(x.reports)+' şikâyet'}),h('span',{class:'muted small',text:(x.kind==='chat'?'Sohbet · '+(x.room_code||''):'Paylaşım')+' · '+ago(x.first_at)})),
    h('blockquote',{text:x.body}),h('p',{class:'muted small',text:'Nedenler: '+reasons(x.reasons)}),
    canMod&&h('div',{class:'toolbar'},h('button',{class:'danger small',onclick:()=>decide('community',x.entry_id,'hide')},icon('ban',14),'Gizle'),h('button',{class:'ghost small',onclick:()=>decide('community',x.entry_id,'dismiss')},icon('check',14),'Şikâyeti reddet')))))}
  else if(tab==='news'){if(!d.news.length)return list.replaceChildren(empty('Bekleyen yorum şikâyeti yok'));
   list.replaceChildren(...d.news.map(x=>h('article',{class:'mod-card'},h('div',{class:'mod-head'},h('strong',{text:x.username||'Profil yok'}),h('span',{class:'tag red',text:num(x.reports)+' şikâyet'}),h('span',{class:'muted small',text:ago(x.first_at)})),
    h('blockquote',{text:x.body}),h('p',{class:'muted small',text:'Nedenler: '+(x.reasons||'—')}),
    canMod&&h('div',{class:'toolbar'},h('button',{class:'danger small',onclick:()=>decide('news',x.comment_id,'hide')},icon('ban',14),'Gizle'),h('button',{class:'ghost small',onclick:()=>decide('news',x.comment_id,'dismiss')},icon('check',14),'Şikâyeti reddet')))))}
  else if(tab==='alliances'){if(!d.alliances.length)return list.replaceChildren(empty('Henüz ittifak yok'));
   list.replaceChildren(h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['İttifak','Lider','Üye','Kuruluş',''].map(c=>h('th',{text:c})))),
    h('tbody',{},d.alliances.map(a=>h('tr',{},h('td',{},h('strong',{text:'['+a.tag+'] '+a.name}),a.description?h('p',{class:'muted small',text:a.description}):null),h('td',{text:a.leader||'—'}),h('td',{text:num(a.members)}),h('td',{text:dateTime(a.created_at)}),
     h('td',{},canMod&&h('div',{class:'toolbar'},h('button',{class:'ghost small',onclick:()=>rename(a)},icon('edit',14),'Yeniden adlandır'),a.description&&h('button',{class:'ghost small',onclick:()=>alliance(a,'clear_description')},'Tanıtımı sil'),h('button',{class:'danger small',onclick:()=>alliance(a,'disband')},icon('ban',14),'Dağıt')))))))))}
  else{if(!d.log.length)return list.replaceChildren(empty('Henüz karar yok'));
   list.replaceChildren(h('div',{class:'table-wrap'},h('table',{class:'table'},h('thead',{},h('tr',{},['Karar','Hedef','Gerekçe','Yönetici','Zaman'].map(c=>h('th',{text:c})))),
    h('tbody',{},d.log.map(x=>h('tr',{},h('td',{text:ACTION[x.action]||x.action}),h('td',{class:'mono',text:x.target}),h('td',{text:x.reason}),h('td',{text:x.username||'—'}),h('td',{text:dateTime(x.created_at)})))))))}
 }
 async function decide(kind,id,action){
  const v=await dialog({title:action==='hide'?'İçeriği gizle':'Şikâyeti reddet',text:action==='hide'?'İçerik oyunda artık görünmez.':'İçerik yayında kalır, şikâyet kapanır.',confirm:action==='hide'?'Gizle':'Reddet',danger:action==='hide'});
  if(!v)return;if(await act(null,()=>api(ADMIN+'/moderation/'+kind+'/'+id,{action,reason:v.reason}),action==='hide'?'İçerik gizlendi':'Şikâyet reddedildi'))load();
 }
 async function rename(a){
  const v=await dialog({title:'İttifakı yeniden adlandır',text:'Üyelere bildirim gider ve ittifak günlüğüne yazılır.',confirm:'Kaydet',fields:[{name:'name',label:'Yeni ad',value:a.name,required:true,min:3,max:32},{name:'tag',label:'Kısaltma (2-4 harf/rakam)',value:a.tag,required:true,min:2,max:4}]});
  if(!v)return;if(await act(null,()=>api(ADMIN+'/moderation/alliances/'+a.id,{action:'rename',name:v.name.trim(),tag:v.tag.trim().toUpperCase(),reason:v.reason}),'İttifak yeniden adlandırıldı'))load();
 }
 async function alliance(a,action){
  const v=await dialog({title:action==='disband'?'İttifakı dağıt':'Tanıtımı sil',text:action==='disband'?'"'+a.name+'" silinir, '+a.members+' üyeye bildirim gider. Geri alınamaz.':'İttifak tanıtım metni silinir.',confirm:action==='disband'?'Dağıt':'Sil',danger:true});
  if(!v)return;if(await act(null,()=>api(ADMIN+'/moderation/alliances/'+a.id,{action,reason:v.reason}),action==='disband'?'İttifak dağıtıldı':'Tanıtım silindi'))load();
 }
 await load();
}
