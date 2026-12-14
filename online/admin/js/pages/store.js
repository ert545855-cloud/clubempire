// Pack studio: live card packs — price, guaranteed rating range, timed sales, availability and daily limits.
import {api,ADMIN} from '../api.js';
import {h,icon,num,money,dateTime,ago,skeleton,errorBox,act,dialog,drawer,empty,toast} from '../ui.js';

const TIERS={standard:{label:'Standart',edge:'#7eafcb',stars:2},epic:{label:'Epik',edge:'#a761ee',stars:3},mythic:{label:'Destansı',edge:'#ef606b',stars:4},legendary:{label:'Efsanevi',edge:'#e9bd5b',stars:5}};
const STATUS={live:['Satışta','green'],scheduled:['Planlandı','blue'],inactive:['Kapalı','amber'],ended:['Süresi doldu','red']};
const lira=k=>money(k);
const left=t=>{const ms=Date.parse(t)-Date.now();if(ms<=0)return 'bitti';const hrs=Math.floor(ms/3600e3),m=Math.floor(ms%3600e3/60e3);return hrs>=48?Math.floor(hrs/24)+' gün':hrs?hrs+' sa '+m+' dk':m+' dk'};
const toLocal=v=>{if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60e3).toISOString().slice(0,16)};
const fromLocal=v=>v?new Date(v).toISOString():null;
// The panel CSP forbids style attributes; CSSOM properties are allowed.
const styled=(el,props)=>{for(const [k,v] of Object.entries(props))el.style.setProperty(k,v);return el};

function bars(dist,min,max){
 const counts=[];for(let r=min;r<=max;r++)counts.push({r,n:dist.find(x=>x.rating===r)?.n??0});
 const top=Math.max(1,...counts.map(c=>c.n)),total=counts.reduce((a,b)=>a+b.n,0);
 if(!total)return h('p',{class:'muted small',text:'Son 30 günde açılış yok.'});
 return h('div',{class:'pack-bars',role:'img','aria-label':'Son 30 günde çıkan güç dağılımı'},counts.map(c=>styled(h('span',{title:c.r+' güç: '+c.n+' kart'}),{height:Math.max(3,Math.round(c.n/top*36))+'px'})));
}

