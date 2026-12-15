import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {GameError,company} from './sports.ts';
import {settle} from './economy.ts';
import {ownView,scoutView,viewerOf} from './personality.ts';
const router=Router(),uuid=z.string().uuid(),cost=50;
const clubValue="(coalesce((SELECT sum(a.value) FROM dynasty.athletes a WHERE a.club_id=cl.id),0)+coalesce((SELECT sum(f.level*3000000::bigint) FROM dynasty.company_facilities f WHERE f.club_id=cl.id),0))";
const cash="dynasty.projected_cash(f,now())";
router.get('/rankings',async(_req,res)=>{
 const {rows:presidents}=await pool.query("SELECT co.id,co.name,p.ceo_name,p.username,p.country,co.level,co.fans,"+cash+" AS value FROM dynasty.companies co JOIN dynasty.company_finances f ON f.company_id=co.id JOIN dynasty.user_profiles p ON p.user_id=co.owner_id JOIN dynasty.users u ON u.id=co.owner_id WHERE NOT u.suspended ORDER BY value DESC,co.id LIMIT 100");
 const {rows:clubs}=await pool.query("SELECT cl.id,cl.name,cl.sport,cl.division,co.name AS company_name,p.country,"+clubValue+" AS value,coalesce((SELECT sum(f.level) FROM dynasty.company_facilities f WHERE f.club_id=cl.id),0) AS facility_level FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id LEFT JOIN dynasty.user_profiles p ON p.user_id=co.owner_id WHERE NOT u.suspended AND cl.ai_strength IS NULL ORDER BY value DESC,cl.id LIMIT 100");
 const {rows:levels}=await pool.query("SELECT co.id,co.name,p.ceo_name,p.country,co.level,co.reputation,co.fans FROM dynasty.companies co JOIN dynasty.user_profiles p ON p.user_id=co.owner_id JOIN dynasty.users u ON u.id=co.owner_id WHERE NOT u.suspended ORDER BY co.level DESC,co.reputation DESC,co.id LIMIT 100");
 res.json({presidents,clubs,levels});
});
router.get('/clubs/directory',async(req,res)=>{
 const q=z.object({sport:z.enum(['football','basketball','esports','boxing']).optional(),q:z.string().max(50).optional()}).parse(req.query);
 const {rows}=await pool.query("SELECT cl.id,cl.name,cl.sport,cl.division,(cl.ai_strength IS NOT NULL) AS is_ai,co.name AS company_name FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id WHERE (NOT u.suspended OR cl.ai_strength IS NOT NULL) AND ($1::text IS NULL OR cl.sport=$1) AND ($2::text IS NULL OR position(lower($2) in lower(cl.name))>0) ORDER BY cl.name,cl.id LIMIT 100",[q.sport??null,q.q??null]);res.json({clubs:rows})
});
router.get('/clubs/:id/public',async(req,res)=>{
 const id=uuid.parse(req.params.id);
 const {rows:[cl]}=await pool.query("SELECT cl.id,cl.name,cl.sport,cl.division,cl.ai_strength,cl.crest,cl.kit,cl.company_id,co.name AS company_name,co.level,co.reputation,co.fans,p.ceo_name,p.country,"+clubValue+" AS value FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id LEFT JOIN dynasty.user_profiles p ON p.user_id=co.owner_id WHERE cl.id=$1 AND (NOT u.suspended OR cl.ai_strength IS NOT NULL)",[id]);if(!cl)throw new GameError(404,'Kulüp bulunamadı');
 const {rows:athletes}=await pool.query("SELECT a.id,a.name,a.age,a.position,a.rating,a.potential,a.professionalism,a.ambition,a.temperament,a.loyalty,a.pressure,a.attributes,a.morale,a.form,a.condition,a.value,a.injured_until,ac.expires_at FROM dynasty.athletes a LEFT JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.club_id=$1 ORDER BY a.rating DESC,a.id",[id]);
 const {rows:facilities}=await pool.query('SELECT kind,level FROM dynasty.company_facilities WHERE club_id=$1 ORDER BY kind',[id]);
 const {rows:employees}=await pool.query('SELECT name,role,skill FROM dynasty.employees WHERE club_id=$1 ORDER BY role',[id]);
 const {rows:results}=await pool.query("SELECT m.id,h.name AS home_name,a.name AS away_name,m.home_score,m.away_score,m.finished_at FROM dynasty.matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.status='finished' AND (m.home_id=$1 OR m.away_id=$1) ORDER BY m.finished_at DESC LIMIT 10",[id]);
 const {rows:transfers}=await pool.query("SELECT a.id AS athlete_id,a.name,t.price,t.created_at,s.name AS seller,b.name AS buyer FROM dynasty.transfers t JOIN dynasty.athletes a ON a.id=t.athlete_id JOIN dynasty.clubs s ON s.id=t.seller_club_id JOIN dynasty.clubs b ON b.id=t.buyer_club_id WHERE t.buyer_club_id=$1 OR t.seller_club_id=$1 ORDER BY t.created_at DESC LIMIT 10",[id]);
 const viewer=await viewerOf(pool,res.locals.user.id),own=viewer.company===cl.company_id;delete cl.company_id;
 res.json({club:cl,athletes:athletes.map(a=>own?ownView(a):scoutView(a,viewer,cl.sport)),facilities,employees,results,transfers});
});
async function matchAccess(c:pg.PoolClient,uid:string,id:string,lock=false){
 const companyId=await company(c,uid);
 const {rows:[m]}=await c.query("SELECT m.id,m.status,m.scheduled_at,h.id AS home_id,a.id AS away_id,h.company_id AS hc,a.company_id AS ac,h.name AS home_name,a.name AS away_name FROM dynasty.matches m JOIN dynasty.clubs h ON h.id=m.home_id JOIN dynasty.clubs a ON a.id=m.away_id WHERE m.id=$1"+(lock?" FOR UPDATE OF m":""),[id]);
 if(!m||(m.hc!==companyId&&m.ac!==companyId))throw new GameError(404,'Maç bulunamadı');
 return {companyId,m,opponentId:m.hc===companyId?m.away_id:m.home_id};
}
router.get('/matches/:id/scout',async(req,res)=>res.json(await tx(async c=>{
 const {companyId,m,opponentId}=await matchAccess(c,res.locals.user.id,uuid.parse(req.params.id));
 const {rows:[r]}=await c.query('SELECT opponent_id,tactic,formation,purchased_at,cost FROM dynasty.tactic_reports WHERE company_id=$1 AND match_id=$2',[companyId,m.id]);
 const {rows:[f]}=await c.query('SELECT gold FROM dynasty.company_finances WHERE company_id=$1',[companyId]);
 return {opponentId,report:r??null,cost,gold:f.gold,available:m.status==='scheduled'&&m.scheduled_at.getTime()>Date.now()};
})));
router.post('/matches/:id/scout',async(req,res)=>{
 z.object({}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const uid=res.locals.user.id,id=uuid.parse(req.params.id),companyId=await company(c,uid);
 // Same finance-before-match lock order as match worker; repeated purchases are idempotent.
 const f=await settle(c,companyId);
 const {m,opponentId}=await matchAccess(c,uid,id,true);
 const {rows:[old]}=await c.query('SELECT opponent_id,tactic,formation,purchased_at,cost FROM dynasty.tactic_reports WHERE company_id=$1 AND match_id=$2',[companyId,id]);if(old)return {report:old,gold:f.gold};
 const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');
 if(m.status!=='scheduled'||m.scheduled_at<=clock.now)throw new GameError(409,'Maç öncesi rapor süresi doldu');
 if(BigInt(f.gold)<BigInt(cost))throw new GameError(409,'Yetersiz oyun altını');
 const {rows:[r]}=await c.query('SELECT cl.tactic,l.formation FROM dynasty.clubs cl LEFT JOIN dynasty.lineups l ON l.club_id=cl.id WHERE cl.id=$1',[opponentId]);
 const {rows:[report]}=await c.query('INSERT INTO dynasty.tactic_reports(company_id,match_id,opponent_id,tactic,formation,cost) VALUES($1,$2,$3,$4,$5,$6) RETURNING opponent_id,tactic,formation,purchased_at,cost',[companyId,id,opponentId,r.tactic,r.formation,cost]);
 const {rows:[updated]}=await c.query('UPDATE dynasty.company_finances SET gold=gold-$2 WHERE company_id=$1 RETURNING gold',[companyId,cost]);return {report,gold:updated.gold};
 }));
});
export default router;
