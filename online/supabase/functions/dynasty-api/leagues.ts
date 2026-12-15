import {evaluateBoard} from './board.ts';
import {quoteGate,settleGate} from './matchday.ts';
import {recordMeeting,heatBetween,crowdBoost,derbySwing,rivalsOf} from './rivalries.ts';
import {recordAppearances} from './lifecycle.ts';
import {MORALE_SQL} from './personality.ts';
import {grantMatchXp} from './season-pass.ts';
import {writeMatchReport} from './match-report.ts';
import {consumeMatchBans,settleMatchDiscipline} from './match-discipline.ts';
import {footballSquads} from './match-squad.ts';
import {LIVE_SECONDS,liveSim} from './live-match.ts';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {randomInt} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {GameError,company,club,cashMove} from './sports.ts';
import {SPORTS,type Sport} from './game-rules.ts';
import {selectedStrength} from './expansion.ts';
import {teamStrength,simulateLeague} from './competition-rules.ts';
import {schedulePair} from './ai-league.ts';
const router=Router(),sportParam=z.enum(SPORTS),empty=z.object({}).strict();
const DAY=86400000;
async function season(c:pg.PoolClient,sport:Sport){
 const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');
 const start=new Date(Math.floor(clock.now.getTime()/(30*DAY))*30*DAY),end=new Date(start.getTime()+30*DAY);
 const {rows:[s]}=await c.query('INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES($1,$2,$3) ON CONFLICT(sport,starts_at) DO UPDATE SET sport=excluded.sport RETURNING *',[sport,start,end]);return s;
}
export const tableSQL=`WITH scores AS (
 SELECT home_id AS club_id,home_score AS gf,away_score AS ga FROM dynasty.matches WHERE season_id=$1 AND status='finished'
 UNION ALL SELECT away_id,away_score,home_score FROM dynasty.matches WHERE season_id=$1 AND status='finished'
 ) SELECT cl.id,cl.name,cl.crest,(cl.ai_strength IS NOT NULL) AS is_ai,e.division,count(s.gf)::int AS played,count(*) FILTER(WHERE s.gf>s.ga)::int AS won,count(*) FILTER(WHERE s.gf=s.ga)::int AS drawn,count(*) FILTER(WHERE s.gf<s.ga)::int AS lost,coalesce(sum(s.gf),0)::int AS gf,coalesce(sum(s.ga),0)::int AS ga,(coalesce(sum(CASE WHEN s.gf>s.ga THEN 3 WHEN s.gf=s.ga THEN 1 ELSE 0 END),0)::int-(SELECT coalesce(sum(ls.points),0)::int FROM dynasty.league_sanctions ls WHERE ls.season_id=$1 AND ls.club_id=cl.id AND ls.status='approved')) AS points FROM dynasty.competition_entries e JOIN dynasty.clubs cl ON cl.id=e.club_id LEFT JOIN scores s ON s.club_id=cl.id WHERE e.season_id=$1 GROUP BY cl.id,cl.name,cl.crest,cl.ai_strength,e.division ORDER BY e.division,points DESC,(coalesce(sum(s.gf),0)-coalesce(sum(s.ga),0)) DESC,coalesce(sum(s.gf),0) DESC,cl.id`;
