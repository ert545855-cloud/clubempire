// Rivalries and derbies. Every pair of clubs that meets in a competitive match builds "heat"
// from how the game went; heat fades while they do not meet. 60+ is a derby: bigger crowds,
// and the result swings morale, fans and reputation harder than a normal fixture.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {tx} from './db.ts';
import {company,club} from './sports.ts';
import {SPORTS} from './game-rules.ts';

export const DERBY_HEAT=60;
const FADE_PER_DAY=0.6;
type Ev={home?:number;away?:number;incident?:{kind?:string};elapsedSeconds?:number};

export function rivalryLabel(heat:number){return heat>=85?'Ezeli rekabet':heat>=DERBY_HEAT?'Derbi':heat>=25?'Rekabet':'Yeni rakip'}
/** Heat right now: stored heat faded by the days since the last meeting. */
export function currentHeat(heat:number,lastMet:Date|string|null,now=new Date()){
 if(!lastMet)return Math.max(0,Number(heat));
 const days=Math.max(0,(now.getTime()-new Date(lastMet).getTime())/864e5);
 return Math.max(0,Math.round((Number(heat)-days*FADE_PER_DAY)*10)/10);
}
/** Extra heat from one meeting: close games, red cards, late deciders and humiliations all count. */
export function heatGain(homeScore:number,awayScore:number,events:Ev[]){
 const margin=Math.abs(homeScore-awayScore),reds=events.filter(e=>e.incident?.kind==='red').length;
 // The decisive goal: the last event where the running score changed. "Late" = final 12% of the match.
 const scored=events.map((e,i)=>({e,i})).filter(({e},k,a)=>typeof e.home==='number'&&k>0&&(e.home!==a[k-1].e.home||e.away!==a[k-1].e.away));
 const timed=events.some(e=>typeof e.elapsedSeconds==='number'),span=timed?Math.max(...events.map(e=>e.elapsedSeconds??0)):events.length-1;
 const last=scored.at(-1),at=last?(timed?(last.e.elapsedSeconds??0):last.i):0;
 const late=!!last&&margin<=1&&span>0&&at/span>=.88;
 const gain=6+(margin<=1?4:0)+Math.min(3,reds)*3+(late?5:0)+(margin>=3?3:0);
 return {gain,margin,reds,late};
}
export function crowdBoost(heat:number){return heat>=DERBY_HEAT?1+Math.min(.45,heat/220):1+Math.min(.12,heat/500)}
export function derbySwing(heat:number,won:boolean,draw:boolean){
 if(heat<DERBY_HEAT||draw)return {morale:0,fans:0,reputation:0,support:0};
 const k=heat/100;
 return won?{morale:3+Math.round(k*3),fans:Math.round(150*k),reputation:3,support:3}:{morale:-3-Math.round(k*2),fans:0,reputation:0,support:-2};
}
const pair=(x:string,y:string)=>x<y?[x,y,false] as const:[y,x,true] as const;

