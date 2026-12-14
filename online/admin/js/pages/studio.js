// Athlete studio: single athlete with live card preview, balanced attribute helper and random names;
// bulk generation of free agents; CSV import with validation before anything is written.
import {api,ADMIN,uuid} from '../api.js';
import {h,icon,num,act,dialog,toast,csvParse,empty,SPORTS,STAT_LABELS} from '../ui.js';
import {cardPreview} from './card.js';

const FIRST=['Arven','Talin','Miran','Lior','Kaven','Neris','Daren','Evin','Soren','Rivan','Leyan','Varen','Ilan','Toren','Marek','Arel','Corin','Emir','Galen','Kasim','Lucan','Nolan','Orin','Sander','Tarek'];
const LAST=['Veloran','Noveris','Kardell','Avenor','Darmel','Rovenn','Selvar','Torvane','Miralen','Vardis','Eldran','Kestrel','Calderon','Dunmere','Estrava','Falkner','Halden','Korvan','Navarre','Pellan'];
const pick=a=>a[Math.floor(Math.random()*a.length)];
const balanced=(stats,rating)=>{const s=Math.random();return Object.fromEntries(stats.map((k,i)=>[k,Math.max(1,Math.min(100,rating+Math.round(Math.sin((i+1)*(s*7+1))*9)))]))};

