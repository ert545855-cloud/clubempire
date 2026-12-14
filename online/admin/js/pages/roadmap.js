// Development tracker: the live operations roadmap with honest status per phase, served by the API.
import {api,ADMIN} from '../api.js';
import {h,skeleton,errorBox} from '../ui.js';
const LABEL={planned:'Planlandı',in_progress:'Sürüyor',done:'Tamamlandı (test edildi)',live:'Canlıda doğrulandı',blocked:'Erişim bekliyor'};
export default async function roadmap(main){
 const body=h('div',{class:'phases'});
 main.append(h('header',{class:'page-head'},h('div',{},h('h1',{text:'Geliştirme takibi'}),h('p',{class:'muted',text:'Canlı oyun yönetim merkezinin aşamaları. "Tamamlandı" yalnız birleştirilip test edilen işler için kullanılır.'}))),body);
 body.append(skeleton(5));
 try{const d=await api(ADMIN+'/roadmap');const done=d.phases.filter(p=>p.status==='done'||p.status==='live').length;
  body.replaceChildren(h('div',{class:'progress'},h('div',{class:'progress-bar'},(()=>{const i=h('i');i.style.width=(done/d.phases.length*100)+'%';return i})()),h('span',{text:done+' / '+d.phases.length+' aşama tamamlandı'})),
   ...d.phases.map(p=>h('article',{class:'phase '+p.status},h('div',{class:'phase-no',text:String(p.id)}),h('div',{class:'phase-body'},
    h('div',{class:'row-between'},h('h2',{text:p.title}),h('span',{class:'tag '+p.status,text:LABEL[p.status]})),
    p.done.length?h('ul',{class:'checks'},p.done.map(x=>h('li',{text:x}))):null,
    p.next.length?h('div',{},h('p',{class:'muted small',text:'Sıradaki'}),h('ul',{class:'todo'},p.next.map(x=>h('li',{text:x})))):null,
    p.blocker&&h('p',{class:'note amber',text:p.blocker})))));
 }catch(e){body.replaceChildren(errorBox(e,()=>location.reload()))}
}
