import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,GameError} from './sports.ts';
import {simulateLeague} from './competition-rules.ts';
import {MAX_SUBS,FOOTBALL_ENGINE_VERSION,type MatchOrder} from './continuous-football.ts';
import {analyzeMatch} from './match-analysis.ts';
import type {MatchSquad} from './football-physics.ts';
import type {Sport} from './game-rules.ts';

/** Real seconds a match with a human manager stays live: 3 seconds per match minute. */
export const LIVE_SECONDS=270;
export const MATCH_SECONDS=5400;
/** Orders take effect from the next full minute, at least half a minute ahead of what anyone has already seen. */
export const ORDER_LEAD=30;
export const MAX_ORDERS=6;
export type LiveSim={seed:number;strengths:[number,number];tactics:[string,string];squads:[MatchSquad,MatchSquad];orders:MatchOrder[];engineVersion?:1|2|3};

export function liveSim(squads:[MatchSquad,MatchSquad]|undefined,seed:number|undefined,strengths:number[],human:boolean):LiveSim|null{
 if(!human||!squads||seed===undefined)return null;
 return {seed,strengths:[strengths[0],strengths[1]],tactics:[squads[0].tactic,squads[1].tactic],squads,orders:[],engineVersion:FOOTBALL_ENGINE_VERSION};
}
export const matchClock=(elapsedSeconds:number,liveSeconds:number)=>Math.max(0,Math.min(MATCH_SECONDS,elapsedSeconds/Math.max(1,liveSeconds)*MATCH_SECONDS));
export const orderClock=(clock:number)=>Math.ceil((clock+ORDER_LEAD)/60)*60;

type Kind='league'|'friendly'|'continental';
const TABLE:Record<Kind,string>={league:'dynasty.matches',friendly:'dynasty.friendly_matches',continental:'dynasty.continental_games'};
// Continental games are simulated at kick-off and have no live orders: analysis only.
const analysisKind=z.enum(['league','friendly','continental']);
const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const order=z.object({tactic:z.enum(['attack','balanced','defense']).optional(),subs:z.array(z.object({slot:z.number().int().min(0).max(10),athleteId:z.string().min(1).max(80)}).strict()).max(MAX_SUBS).optional()}).strict();
const kindParam=z.enum(['league','friendly']);

/** Checks an order against the match as it stands; throws a readable error when it cannot be given. */
export function validateOrder(sim:LiveSim,side:0|1,v:{tactic?:string;subs?:{slot:number;athleteId:string}[]},clock:number){
 if(!v.tactic&&!v.subs?.length)fail('Değişiklik seçilmedi',400);
 const at=orderClock(clock);
 if(at>=MATCH_SECONDS-60)fail('Maçın son dakikasında değişiklik yapılamaz');
 const mine=sim.orders.filter(o=>o.side===side);
 if(mine.length>=MAX_ORDERS)fail('Bu maçta kenardan verilebilecek talimat hakkı doldu');
 const used=new Set(mine.flatMap(o=>o.subs??[]).map(s=>s.athleteId)),bench=new Set(sim.squads[side].bench.map(a=>a.id));
 const subs=v.subs??[];
 if(used.size+subs.length>MAX_SUBS)fail('En fazla '+MAX_SUBS+' oyuncu değişikliği yapılabilir');
 if(new Set(subs.map(s=>s.slot)).size!==subs.length||new Set(subs.map(s=>s.athleteId)).size!==subs.length)fail('Aynı oyuncu iki kez seçilemez',400);
 for(const s of subs){if(!bench.has(s.athleteId))fail('Oyuncu yedek kulübesinde değil',400);if(used.has(s.athleteId))fail('Bu oyuncu zaten oyuna girdi',400)}
 return {clock:at,side,...(v.tactic?{tactic:v.tactic}:{}),...(subs.length?{subs}:{})} as MatchOrder;
}

async function sideOf(c:pg.PoolClient,companyId:string,homeId:string,awayId:string){
 const {rows}=await c.query('SELECT id FROM dynasty.clubs WHERE company_id=$1 AND id=ANY($2::uuid[])',[companyId,[homeId,awayId]]);
 return rows.some(r=>r.id===homeId)?0:rows.some(r=>r.id===awayId)?1:null;
}

