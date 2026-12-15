import {applyChemistry} from './team-chemistry.js';
import {simulateContinuousFootball,type MatchOrder} from './continuous-football.js';
import {simulateFootball,type FootballEvent,type MatchSquad} from './football-physics.js';
import {randomInt} from 'node:crypto';
import {RULES,type Sport} from './game-rules.js';
import {positionFit,optimalSlots} from './lineup-fit.js';
type Athlete={rating:number;form:number;morale:number;condition:number;attributes:Record<string,number>;position:string};
type Event=FootballEvent;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const roll=(p:number)=>randomInt(10000)<clamp(p,0,1)*10000;
export function teamStrength(sport:Sport,players:Athlete[],coach:number,tactic:string){
 const available=[...players].sort((a,b)=>b.rating-a.rating);
 const slots=RULES[sport].positions,chosen=sport==='football'?optimalSlots([...slots],available):null;
 let sum=0;for(let j=0;j<slots.length;j++){const slot=slots[j];let a:Athlete|undefined,fit=1;
 if(chosen){a=chosen.get(j);if(a)fit=positionFit(a.position,slot)}else{let i=available.findIndex(a=>a.position===slot);if(i<0){i=0;fit=.8}a=available.splice(i,1)[0]}
 if(!a)continue;const stats=Object.values(a.attributes),avg=stats.reduce((s,v)=>s+v,0)/Math.max(1,stats.length);
 sum+=(.55*a.rating+.18*avg+.09*a.form+.08*a.morale+.10*a.condition)*fit;
 }
 return clamp(sum/RULES[sport].positions.length+coach/18+(tactic==='balanced'?1:0),0,100);
}
/** Seed and orders preserve live match replay. */
export function simulateLeague(sport:Sport,home:number,away:number,ht:string,at:string,squads?:[MatchSquad,MatchSquad],opts:{seed?:number;orders?:MatchOrder[];engineVersion?:1|2|3}={}){
 const events:Event[]=[];let h=0,a=0,seed:number|undefined;
 const add=(phase:string,text:string)=>events.push({phase,home:h,away:a,text});
 const attack=(t:string)=>t==='attack'?.08:t==='defense'?-.05:0;
 const def=(t:string)=>t==='defense'?.07:t==='attack'?-.04:0;
 const edge=(home-away+2)/120;
 const homeChance=clamp(.5+edge+attack(ht)-def(at),.1,.9),awayChance=clamp(.5-edge+attack(at)-def(ht),.1,.9);
 if(sport==='football'){
 if(squads){const available=squads.map(s=>s.starters.filter(a=>!a.unavailable).length);if(available.some(n=>n<7)){h=available[0]>=7?3:0;a=available[1]>=7?3:0;events.push({phase:'0′',home:0,away:0,text:'Kadro kontrolü',lineups:squads});add('Hükmen','En az 7 uygun sporcu şartı karşılanmadı.');return {home:h,away:a,events,seed}}}
 seed=opts.seed??randomInt(0x7fffffff);const f=squads?simulateContinuousFootball(applyChemistry(home,squads[0].chemistry),applyChemistry(away,squads[1].chemistry),seed,squads,opts.orders,opts.engineVersion):simulateFootball(home,away,ht,at,seed);h=f.home;a=f.away;events.push(...f.events);
 }else if(sport==='basketball'){
  for(let q=1;q<=4;q++){const bh=h,ba=a;
   for(let i=0;i<24;i++){if(roll(homeChance))h+=roll(.35)?3:2;if(roll(awayChance))a+=roll(.35)?3:2}
   add(q+'. çeyrek','Periyot tamamlandı · '+(h-bh)+' : '+(a-ba));
  }
  let overtime=0;while(h===a&&overtime<3){overtime++;for(let i=0;i<5;i++){if(roll(homeChance))h+=2;if(roll(awayChance))a+=2}add('Uzatma '+overtime,'Uzatma periyodu.')}
  if(h===a){if(roll(homeChance))h++;else a++;add('Son atış','Belirleyici serbest atış.')}
 }else if(sport==='esports'){
  for(let round=1;round<=25&&h<13&&a<13;round++){const isHome=roll(clamp(.5+edge+(attack(ht)-attack(at))/2,.1,.9));if(isHome)h++;else a++;add(round+'. raund',(isHome?'Ev sahibi':'Deplasman')+' takımı raundu kazandı.')}
 }else{
  for(let round=1;round<=10;round++){const isHome=roll(clamp(.5+edge+(attack(ht)-attack(at))/2,.1,.9));if(isHome){h+=10;a+=9}else{a+=10;h+=9}add(round+'. raund',(isHome?'Ev sahibi':'Deplasman')+' boksörü raundu önde kapattı.')}
 }
 if(home===0&&away>0){if(h>=a){a=h+1;add('Hükmen','Ev sahibinin uygun sporcusu yok.')}}else if(away===0&&home>0){if(a>=h){h=a+1;add('Hükmen','Deplasmanın uygun sporcusu yok.')}}
 add('Sonuç',h>a?'Ev sahibi kazandı.':a>h?'Deplasman kazandı.':'Beraberlik.');
 return {home:h,away:a,events,seed};
}
export function holdingLevel(value:bigint,branches:number){const gates=[0n,150000000n,400000000n,1000000000n,2500000000n,6000000000n];let level=1;for(let i=1;i<gates.length;i++)if(value>=gates[i]&&branches>=Math.min(i,4))level=i+1;return level}
