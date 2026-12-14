// Small DOM toolkit: element builder, toasts, dialogs, formatters and SVG charts.
// All text goes through textContent; no HTML strings from data are ever inserted.
export function h(tag,props,...children){
 const n=tag==='svg'||SVG.has(tag)?document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag);
 for(const [k,v] of Object.entries(props||{})){
  if(v===undefined||v===null||v===false)continue;
  if(k==='class')n.setAttribute('class',v);
  else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);
  else if(k==='dataset')Object.assign(n.dataset,v);
  else if(k==='text')n.textContent=String(v);
  else if(v===true)n.setAttribute(k,'');
  else n.setAttribute(k,String(v));
 }
 for(const c of children.flat(Infinity)){if(c===null||c===undefined||c===false)continue;n.append(c instanceof Node?c:document.createTextNode(String(c)))}
 return n;
}
const SVG=new Set(['path','rect','circle','line','polyline','polygon','g','text','defs','linearGradient','stop','title']);
export const $=(sel,root=document)=>root.querySelector(sel);

// ---------- formatting ----------
const nf=new Intl.NumberFormat('tr-TR');
export const num=v=>v===null||v===undefined?'—':nf.format(Number(v));
export function money(kurus){const n=Number(kurus)/100,a=Math.abs(n);const f=(x,s)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1}).format(x)+s;return (a>=1e9?f(n/1e9,' Mr'):a>=1e6?f(n/1e6,' M'):a>=1e4?f(n/1e3,' B'):nf.format(Math.round(n)))+' ₺'}
export const date=v=>v?new Date(v).toLocaleDateString('tr-TR',{day:'2-digit',month:'short',year:'numeric'}):'—';
export const dateTime=v=>v?new Date(v).toLocaleString('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
export function ago(v){if(!v)return 'hiç';const s=(Date.now()-new Date(v).getTime())/1000;if(s<60)return 'şimdi';if(s<3600)return Math.floor(s/60)+' dk önce';if(s<86400)return Math.floor(s/3600)+' sa önce';return Math.floor(s/86400)+' gün önce'}
export const SPORTS={football:'Futbol',basketball:'Basketbol',esports:'E-spor',boxing:'Boks'};
export const STAT_LABELS={pace:'Hız',shooting:'Şut',passing:'Pas',dribbling:'Dribbling',defense:'Savunma',physical:'Fizik',stamina:'Dayanıklılık',three_point:'Üçlük',speed:'Hız',rebound:'Ribaund',mechanics:'Mekanik',knowledge:'Oyun bilgisi',teamwork:'Takım uyumu',reflex:'Refleks',discipline:'Disiplin',popularity:'Popülerlik',power:'Güç',technique:'Teknik',experience:'Tecrübe'};
export const rarityOf=r=>r>=95?'legendary':r>=85?'mythic':r>=75?'epic':'standard';
export const RARITY={standard:'Standart',epic:'Epik',mythic:'Mitik',legendary:'Efsane'};

// ---------- toasts ----------
export function toast(message,kind='ok'){
 const box=$('#toasts'),t=h('div',{class:'toast '+kind,role:kind==='error'?'alert':'status'},h('span',{class:'toast-dot'}),h('p',{text:message}));
 box.append(t);setTimeout(()=>t.classList.add('out'),kind==='error'?6500:3800);setTimeout(()=>t.remove(),kind==='error'?7000:4300);
}
/** Runs an async action with a busy button and a toast for the result. */
export async function act(button,fn,success){
 if(button?.disabled)return;if(button){button.disabled=true;button.classList.add('busy')}
 try{const r=await fn();if(success)toast(typeof success==='function'?success(r):success);return r}
 catch(e){toast(e.message||'İşlem başarısız','error')}
 finally{if(button){button.disabled=false;button.classList.remove('busy')}}
}

// ---------- dialogs ----------
/**
 * Modal form. fields: [{name,label,type,value,min,max,required,options,hint}]. Critical actions always include a reason.
 * Resolves with the values or null when cancelled.
 */
export function dialog({title,text,fields=[],confirm='Onayla',danger=false,reason=true}){
 return new Promise(resolve=>{
  const all=reason?[...fields,{name:'reason',label:'Gerekçe (işlem kaydına yazılır)',type:'text',required:true,min:5,max:200}]:fields;
  const form=h('form',{method:'dialog',class:'dialog-form'},
   h('h2',{text:title}),text&&h('p',{class:'muted',text}),
   all.map(f=>h('label',{class:'field'},h('span',{text:f.label}),
    f.type==='select'?h('select',{name:f.name,required:f.required},f.options.map(o=>h('option',{value:o.value,selected:o.value===f.value},o.label)))
    :f.type==='textarea'?h('textarea',{name:f.name,required:f.required,minlength:f.min,maxlength:f.max,rows:4},f.value??'')
    :h('input',{name:f.name,type:f.type||'text',value:f.value,required:f.required,min:f.type==='number'?f.min:undefined,max:f.type==='number'?f.max:undefined,minlength:f.type!=='number'?f.min:undefined,maxlength:f.type!=='number'?f.max:undefined,step:f.step}),
    f.hint&&h('small',{class:'muted',text:f.hint}))),
   h('div',{class:'dialog-actions'},h('button',{type:'button',class:'ghost',value:'cancel',text:'Vazgeç',onclick:()=>close(null)}),h('button',{type:'submit',class:danger?'danger':'gold',text:confirm})));
  const d=h('dialog',{class:'dialog'},form);
  const close=v=>{d.close();d.remove();resolve(v)};
  form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;close(Object.fromEntries(new FormData(form)))});
  d.addEventListener('cancel',e=>{e.preventDefault();close(null)});
  document.body.append(d);d.showModal();d.querySelector('input,select,textarea')?.focus();
 });
}
/** Side drawer; returns the body element and a close function. */
export function drawer(title,onClose){
 const body=h('div',{class:'drawer-body'});
 // Conditional sections pass null/false; never render them as text.
 body.replaceChildren=(...kids)=>Element.prototype.replaceChildren.apply(body,kids.flat(Infinity).filter(k=>k!==null&&k!==undefined&&k!==false));
 const panel=h('aside',{class:'drawer',role:'dialog','aria-modal':'true','aria-label':title},
  h('header',{class:'drawer-head'},h('h2',{text:title}),h('button',{class:'icon-btn','aria-label':'Kapat',onclick:()=>close()},icon('x'))),body);
 const shade=h('div',{class:'shade',onclick:()=>close()});
 const key=e=>{if(e.key==='Escape')close()};
 function close(){panel.classList.add('out');shade.classList.add('out');document.removeEventListener('keydown',key);setTimeout(()=>{panel.remove();shade.remove()},180);onClose?.()}
 document.addEventListener('keydown',key);document.body.append(shade,panel);panel.querySelector('button')?.focus();
 return {body,close,setTitle:t=>panel.querySelector('h2').textContent=t};
}

