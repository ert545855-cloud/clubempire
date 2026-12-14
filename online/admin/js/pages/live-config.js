// Live settings: emergency maintenance, draft → test (admins only) → live, feature flags, version history and rollback.
import {api,ADMIN} from '../api.js';
import {h,icon,dateTime,skeleton,errorBox,act,dialog,toast,empty} from '../ui.js';

const SWITCHES=[['registrations','open','Yeni kayıtlar açık'],['transfers','open','Transfer piyasası açık'],['packs','open','Paket satışları açık'],['shop','open','Mağaza açık'],['dailyRewards','enabled','Günlük ödüller açık']];
const AUD={all:'Herkes',admins:'Yalnız yöneticiler',percent:'Kademeli (%)'};
export default async function liveConfig(main,ctx){
 const body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Canlı ayarlar'}),h('p',{class:'muted',text:'APK gerekmeden oyuna yansır. Değişiklik önce taslak olur, sonra yalnız yöneticilerde test edilir, en son canlıya çıkar. Sunucu her kuralı kendisi uygular.'}))),body);
 const canEdit=ctx.can('config.edit'),canPublish=ctx.can('config.publish');
 async function load(){
  body.replaceChildren(skeleton(6));
  let d;try{d=await api(ADMIN+'/live-config')}catch(e){body.replaceChildren(errorBox(e,load));return}
  const live=d.live.config,base=structuredClone((d.draft??d.testing??d.live).config);
  const call=(path,payload,msg)=>act(null,()=>api(ADMIN+'/live-config/'+path,payload),msg).then(r=>{if(r)load()});

  // ---------- emergency brake ----------
  const m=live.maintenance;
  const brake=h('section',{class:'panel brake'+(m.enabled?' on':'')},
   h('div',{class:'row-between'},h('div',{},h('h2',{text:m.enabled?'Bakım modu AÇIK':'Oyun açık'}),h('p',{class:'muted',text:m.enabled?'Oyuncular oyuna giremiyor; yöneticiler girebiliyor. Mesaj: '+m.message:'Acil durumda oyunu tek dokunuşla bakıma al. Bu düğme test aşamasını atlar.'})),
    canPublish&&h('button',{class:m.enabled?'gold':'danger',onclick:async()=>{
     const v=await dialog({title:m.enabled?'Bakım modunu kapat':'Oyunu bakıma al',text:m.enabled?'Oyuncular hemen yeniden girebilir.':'Açık oturumlar dahil bütün oyuncular bakım ekranını görür.',danger:!m.enabled,confirm:m.enabled?'Bakımı bitir':'Bakıma al',
      fields:m.enabled?[]:[{name:'message',label:'Oyunculara gösterilecek mesaj',type:'textarea',value:m.message,max:300}]});
     if(v)call('maintenance',{enabled:!m.enabled,...(v.message?{message:v.message}:{}),reason:v.reason},m.enabled?'Bakım modu kapatıldı':'Oyun bakıma alındı')}},icon(m.enabled?'check':'lock',16),m.enabled?'Bakımı bitir':'Acil bakım modu')));

  // ---------- stages ----------
  const stage=(title,v,cls,actions)=>h('article',{class:'stage '+cls},h('div',{class:'row-between'},h('h3',{text:title}),v?.id?h('span',{class:'tag',text:'#'+v.id}):h('span',{class:'tag',text:v?'Varsayılan':'Yok'})),
   v?h('p',{text:v.note||'—'}):h('p',{class:'muted',text:'Bu aşamada sürüm yok.'}),v?.created_at&&h('small',{class:'muted',text:(v.published_by||v.created_by||'—')+' · '+dateTime(v.published_at||v.created_at)}),v&&v!==d.live&&h('p',{class:'small muted',text:summary(diff(live,v.config))}),actions&&h('div',{class:'actions'},actions));
  const stages=h('section',{class:'stages'},
   stage('Taslak',d.draft,'draft',d.draft&&[canPublish&&h('button',{class:'ghost small',onclick:async()=>{const v=await dialog({title:'Taslağı teste al',text:'Yalnız yönetici hesapları bu ayarları görür ve dener.',confirm:'Teste al'});if(v)call('test',{reason:v.reason},'Taslak teste alındı')}},icon('bolt',14),'Teste al'),
    canEdit&&h('button',{class:'danger-ghost small',onclick:async()=>{const v=await dialog({title:'Taslağı sil',danger:true,confirm:'Sil'});if(v)call('discard',{stage:'draft',reason:v.reason},'Taslak silindi')}},'Sil')]),
   stage('Test (yalnız yöneticiler)',d.testing,'testing',d.testing&&[canPublish&&h('button',{class:'gold small',onclick:async()=>{const v=await dialog({title:'Canlıya al',text:summary(diff(live,d.testing.config)),confirm:'Canlıya al'});if(v)call('publish',{reason:v.reason},'Ayarlar canlıda')}},icon('upload',14),'Canlıya al'),
    canEdit&&h('button',{class:'danger-ghost small',onclick:async()=>{const v=await dialog({title:'Testi bitir',text:'Test sürümü arşive alınır; canlı ayarlar değişmez.',confirm:'Testi bitir'});if(v)call('discard',{stage:'testing',reason:v.reason},'Test bitirildi')}},'Testi bitir')]),
   stage('Canlı',d.live,'live',null));

  // ---------- editor ----------
  const form=h('form',{class:'panel cfg-form'});
  const sw=(path,label)=>{const [a,b]=path;return h('label',{class:'switch'},h('input',{type:'checkbox',name:a+'.'+b,checked:!!base[a][b],disabled:!canEdit}),h('span',{class:'track'}),h('span',{text:label}))};
  const text=(label,name,value,attrs={})=>h('label',{class:'field'},h('span',{text:label}),h('input',{name,value,disabled:!canEdit,...attrs}));
  const flags=h('div',{class:'flags'});
  const flagRow=(k='',f={enabled:false,audience:'all',percent:100,note:''})=>{const row=h('div',{class:'flag-row'},
   h('input',{name:'fk',value:k,placeholder:'ozellikAdi',pattern:'[a-z][a-zA-Z0-9]{1,39}','aria-label':'Özellik anahtarı',disabled:!canEdit}),
   h('label',{class:'switch'},h('input',{type:'checkbox',name:'fe',checked:f.enabled,disabled:!canEdit}),h('span',{class:'track'}),h('span',{text:'Açık'})),
   h('select',{name:'fa','aria-label':'Kitle',disabled:!canEdit},Object.entries(AUD).map(([v,l])=>h('option',{value:v,selected:v===f.audience,text:l}))),
   h('input',{name:'fp',type:'number',min:0,max:100,value:f.percent,'aria-label':'Yüzde',disabled:!canEdit}),
   h('input',{name:'fn',value:f.note,placeholder:'Not',maxlength:200,'aria-label':'Not',disabled:!canEdit}),
   canEdit&&h('button',{type:'button',class:'icon-btn','aria-label':'Kaldır',onclick:()=>row.remove()},icon('x',16)));return row};
  for(const [k,f] of Object.entries(base.features))flags.append(flagRow(k,f));
  form.append(h('h2',{text:d.draft?'Taslağı düzenle':'Yeni taslak'}),h('p',{class:'muted small',text:'Başlangıç: '+(d.draft?'mevcut taslak':d.testing?'test sürümü':'canlı ayarlar')}),
   h('h3',{text:'Oyun anahtarları'}),h('div',{class:'switches'},SWITCHES.map(([a,b,l])=>sw([a,b],l))),
   h('h3',{text:'Bakım'}),h('div',{class:'switches'},sw(['maintenance','enabled'],'Bakım modu')),text('Bakım mesajı','maintenance.message',base.maintenance.message,{maxlength:300}),
   h('h3',{text:'Uygulama sürümü'}),h('div',{class:'fields'},text('Minimum sürüm','app.minVersion',base.app.minVersion,{pattern:'\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',required:true}),text('En son sürüm','app.latestVersion',base.app.latestVersion,{pattern:'\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',required:true}),text('Mağaza bağlantısı','app.storeUrl',base.app.storeUrl,{type:'url',placeholder:'https://…'})),
   h('div',{class:'switches'},sw(['app','forceUpdate'],'Minimum sürümün altındakileri zorunlu güncellemeye yönlendir')),text('Güncelleme mesajı','app.message',base.app.message,{maxlength:300}),
   h('p',{class:'muted small',text:'Not: 0.10.14 öncesi APK\'lar sürüm bilgisi göndermez; zorunlu güncelleme yalnız yeni APK\'lardan itibaren uygulanabilir.'}),
   h('div',{class:'row-between'},h('h3',{text:'Özellik anahtarları (beta, kademeli yayın)'}),canEdit&&h('button',{type:'button',class:'ghost small',onclick:()=>flags.append(flagRow())},icon('plus',14),'Ekle')),flags,
   canEdit&&text('Değişiklik notu','note','',{required:true,minlength:3,maxlength:200,placeholder:'Örn. Transfer dönemi kapanışı'}),
   canEdit&&h('button',{type:'submit',class:'gold'},icon('check',16),'Taslağı kaydet'));
  form.onsubmit=async e=>{e.preventDefault();if(!form.reportValidity())return;const f=new FormData(form),cfg=structuredClone(base);
   for(const [a,b] of [...SWITCHES.map(([a,b])=>[a,b]),['maintenance','enabled'],['app','forceUpdate']])cfg[a][b]=f.get(a+'.'+b)==='on';
   cfg.maintenance.message=String(f.get('maintenance.message')).trim();for(const k of ['minVersion','latestVersion','storeUrl','message'])cfg.app[k]=String(f.get('app.'+k)).trim();
   cfg.features={};for(const row of flags.querySelectorAll('.flag-row')){const k=row.querySelector('[name=fk]').value.trim();if(!k)continue;cfg.features[k]={enabled:row.querySelector('[name=fe]').checked,audience:row.querySelector('[name=fa]').value,percent:Number(row.querySelector('[name=fp]').value),note:row.querySelector('[name=fn]').value.trim()}}
   const changes=diff(live,cfg);if(!changes.length&&!d.draft){toast('Canlı ayarlarla aynı; kaydedilecek değişiklik yok','error');return}
   const ok=await dialog({title:'Taslağı kaydet',text:changes.length?'Canlıya göre değişiklikler: '+summary(changes):'Canlı ayarlarla aynı.',reason:false,confirm:'Kaydet'});if(!ok)return;
   const r=await act(form.querySelector('[type=submit]'),()=>api(ADMIN+'/live-config/draft',{config:cfg,note:String(f.get('note')).trim()}),'Taslak kaydedildi');if(r)load()};

  // ---------- history ----------
  const history=h('section',{class:'panel'},h('h2',{text:'Sürüm geçmişi'}),d.history.length?h('div',{class:'table-wrap'},h('table',{class:'table compact'},h('thead',{},h('tr',{},['#','Durum','Not','Yayınlayan','Tarih',''].map(c=>h('th',{text:c})))),
   h('tbody',{},d.history.map(v=>h('tr',{},h('td',{text:'#'+v.id}),h('td',{},h('span',{class:'tag '+(v.status==='live'?'done':''),text:v.status==='live'?'Canlı':'Arşiv'})),h('td',{text:v.note}),h('td',{text:v.published_by||v.created_by||'—'}),h('td',{text:dateTime(v.published_at||v.created_at)}),
    h('td',{},v.status!=='live'&&canPublish?h('button',{class:'ghost small',onclick:async()=>{const x=await dialog({title:'#'+v.id+' sürümüne dön',text:summary(diff(live,v.config))||'Canlı ayarlarla aynı.',confirm:'Geri al'});if(x)call('rollback',{versionId:v.id,reason:x.reason},'Sürüm yeniden yayınlandı')}},icon('refresh',14),'Geri al'):null)))))):empty('Henüz yayınlanmış sürüm yok','Varsayılan ayarlar kullanılıyor: her şey açık.'));
  body.replaceChildren(brake,stages,form,history);
 }
 await load();
}
/** Readable list of differences between two configs. */
function diff(a,b){const out=[];const walk=(x,y,p)=>{for(const k of new Set([...Object.keys(x||{}),...Object.keys(y||{})])){const xv=x?.[k],yv=y?.[k],path=p?p+'.'+k:k;
 if(xv&&yv&&typeof xv==='object'&&typeof yv==='object')walk(xv,yv,path);else if(JSON.stringify(xv)!==JSON.stringify(yv))out.push([path,xv,yv])}};walk(a,b,'');return out}
const LABEL={'registrations.open':'Kayıtlar','transfers.open':'Transfer piyasası','packs.open':'Paketler','shop.open':'Mağaza','dailyRewards.enabled':'Günlük ödüller','maintenance.enabled':'Bakım modu','maintenance.message':'Bakım mesajı','app.minVersion':'Minimum sürüm','app.latestVersion':'En son sürüm','app.forceUpdate':'Zorunlu güncelleme','app.message':'Güncelleme mesajı','app.storeUrl':'Mağaza bağlantısı'};
const fmt=v=>v===true?'açık':v===false?'kapalı':v===undefined?'yok':typeof v==='object'?'değişti':String(v);
function summary(changes){if(!changes.length)return 'Canlıyla aynı.';return changes.slice(0,8).map(([p,x,y])=>p.startsWith('features.')?'Özellik '+p.split('.')[1]+': '+(y===undefined?'kaldırıldı':x===undefined?'eklendi':'değişti'):(LABEL[p]||p)+': '+fmt(x)+' → '+fmt(y)).join(' · ')+(changes.length>8?' · +'+(changes.length-8):'')}
