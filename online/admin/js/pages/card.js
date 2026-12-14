// Live player card preview shared by the studio and the archive editor.
import {h,STAT_LABELS,RARITY,rarityOf,SPORTS} from '../ui.js';
const STORAGE='https://qeprqyhtxumrmemnwmct.supabase.co/storage/v1/object/public/dynasty-portraits/';
export function cardPreview({name,rating,position,sport,attributes={},portrait=null}){
 const r=rarityOf(Number(rating)||0),stats=Object.entries(attributes).slice(0,6);
 const face=portrait?h('img',{src:STORAGE+portrait+'.jpg',alt:'',class:'pc-face'}):h('div',{class:'pc-face silhouette','aria-hidden':'true'},h('svg',{viewBox:'0 0 64 64',width:64,height:64},h('circle',{cx:32,cy:24,r:12}),h('path',{d:'M10 62c2-14 11-21 22-21s20 7 22 21z'})));
 return h('figure',{class:'player-card '+r,'aria-label':'Kart önizleme'},
  h('div',{class:'pc-top'},h('div',{},h('strong',{class:'pc-rating',text:rating||'—'}),h('span',{class:'pc-pos',text:position||''})),face),
  h('figcaption',{},h('strong',{class:'pc-name',text:name||'Yeni sporcu'}),h('span',{class:'pc-meta',text:(SPORTS[sport]||'')+' · '+RARITY[r]})),
  h('div',{class:'pc-stats'},stats.map(([k,v])=>h('span',{},h('b',{text:v}),' ',STAT_LABELS[k]?.slice(0,3).toUpperCase()||k))));
}
