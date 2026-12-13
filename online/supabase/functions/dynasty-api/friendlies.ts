import {award} from './friendly-growth.ts';
import {settleMatchDiscipline} from './match-discipline.ts';
import {footballSquads} from './match-squad.ts';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,GameError} from './sports.ts';
import {SPORTS} from './game-rules.ts';
import {selectedStrength} from './expansion.ts';
import {simulateLeague} from './competition-rules.ts';
const router=Router(),sport=z.enum(SPORTS),uuid=z.string().uuid();
const fail=(m:string,status=409):never=>{throw new GameError(status,m)};
const pairSQL="SELECT h.*,hc.owner_id AS home_owner,hu.suspended AS home_suspended,a.id AS opponent_id,a.company_id AS away_company,a.tactic AS away_tactic,a.ai_strength AS away_ai,ac.owner_id AS away_owner,au.suspended AS away_suspended,a.name AS away_name FROM dynasty.clubs h JOIN dynasty.companies hc ON hc.id=h.company_id JOIN dynasty.users hu ON hu.id=hc.owner_id JOIN dynasty.clubs a ON a.id=$2 AND a.sport=h.sport JOIN dynasty.companies ac ON ac.id=a.company_id JOIN dynasty.users au ON au.id=ac.owner_id WHERE h.id=$1";
async function pair(c:pg.PoolClient,home:string,away:string){const {rows:[p]}=await c.query(pairSQL,[home,away]);if(!p||p.company_id===p.away_company||p.ai_strength!==null||p.away_ai!==null)fail('Uygun gerçek kulüp bulunamadı',404);return p}
async function allowed(c:pg.PoolClient,p:any){return !p.home_suspended&&!p.away_suspended&&!(await c.query("SELECT 1 FROM dynasty.blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)",[p.home_owner,p.away_owner])).rowCount}
async function lockPair(c:pg.PoolClient,p:any){for(const id of [p.company_id,p.away_company].sort())await settle(c,id)}
router.get('/friendlies/:sport',async(req,res)=>{const sp=sport.parse(req.params.sport);res.json(await tx(async c=>{
 const co=await company(c,res.locals.user.id),own=await club(c,co,sp);
 const {rows:matches}=await c.query("SELECT CASE WHEN m.status='finished' THEN m.development->(CASE WHEN m.home_id=$1 THEN 0 ELSE 1 END) END AS development,m.id,m.home_id,m.away_id,m.status,m.delay_minutes,m.created_at,m.scheduled_at,m.started_at,m.finished_at,h.name AS home_name,a.name AS away_name,(m.home_id=$1) AS outgoing,CASE WHEN m.status='finished' THEN m.home_score END AS home_score,CASE WHEN m.status='finished' THEN m.away_score END AS away_score,CASE WHEN m.status='finished' THEN m.events WHEN m.status='live' THEN (SELECT coalesce(jsonb_agg(e.value ORDER BY e.ordinality),'[]'::jsonb) FROM jsonb_array_elements(m.events) WITH ORDINALITY e(value,ordinality) WHERE e.ordinality<=floor(greatest(0,extract(epoch FROM(clock_timestamp()-m.started_at)))/90*jsonb_array_length(m.events))) ELSE '[]'::jsonb END AS events FROM dynasty.friendly_matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.home_id=$1 OR m.away_id=$1 ORDER BY m.created_at DESC LIMIT 30",[own.id]);
 const {rows:opponents}=await c.query("SELECT cl.id,cl.name FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id WHERE cl.sport=$1 AND cl.company_id<>$2 AND cl.ai_strength IS NULL AND NOT u.suspended AND NOT EXISTS(SELECT 1 FROM dynasty.blocks b WHERE (b.blocker_id=$3 AND b.blocked_id=co.owner_id) OR (b.blocker_id=co.owner_id AND b.blocked_id=$3)) ORDER BY cl.name LIMIT 100",[sp,co,res.locals.user.id]);
 return {matches,opponents};
 }))});
router.post('/friendlies/:sport/invite',async(req,res)=>{const sp=sport.parse(req.params.sport),v=z.object({opponentId:uuid,delay:z.union([z.literal(5),z.literal(15),z.literal(60)])}).strict().parse(req.body);res.json(await tx(async c=>{
 const co=await company(c,res.locals.user.id),own=await club(c,co,sp),p=await pair(c,own.id,v.opponentId);await lockPair(c,p);
 if(!await allowed(c,p))fail('Davet gönderilemez',403);
 const {rows:[old]}=await c.query("SELECT id FROM dynasty.friendly_matches WHERE home_id=$1 AND away_id=$2 AND status='pending' AND created_at>clock_timestamp()-interval '24 hours'",[own.id,v.opponentId]);if(old)return old;
 const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM dynasty.friendly_matches WHERE home_id=$1 AND created_at>clock_timestamp()-interval '24 hours'",[own.id]);if(n.n>=5)fail('Günlük beş davet sınırı');
 const {rows:[received]}=await c.query("SELECT count(*)::int AS n FROM dynasty.friendly_matches WHERE away_id=$1 AND status='pending' AND created_at>clock_timestamp()-interval '24 hours'",[v.opponentId]);if(received.n>=10)fail('Rakibin davet kutusu dolu');
 const {rows:[m]}=await c.query('INSERT INTO dynasty.friendly_matches(home_id,away_id,delay_minutes) VALUES($1,$2,$3) RETURNING id',[own.id,v.opponentId,v.delay]);
 await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'match',$2)",[p.away_owner,own.name+' dostluk maçına davet ediyor.']);return m;
 }))});
