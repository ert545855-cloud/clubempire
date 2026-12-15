// Player lifecycle. Every 30-day season boundary each active athlete gets a year older and
// develops along an age curve; veterans announce retirement a season ahead and then retire.
// Competitive appearances build per-club career stats; players who left a mark become club legends.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {randomInt} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {tx} from './db.ts';
import {company,club} from './sports.ts';
import {SPORTS,RULES,createAthlete,type Sport} from './game-rules.ts';
import {analyzeMatch} from './match-analysis.ts';
import {growthFactor,retireShift,pickPersonality,type Personality} from './personality.ts';
import type {FootballEvent} from './football-physics.ts';

const SEASON_MS=30*86400000;
export const seasonEpoch=(now=Date.now())=>Math.floor(now/SEASON_MS);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const PHYSICAL=new Set(['pace','stamina','physical','speed','reflexes','power','endurance']);

/** One year of development at the new age. `r` returns [0,1). */
export function develop(age:number,rating:number,potential:number,r:()=>number=Math.random,p:Partial<Personality>={}){
 const gap=Math.max(0,potential-rating),g=growthFactor(p,age);let change=0;
 if(age<=21)change=gap?Math.min(gap,Math.max(1,Math.round(gap*(.15+r()*.2)*g))):0;
 else if(age<=24)change=gap?Math.min(gap,Math.round(gap*(.05+r()*.15)*g)):0;
 else if(age<=28)change=gap&&r()<.4?1:0;
 else if(age<=30)change=r()<.35?-1:0;
 else if(age<=32)change=-1-Math.floor(r()*2);
 else if(age<=34)change=-2-Math.floor(r()*2);
 else change=-3-Math.floor(r()*3);
 // Model professionals look after themselves and fade a little slower.
 if(change<0&&(p.professionalism??10)>=15&&r()<.5)change+=1;
 const next=clamp(rating+change,25,99);
 const nextPotential=age>=31?next:age>=28?Math.max(next,potential-1):Math.max(next,potential);
 // Physical qualities fade first; technique lasts longer.
 const attr=(name:string)=>change>=0?change:PHYSICAL.has(name)?change-(age>=30?1:0):Math.ceil(change*.6);
 return {rating:next,potential:nextPotential,change,attr};
}
/** Chance to announce retirement this season. Stars play a little longer. */
export function retireChance(age:number,rating:number,p:Partial<Personality>={}){
 if(age<33)return 0;
 const base=age<33?0:age===33?.15:age===34?.3:age===35?.5:age===36?.7:1;
 return clamp(base-(rating>=85?.1:0)+retireShift(p),0,1);
}
export type CareerStats={apps:number;goals:number;assists:number;saves:number;motm:number;rating_sum:number};
export function isLegend(s:CareerStats){const avg=s.apps?s.rating_sum/s.apps:0;return s.apps>=25||s.goals>=15||(s.apps>=12&&avg>=7.3)||s.motm>=6}
export function legendTitle(s:CareerStats,position:string){
 const avg=s.apps?s.rating_sum/s.apps:0;
 if(s.goals>=30||(s.apps>=10&&s.goals/s.apps>=.6))return 'Gol makinesi';
 if(position==='GK'&&s.saves>=60)return 'Kalede duvar';
 if(s.assists>=20)return 'Oyun kurucu';
 if(s.motm>=8||avg>=7.6)return 'Maçın adamı';
 if(s.apps>=60)return 'Sadakat simgesi';
 if(['CB','LB','RB','DM'].includes(position))return 'Savunmanın kalbi';
 return 'Kulüp efsanesi';
}