// ---------- loading / empty ----------
export const skeleton=(rows=4)=>h('div',{class:'skeleton','aria-busy':'true','aria-label':'Yükleniyor'},Array.from({length:rows},()=>h('div',{class:'sk-row'})));
export const empty=(title,text)=>h('div',{class:'empty'},h('strong',{text:title}),text&&h('p',{class:'muted',text}));
export const errorBox=(e,retry)=>h('div',{class:'empty error'},h('strong',{text:'Yüklenemedi'}),h('p',{class:'muted',text:e.message||String(e)}),retry&&h('button',{class:'ghost',text:'Tekrar dene',onclick:retry}));

// ---------- icons (stroke line set) ----------
const P={
 grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',users:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.5 3.5 5.2',
 card:'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 16h6M12 11v2',plus:'M12 5v14M5 12h14',shield:'M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z',
 log:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',map:'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14',search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
 bell:'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',sun:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
 moon:'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',x:'M6 6l12 12M18 6 6 18',menu:'M4 7h16M4 12h16M4 17h16',out:'M14 4h5v16h-5M10 16l4-4-4-4M14 12H4',
 download:'M12 4v11M7 10l5 5 5-5M5 20h14',edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',gift:'M4 10h16v10H4zM2.5 6.5h19V10h-19zM12 6.5V20M12 6.5C10 2.5 6 3.5 7.5 6.5M12 6.5c2-4 6-3 4.5 0',
 ban:'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM6 6l12 12',flag:'M5 21V4M5 4h12l-2 4 2 4H5',send:'M4 12l16-8-6 16-2.5-6.5z',archive:'M4 5h16v4H4zM5.5 9v10h13V9M10 13h4',
 move:'M5 12h14M15 8l4 4-4 4M9 8 5 12l4 4',bolt:'M13 3 5 13.5h6L10 21l8-10.5h-6z',coin:'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9.5 8.5v7M9.5 12l5-2.5M9.5 15.5l5-2.5',
 trophy:'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z',
 upload:'M12 20V9M7 14l5-5 5 5M5 4h14',refresh:'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',check:'M5 12.5l4.5 4.5L19 7.5',lock:'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
};
export function icon(name,size=18){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',class:'ico','aria-hidden':'true'},h('path',{d:P[name]||P.grid,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round'}))}