export async function heatBetween(c:pg.PoolClient,x:string,y:string){
 const [a,b]=pair(x,y);const {rows:[r]}=await c.query('SELECT heat,last_met_at FROM dynasty.rivalries WHERE club_a=$1 AND club_b=$2',[a,b]);
 return r?currentHeat(r.heat,r.last_met_at):0;
}
/** Records one competitive meeting exactly once per match key. Returns heat before/after. */
export async function recordMeeting(c:pg.PoolClient,key:string,sport:string,homeId:string,awayId:string,hs:number,as:number,events:Ev[]){
 const done=await c.query('INSERT INTO dynasty.rivalry_settlements(match_key) VALUES($1) ON CONFLICT DO NOTHING RETURNING match_key',[key]);
 if(!done.rowCount)return null;
 const [a,b,flipped]=pair(homeId,awayId),aGoals=flipped?as:hs,bGoals=flipped?hs:as;
 const {rows:[r]}=await c.query('SELECT * FROM dynasty.rivalries WHERE club_a=$1 AND club_b=$2 FOR UPDATE',[a,b]);
 const before=r?currentHeat(r.heat,r.last_met_at):0,g=heatGain(hs,as,events),after=Math.min(100,Math.round((before+g.gain)*10)/10);
 const result={home:homeId,away:awayId,homeScore:hs,awayScore:as,at:new Date().toISOString(),late:g.late,reds:g.reds};
 const margin=Math.abs(hs-as),prev=r?.biggest as {margin:number}|null|undefined;
 const biggest=margin>0&&(!prev||margin>prev.margin)?{...result,margin,winner:hs>as?homeId:awayId}:prev??null;
 await c.query(`INSERT INTO dynasty.rivalries(club_a,club_b,sport,heat,meetings,a_wins,b_wins,draws,a_goals,b_goals,biggest,last_result,last_met_at,updated_at)
  VALUES($1,$2,$3,$4,1,$5,$6,$7,$8,$9,$10,$11,now(),now())
  ON CONFLICT(club_a,club_b) DO UPDATE SET heat=$4,meetings=rivalries.meetings+1,a_wins=rivalries.a_wins+$5,b_wins=rivalries.b_wins+$6,draws=rivalries.draws+$7,a_goals=rivalries.a_goals+$8,b_goals=rivalries.b_goals+$9,biggest=$10,last_result=$11,last_met_at=now(),updated_at=now()`,
  [a,b,sport,after,aGoals>bGoals?1:0,bGoals>aGoals?1:0,aGoals===bGoals?1:0,aGoals,bGoals,biggest&&JSON.stringify(biggest),JSON.stringify(result)]);
 return {before,after,derby:before>=DERBY_HEAT,...g};
}

/** Rivals of one club for UI: heat now, label and record from that club's side. */
export async function rivalsOf(c:pg.PoolClient|pg.Pool,clubId:string,limit=8){
 const {rows}=await c.query(`SELECT r.*,o.id AS opp_id,o.name AS opp_name,o.crest AS opp_crest,o.ai_strength IS NULL AS opp_human
  FROM dynasty.rivalries r JOIN dynasty.clubs o ON o.id=CASE WHEN r.club_a=$1 THEN r.club_b ELSE r.club_a END
  WHERE r.club_a=$1 OR r.club_b=$1`,[clubId]);
 return rows.map(r=>{const mine=r.club_a===clubId,heat=currentHeat(r.heat,r.last_met_at);
  return {opponent:{id:r.opp_id,name:r.opp_name,crest:r.opp_crest,human:r.opp_human},heat,label:rivalryLabel(heat),derby:heat>=DERBY_HEAT,meetings:r.meetings,
   wins:mine?r.a_wins:r.b_wins,losses:mine?r.b_wins:r.a_wins,draws:r.draws,goalsFor:mine?r.a_goals:r.b_goals,goalsAgainst:mine?r.b_goals:r.a_goals,lastResult:r.last_result,biggest:r.biggest,lastMetAt:r.last_met_at}})
  .sort((x,y)=>y.heat-x.heat||y.meetings-x.meetings).slice(0,limit);
}

const router=Router();
const sportParam=z.enum(SPORTS);
router.get('/rivalries/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{const own=await club(c,await company(c,res.locals.user.id),sport);return {club:own.id,derbyHeat:DERBY_HEAT,rivals:await rivalsOf(c,own.id)}}));
});
router.get('/rivalries/:sport/:opponent',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),opponent=z.string().uuid().parse(req.params.opponent);
 res.json(await tx(async c=>{
  const own=await club(c,await company(c,res.locals.user.id),sport);
  const rival=(await rivalsOf(c,own.id,500)).find(r=>r.opponent.id===opponent)??null;
  const {rows:history}=await c.query(`SELECT m.id,m.home_id,m.away_id,m.home_score,m.away_score,m.finished_at,h.name AS home_name,a.name AS away_name
   FROM dynasty.matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id
   WHERE m.status='finished' AND ((m.home_id=$1 AND m.away_id=$2) OR (m.home_id=$2 AND m.away_id=$1)) ORDER BY m.finished_at DESC LIMIT 6`,[own.id,opponent]);
  return {club:own.id,rival,history};
 }));
});
export default router;