/** Adds one competitive match to per-club career stats, exactly once per match key. */
export async function recordAppearances(c:pg.PoolClient,key:string,homeId:string,awayId:string,events:FootballEvent[],seasonId?:string){
 const done=await c.query('INSERT INTO dynasty.athlete_stat_settlements(match_key) VALUES($1) ON CONFLICT DO NOTHING RETURNING match_key',[key]);if(!done.rowCount)return 0;
 const a=analyzeMatch(events,['',''],null,true);if(!a.available)return 0;
 const players=a.players.filter(p=>p.minutes>0);
 if(!players.length)return 0;
 const {rows:known}=await c.query('SELECT id FROM dynasty.athletes WHERE id=ANY($1::uuid[])',[players.map(p=>p.id).filter(id=>/^[0-9a-f-]{36}$/.test(id))]);
 const ok=new Set(known.map(r=>r.id));let n=0;
 for(const p of players){if(!ok.has(p.id))continue;const clubId=p.side===0?homeId:awayId;
  await c.query(`INSERT INTO dynasty.athlete_club_stats(athlete_id,club_id,apps,goals,assists,saves,motm,rating_sum) VALUES($1,$2,1,$3,$4,$5,$6,$7)
   ON CONFLICT(athlete_id,club_id) DO UPDATE SET apps=athlete_club_stats.apps+1,goals=athlete_club_stats.goals+$3,assists=athlete_club_stats.assists+$4,saves=athlete_club_stats.saves+$5,motm=athlete_club_stats.motm+$6,rating_sum=athlete_club_stats.rating_sum+$7,last_at=now()`,
   [p.id,clubId,p.goals,p.assists,p.saves,a.motm?.id===p.id?1:0,p.rating]);
  if(seasonId)await c.query(`INSERT INTO dynasty.athlete_season_stats(season_id,athlete_id,club_id,apps,goals,assists,saves,motm,rating_sum) VALUES($1,$2,$3,1,$4,$5,$6,$7,$8)
   ON CONFLICT(season_id,athlete_id,club_id) DO UPDATE SET apps=athlete_season_stats.apps+1,goals=athlete_season_stats.goals+$4,assists=athlete_season_stats.assists+$5,saves=athlete_season_stats.saves+$6,motm=athlete_season_stats.motm+$7,rating_sum=athlete_season_stats.rating_sum+$8`,
   [seasonId,p.id,clubId,p.goals,p.assists,p.saves,a.motm?.id===p.id?1:0,p.rating]);
  n++}
 return n;
}

/** A youth player who replaces a retiree so squads and the free-agent pool keep their size. */
function youth(sport:Sport,position:string){
 const base=createAthlete(sport,position),rating=randomInt(40,58),potential=Math.min(95,rating+randomInt(14,34));
 return {...base,age:randomInt(16,20),rating,potential,attributes:Object.fromEntries(RULES[sport].stats.map(k=>[k,clamp(rating+randomInt(-10,11),25,90)])),value:BigInt(rating)*100000n};
}