// ---------- charts ----------
/** Area line chart for a daily series. series: [{label,values,cls}] */
export function lineChart(labels,series,{height=200}={}){
 const W=640,H=height,pad={l:36,r:10,t:12,b:24},max=Math.max(1,...series.flatMap(s=>s.values));
 const x=i=>pad.l+(labels.length<2?0:i*(W-pad.l-pad.r)/(labels.length-1)),y=v=>H-pad.b-(v/max)*(H-pad.t-pad.b);
 const ticks=[0,.5,1].map(f=>Math.round(max*f));
 const svg=h('svg',{viewBox:`0 0 ${W} ${H}`,class:'chart',role:'img','aria-label':series.map(s=>s.label).join(', ')},
  ticks.map(t=>h('g',{},h('line',{x1:pad.l,x2:W-pad.r,y1:y(t),y2:y(t),class:'grid-line'}),h('text',{x:pad.l-6,y:y(t)+4,'text-anchor':'end',class:'axis'},num(t)))),
  labels.map((l,i)=>i%Math.ceil(labels.length/7)===0?h('text',{x:x(i),y:H-6,'text-anchor':'middle',class:'axis'},l.slice(5).split('-').reverse().join('.')):null),
  series.map(s=>{const pts=s.values.map((v,i)=>x(i)+','+y(v)).join(' ');return h('g',{class:'series '+s.cls},
   h('polygon',{points:`${x(0)},${y(0)} ${pts} ${x(s.values.length-1)},${y(0)}`,class:'area'}),h('polyline',{points:pts,class:'line'}),
   s.values.map((v,i)=>h('circle',{cx:x(i),cy:y(v),r:2.6,class:'dot'},h('title',{},labels[i]+': '+num(v)))))}));
 return h('figure',{class:'chart-wrap'},svg,h('figcaption',{class:'legend'},series.map(s=>h('span',{class:'key '+s.cls},s.label))));
}
export function sparkline(values,cls='gold'){
 const W=120,H=34,max=Math.max(1,...values),pts=values.map((v,i)=>(values.length<2?0:i*W/(values.length-1))+','+(H-2-(v/max)*(H-4))).join(' ');
 return h('svg',{viewBox:`0 0 ${W} ${H}`,class:'spark '+cls,'aria-hidden':'true',preserveAspectRatio:'none'},h('polyline',{points:pts}));
}
/** Animated count-up for KPI numbers (skipped when the user prefers reduced motion). */
export function countUp(el,target,format=num){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||!Number.isFinite(target)){el.textContent=format(target);return}
 const start=performance.now(),d=700;const step=t=>{const p=Math.min(1,(t-start)/d),e=1-Math.pow(1-p,3);el.textContent=format(Math.round(target*e));if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step);
}
export function csvParse(text){
 const rows=[];let row=[],cell='',q=false;const sep=text.split('\n')[0].includes(';')?';':',';
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
  else if(c==='"')q=true;else if(c===sep){row.push(cell);cell=''}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}
 return rows.filter(r=>r.some(c=>c.trim()));
}
