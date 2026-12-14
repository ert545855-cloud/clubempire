// Athlete archive: card grid with filters, an editor drawer (edit, move, archive, portrait retry) and an audit trail.
import {api,ADMIN} from '../api.js';
import {h,icon,num,money,dateTime,skeleton,empty,errorBox,act,dialog,drawer,SPORTS,STAT_LABELS,RARITY,rarityOf} from '../ui.js';
import {cardPreview} from './card.js';

const PORTRAIT={pending:'Kuyrukta',running:'Üretiliyor',ready:'Hazır',failed:'Başarısız'};
export default async function athletes(main,ctx,params){
 let studio;try{studio=await api(ADMIN+'/character-studio')}catch(e){main.append(errorBox(e,()=>location.reload()));return}
 const sport=h('select',{'aria-label':'Branş'},h('option',{value:'',text:'Tüm branşlar'}),Object.entries(SPORTS).map(([k,v])=>h('option',{value:k,text:v})));
 const club=h('select',{'aria-label':'Kulüp'},h('option',{value:'',text:'Tüm kulüpler'}),studio.clubs.map(c=>h('option',{value:c.id,text:c.name+' · '+SPORTS[c.sport]})));
 const q=h('input',{type:'search',placeholder:'Sporcu adı','aria-label':'Sporcu ara'});
 const grid=h('div',{class:'card-grid'});
 if(params.get('club'))club.value=params.get('club');
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Sporcu arşivi'}),h('p',{class:'muted',text:'Oyundaki sporcular, portre durumları ve yönetici düzenlemeleri.'})),
  h('div',{class:'toolbar'},ctx.can('athletes.write')&&h('a',{class:'button gold',href:'#/studio'},icon('plus'),'Yeni sporcu'))),
  h('section',{class:'panel'},h('div',{class:'filters'},h('label',{class:'search-field'},icon('search'),q),sport,club),grid));
 let t=0;q.oninput=()=>{clearTimeout(t);t=setTimeout(load,300)};sport.onchange=club.onchange=load;
 async function load(){
  grid.replaceChildren(skeleton(4));
  const p=new URLSearchParams();if(q.value.trim())p.set('q',q.value.trim());if(sport.value)p.set('sport',sport.value);if(club.value)p.set('clubId',club.value);
  try{const d=await api(ADMIN+'/character-studio?'+p);let list=d.players;if(params.get('portrait')==='failed')list=list.filter(a=>a.portrait_status==='failed');
   grid.replaceChildren(...(list.length?list.map(a=>h('button',{class:'athlete '+(a.card_rarity||rarityOf(a.rating)),onclick:()=>open(a.id)},
    h('span',{class:'a-rating',text:a.rating}),h('span',{class:'a-pos',text:a.position}),h('strong',{class:'a-name',text:a.name}),
    h('small',{class:'muted',text:(SPORTS[a.sport]||a.sport)+' · '+(a.club_name||'Serbest')+' · '+a.age+' yaş'}),
    h('span',{class:'tag '+(a.portrait_status==='failed'?'red':a.portrait_status==='ready'?'green':''),text:'Portre: '+(PORTRAIT[a.portrait_status]||'Yerel')}))):[empty('Sporcu bulunamadı','Filtreleri değiştir veya stüdyodan yeni sporcu yayınla.')]));
  }catch(e){grid.replaceChildren(errorBox(e,load))}
 }
 async function open(id){
  const dr=drawer('Sporcu');
  const render=async()=>{dr.body.replaceChildren(skeleton(6));
   let d;try{d=await api(ADMIN+'/athletes/'+id)}catch(e){dr.body.replaceChildren(errorBox(e,render));return}
   const a=d.athlete,rules=studio.rules[a.sport],write=ctx.can('athletes.write')&&!a.retired_at,playerClub=a.club_id&&!a.ai_club;
   dr.setTitle(a.name);
   const form=h('form',{class:'edit-form'});
   const field=(label,name,attrs)=>h('label',{class:'field'},h('span',{text:label}),h('input',{name,...attrs,disabled:!write}));
   form.append(h('div',{class:'fields'},field('Ad soyad','name',{value:a.name,required:true,minlength:3,maxlength:64}),field('Yaş','age',{type:'number',value:a.age,min:16,max:50,required:true}),
    h('label',{class:'field'},h('span',{text:'Mevki'}),h('select',{name:'position',disabled:!write},rules.positions.map(p=>h('option',{value:p,selected:p===a.position,text:p})))),
    field('Genel güç','rating',{type:'number',value:a.rating,min:1,max:100,required:true}),field('Potansiyel','potential',{type:'number',value:a.potential,min:1,max:100,required:true})),
    h('h3',{text:'Performans özellikleri'}),h('div',{class:'fields'},rules.stats.map(k=>field(STAT_LABELS[k]||k,'attr_'+k,{type:'number',value:a.attributes?.[k]??a.rating,min:1,max:100,required:true}))),
    write&&h('button',{class:'gold',type:'submit'},icon('check',16),'Değişiklikleri kaydet'));
   const preview=h('div',{class:'preview-slot'});const redraw=()=>{const f=new FormData(form);preview.replaceChildren(cardPreview({name:f.get('name'),rating:Number(f.get('rating')),position:f.get('position'),sport:a.sport,portrait:a.portrait_status==='ready'?a.id:null,attributes:Object.fromEntries(rules.stats.map(k=>[k,Number(f.get('attr_'+k))]))}))};
   form.oninput=redraw;
   form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form);if(Number(f.get('potential'))<Number(f.get('rating'))){dialog({title:'Potansiyel genel güçten düşük olamaz',reason:false,confirm:'Tamam'});return}
    const v=await dialog({title:'Sporcuyu güncelle',text:playerClub?'Bu sporcu bir oyuncunun kadrosunda; maaş ve kadro gücü yeniden hesaplanır.':'Değişiklik oyuna hemen yansır.',confirm:'Kaydet'});if(!v)return;
    const r=await act(form.querySelector('[type=submit]'),()=>api(ADMIN+'/athletes/'+id,{name:String(f.get('name')).trim(),age:Number(f.get('age')),position:f.get('position'),rating:Number(f.get('rating')),potential:Number(f.get('potential')),attributes:Object.fromEntries(rules.stats.map(k=>[k,Number(f.get('attr_'+k))])),reason:v.reason}),'Sporcu güncellendi');if(r){render();load()}};
   const clubs=studio.clubs.filter(c=>c.sport===a.sport);
   const move=async()=>{const v=await dialog({title:'Sporcuyu taşı',text:'Oyuncu kulübüne atanırsa sözleşme ve günlük maaş oluşur.',confirm:'Taşı',fields:[{name:'clubId',label:'Hedef',type:'select',value:'',options:[{value:'',label:'Serbest oyuncu havuzu'},...clubs.filter(c=>c.id!==a.club_id).map(c=>({value:c.id,label:c.name+' · '+c.size+'/40'}))]}]});
    if(v){const r=await act(null,()=>api(ADMIN+'/athletes/'+id+'/move',{clubId:v.clubId||null,reason:v.reason}),'Sporcu taşındı');if(r){render();load()}}};
   const archive=async()=>{const v=await dialog({title:'Sporcuyu arşivle',text:'Sporcu serbest havuzdan çıkar ve oyunda kullanılmaz. Kayıt silinmez.',danger:true,confirm:'Arşivle'});if(v){const r=await act(null,()=>api(ADMIN+'/athletes/'+id+'/archive',{reason:v.reason}),'Sporcu arşivlendi');if(r){render();load()}}};
   const retry=async()=>{const v=await dialog({title:'Portreyi yeniden kuyruğa al',confirm:'Kuyruğa al'});if(v){const r=await act(null,()=>api(ADMIN+'/character-studio/'+id+'/portrait-retry',{reason:v.reason}),'Portre kuyruğa alındı');if(r)render()}};
   redraw();
   dr.body.replaceChildren(h('div',{class:'athlete-head'},preview,h('dl',{class:'facts'},
     h('div',{},h('dt',{text:'Branş'}),h('dd',{text:SPORTS[a.sport]||a.sport})),h('div',{},h('dt',{text:'Kulüp'}),h('dd',{text:a.retired_at?'Arşivde':a.club||'Serbest oyuncu'})),
     h('div',{},h('dt',{text:'Kart'}),h('dd',{text:RARITY[a.card_rarity]||a.card_rarity})),h('div',{},h('dt',{text:'Piyasa değeri'}),h('dd',{text:money(a.value)})),
     h('div',{},h('dt',{text:'Portre'}),h('dd',{text:PORTRAIT[a.portrait_status]||'Yerel portre'})),h('div',{},h('dt',{text:'Transfer listesi'}),h('dd',{text:a.listing_id?'Listede':'Değil'})))),
    playerClub&&h('p',{class:'note',text:'Bu sporcu bir oyuncunun kadrosunda. Özellikleri düzenlenebilir; kulübü panelden değiştirilemez (transfer piyasası kullanılır).'}),
    a.retired_at&&h('p',{class:'note',text:'Arşivlenmiş sporcu: '+dateTime(a.retired_at)}),
    ctx.can('athletes.write')&&!a.retired_at&&h('div',{class:'actions'},!playerClub&&h('button',{class:'ghost',onclick:move},icon('move',16),'Kulübe ata / serbest bırak'),!a.club_id&&h('button',{class:'danger-ghost',onclick:archive},icon('archive',16),'Arşivle'),a.portrait_status==='failed'&&h('button',{class:'ghost',onclick:retry},icon('refresh',16),'Portreyi tekrar dene')),
    form,h('section',{class:'sub'},h('h3',{text:'İşlem kaydı'}),d.log.length?h('table',{class:'table compact'},h('tbody',{},d.log.map(l=>h('tr',{},[l.action,l.reason,l.admin||'—',dateTime(l.created_at)].map(c=>h('td',{text:c})))))):empty('Kayıt yok')));
  };
  render();
 }
 await load();
 if(params.get('id'))open(params.get('id'));
}