async function retire(c:pg.PoolClient,a:{id:string;name:string;position:string;club_id:string|null;sport:Sport;rating:number;peak_rating:number|null;ai:boolean|null;owner:string|null;club_name:string|null}){
 const {rows:stats}=await c.query('SELECT club_id,apps,goals,assists,saves,motm,rating_sum::float AS rating_sum FROM dynasty.athlete_club_stats WHERE athlete_id=$1',[a.id]);
 const legends:string[]=[];
 for(const s of stats as (CareerStats&{club_id:string})[]){if(!isLegend(s))continue;
  const title=legendTitle(s,a.position);
  await c.query('INSERT INTO dynasty.club_legends(club_id,athlete_id,name,position,apps,goals,assists,saves,motm,avg_rating,peak_rating,title) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING',
   [s.club_id,a.id,a.name,a.position,s.apps,s.goals,s.assists,s.saves,s.motm,s.apps?Math.round(10*s.rating_sum/s.apps)/10:null,Math.max(a.peak_rating??a.rating,a.rating),title]);legends.push(s.club_id)}
 await c.query('UPDATE dynasty.athlete_contracts SET ended_at=now() WHERE athlete_id=$1 AND ended_at IS NULL',[a.id]);
 await c.query("UPDATE dynasty.transfer_listings SET status='cancelled',closed_at=now() WHERE athlete_id=$1 AND status='open'",[a.id]);
 await c.query("UPDATE dynasty.transfer_talks SET status='withdrawn' WHERE athlete_id=$1 AND status='open'",[a.id]);
 await c.query("UPDATE dynasty.player_loans SET status='cancelled' WHERE athlete_id=$1 AND status='open'",[a.id]);
 await c.query("UPDATE dynasty.timed_training SET status='cancelled' WHERE athlete_id=$1 AND status='active'",[a.id]);
 await c.query('UPDATE dynasty.athletes SET club_id=NULL,free_agent_sport=NULL,retired_at=now(),retired_from=$2,retiring=false WHERE id=$1',[a.id,a.club_id]);
 if(a.owner)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'squad',$2)",[a.owner,a.name+' futbol kariyerini noktaladı'+(a.club_id&&legends.includes(a.club_id)?' · Kulüp efsaneleri arasına girdi.':'.')]);
 if(a.club_id&&legends.includes(a.club_id)){const s=(stats as (CareerStats&{club_id:string})[]).find(x=>x.club_id===a.club_id)!;
  await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'transfer',$2,$3,$4) ON CONFLICT DO NOTHING",['legend:'+a.id,a.sport,a.club_name+' efsanesi '+a.name+' veda etti',s.apps+' maç · '+s.goals+' gol · '+s.assists+' asist'+(s.motm?' · '+s.motm+' kez maçın oyuncusu':'')+'. Adı kulüp tarihine yazıldı.'])}
 // Keep the population steady: AI squads get a youngster in the same position, everyone else feeds the free-agent pool.
 const y=youth(a.sport,a.position),toClub=a.club_id&&a.ai?a.club_id:null;
 const {rows:[n]}=await c.query('INSERT INTO dynasty.athletes(club_id,free_agent_sport,name,age,position,rating,potential,attributes,value,peak_rating) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$6) RETURNING id',
  [toClub,toClub?null:a.sport,y.name,y.age,a.position,y.rating,y.potential,JSON.stringify(y.attributes),y.value.toString()]);
 if(toClub)await c.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,$3,now()+interval '120 days')",[n.id,toClub,y.wage.toString()]);
 return legends.length;
}