export default async function studio(main,ctx){
 const data=await api(ADMIN+'/character-studio');
 let mode='single';
 const tabs=h('div',{class:'chips',role:'tablist'}),slot=h('div');
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Sporcu stüdyosu'}),h('p',{class:'muted',text:'Yayınlanan sporcu doğrudan oyun veritabanına yazılır ve oyunda hemen kullanılabilir.'}))),tabs,slot);
 const drawTabs=()=>tabs.replaceChildren(...[['single','Tek sporcu'],['bulk','Toplu üretim'],['import','CSV içe aktar']].map(([v,l])=>h('button',{role:'tab','aria-selected':String(v===mode),class:'chip'+(v===mode?' on':''),text:l,onclick:()=>{mode=v;drawTabs();draw()}})));
 const draw=()=>slot.replaceChildren(mode==='single'?single():mode==='bulk'?bulk():importer());
 drawTabs();draw();

 function single(){
  const form=h('form',{class:'panel studio-form'}),preview=h('div',{class:'preview-slot sticky'});let requestId=null;
  const sport=h('select',{name:'sport'},Object.keys(data.rules).map(s=>h('option',{value:s,text:SPORTS[s]||s})));
  const position=h('select',{name:'position'}),club=h('select',{name:'clubId'}),attrs=h('div',{class:'fields'});
  const input=(label,name,a)=>h('label',{class:'field'},h('span',{text:label}),h('input',{name,...a}));
  form.append(h('h2',{text:'Kimlik'}),h('div',{class:'fields'},h('label',{class:'field'},h('span',{text:'Branş'}),sport),h('label',{class:'field'},h('span',{text:'Mevki'}),position),
    h('label',{class:'field wide'},h('span',{text:'Ad soyad'}),h('div',{class:'with-btn'},h('input',{name:'name',required:true,minlength:3,maxlength:64}),h('button',{type:'button',class:'ghost',text:'Rastgele',onclick:()=>{form.elements.name.value=pick(FIRST)+' '+pick(LAST);sync()}}))),
    input('Yaş','age',{type:'number',min:16,max:50,value:21,required:true}),input('Genel güç','rating',{type:'number',min:1,max:100,value:70,required:true}),input('Potansiyel','potential',{type:'number',min:1,max:100,value:80,required:true})),
   h('label',{class:'field'},h('span',{text:'Yayın hedefi'}),club),
   h('div',{class:'row-between'},h('h2',{text:'Performans özellikleri'}),h('button',{type:'button',class:'ghost',onclick:()=>{const r=Number(form.elements.rating.value);for(const [k,v] of Object.entries(balanced(data.rules[sport.value].stats,r)))form.elements['attr_'+k].value=v;sync()}},icon('bolt',16),'Dengeli dağıt')),attrs,
   input('İşlem açıklaması','reason',{required:true,minlength:5,maxlength:200,placeholder:'Örn. Yeni sezon serbest oyuncu havuzu'}),
   h('button',{type:'submit',class:'gold'},icon('upload',16),'Oyuna yayınla'));
  const fields=()=>{const r=data.rules[sport.value];position.replaceChildren(...[...new Set(r.positions)].map(p=>h('option',{value:p,text:p})));
   club.replaceChildren(h('option',{value:'',text:'Serbest oyuncu havuzu'}),...data.clubs.filter(c=>c.sport===sport.value).map(c=>h('option',{value:c.id,text:c.name+' · '+c.size+'/40'})));
   attrs.replaceChildren(...r.stats.map(k=>input(STAT_LABELS[k]||k,'attr_'+k,{type:'number',min:1,max:100,value:form.elements.rating?.value||70,required:true})));sync()};
  const sync=()=>{requestId=null;const f=new FormData(form),r=data.rules[sport.value];preview.replaceChildren(cardPreview({name:f.get('name'),rating:Number(f.get('rating')),position:f.get('position'),sport:sport.value,attributes:Object.fromEntries(r.stats.map(k=>[k,Number(f.get('attr_'+k))]))}),
   h('p',{class:'muted small',text:'Değer: '+num(Number(f.get('rating'))*1000)+' ₺ · Kulübe atanırsa günlük maaş: '+num(Math.ceil(Number(f.get('rating'))/5)*5*14.4)+' ₺'}),h('p',{class:'muted small',text:'Portre isteği üretim kuyruğuna alınır; üretim kapalıysa oyun yerel portre gösterir.'}))};
  sport.onchange=fields;form.oninput=sync;
  form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form),rating=Number(f.get('rating')),potential=Number(f.get('potential'));
   if(potential<rating){toast('Potansiyel genel güçten düşük olamaz','error');return}
   const dest=f.get('clubId')?data.clubs.find(c=>c.id===f.get('clubId'))?.name:'serbest oyuncu havuzu';
   const ok=await dialog({title:'Sporcuyu yayınla',text:f.get('name')+' '+dest+' için oyuna eklenecek.',reason:false,confirm:'Yayınla'});if(!ok)return;
   requestId=requestId||uuid();
   const r=await act(form.querySelector('[type=submit]'),()=>api(ADMIN+'/character-studio',{requestId,sport:sport.value,clubId:f.get('clubId')||null,name:String(f.get('name')).trim(),age:Number(f.get('age')),position:f.get('position'),rating,potential,attributes:Object.fromEntries(data.rules[sport.value].stats.map(k=>[k,Number(f.get('attr_'+k))])),reason:String(f.get('reason')).trim()}),r=>r.athlete.name+' oyuna eklendi');
   if(r){requestId=null;form.elements.name.value='';sync()}};
  fields();
  return h('div',{class:'studio'},form,preview);
 }

 function bulk(){
  const form=h('form',{class:'panel'});let requestId=uuid();
  const input=(label,name,a)=>h('label',{class:'field'},h('span',{text:label}),h('input',{name,...a}));
  form.append(h('h2',{text:'Serbest oyuncu üret'}),h('p',{class:'muted',text:'Kurgusal isimler, mevkilere dağıtılmış ve dengeli özellikli sporcular serbest oyuncu havuzuna eklenir. En fazla 50.'}),
   h('div',{class:'fields'},h('label',{class:'field'},h('span',{text:'Branş'}),h('select',{name:'sport'},Object.keys(data.rules).map(s=>h('option',{value:s,text:SPORTS[s]})))),
    input('Adet','count',{type:'number',min:1,max:50,value:10,required:true}),input('En düşük güç','minRating',{type:'number',min:30,max:99,value:55,required:true}),input('En yüksek güç','maxRating',{type:'number',min:30,max:99,value:75,required:true}),
    input('En küçük yaş','minAge',{type:'number',min:16,max:40,value:17,required:true}),input('En büyük yaş','maxAge',{type:'number',min:16,max:40,value:30,required:true})),
   input('İşlem açıklaması','reason',{required:true,minlength:5,maxlength:200,placeholder:'Örn. Yeni sezon serbest oyuncu havuzu'}),h('button',{type:'submit',class:'gold'},icon('plus',16),'Üret ve yayınla'));
  form.oninput=()=>{requestId=uuid()};
  form.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(form)),g={sport:f.sport,count:+f.count,minRating:+f.minRating,maxRating:+f.maxRating,minAge:+f.minAge,maxAge:+f.maxAge};
   if(g.minRating>g.maxRating||g.minAge>g.maxAge){toast('Alt sınır üst sınırdan büyük olamaz','error');return}
   const ok=await dialog({title:g.count+' sporcu üretilsin mi?',text:SPORTS[g.sport]+' · güç '+g.minRating+'–'+g.maxRating+' · serbest oyuncu havuzu',reason:false,confirm:'Üret'});if(!ok)return;
   const r=await act(form.querySelector('[type=submit]'),()=>api(ADMIN+'/athletes/bulk',{requestId,mode:'generate',generate:g,reason:f.reason}),r=>r.created+' sporcu oyuna eklendi');if(r)requestId=uuid()};
  return form;
 }

 function importer(){
  const out=h('div',{class:'stack'}),file=h('input',{type:'file',accept:'.csv,text/csv','aria-label':'CSV dosyası'}),reason=h('input',{required:true,minlength:5,maxlength:200,placeholder:'İşlem açıklaması'});
  let rows=[],requestId=uuid();
  const example='branş;ad;yaş;mevki;güç;potansiyel;'+data.rules.football.stats.join(';')+'\nfootball;Arven Veloran;22;ST;72;81;'+data.rules.football.stats.map(()=>70).join(';');
  file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size>200_000){toast('Dosya çok büyük (en fazla 200 KB)','error');return}
   const table=csvParse(await f.text());const [head,...body]=table;const col=n=>head.findIndex(x=>x.trim().toLowerCase()===n);
   const errors=[];rows=body.map((r,i)=>{const sport=(r[col('branş')]||r[col('sport')]||'').trim(),rule=data.rules[sport];
    if(!rule){errors.push((i+2)+'. satır: branş tanınmadı');return null}
    const a={sport,name:(r[col('ad')]||r[col('name')]||'').trim(),age:+(r[col('yaş')]||r[col('age')]),position:(r[col('mevki')]||r[col('position')]||'').trim(),rating:+(r[col('güç')]||r[col('rating')]),potential:+(r[col('potansiyel')]||r[col('potential')]),attributes:Object.fromEntries(rule.stats.map(k=>[k,+(r[col(k)]||0)]))};
    if(a.name.length<3||!(a.age>=16&&a.age<=50)||!rule.positions.includes(a.position)||!(a.rating>=1&&a.rating<=100)||!(a.potential>=a.rating&&a.potential<=100)||Object.values(a.attributes).some(v=>!(v>=1&&v<=100)))errors.push((i+2)+'. satır ('+(a.name||'isimsiz')+'): değerleri kontrol et');
    return a}).filter(Boolean);
   requestId=uuid();
   out.replaceChildren(h('div',{class:'stack'},errors.length?h('div',{class:'note red'},h('strong',{text:errors.length+' hatalı satır'}),h('ul',{},errors.slice(0,12).map(e=>h('li',{text:e})))):h('p',{class:'note green',text:rows.length+' satır geçerli.'}),
    rows.length&&rows.length<=50?h('table',{class:'table compact'},h('thead',{},h('tr',{},['Branş','Ad','Yaş','Mevki','Güç','Pot.'].map(c=>h('th',{text:c})))),h('tbody',{},rows.map(a=>h('tr',{},[SPORTS[a.sport],a.name,a.age,a.position,a.rating,a.potential].map(c=>h('td',{text:String(c)})))))):rows.length>50?h('p',{class:'note red',text:'Tek seferde en fazla 50 sporcu içe aktarılabilir.'}):null,
    rows.length&&rows.length<=50&&!errors.length?h('button',{class:'gold',onclick:async e=>{if(reason.value.trim().length<5){toast('İşlem açıklaması gir','error');reason.focus();return}
     const r=await act(e.currentTarget,()=>api(ADMIN+'/athletes/bulk',{requestId,mode:'import',rows,reason:reason.value.trim()}),r=>r.created+' sporcu içe aktarıldı');if(r){rows=[];out.replaceChildren(empty('İçe aktarma tamamlandı'));requestId=uuid()}}},icon('upload',16),'İçe aktar ve yayınla'):null))};
  return h('section',{class:'panel'},h('h2',{text:'CSV ile sporcu içe aktar'}),h('p',{class:'muted',text:'Noktalı virgül veya virgülle ayrılmış, başlık satırlı dosya. Satırlar önce burada doğrulanır; geçerli değilse hiçbir şey yazılmaz. Sporcular serbest oyuncu havuzuna eklenir.'}),
   h('pre',{class:'code',text:example}),h('div',{class:'fields'},h('label',{class:'field'},h('span',{text:'Dosya'}),file),h('label',{class:'field'},h('span',{text:'İşlem açıklaması'}),reason)),out);
 }
}