router.get('/leagues/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id);
 const s=await season(c,sport);
 const {rows:standings}=await c.query(tableSQL,[s.id]);
 const {rows:fixtures}=await c.query("SELECT m.id,m.season_id,m.home_id,m.away_id,m.scheduled_at,m.started_at,m.finished_at,m.status,CASE WHEN m.status='finished' THEN m.home_score END AS home_score,CASE WHEN m.status='finished' THEN m.away_score END AS away_score,CASE WHEN m.status='finished' THEN m.events WHEN m.status='live' THEN dynasty.revealed_events(m.events,m.started_at,m.live_seconds) ELSE '[]'::jsonb END AS events,h.name AS home_name,a.name AS away_name FROM dynasty.matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.season_id=$1 AND (h.company_id=$2 OR a.company_id=$2) ORDER BY m.scheduled_at DESC LIMIT 50",[s.id,id]);
 const {rows:[entry]}=await c.query('SELECT e.club_id FROM dynasty.competition_entries e JOIN dynasty.clubs cl ON cl.id=e.club_id WHERE e.season_id=$1 AND cl.company_id=$2',[s.id,id]);
 const {rows:[own]}=await c.query('SELECT id,division FROM dynasty.clubs WHERE company_id=$1 AND sport=$2',[id,sport]);
 const rivals=own?Object.fromEntries((await rivalsOf(c,own.id,50)).map(r=>[r.opponent.id,{heat:r.heat,label:r.label,derby:r.derby,wins:r.wins,draws:r.draws,losses:r.losses}])):{};
 return {season:s,standings,fixtures,joined:!!entry,hasClub:!!own,division:own?.division??5,rivals};
 }));
});
router.post('/leagues/:sport/join',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);empty.parse(req.body);
 res.json(await tx(async c=>{
 // All entries serialized by season row; this route does not hold finance locks.
 const id=await company(c,res.locals.user.id);const cl=await club(c,id,sport);const s=await season(c,sport);
 if((await c.query('SELECT 1 FROM dynasty.competition_entries WHERE season_id=$1 AND club_id=$2',[s.id,cl.id])).rowCount)return {ok:true};
 if((await c.query('SELECT 1 FROM dynasty.competition_entries e JOIN dynasty.seasons prev ON prev.id=e.season_id WHERE e.club_id=$1 AND prev.ends_at<=$2 AND NOT EXISTS(SELECT 1 FROM dynasty.season_rewards r WHERE r.season_id=e.season_id AND r.club_id=e.club_id) LIMIT 1',[cl.id,s.starts_at])).rowCount)throw new GameError(409,'Önceki sezon sonuçları işleniyor');
 const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.competition_entries WHERE season_id=$1 AND division=$2',[s.id,cl.division]);if(n.n>=32)throw new GameError(409,'Lig dolu');
 const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');if(s.ends_at.getTime()-clock.now.getTime()<3*DAY)throw new GameError(409,'Sezon kaydı kapandı');
 await c.query('INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,$3)',[s.id,cl.id,cl.division]);
 // One fixture per pair; scheduled in hourly slots, capped before season close.
 const {rows:others}=await c.query('SELECT club_id FROM dynasty.competition_entries WHERE season_id=$1 AND club_id<>$2 AND division=$3 ORDER BY joined_at,club_id',[s.id,cl.id,cl.division]);
 for(const other of others){try{await schedulePair(c,s.id,cl.id,other.club_id,clock.now,s.ends_at)}catch(e){throw new GameError(409,'Bu sezonun fikstürü dolu')}}
 return {ok:true};
 }));
});
async function strength(c:pg.PoolClient,id:string,sport:Sport,tactic:string){
 const {rows}=await c.query('SELECT rating,form,morale,condition,attributes,position FROM dynasty.athletes WHERE club_id=$1 AND (injured_until IS NULL OR injured_until<=clock_timestamp())',[id]);
 const {rows:[coach]}=await c.query("SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='coach'",[id]);
 return teamStrength(sport,rows,coach?.skill??0,tactic);
}
export async function processMatches(budget:{starts:number}){
 const {rows:due}=await pool.query("SELECT m.id,m.status,h.company_id AS home_company,a.company_id AS away_company FROM dynasty.matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE (m.status='scheduled' AND m.scheduled_at<=clock_timestamp()) OR (m.status='live' AND m.started_at<=clock_timestamp()-live_seconds*interval '1 second') ORDER BY (m.status='live') DESC,m.scheduled_at,(h.ai_strength IS NULL OR a.ai_strength IS NULL) DESC,m.id LIMIT 20");
 for(const hint of due)await tx(async c=>{
 if(!budget.starts&&hint.status==='scheduled')return;
 for(const id of [hint.home_company,hint.away_company].sort())await settle(c,id);
 const {rows:[m]}=await c.query("SELECT * FROM dynasty.matches WHERE id=$1 AND ((status='scheduled' AND scheduled_at<=clock_timestamp()) OR (status='live' AND started_at<=clock_timestamp()-live_seconds*interval '1 second')) FOR UPDATE",[hint.id]);if(!m)return;
 const {rows:[h]}=await c.query('SELECT cl.*,co.owner_id FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=$1',[m.home_id]);
 const {rows:[a]}=await c.query('SELECT cl.*,co.owner_id FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=$1',[m.away_id]);
 if(m.status==='scheduled'){
 if((await c.query("SELECT 1 FROM dynasty.matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) UNION ALL SELECT 1 FROM dynasty.friendly_matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) LIMIT 1",[[h.id,a.id]])).rowCount)return;
 if(budget.starts<=0)return;
 budget.starts--;
 const hs=await selectedStrength(c,h.id,h.sport,h.tactic,true),as=await selectedStrength(c,a.id,a.sport,a.tactic,true);
 const strengths=[hs||h.ai_strength||0,as||a.ai_strength||0],squads=await footballSquads(c,h.sport,h.id,a.id,h.tactic,a.tactic,strengths[0],strengths[1],true),result=simulateLeague(h.sport,strengths[0],strengths[1],h.tactic,a.tactic,squads),sim=liveSim(squads,result.seed,strengths,h.ai_strength===null||a.ai_strength===null);
 await consumeMatchBans(c,h.sport,[h.id,a.id]);
 if(h.ai_strength===null)await c.query('UPDATE dynasty.matches SET gate=$2 WHERE id=$1',[m.id,JSON.stringify(await quoteGate(c,h.id,crowdBoost(await heatBetween(c,h.id,a.id))))]);
 await c.query("UPDATE dynasty.matches SET status='live',started_at=clock_timestamp(),home_score=$2,away_score=$3,events=$4,sim=$5,live_seconds=$6 WHERE id=$1",[m.id,result.home,result.away,JSON.stringify(result.events),sim&&JSON.stringify(sim),sim?LIVE_SECONDS:90]);return;
 }
 const result={home:m.home_score as number,away:m.away_score as number,events:m.events};
 if(m.gate&&h.ai_strength===null)await settleGate(c,h,m.id,m.gate,result.home-result.away);
 await settleMatchDiscipline(c,'league:'+m.id,h.sport,result.events,true);
 const rivalry=await recordMeeting(c,'league:'+m.id,h.sport,h.id,a.id,result.home,result.away,result.events??[]);
 if(h.sport==='football')await recordAppearances(c,'league:'+m.id,h.id,a.id,result.events??[],m.season_id);
 await grantMatchXp(c,'league',m.id,h.id,a.id,result.home,result.away);
 // Full match report replaces the one-line result the database trigger wrote.
 {const {rows:table}=await c.query(tableSQL,[m.season_id]);const {rows:[entry]}=await c.query('SELECT division FROM dynasty.competition_entries WHERE season_id=$1 AND club_id=$2',[m.season_id,h.id]);
  const peers=table.filter((x:any)=>x.division===(entry?.division??x.division)),pos=(id:string)=>{const i=peers.findIndex((x:any)=>x.id===id);return i<0?null:{rank:i+1,points:peers[i].points,peers:peers.length}};
  const report=writeMatchReport(result.events??[],[h.name,a.name],[result.home,result.away],{id:m.id,competition:'league',derby:rivalry?.derby?{label:'Derbi',heat:rivalry.before}:null,table:entry?{division:entry.division,home:pos(h.id),away:pos(a.id)}:null},h.sport);
  await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT(event_key) DO UPDATE SET title=excluded.title,body=excluded.body",['match:'+m.id,h.sport,report.title,report.body])}
 if(rivalry?.derby&&result.home!==result.away){const [w,l]=result.home>result.away?[h,a]:[a,h];await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT DO NOTHING",['derby:'+m.id,h.sport,w.name+' derbiyi kazandı',w.name+' · '+Math.max(result.home,result.away)+' - '+Math.min(result.home,result.away)+' · '+l.name+(rivalry.late?' · son dakika golüyle':'')+' · Rekabet ateşi '+Math.round(rivalry.after)])}
 await c.query("UPDATE dynasty.matches SET status='finished',finished_at=clock_timestamp(),home_score=$2,away_score=$3,events=$4 WHERE id=$1",[m.id,result.home,result.away,JSON.stringify(result.events)]);
 for(const [cl,score,opponent] of [[h,result.home,result.away],[a,result.away,result.home]] as const){
 const win=score>opponent,draw=score===opponent,swing=derbySwing(rivalry?.before??0,win,draw);
 await c.query('UPDATE dynasty.athletes SET morale=greatest(0,least(100,morale+'+MORALE_SQL('$2::int','$5::int')+')),form=greatest(0,least(100,form+$3)),condition=greatest(0,condition-$4) WHERE club_id=$1',[cl.id,win?4:draw?1:-3,win?3:draw?0:-2,h.sport==='football'&&result.events.some((e:any)=>e.simulation==='continuous')?0:8,swing.morale]);
 if(h.sport!=='football'&&randomInt(100)<10)await c.query("UPDATE dynasty.athletes SET injured_until=clock_timestamp()+interval '6 hours' WHERE id=(SELECT id FROM dynasty.athletes WHERE club_id=$1 AND (injured_until IS NULL OR injured_until<=clock_timestamp()) ORDER BY random() LIMIT 1)",[cl.id]);
 await cashMove(c,cl.company_id,'league_income',win?500000n:draw?250000n:100000n,'match:'+m.id);
 await c.query('UPDATE dynasty.companies SET reputation=reputation+$2,fans=fans+$3 WHERE id=$1',[cl.company_id,(win?5:2)+swing.reputation,(win?100:30)+swing.fans]);
 if(swing.support)await c.query('UPDATE dynasty.clubs SET support=least(100,greatest(0,support+$2)) WHERE id=$1',[cl.id,swing.support]);
 if(cl.ai_strength===null)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'match',$2)",[cl.owner_id,(rivalry?.derby?(win?'DERBİ ZAFERİ · ':draw?'Derbi · ':'Derbi yenilgisi · '):'')+cl.name+' · '+score+' : '+opponent]);
 }
 });
 // Closed seasons with every fixture settled: idempotent rank rewards.
 const {rows:closed}=await pool.query("SELECT s.id FROM dynasty.seasons s WHERE s.ends_at<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM dynasty.matches m WHERE m.season_id=s.id AND m.status IN ('scheduled','live')) AND EXISTS(SELECT 1 FROM dynasty.competition_entries e WHERE e.season_id=s.id AND NOT EXISTS(SELECT 1 FROM dynasty.season_rewards r WHERE r.season_id=s.id AND r.club_id=e.club_id)) LIMIT 5");
 for(const s of closed){const {rows:standings}=await pool.query(tableSQL,[s.id]);for(let i=0;i<standings.length;i++){const row=standings[i];const peers=standings.filter(x=>x.division===row.division);const rank=peers.findIndex(x=>x.id===row.id)+1;await tx(async c=>{const {rows:[cl]}=await c.query('SELECT cl.company_id,cl.ai_strength,co.owner_id FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=$1',[row.id]);await settle(c,cl.company_id);const amount=cl.ai_strength!==null||row.played===0?0n:rank===1?3000000n:rank===2?1500000n:rank===3?750000n:0n;
 const inserted=await c.query('INSERT INTO dynasty.season_rewards(season_id,club_id,rank,amount) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING club_id',[s.id,row.id,rank,amount.toString()]);if(inserted.rowCount&&cl.ai_strength===null)await evaluateBoard(c,s.id,row.id,rank,peers.length);if(inserted.rowCount&&cl.ai_strength===null&&row.played>0&&peers.length>=4){const next=rank<=2?Math.max(1,row.division-1):rank>peers.length-2?Math.min(5,row.division+1):row.division;await c.query('UPDATE dynasty.clubs SET division=$2 WHERE id=$1 AND division=$3',[row.id,next,row.division]);}if(inserted.rowCount&&amount>0n){await cashMove(c,cl.company_id,'season_reward',amount,'season:'+s.id+':'+row.id);await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'season',$2)",[cl.owner_id,'Sezon ödülü · Sıra '+rank])}})}}
}
export default router;
