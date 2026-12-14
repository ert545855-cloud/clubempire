// Audit log: every admin action with reason, actor, target and details.
import {api,ADMIN} from '../api.js';
import {h,icon,dateTime,skeleton,errorBox,empty} from '../ui.js';

const ACTIONS={character_create:'Sporcu oluşturma',portrait_retry:'Portre yeniden kuyruk',user_suspend:'Uzaklaştırma',user_unsuspend:'Uzaklaştırma kaldırma',user_flag:'Hile şüphesi',user_unflag:'İşaret kaldırma',user_notify:'Oyuncuya bildirim',user_reward:'Ödül',admin_role_set:'Yetki verme',admin_role_remove:'Yetki kaldırma',athlete_edit:'Sporcu düzenleme',athlete_bulk:'Toplu sporcu',athlete_move:'Sporcu taşıma',athlete_archive:'Sporcu arşivleme',report_export:'Rapor dışa aktarma',suspend:'Uzaklaştırma (eski)',restore:'Hesap açma (eski)',verify:'Şirket doğrulama',unverify:'Doğrulama kaldırma',league_sanction_approve:'Yaptırım onayı',league_sanction_reject:'Yaptırım reddi',config_draft:'Ayar taslağı',config_test:'Ayar testi',config_publish:'Ayar yayını',config_discard:'Ayar sürümü kaldırma',config_rollback:'Ayar geri alma',maintenance_on:'Bakım modu açma',maintenance_off:'Bakım modu kapama',support_update:'Destek talebi güncelleme',support_status:'Destek talebi durumu'};
export default async function audit(main){
 let page=0;const q=h('input',{type:'search',placeholder:'İşlem, gerekçe, yönetici veya hedef kimliği','aria-label':'Kayıtlarda ara'});
 const list=h('div',{class:'timeline'}),more=h('button',{class:'ghost',hidden:true,text:'Daha eski kayıtlar',onclick:()=>{page++;load(true)}});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'İşlem kayıtları'}),h('p',{class:'muted',text:'Yönetici işlemleri silinemez ve değiştirilemez.'}))),
  h('section',{class:'panel'},h('div',{class:'filters'},h('label',{class:'search-field'},icon('search'),q)),list,more));
 let t=0;q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{page=0;load()},300)};
 async function load(append=false){if(!append)list.replaceChildren(skeleton(6));
  try{const d=await api(ADMIN+'/audit?page='+page+(q.value.trim()?'&q='+encodeURIComponent(q.value.trim()):''));
   if(!append)list.replaceChildren();
   list.append(...d.rows.map(r=>h('article',{class:'tl-item'},h('span',{class:'tl-dot'}),h('div',{},h('div',{class:'row-between'},h('strong',{text:ACTIONS[r.action]||r.action}),h('time',{class:'muted',datetime:r.created_at,text:dateTime(r.created_at)})),
    h('p',{text:r.reason}),h('small',{class:'muted',text:(r.admin||'Bilinmeyen yönetici')+' · hedef '+r.target}),r.details&&h('details',{},h('summary',{text:'Ayrıntılar'}),h('pre',{class:'code',text:JSON.stringify(r.details,null,1)}))))));
   if(!list.children.length)list.append(empty('Kayıt yok'));more.hidden=!d.hasMore;
  }catch(e){list.replaceChildren(errorBox(e,()=>load()))}}
 await load();
}