const router=Router();
// Analysis of what has been revealed so far (the whole match once finished), from the caller's side.
router.get('/live-matches/:kind/:id/analysis',async(req,res)=>{
 const kind=analysisKind.parse(req.params.kind),id=z.string().uuid().parse(req.params.id);
 res.json(await tx(async c=>{
  const me=await company(c,res.locals.user.id);
  const {rows:[m]}=await c.query(`SELECT m.home_id,m.away_id,m.status,h.name AS home_name,a.name AS away_name,
   CASE WHEN m.status='finished' THEN m.events WHEN m.status='live' THEN dynasty.revealed_events(m.events,m.started_at,m.live_seconds) ELSE '[]'::jsonb END AS events
   FROM ${TABLE[kind]} m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.id=$1`,[id]);
  if(!m)fail('Maç bulunamadı',404);
  const side=await sideOf(c,me,m.home_id,m.away_id);if(side===null)fail('Maç bulunamadı',404);
  if(m.status==='scheduled')fail('Maç henüz başlamadı',409);
  return {kind,status:m.status,my_side:side,...analyzeMatch(m.events??[],[m.home_name,m.away_name],side as 0|1,m.status==='finished')};
 }));
});
router.get('/live-matches/:kind/:id',async(req,res)=>{
 const kind=kindParam.parse(req.params.kind),id=z.string().uuid().parse(req.params.id);
 res.json(await tx(async c=>{
  const me=await company(c,res.locals.user.id);
  const {rows:[m]}=await c.query(`SELECT m.id,m.home_id,m.away_id,m.status,m.scheduled_at,m.started_at,m.live_seconds,h.name AS home_name,a.name AS away_name,h.crest AS home_crest,a.crest AS away_crest,h.kit AS home_kit,a.kit AS away_kit,h.sport,
   extract(epoch FROM clock_timestamp()-m.started_at)::float8 AS elapsed,(m.sim IS NOT NULL) AS manageable,m.sim->'orders' AS orders,
   CASE WHEN m.status='finished' THEN m.home_score END AS home_score,CASE WHEN m.status='finished' THEN m.away_score END AS away_score,
   CASE WHEN m.status='finished' THEN m.events WHEN m.status='live' THEN dynasty.revealed_events(m.events,m.started_at,m.live_seconds) ELSE '[]'::jsonb END AS events
   FROM ${TABLE[kind]} m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.id=$1`,[id]);
  if(!m)fail('Maç bulunamadı',404);
  const side=await sideOf(c,me,m.home_id,m.away_id);
  if(side===null)fail('Maç bulunamadı',404);
  const clock=m.status==='live'?matchClock(Number(m.elapsed),m.live_seconds):m.status==='finished'?MATCH_SECONDS:0;
  const mine=((m.orders??[]) as MatchOrder[]).filter(o=>o.side===side);
  const {orders:_hidden,elapsed:_e,...rest}=m;
  return {...rest,kind,my_side:side,clock,
   can_order:m.status==='live'&&m.manageable&&m.sport==='football'&&orderClock(clock)<MATCH_SECONDS-60&&mine.length<MAX_ORDERS,
   orders_left:MAX_ORDERS-mine.length,
   pending:mine.filter(o=>o.clock>clock),
   subs_used:mine.flatMap(o=>o.subs??[]).length};
 }));
});
router.post('/live-matches/:kind/:id/orders',async(req,res)=>{
 const kind=kindParam.parse(req.params.kind),id=z.string().uuid().parse(req.params.id),v=order.parse(req.body);
 res.json(await tx(async c=>{
  const me=await company(c,res.locals.user.id);
  const {rows:[hint]}=await c.query(`SELECT h.company_id AS hc,a.company_id AS ac FROM ${TABLE[kind]} m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.id=$1`,[id]);
  if(!hint)fail('Maç bulunamadı',404);
  // Same lock order as the match worker: both companies' finances, then the fixture.
  for(const co of [...new Set([hint.hc,hint.ac])].sort())await settle(c,co);
  const {rows:[m]}=await c.query(`SELECT m.*,h.sport,extract(epoch FROM clock_timestamp()-m.started_at)::float8 AS elapsed FROM ${TABLE[kind]} m JOIN dynasty.clubs h ON h.id=m.home_id WHERE m.id=$1 FOR UPDATE OF m`,[id]);
  const side=await sideOf(c,me,m.home_id,m.away_id);
  if(side===null)fail('Maç bulunamadı',404);
  if(m.status!=='live')fail('Maç canlı değil');
  if(!m.sim||m.sport!=='football')fail('Bu maçta kenardan talimat verilemez');
  const sim=m.sim as LiveSim,clock=matchClock(Number(m.elapsed),m.live_seconds);
  if(clock>=MATCH_SECONDS)fail('Maç bitti');
  const next=validateOrder(sim,side as 0|1,v,clock);
  const orders=[...sim.orders,next];
  const result=simulateLeague(m.sport as Sport,sim.strengths[0],sim.strengths[1],sim.tactics[0],sim.tactics[1],sim.squads,{seed:sim.seed,orders,engineVersion:sim.engineVersion??1});
  const applied=result.events.filter(e=>e.elapsedSeconds===next.clock&&e.incident?.manager&&e.incident.side===side).length;
  await c.query(`UPDATE ${TABLE[kind]} SET events=$2,home_score=$3,away_score=$4,sim=$5 WHERE id=$1`,[id,JSON.stringify(result.events),result.home,result.away,JSON.stringify({...sim,orders})]);
  return {ok:true,minute:Math.round(next.clock/60),requested:next.subs?.length??0,applied,tactic:next.tactic??null};
 }));
});
export default router;