export default async function store(main,ctx){
 const canEdit=ctx.can('config.edit');
 const body=h('div',{class:'stack'});
 main.append(h('header',{class:'page-head'},
  h('div',{},h('h1',{text:'Paket stüdyosu'}),h('p',{class:'muted',text:'Oyundaki kart paketleri: fiyat, garanti güç aralığı, zamanlı indirim, satış takvimi ve günlük alım sınırı. Değişiklikler oyuncuya anında yansır ve işlem kaydına yazılır.'})),
  h('div',{class:'toolbar'},h('button',{class:'ghost',onclick:()=>load()},icon('refresh',16),'Yenile'),canEdit&&h('button',{class:'gold',onclick:()=>edit(null)},icon('plus',16),'Yeni paket'))),body);

 let data=null;
 async function load(){
  body.replaceChildren(skeleton(5));
  try{data=await api(ADMIN+'/store');render()}catch(e){body.replaceChildren(errorBox(e,load))}
 }
 function render(){
  const o=data.offers,live=o.filter(x=>x.status==='live');
  const sum=k=>o.reduce((a,x)=>a+Number(x.stats[k]||0),0);
  body.replaceChildren(
   h('div',{class:'live-strip'},
    h('div',{},h('small',{class:'muted',text:'Satıştaki paket'}),h('strong',{text:num(live.length)+' / '+num(o.length)})),
    h('div',{},h('small',{class:'muted',text:'Son 24 saat açılış'}),h('strong',{text:num(sum('day'))})),
    h('div',{},h('small',{class:'muted',text:'7 günlük oyun içi harcama'}),h('strong',{text:lira(sum('revenue'))})),
    h('div',{},h('small',{class:'muted',text:'İndirimde'}),h('strong',{text:num(o.filter(x=>x.onSale&&x.status==='live').length)}))),
   o.length?h('div',{class:'pack-grid'},o.map(card)):empty('Paket yok','İlk paketi "Yeni paket" ile oluştur.'),
   h('p',{class:'muted small',text:'Paket bedeli yalnızca oyun parasıdır (gerçek para yok). Oyuncu her güç değerini eşit olasılıkla alır ve bu olasılık oyunda paket üzerinde gösterilir.'}));
 }
 function card(x){
  const t=TIERS[x.tier],[label,tone]=STATUS[x.status];
  return styled(h('article',{class:'pack-card'+(x.status==='live'?'':' dim')},
   h('div',{class:'row-between'},h('div',{},h('h3',{text:x.name}),h('p',{class:'muted small',text:x.key+' · '+t.label+' '+'★'.repeat(t.stars)})),h('div',{class:'toolbar'},x.featured&&h('span',{class:'tag gold',text:'Öne çıkan'}),h('span',{class:'tag '+tone,text:label}))),
   h('div',{class:'pack-price'},
    h('strong',{text:lira(x.price)}),x.onSale&&h('s',{class:'muted',text:lira(x.cost)}),x.onSale&&h('span',{class:'tag red',text:'%'+x.sale_pct+' · '+left(x.sale_ends_at)})),
   h('dl',{class:'pack-facts'},
    h('div',{},h('dt',{text:'Garanti güç'}),h('dd',{text:x.min_rating+'–'+x.max_rating+' · her biri %'+x.odds.each})),
    h('div',{},h('dt',{text:'Günlük sınır'}),h('dd',{text:x.daily_limit?x.daily_limit+' / oyuncu':'Sınırsız'})),
    h('div',{},h('dt',{text:'Takvim'}),h('dd',{text:x.status==='scheduled'?'Başlar '+dateTime(x.starts_at):x.ends_at?(x.status==='ended'?'Bitti ':'Biter ')+dateTime(x.ends_at):'Süresiz'})),
    h('div',{},h('dt',{text:'7 gün'}),h('dd',{text:num(x.stats.week)+' açılış · '+num(x.stats.buyers)+' oyuncu · '+lira(x.stats.revenue)}))),
   h('div',{},h('small',{class:'muted',text:'Son 30 gün çıkan güçler'+(x.stats.avg_rating?' · ortalama '+x.stats.avg_rating:'')}),bars(x.distribution,x.min_rating,x.max_rating)),
   x.description&&h('p',{class:'muted small',text:x.description}),
   canEdit&&h('div',{class:'toolbar'},
    h('button',{class:'ghost small',onclick:()=>edit(x)},icon('edit',15),'Düzenle'),
    x.onSale?h('button',{class:'ghost small',onclick:e=>sale(x,0,e.currentTarget)},'İndirimi bitir'):h('button',{class:'ghost small',onclick:e=>sale(x,null,e.currentTarget)},icon('bolt',15),'Hızlı indirim')),
   h('p',{class:'muted small',text:'Son değişiklik '+ago(x.updated_at)})),{'--edge':t.edge});
 }
 async function sale(x,pct,button){
  if(pct===0){const v=await dialog({title:x.name+' · indirimi bitir',text:'Fiyat hemen '+lira(x.cost)+' olur.'});if(!v)return;
   if(await act(button,()=>api(ADMIN+'/store/packs/'+x.key+'/sale',{pct:0,reason:v.reason}),'İndirim bitirildi'))load();return}
  const v=await dialog({title:x.name+' · hızlı indirim',text:'Liste fiyatı '+lira(x.cost)+'. İndirim süresi bitince fiyat kendiliğinden eski haline döner.',confirm:'İndirimi başlat',fields:[
   {name:'pct',label:'İndirim (%)',type:'number',min:5,max:90,value:'25',required:true},
   {name:'hours',label:'Süre',type:'select',value:'24',options:[{value:'2',label:'2 saat'},{value:'6',label:'6 saat'},{value:'24',label:'1 gün'},{value:'48',label:'2 gün'},{value:'72',label:'3 gün'},{value:'168',label:'1 hafta'}]}]});
  if(!v)return;
  if(await act(button,()=>api(ADMIN+'/store/packs/'+x.key+'/sale',{pct:Number(v.pct),hours:Number(v.hours),reason:v.reason}),'İndirim başladı · oyuncular yeni fiyatı hemen görür'))load();
 }
 function edit(x){
  const isNew=!x,d=drawer(isNew?'Yeni paket':x.name+' · düzenle');
  const f={key:x?.key??'',name:x?.name??'',tier:x?.tier??'epic',min:x?.min_rating??75,max:x?.max_rating??84,lira:x?Number(x.cost)/100:35000,salePct:x?.onSale?x.sale_pct:0,saleEnds:toLocal(x?.onSale?x.sale_ends_at:null),starts:toLocal(x?.starts_at),ends:toLocal(x?.ends_at),limit:x?.daily_limit??'',active:x?.active??true,featured:x?.featured??false,sort:x?.sort_order??0,description:x?.description??''};
  const input=(name,attrs={})=>{const el=h('input',{name,value:f[name],...attrs});el.addEventListener('input',()=>{f[name]=attrs.type==='number'?(el.value===''?'':Number(el.value)):el.value;preview()});return el};
  const check=(name,label)=>{const el=h('input',{type:'checkbox',checked:f[name]});el.addEventListener('change',()=>{f[name]=el.checked;preview()});return h('label',{class:'switch'},el,h('span',{class:'track'}),label)};
  const tier=h('select',{name:'tier'},Object.entries(TIERS).map(([k,t])=>h('option',{value:k,selected:k===f.tier},t.label+' '+'★'.repeat(t.stars))));tier.addEventListener('change',()=>{f.tier=tier.value;preview()});
  const why=h('input',{name:'reason',minlength:5,maxlength:200,required:true,placeholder:'Örn. kış etkinliği için yeni paket'});
  const out=h('div',{class:'pack-preview'}),warn=h('p',{class:'note'});
  const field=(label,el,hint,wide)=>h('label',{class:'field'+(wide?' wide':'')},h('span',{text:label}),el,hint&&h('small',{class:'muted',text:hint}));
  function preview(){
   const t=TIERS[f.tier],list=Math.round(Number(f.lira)*100),pct=Number(f.salePct)||0,price=Math.floor(list*(100-pct)/100),n=Number(f.max)-Number(f.min)+1;
   out.style.setProperty('--edge',t.edge);
   out.replaceChildren(h('small',{class:'muted',text:'Oyuncunun göreceği'}),h('strong',{text:f.name||'Paket adı'}),h('span',{text:t.label+' '+'★'.repeat(t.stars)}),
    h('div',{class:'pack-price'},h('strong',{text:isFinite(price)?lira(price):'–'}),pct>0&&h('s',{class:'muted',text:lira(list)}),pct>0&&h('span',{class:'tag red',text:'%'+pct+' indirim'})),
    h('span',{text:n>0?'Güç '+f.min+'–'+f.max+' · her biri %'+(Math.round(10000/n)/100):'Geçersiz aralık'}),
    f.limit&&h('span',{class:'muted',text:'Günde en fazla '+f.limit+' adet'}));
   const issues=[];if(n<=0)issues.push('En düşük güç en yüksekten büyük.');if(pct>0&&!f.saleEnds)issues.push('İndirim için bitiş zamanı seç.');if(pct>=60)issues.push('%'+pct+' indirim ekonomiyi hızla şişirebilir; kısa süreli tut.');if(f.tier==='legendary'&&list<10000000)issues.push('Efsanevi paket 100.000 ₺ altında; oyun ekonomisi için düşük olabilir.');if(Number(f.min)>=95&&!f.limit)issues.push('95+ güç veren pakette günlük sınır önerilir.');
   warn.hidden=!issues.length;warn.replaceChildren(...issues.map(i=>h('span',{text:'• '+i+' '})));
  }
  const form=h('form',{class:'form-grid'},
   isNew&&field('Anahtar (değiştirilemez)',input('key',{required:true,pattern:'[a-z][a-z0-9_]{2,31}',placeholder:'kis_2026'}),'Küçük harf, rakam ve _ · kayıtlarda kullanılır'),
   field('Paket adı',input('name',{required:true,minlength:2,maxlength:40})),
   field('Görünüm ve kart seviyesi',tier,'Paketin rengi ve çıkan kartın nadirliği'),
   field('En düşük güç',input('min',{type:'number',min:40,max:99,required:true})),
   field('En yüksek güç',input('max',{type:'number',min:40,max:99,required:true})),
   field('Liste fiyatı (₺, oyun parası)',input('lira',{type:'number',min:100,max:1000000000,step:1,required:true})),
   field('Günlük sınır / oyuncu',input('limit',{type:'number',min:1,max:100,placeholder:'Sınırsız'})),
   field('İndirim (%)',input('salePct',{type:'number',min:0,max:90})),
   field('İndirim bitişi',input('saleEnds',{type:'datetime-local'})),
   field('Satış başlangıcı',input('starts',{type:'datetime-local'}),'Boş: hemen'),
   field('Satış bitişi',input('ends',{type:'datetime-local'}),'Boş: süresiz'),
   field('Sıra',input('sort',{type:'number',min:-1000,max:1000}),'Küçük sayı önce gösterilir'),
   field('Kısa açıklama',input('description',{maxlength:160,placeholder:'Oyuncuya pakette gösterilir'}),null,true),
   h('div',{class:'field wide toolbar'},check('active','Satışta'),check('featured','Öne çıkar')),
   field('Değişiklik nedeni (işlem kaydına yazılır)',why,null,true),
   h('div',{class:'field wide toolbar'},h('button',{type:'submit',class:'gold',text:isNew?'Paketi oluştur':'Kaydet'}),h('button',{type:'button',class:'ghost',text:'Vazgeç',onclick:()=>d.close()})));
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!form.reportValidity())return;
   const payload={name:f.name.trim(),tier:f.tier,minRating:Number(f.min),maxRating:Number(f.max),cost:String(Math.round(Number(f.lira)*100)),salePct:Number(f.salePct)||0,saleEndsAt:Number(f.salePct)?fromLocal(f.saleEnds):null,startsAt:fromLocal(f.starts),endsAt:fromLocal(f.ends),dailyLimit:f.limit===''?null:Number(f.limit),active:f.active,featured:f.featured,sortOrder:Number(f.sort)||0,description:f.description.trim(),reason:why.value.trim()};
   const btn=e.submitter;
   const r=await act(btn,()=>isNew?api(ADMIN+'/store/packs',{key:f.key,...payload}):api(ADMIN+'/store/packs/'+x.key,payload),isNew?'Paket oluşturuldu':'Paket güncellendi · oyuna yansıdı');
   if(r){d.close();load()}
  });
  d.body.replaceChildren(h('div',{class:'stack'},out,warn,form));preview();
 }
 await load();
}