router.post('/friendly/:id/respond',async(req,res)=>{const id=uuid.parse(req.params.id),v=z.object({action:z.enum(['accept','decline','cancel'])}).strict().parse(req.body);res.json(await tx(async c=>{
 const co=await company(c,res.locals.user.id);const {rows:[hint]}=await c.query('SELECT home_id,away_id FROM dynasty.friendly_matches WHERE id=$1',[id]);if(!hint)fail('Davet yok',404);
 const p=await pair(c,hint.home_id,hint.away_id);if(co!==p.company_id&&co!==p.away_company)fail('Davet yok',404);
 if(v.action==='cancel'?co!==p.company_id:co!==p.away_company)fail('Yetkin yok',403);await lockPair(c,p);
 const {rows:[m]}=await c.query('SELECT * FROM dynasty.friendly_matches WHERE id=$1 FOR UPDATE',[id]);
 const status=v.action==='accept'?'scheduled':v.action==='decline'?'declined':'cancelled';
 if(m.status===status)return {id,status};
 if(m.status!=='pending')fail('Davet artık açık değil');
 if(v.action==='accept'){
  if(!await allowed(c,p))fail('Davet artık geçerli değil',403);
  if((await c.query("SELECT 1 FROM dynasty.friendly_matches WHERE id=$1 AND created_at<=clock_timestamp()-interval '24 hours'",[id])).rowCount)fail('Davet süresi doldu');
  if((await c.query("SELECT 1 FROM dynasty.friendly_matches WHERE id<>$1 AND status IN ('scheduled','live') AND (home_id=ANY($2::uuid[]) OR away_id=ANY($2::uuid[]))",[id,[m.home_id,m.away_id]])).rowCount)fail('Takımlardan birinin planlanmış dostluk maçı var');
 }
 await c.query("UPDATE dynasty.friendly_matches SET status=$2,scheduled_at=CASE WHEN $2='scheduled' THEN clock_timestamp()+delay_minutes*interval '1 minute' ELSE NULL END WHERE id=$1",[id,status]);return {id,status};
 }))});
export async function processFriendlies(budget:{starts:number}){
 await pool.query("UPDATE dynasty.friendly_matches SET status='cancelled' WHERE status='pending' AND created_at<=clock_timestamp()-interval '24 hours'");
 const {rows:due}=await pool.query("SELECT id,status,home_id,away_id FROM dynasty.friendly_matches WHERE (status='scheduled' AND scheduled_at<=clock_timestamp()) OR (status='live' AND started_at<=clock_timestamp()-interval '90 seconds') ORDER BY (status='live') DESC,scheduled_at,id LIMIT 10");
 for(const hint of due)await tx(async c=>{
 if(!budget.starts&&hint.status==='scheduled')return;
 const p=await pair(c,hint.home_id,hint.away_id);await lockPair(c,p);
 const {rows:[m]}=await c.query("SELECT * FROM dynasty.friendly_matches WHERE id=$1 AND ((status='scheduled' AND scheduled_at<=clock_timestamp()) OR (status='live' AND started_at<=clock_timestamp()-interval '90 seconds')) FOR UPDATE",[hint.id]);if(!m)return;
 if(m.status==='scheduled'){
  if(!await allowed(c,p)){await c.query("UPDATE dynasty.friendly_matches SET status='cancelled' WHERE id=$1",[m.id]);return}
  if((await c.query("SELECT 1 FROM dynasty.matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) UNION ALL SELECT 1 FROM dynasty.friendly_matches WHERE id<>$2 AND status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) LIMIT 1",[[m.home_id,m.away_id],m.id])).rowCount)return;
  if(budget.starts<=0)return;
 budget.starts--;
 const h=await selectedStrength(c,m.home_id,p.sport,p.tactic),a=await selectedStrength(c,m.away_id,p.sport,p.away_tactic),result=simulateLeague(p.sport,h,a,p.tactic,p.away_tactic,await footballSquads(c,p.sport,m.home_id,m.away_id,p.tactic,p.away_tactic,h,a));
  await c.query("UPDATE dynasty.friendly_matches SET status='live',started_at=clock_timestamp(),home_score=$2,away_score=$3,events=$4 WHERE id=$1",[m.id,result.home,result.away,JSON.stringify(result.events)]);return;
 }
 await settleMatchDiscipline(c,'friendly:'+m.id,p.sport,m.events,false);
 const report=p.sport==='football'?await award(c,m.events):null;
 await c.query("UPDATE dynasty.friendly_matches SET status='finished',development=$2,finished_at=clock_timestamp() WHERE id=$1",[m.id,report?JSON.stringify(report):null]);
 for(const [cl,score,opp,owner] of [[m.home_id,m.home_score,m.away_score,p.home_owner],[m.away_id,m.away_score,m.home_score,p.away_owner]] as const){
  await c.query('UPDATE dynasty.athletes SET morale=greatest(0,least(100,morale+$2)),form=greatest(0,least(100,form+$3)) WHERE club_id=$1',[cl,score>opp?3:score<opp?-2:0,score>opp?2:score<opp?-1:0]);
  await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'match',$2)",[owner,'Dostluk maçı tamamlandı: '+p.name+' '+m.home_score+' : '+m.away_score+' '+p.away_name]);
 }
 await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT DO NOTHING",['friendly:'+m.id,p.sport,p.name+' '+m.home_score+' : '+m.away_score+' '+p.away_name,'Online dostluk karşılaşması tamamlandı.']);
 });
}
export default router;