/** Runs once per season boundary (idempotent). Order: retire the announced, age and develop everyone, then new announcements. */
/** `only` limits the run to some athletes (tests share one database; production passes nothing). */
export async function lifecycleTick(now=Date.now(),only?:string[]){
 const epoch=seasonEpoch(now),scope=only?' AND a.id=ANY($1::uuid[])':'',args=only?[only]:[];
 return tx(async c=>{
  const claimed=await c.query('INSERT INTO dynasty.lifecycle_ticks(epoch) VALUES($1) ON CONFLICT DO NOTHING RETURNING epoch',[epoch]);if(!claimed.rowCount)return null;
  const {rows:leaving}=await c.query(`SELECT a.id,a.name,a.position,a.club_id,coalesce(cl.sport,a.free_agent_sport) AS sport,a.rating,a.peak_rating,cl.ai_strength IS NOT NULL AS ai,co.owner_id AS owner,cl.name AS club_name
   FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id LEFT JOIN dynasty.companies co ON co.id=cl.company_id WHERE a.retiring AND a.retired_at IS NULL${scope} FOR UPDATE OF a`,args);
  let legends=0;for(const a of leaving)legends+=await retire(c,a);
  const {rows:active}=await c.query("SELECT a.id,a.age,a.rating,a.potential,a.attributes,a.value::text AS value,a.peak_rating,a.professionalism,a.ambition,a.temperament,a.loyalty,a.pressure FROM dynasty.athletes a WHERE a.retired_at IS NULL"+scope+" FOR UPDATE",args);
  const ids:string[]=[],ages:number[]=[],ratings:number[]=[],potentials:number[]=[],attrs:string[]=[],values:string[]=[],peaks:number[]=[];
  for(const a of active){const age=a.age+1,d=develop(age,a.rating,a.potential,Math.random,pickPersonality(a));
   const at=Object.fromEntries(Object.entries((a.attributes??{}) as Record<string,number>).map(([k,v])=>[k,typeof v==='number'?clamp(v+d.attr(k),25,99):v]));
   const value=BigInt(a.value)*BigInt(Math.max(10,Math.round(100*(1+.07*d.change)*(age>=31?.85:1))))/100n;
   ids.push(a.id);ages.push(age);ratings.push(d.rating);potentials.push(d.potential);attrs.push(JSON.stringify(at));values.push((value>1000n?value:1000n).toString());peaks.push(Math.max(a.peak_rating??a.rating,d.rating))}
  if(ids.length)await c.query(`UPDATE dynasty.athletes a SET age=v.age,rating=v.rating,potential=v.potential,attributes=v.attributes::jsonb,value=v.value::bigint,peak_rating=v.peak
   FROM unnest($1::uuid[],$2::int[],$3::int[],$4::int[],$5::text[],$6::text[],$7::int[]) AS v(id,age,rating,potential,attributes,value,peak) WHERE a.id=v.id`,[ids,ages,ratings,potentials,attrs,values,peaks]);
  const {rows:veterans}=await c.query(`SELECT a.id,a.name,a.age,a.rating,a.ambition,a.professionalism,co.owner_id AS owner FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id LEFT JOIN dynasty.companies co ON co.id=cl.company_id AND cl.ai_strength IS NULL
   WHERE a.retired_at IS NULL AND NOT a.retiring AND a.age>=33${scope}`,args);
  const announced=veterans.filter(v=>Math.random()<retireChance(v.age,v.rating,v));
  if(announced.length)await c.query('UPDATE dynasty.athletes SET retiring=true WHERE id=ANY($1::uuid[])',[announced.map(v=>v.id)]);
  for(const v of announced)if(v.owner)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'squad',$2)",[v.owner,v.name+' ('+v.age+') bu sezonun sonunda futbolu bırakacağını açıkladı. Yerine oyuncu bulmak için bir sezonun var.']);
  await c.query('UPDATE dynasty.lifecycle_ticks SET aged=$2,retired=$3,announced=$4,regens=$3 WHERE epoch=$1',[epoch,ids.length,leaving.length,announced.length]);
  return {epoch,aged:ids.length,retired:leaving.length,legends,announced:announced.length};
 });
}

const router=Router();
const sportParam=z.enum(SPORTS);
/** Club legends and the current squad's career numbers at this club. */
router.get('/legends/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
  const own=await club(c,await company(c,res.locals.user.id),sport);
  const {rows:legends}=await c.query('SELECT athlete_id,name,position,apps,goals,assists,saves,motm,avg_rating::float AS avg_rating,peak_rating,title,retired_at FROM dynasty.club_legends WHERE club_id=$1 ORDER BY apps+goals*2 DESC,retired_at DESC',[own.id]);
  const {rows:squad}=await c.query(`SELECT a.id,a.name,a.position,a.age,a.rating,a.peak_rating,a.retiring,s.apps,s.goals,s.assists,s.saves,s.motm,CASE WHEN s.apps>0 THEN round(s.rating_sum/s.apps,1)::float END AS avg_rating
   FROM dynasty.athletes a LEFT JOIN dynasty.athlete_club_stats s ON s.athlete_id=a.id AND s.club_id=$1 WHERE a.club_id=$1 AND a.retired_at IS NULL ORDER BY coalesce(s.apps,0) DESC,a.rating DESC`,[own.id]);
  return {legends,squad,nextSeasonAt:new Date((seasonEpoch()+1)*SEASON_MS).toISOString()};
 }));
});
export default router;
