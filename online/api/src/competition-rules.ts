import {randomInt} from 'node:crypto';
import type {Sport} from './game-rules.js';
type Athlete={rating:number;form:number;morale:number;condition:number;attributes:Record<string,number>;position:string};
export function teamStrength(sport:Sport,players:Athlete[],coach:number,tactic:string){
 const count={football:11,basketball:5,esports:5,boxing:1}[sport];
 const picked=[...players].sort((a,b)=>b.rating-a.rating).slice(0,count);
 const rating=picked.reduce((n,a)=>{const stats=Object.values(a.attributes);return n+(.55*a.rating+.18*(stats.reduce((s,v)=>s+v,0)/Math.max(1,stats.length))+.09*a.form+.08*a.morale+.10*a.condition)},0)/count;
 return Math.max(0,Math.min(100,rating+coach/18+(tactic==='balanced'?1:0)));
}
export function simulateLeague(sport:Sport,home:number,away:number,ht:string,at:string){
 const edge=(home-away+2)/20,ag=(t:string)=>t==='attack'?1:t==='defense'?-1:0;
 const scores=(base:number,spread:number,scale:number)=>[Math.max(0,Math.round(base+randomInt(-spread,spread+1)+(edge+ag(ht)*.35-ag(at)*.2)*scale)),Math.max(0,Math.round(base+randomInt(-spread,spread+1)+(-edge+ag(at)*.35-ag(ht)*.2)*scale))];
 const [h,a]=sport==='football'?scores(1.4,2,1):sport==='basketball'?scores(80,15,8):sport==='esports'?scores(12,4,2):scores(93,5,2);
 const periods=sport==='football'?['15′','30′','45′','60′','75′','90′']:sport==='basketball'?['1. çeyrek','2. çeyrek','3. çeyrek','4. çeyrek']:sport==='esports'?['İlk bölüm','Orta bölüm','Son bölüm']:['1–3. raund','4–6. raund','7–9. raund','10. raund'];
 const events=periods.map((phase,i)=>({phase,home:Math.floor(h*(i+1)/periods.length),away:Math.floor(a*(i+1)/periods.length),text:i===periods.length-1?'Karşılaşma tamamlandı.':'Oyun devam ediyor.'}));
 return {home:h,away:a,events};
}
export function holdingLevel(value:bigint,branches:number){const gates=[0n,150000000n,400000000n,1000000000n,2500000000n,6000000000n];let level=1;for(let i=1;i<gates.length;i++)if(value>=gates[i]&&branches>=Math.min(i,4))level=i+1;return level}
