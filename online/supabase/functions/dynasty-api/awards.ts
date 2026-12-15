// Season-end ceremony. When a league season is fully settled, every division gets its champion,
// individual awards and a team of the season from that season's real match stats.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove} from './sports.ts';
import {SPORTS} from './game-rules.ts';
import {tableSQL} from './leagues.ts';
import {TARGET_NAMES} from './board.ts';

export type StatRow={athlete_id:string;club_id:string;name:string;club_name:string;position:string;age:number;apps:number;goals:number;assists:number;saves:number;motm:number;rating_sum:number};
export type Standing={id:string;name:string;division:number;played:number;won:number;drawn:number;lost:number;gf:number;ga:number;points:number};
export type Award={award:string;slot:number;club_id:string;athlete_id:string|null;name:string;club_name:string;position:string|null;stat:Record<string,number>;reward:bigint};

export const AWARD_NAMES:Record<string,string>={champion:'Şampiyon',player:'Sezonun Oyuncusu',top_scorer:'Gol Kralı',top_assists:'Asist Kralı',golden_glove:'Altın Eldiven',young:'Sezonun Genci',best_xi:'Sezonun 11\'i'};
export const AWARD_CASH:Record<string,bigint>={player:1000000n,top_scorer:750000n,top_assists:500000n,golden_glove:500000n,young:500000n,champion:0n,best_xi:0n};
const DEF=['LB','CB','RB'],MID=['DM','CM','AM'],FWD=['LW','RW','ST'];
const avg=(r:StatRow)=>r.apps?Number(r.rating_sum)/r.apps:0;
const round1=(x:number)=>Math.round(x*10)/10;
const statOf=(r:StatRow)=>({apps:r.apps,goals:r.goals,assists:r.assists,saves:r.saves,motm:r.motm,rating:round1(avg(r))});

/** Picks one division's awards. Pure and deterministic (ties break on apps, then id). */
export function pickAwards(stats:StatRow[],standings:Standing[]):Award[]{
 const out:Award[]=[],champ=standings.find(s=>s.played>0);
 if(champ)out.push({award:'champion',slot:0,club_id:champ.id,athlete_id:null,name:champ.name,club_name:champ.name,position:null,stat:{points:champ.points,won:champ.won,drawn:champ.drawn,lost:champ.lost,gf:champ.gf,ga:champ.ga},reward:0n});
 const played=stats.filter(r=>r.apps>0);if(!played.length)return out;
 const maxApps=Math.max(...played.map(r=>r.apps)),minApps=Math.max(3,Math.ceil(maxApps*.4));
 const regular=played.filter(r=>r.apps>=minApps);
 const by=(rows:StatRow[],score:(r:StatRow)=>number)=>[...rows].sort((a,b)=>score(b)-score(a)||a.apps-b.apps||avg(b)-avg(a)||a.athlete_id.localeCompare(b.athlete_id));
 const give=(award:string,r:StatRow|undefined,slot=0)=>{if(r)out.push({award,slot,club_id:r.club_id,athlete_id:r.athlete_id,name:r.name,club_name:r.club_name,position:r.position,stat:statOf(r),reward:AWARD_CASH[award]??0n})};
 const goals=by(played.filter(r=>r.goals>0),r=>r.goals)[0];give('top_scorer',goals);
 give('top_assists',by(played.filter(r=>r.assists>0),r=>r.assists)[0]);
 give('golden_glove',by(regular.filter(r=>r.position==='GK'),r=>avg(r)*10+r.saves/100)[0]);
 give('player',by(regular,r=>avg(r)+r.motm*.05+(r.goals+r.assists)*.01)[0]);
 give('young',by(regular.filter(r=>r.age<=21),avg)[0]);
 // Team of the season in a 4-3-3: best average rating per line.
 const xi=[...by(regular.filter(r=>r.position==='GK'),avg).slice(0,1),...by(regular.filter(r=>DEF.includes(r.position)),avg).slice(0,4),...by(regular.filter(r=>MID.includes(r.position)),avg).slice(0,3),...by(regular.filter(r=>FWD.includes(r.position)),avg).slice(0,3)];
 xi.forEach((r,i)=>give('best_xi',r,i));
 return out;
}

