import type pg from 'npm:pg@8.16.3';
import type {FootballEvent} from './football-physics.ts';

export function participation(events:FootballEvent[]){
 const players=new Map<string,{side:number,start:number,end:number,injured:boolean}>();
 events.find(e=>e.lineups)?.lineups?.forEach((team,side)=>{
  for(const a of team.starters)if(a.id)players.set(a.id,{side,start:0,end:5400,injured:false});
 });
 for(const e of events){
  const i=e.incident;
  if(!i||!i.athlete.id||i.kind==='yellow')continue;
  const row=players.get(i.athlete.id);
  if(!row||row.side!==i.side)continue;
  const time=Math.min(5400,Math.max(0,e.elapsedSeconds??(parseInt(e.phase)||0)*60));
  row.end=Math.min(row.end,time);
  if(i.kind==='injury')row.injured=true;
  if(i.kind==='substitution'&&i.replacement?.id)
   players.set(i.replacement.id,{side:i.side,start:time,end:5400,injured:false});
 }
 return players;
}

export function growth(age:number,seconds:number,gap:number,goals=0,assists=0,saves=0,injured=false){
 const factor=age<=21?1.8:age<=24?1.4:age<=27?1:age<=30?.7:.4;
 const duration=Math.min(5400,Math.max(0,seconds))/5400;
 const performance=Math.min(2,goals*.6+assists*.4+saves*.2);
 const base=2.25+(injured?0:.15)+(duration===1?.1:0);
 const xp=gap<=0||!duration?0:Math.max(.01,Math.round((base+performance)*duration*factor*Math.min(1,.5+gap/20)*100)/100);
 return {xp,factor,goals,assists,saves,minutes:Math.ceil(duration*90)};
}

// Caller holds the live friendly row lock until both XP and final status commit.
export async function award(c:pg.PoolClient,events:FootballEvent[]){
 const players=participation(events);
 const stats=events.find(e=>e.contributions)?.contributions??{};
 const report:object[][]=[[],[]];
 if(!players.size)return report;
 const {rows}=await c.query('SELECT id,name,age,rating,potential,development_xp FROM dynasty.athletes WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[...players.keys()]]);
 for(const a of rows){
  const p=players.get(a.id)!;
  if(p.end<=p.start)continue;
  const s=stats[a.id];
  const gain=growth(a.age,p.end-p.start,a.potential-a.rating,s?.goals,s?.assists,s?.saves,p.injured);
  const hundredths=Math.round((Number(a.development_xp)+gain.xp)*100);
  const up=Number(hundredths>=10000&&a.rating<a.potential);
  const balance=(hundredths-up*10000)/100;
  if(gain.xp)await c.query('UPDATE dynasty.athletes SET development_xp=$2,rating=rating+$3 WHERE id=$1',[a.id,balance,up]);
  report[p.side].push({...gain,id:a.id,name:a.name,age:a.age,up,balance});
 }
 return report;
}
