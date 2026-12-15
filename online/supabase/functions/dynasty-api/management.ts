import {routes} from './agents.ts';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {randomInt,randomUUID} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {GameError,company,club,cashMove,rates,completeUpgrades,ownedAthlete,athleteNotListed} from './sports.ts';
import {SPORTS,RULES,createAthlete,clubUniqueName,type Sport} from './game-rules.ts';
import {holdingLevel} from './competition-rules.ts';
import {scoutedPotential,scoutRadius} from './personality.ts';
const router=Router();
const sportParam=z.enum(SPORTS), uuid=z.string().uuid(), empty=z.object({}).strict();
const fail=(m:string,status=409):never=>{throw new GameError(status,m)};
async function socialBonus(c:pg.PoolClient,uid:string){const {rows:[f]}=await c.query("SELECT count(*)::int AS n FROM dynasty.community_follows f JOIN dynasty.companies co ON co.owner_id=f.follower_id JOIN dynasty.users u ON u.id=f.follower_id WHERE f.followed_id=$1 AND NOT u.suspended AND co.created_at<now()-interval '7 days'",[uid]);return Math.min(20,f.n)}
const SPONSORS=[{code:'vertex',name:'Vertex Performance',min:0,payout:1500000n},{code:'aurum',name:'Aurum Athletics',min:40,payout:3000000n},{code:'northstar',name:'Northstar Media',min:120,payout:6000000n}];
async function context(c:pg.PoolClient,uid:string,sport:Sport){const id=await company(c,uid);await settle(c,id);const cl=await club(c,id,sport);await completeUpgrades(c,cl.id);return {id,cl}}
router.get('/management/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
  const {id,cl}=await context(c,res.locals.user.id,sport);
  const {rows:[co]}=await c.query('SELECT reputation FROM dynasty.companies WHERE id=$1',[id]);
  const {rows:contracts}=await c.query('SELECT * FROM dynasty.sponsor_contracts WHERE club_id=$1 ORDER BY starts_at DESC LIMIT 20',[cl.id]);
  const {rows:[scout]}=await c.query("SELECT id,completes_at,candidate->>'region' AS region,candidate->>'target' AS target,CASE WHEN completes_at<=clock_timestamp() THEN candidate ELSE NULL END AS candidate FROM dynasty.scout_assignments WHERE club_id=$1 AND resolved_at IS NULL",[cl.id]);
  const {rows:athletes}=await c.query('SELECT id,name,condition,injured_until FROM dynasty.athletes WHERE club_id=$1 ORDER BY condition,id',[cl.id]);
  const {rows:staff}=await c.query('SELECT role,skill FROM dynasty.employees WHERE club_id=$1',[cl.id]);
  if(scout?.candidate){const skill=staff.find((x:{role:string})=>x.role==='scout')?.skill??null,r=scoutedPotential(scout.id,id,scout.candidate.potential,scout.candidate.rating,scoutRadius(skill));scout.candidate={...scout.candidate,potential:r.estimate,potentialRange:{min:r.min,max:r.max,exact:false}}}
  const bonus=await socialBonus(c,res.locals.user.id);return {routes,positions:[...new Set(RULES[sport].positions)],socialBonus:bonus,tactic:cl.tactic,contracts,scout:scout??null,athletes,staff,reputation:co.reputation,sponsors:SPONSORS.map(x=>({...x,payout:(x.payout*BigInt(100+bonus)/100n).toString()}))};
 }));
});
router.post('/management/:sport/tactic',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({tactic:z.enum(['attack','balanced','defense'])}).strict().parse(req.body);
 await tx(async c=>{const {cl}=await context(c,res.locals.user.id,sport);await c.query('UPDATE dynasty.clubs SET tactic=$2 WHERE id=$1',[cl.id,v.tactic])});res.json({ok:true});
});
router.post('/management/:sport/sponsor',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({code:z.enum(['vertex','aurum','northstar'])}).strict().parse(req.body);
 const rule=SPONSORS.find(x=>x.code===v.code)!;
 res.json(await tx(async c=>{
 const {id,cl}=await context(c,res.locals.user.id,sport);
 const {rows:[co]}=await c.query('SELECT reputation FROM dynasty.companies WHERE id=$1',[id]);if(co.reputation<rule.min)return fail('Şirket itibarı yetersiz');
 if((await c.query('SELECT 1 FROM dynasty.sponsor_contracts WHERE club_id=$1 AND ends_at>clock_timestamp()',[cl.id])).rowCount)return fail('Aktif sponsorluk sözleşmesi var');
 const payout=rule.payout*BigInt(100+await socialBonus(c,res.locals.user.id))/100n;
 const {rows:[s]}=await c.query("INSERT INTO dynasty.sponsor_contracts(club_id,sponsor_code,payout,ends_at) VALUES($1,$2,$3,clock_timestamp()+interval '7 days') RETURNING *",[cl.id,rule.code,payout.toString()]);
 await cashMove(c,id,'sponsor_bonus',payout,'sponsor:'+s.id);return s;
 }));
});
router.post('/management/:sport/scout',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 const v=z.object({route:z.enum(['local','west','south']).default('local'),position:z.string().max(12).optional()}).strict().parse(req.body);
 if(v.position&&!(RULES[sport].positions as readonly string[]).includes(v.position))return fail('Geçersiz mevki',400);
 const route=routes[v.route];
 res.json(await tx(async c=>{
 const {id,cl}=await context(c,res.locals.user.id,sport);
 if((await c.query('SELECT 1 FROM dynasty.scout_assignments WHERE club_id=$1 AND resolved_at IS NULL',[cl.id])).rowCount)return fail('Mevcut keşif görevini tamamla');
 const {rows:[staff]}=await c.query("SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='scout'",[cl.id]);if(!staff)return fail('Önce scout işe al');
 const {rows:[academy]}=await c.query("SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='academy'",[cl.id]);
 const pos=v.position||RULES[sport].positions[randomInt(RULES[sport].positions.length)];
 const a=createAthlete(sport,pos);a.name=await clubUniqueName(c,cl.id);const rating=Math.min(75,a.rating+Math.floor(staff.skill/20));const potential=Math.max(rating,Math.min(98,a.potential+academy.level+route.bonus));
 const candidate={...a,region:route.name,target:v.position??'Tümü',age:randomInt(16,20),rating,potential,value:(BigInt(rating)*100000n).toString(),wage:(BigInt(Math.ceil(rating/5))*5n).toString()};
 const {rows:[q]}=await c.query("INSERT INTO dynasty.scout_assignments(club_id,candidate,cost,completes_at) VALUES($1,$2,$3,clock_timestamp()+$4::int*interval '1 hour') RETURNING id,completes_at",[cl.id,JSON.stringify(candidate),route.cost,route.hours]);
 await cashMove(c,id,'scouting',-BigInt(route.cost),'scout:'+q.id);return q;
 }));
});
router.post('/management/:sport/scout/resolve',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({id:uuid,sign:z.boolean()}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const {id,cl}=await context(c,res.locals.user.id,sport);
 const {rows:[q]}=await c.query('SELECT * FROM dynasty.scout_assignments WHERE id=$1 AND club_id=$2 FOR UPDATE',[v.id,cl.id]);if(!q)return fail('Görev bulunamadı',404);
 if(q.resolved_at)return fail('Görev tamamlandı');
 if(!(await c.query('SELECT 1 FROM dynasty.scout_assignments WHERE id=$1 AND completes_at<=clock_timestamp()',[q.id])).rowCount)return fail('Keşif henüz tamamlanmadı');
 if(v.sign){
 const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[cl.id]);if(n.n>=40)return fail('Kadro kapasitesi dolu');
 const a=q.candidate;const {rows:[p]}=await c.query('INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[cl.id,a.name,a.age,a.position,a.rating,a.potential,JSON.stringify(a.attributes),a.value]);
 await cashMove(c,id,'academy_signing',-BigInt(a.value)/4n,'academy:'+q.id);
 await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3)',[p.id,cl.id,a.wage]);await rates(c,id);
 }
 await c.query('UPDATE dynasty.scout_assignments SET resolved_at=clock_timestamp(),outcome=$2 WHERE id=$1',[q.id,v.sign?'signed':'dismissed']);return {ok:true};
 }));
});
router.post('/management/:sport/recover',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({athleteId:uuid}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const {id,cl}=await context(c,res.locals.user.id,sport);const a=await ownedAthlete(c,cl.id,v.athleteId);await athleteNotListed(c,a.id);
 const {rows:[m]}=await c.query("SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='medical'",[cl.id]);
 const {rows:[d]}=await c.query("SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='doctor'",[cl.id]);
 if(a.condition>=100&&(!a.injured_until||a.injured_until.getTime()<=Date.now()))return fail('Sporcu zaten sağlıklı');
 const {rows:[stay]}=await c.query("SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='residence'",[cl.id]);
 const gain=15+m.level*2+Math.floor((d?.skill??0)/10)+Math.max(0,(stay?.level??1)-1);
 await cashMove(c,id,'medical',-100000n,'medical:'+randomUUID());
 await c.query("UPDATE dynasty.athletes SET condition=least(100,condition+$2),injured_until=CASE WHEN injured_until IS NULL OR injured_until<=clock_timestamp()+interval '1 hour' THEN NULL ELSE injured_until-interval '1 hour' END WHERE id=$1",[a.id,gain]);return {ok:true};
 }));
});
router.get('/holding',async(req,res)=>{
 res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id);const f=await settle(c,id);
 const {rows:[a]}=await c.query("SELECT coalesce(sum(a.value),0)::text AS total FROM dynasty.athletes a JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE cl.company_id=$1",[id]);
 const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.clubs WHERE company_id=$1',[id]);
 const {rows:[fac]}=await c.query("SELECT coalesce(sum(f.level*3000000::bigint),0)::text AS total FROM dynasty.company_facilities f JOIN dynasty.clubs cl ON cl.id=f.club_id WHERE cl.company_id=$1",[id]);
 const value=BigInt(f.cash)-BigInt(f.debt)+BigInt(a.total)+BigInt(fac.total);
 const level=holdingLevel(value,n.n);await c.query('UPDATE dynasty.companies SET level=greatest(level,$2) WHERE id=$1',[id,level]);
 const {rows:[co]}=await c.query('SELECT level,reputation,fans FROM dynasty.companies WHERE id=$1',[id]);
 return {value:value.toString(),athletes:a.total,facilities:fac.total,branches:n.n,...co};
 }));
});
export default router;