/** Presents every settled season that has no ceremony yet (idempotent; worker job). */
export async function presentDueAwards(limit=2,only?:string){
 const {rows:due}=await pool.query(`SELECT s.id,s.sport FROM dynasty.seasons s WHERE s.ends_at<=clock_timestamp()
  AND NOT EXISTS(SELECT 1 FROM dynasty.season_ceremonies sc WHERE sc.season_id=s.id)
  AND NOT EXISTS(SELECT 1 FROM dynasty.matches m WHERE m.season_id=s.id AND m.status IN ('scheduled','live'))
  AND EXISTS(SELECT 1 FROM dynasty.competition_entries e WHERE e.season_id=s.id)
  AND NOT EXISTS(SELECT 1 FROM dynasty.competition_entries e WHERE e.season_id=s.id AND NOT EXISTS(SELECT 1 FROM dynasty.season_rewards r WHERE r.season_id=s.id AND r.club_id=e.club_id))
  AND ($2::uuid IS NULL OR s.id=$2) ORDER BY s.ends_at LIMIT $1`,[limit,only??null]);
 let presented=0;
 for(const s of due)await tx(async c=>{
  if(!(await c.query('INSERT INTO dynasty.season_ceremonies(season_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING season_id',[s.id])).rowCount)return;
  const {rows:standings}=await c.query(tableSQL,[s.id]);
  const {rows:stats}=await c.query(`SELECT st.athlete_id,st.club_id,a.name,cl.name AS club_name,a.position,a.age,st.apps,st.goals,st.assists,st.saves,st.motm,st.rating_sum::float AS rating_sum,e.division
   FROM dynasty.athlete_season_stats st JOIN dynasty.athletes a ON a.id=st.athlete_id JOIN dynasty.clubs cl ON cl.id=st.club_id JOIN dynasty.competition_entries e ON e.season_id=st.season_id AND e.club_id=st.club_id WHERE st.season_id=$1`,[s.id]);
  const {rows:clubs}=await c.query('SELECT cl.id,cl.company_id,cl.ai_strength IS NULL AS human,co.owner_id FROM dynasty.competition_entries e JOIN dynasty.clubs cl ON cl.id=e.club_id JOIN dynasty.companies co ON co.id=cl.company_id WHERE e.season_id=$1',[s.id]);
  const info=new Map(clubs.map(x=>[x.id,x]));
  for(const division of [...new Set(standings.map((x:Standing)=>x.division))] as number[]){
   const awards=pickAwards(stats.filter(x=>x.division===division),standings.filter((x:Standing)=>x.division===division));
   for(const w of awards){
    const owner=info.get(w.club_id),reward=owner?.human?w.reward:0n;
    await c.query('INSERT INTO dynasty.season_awards(season_id,division,award,slot,club_id,athlete_id,name,club_name,position,stat,reward) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
     [s.id,division,w.award,w.slot,w.club_id,w.athlete_id,w.name,w.club_name,w.position,JSON.stringify(w.stat),reward.toString()]);
    if(w.athlete_id)await c.query('UPDATE dynasty.athletes SET morale=least(100,morale+$2),value=value*$3/100 WHERE id=$1 AND club_id=$4',[w.athlete_id,w.award==='best_xi'?5:10,w.award==='best_xi'?102:105,w.club_id]);
    if(reward>0n&&owner){await settle(c,owner.company_id);await cashMove(c,owner.company_id,'season_award',reward,'award:'+s.id+':'+w.award+':'+w.slot)}
    if(w.award!=='best_xi')await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'club',$2,$3,$4) ON CONFLICT DO NOTHING",
     ['award:'+s.id+':'+division+':'+w.award,s.sport,division+'. Lig '+AWARD_NAMES[w.award]+': '+w.name,w.award==='champion'?w.stat.points+' puan · '+w.stat.won+' galibiyet · averaj '+(w.stat.gf-w.stat.ga):w.club_name+' · '+w.stat.apps+' maç · '+w.stat.goals+' gol · '+w.stat.assists+' asist · ort. '+w.stat.rating]);
   }
  }
  for(const x of clubs)if(x.human)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'season',$2)",[x.owner_id,'Sezon sonu töreni hazır: ödüller dağıtıldı. Kazananları görmek için uygulamayı aç.']);
  presented++;
 });
 return presented;
}

const router=Router(),sportParam=z.enum(SPORTS);
/** Latest ceremony of my league division and my club's trophy cabinet. */
router.get('/awards/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),cl=await club(c,id,sport);
  const {rows:[last]}=await c.query(`SELECT s.id,s.ends_at,e.division,sc.presented_at,EXISTS(SELECT 1 FROM dynasty.ceremony_views v WHERE v.company_id=$2 AND v.season_id=s.id) AS seen
   FROM dynasty.season_ceremonies sc JOIN dynasty.seasons s ON s.id=sc.season_id JOIN dynasty.competition_entries e ON e.season_id=s.id AND e.club_id=$1 ORDER BY s.ends_at DESC LIMIT 1`,[cl.id,id]);
  const {rows:cabinet}=await c.query(`SELECT w.season_id,s.ends_at,w.division,w.award,w.slot,w.name,w.position,w.stat,w.reward::text AS reward FROM dynasty.season_awards w JOIN dynasty.seasons s ON s.id=w.season_id WHERE w.club_id=$1 AND w.award<>'best_xi' ORDER BY s.ends_at DESC,w.award LIMIT 60`,[cl.id]);
  const titles=cabinet.filter(x=>x.award==='champion').length;
  if(!last)return {ceremony:null,cabinet,titles,names:AWARD_NAMES};
  const {rows:awards}=await c.query("SELECT award,slot,club_id,athlete_id,name,club_name,position,stat,reward::text AS reward,club_id=$3 AS mine FROM dynasty.season_awards WHERE season_id=$1 AND division=$2 ORDER BY CASE award WHEN 'champion' THEN 0 WHEN 'player' THEN 1 WHEN 'top_scorer' THEN 2 WHEN 'top_assists' THEN 3 WHEN 'golden_glove' THEN 4 WHEN 'young' THEN 5 ELSE 6 END,slot",[last.id,last.division,cl.id]);
  const {rows:table}=await c.query(tableSQL,[last.id]);const peers=table.filter((x:Standing)=>x.division===last.division);
  const {rows:[reward]}=await c.query('SELECT rank,amount::text AS amount FROM dynasty.season_rewards WHERE season_id=$1 AND club_id=$2',[last.id,cl.id]);
  const {rows:[goal]}=await c.query('SELECT target,status FROM dynasty.board_goals WHERE season_id=$1 AND club_id=$2',[last.id,cl.id]);
  return {ceremony:{seasonId:last.id,endsAt:last.ends_at,division:last.division,seen:last.seen,awards,
   mine:{rank:reward?.rank??peers.findIndex((x:Standing)=>x.id===cl.id)+1,peers:peers.length,amount:reward?.amount??'0',divisionBefore:last.division,divisionNow:cl.division,board:goal?{target:TARGET_NAMES[goal.target as keyof typeof TARGET_NAMES]??goal.target,status:goal.status}:null}},cabinet,titles,names:AWARD_NAMES};
 }));
});
router.post('/awards/:sport/seen',async(req,res)=>{
 sportParam.parse(req.params.sport);const v=z.object({seasonId:z.string().uuid()}).strict().parse(req.body);
 await tx(async c=>{const id=await company(c,res.locals.user.id);await c.query('INSERT INTO dynasty.ceremony_views(company_id,season_id) SELECT $1,$2 WHERE EXISTS(SELECT 1 FROM dynasty.season_ceremonies WHERE season_id=$2) ON CONFLICT DO NOTHING',[id,v.seasonId])});
 res.json({ok:true});
});
export default router;
