import {terms} from './agents.ts';
import {distress,frozen} from './fiscal.ts';
import {settleMatchDiscipline} from './match-discipline.ts';
import {footballSquads} from './match-squad.ts';
import {ownView,scoutView,viewerOf,trainingBonus,pickPersonality} from './personality.ts';
import {randomInt} from 'node:crypto';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {teamStrength,simulateLeague} from './competition-rules.ts';
import {SPORTS,RULES,STAFF,FACILITIES,createAthlete,createReserve,RESERVES,fictionalName,uniqueName,upgradeCost,trainingGain,transferFee,priceBounds,type Sport} from './game-rules.ts';
export class GameError extends Error{constructor(public status:number,message:string){super(message)}}
const bad=(msg:string,status=409):never=>{throw new GameError(status,msg)};
const sportParam=z.enum(SPORTS);
const uuid=z.string().uuid();
const name=z.string().trim().min(3).max(48);
const empty=z.object({}).strict();
const roles=z.enum(['coach','scout','doctor','analyst']);
type Client=pg.PoolClient;
export async function company(c:Client,uid:string){const {rows:[x]}=await c.query('SELECT id FROM dynasty.companies WHERE owner_id=$1',[uid]);if(!x)return bad('Önce şirketini kur',404);return x.id as string}
export async function club(c:Client,companyId:string,sport:Sport){const {rows:[x]}=await c.query('SELECT * FROM dynasty.clubs WHERE company_id=$1 AND sport=$2',[companyId,sport]);if(!x)return bad('Önce kulübünü kur',404);return x}
export async function cashMove(c:Client,id:string,kind:string,amount:bigint,eventKey:string){
 // Caller must already hold company_finances row lock through settle().
 const {rows:[f]}=await c.query('SELECT *,clock_timestamp() AS checked FROM dynasty.company_finances WHERE company_id=$1',[id]);
 if(amount<0n&&frozen.has(kind)){
  const {rows:[loan]}=await c.query('SELECT * FROM dynasty.bank_loans WHERE company_id=$1 AND paid_at IS NULL',[id]);
  if(distress(f,loan,f.checked.getTime()).blocked)return bad('Mali denetim nedeniyle bu işlem durduruldu. Finans merkezini kontrol et.');
 }
 const balance=BigInt(f.cash)+amount;if(amount<0n&&balance<0n)return bad('Yetersiz nakit');
 await c.query('UPDATE dynasty.company_finances SET cash=$2 WHERE company_id=$1',[id,balance.toString()]);
 await c.query('INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after) VALUES($1,$2,$3,$4,$5)',[id,eventKey,kind,amount.toString(),balance.toString()]);
}
export async function rates(c:Client,id:string){
 // Rate mutations take effect at the next unaccounted minute; no resetting the accrual cursor.
 const {rows}=await c.query('SELECT sport FROM dynasty.clubs WHERE company_id=$1',[id]);
 const {rows:[biz]}=await c.query('SELECT COALESCE(sum(revenue),0) revenue,COALESCE(sum(costs),0) costs FROM dynasty.businesses WHERE company_id=$1',[id]);
 const income=500n+BigInt(biz.revenue)+rows.reduce((n,x)=>n+RULES[x.sport as Sport].income,0n);
 const {rows:[w]}=await c.query("SELECT (COALESCE((SELECT sum(ac.wage_per_min) FROM dynasty.athlete_contracts ac JOIN dynasty.clubs cl ON cl.id=ac.club_id WHERE cl.company_id=$1 AND ac.ended_at IS NULL),0)+COALESCE((SELECT sum(e.wage_per_min) FROM dynasty.employees e JOIN dynasty.clubs cl ON cl.id=e.club_id WHERE cl.company_id=$1),0))::text AS wage",[id]);
 await c.query('UPDATE dynasty.company_finances SET income_per_min=$2,expense_per_min=$3 WHERE company_id=$1',[id,income.toString(),(200n+BigInt(biz.costs)+BigInt(w.wage)+BigInt(rows.length)*80n).toString()]);
}
export async function completeUpgrades(c:Client,clubId:string){
 await c.query("WITH due AS (UPDATE dynasty.facility_upgrades u SET completed_at=clock_timestamp() FROM dynasty.company_facilities f WHERE u.facility_id=f.id AND f.club_id=$1 AND u.completed_at IS NULL AND u.completes_at<=clock_timestamp() RETURNING u.facility_id,u.target_level) UPDATE dynasty.company_facilities f SET level=due.target_level FROM due WHERE f.id=due.facility_id",[clubId]);
}
export async function completeDueFacilities(){
 const {rows}=await pool.query("SELECT DISTINCT f.club_id FROM dynasty.facility_upgrades u JOIN dynasty.company_facilities f ON f.id=u.facility_id WHERE u.completed_at IS NULL AND u.completes_at<=clock_timestamp() LIMIT 40");
 for(const row of rows)await tx(async c=>{await completeUpgrades(c,row.club_id)});
}
export async function ownedAthlete(c:Client,clubId:string,id:string){
 const {rows:[a]}=await c.query('SELECT * FROM dynasty.athletes WHERE id=$1 AND club_id=$2 FOR UPDATE',[id,clubId]);if(!a)return bad('Sporcu bulunamadı',404);return a;
}
export async function athleteNotListed(c:Client,id:string){
 if((await c.query("SELECT 1 FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open'",[id])).rowCount)return bad('Önce transfer ilanını kaldır');
}
const router=Router();
router.get('/sports/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  const {rows:[cl]}=await c.query('SELECT * FROM dynasty.clubs WHERE company_id=$1 AND sport=$2',[id,sport]);
  const rules={foundingCost:RULES[sport].cost.toString(),staff:Object.entries(STAFF).map(([role,v])=>({role,cost:v.cost.toString(),wage:v.wage.toString()}))};
  if(!cl)return {club:null,rules};
  await completeUpgrades(c,cl.id);
  const {rows:athletes}=await c.query("SELECT a.*,ac.wage_per_min,l.id AS listing_id,l.price AS listing_price,(a.last_trained_at+interval '4 hours') AS next_training_at FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL LEFT JOIN dynasty.transfer_listings l ON l.athlete_id=a.id AND l.status='open' WHERE a.club_id=$1 ORDER BY a.rating DESC,a.id",[cl.id]);
  const {rows:facilities}=await c.query('SELECT f.*,u.completes_at,u.target_level FROM dynasty.company_facilities f LEFT JOIN dynasty.facility_upgrades u ON u.facility_id=f.id AND u.completed_at IS NULL WHERE f.club_id=$1 ORDER BY f.kind',[cl.id]);
  const {rows:employees}=await c.query('SELECT * FROM dynasty.employees WHERE club_id=$1 ORDER BY role',[cl.id]);
  const {rows:matches}=await c.query('SELECT * FROM dynasty.practice_matches WHERE club_id=$1 ORDER BY created_at DESC LIMIT 10',[cl.id]);
  return {club:cl,rules,athletes:athletes.map(ownView),facilities,employees,matches};
 });res.json(result);
});
router.post('/sports/:sport/found',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({name}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  const {rows:[existing]}=await c.query('SELECT id FROM dynasty.clubs WHERE company_id=$1 AND sport=$2',[id,sport]);if(existing)return existing;
  await c.query('INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,$2)',[id,sport]);
  const {rows:[cl]}=await c.query('INSERT INTO dynasty.clubs(company_id,sport,name) VALUES($1,$2,$3) RETURNING id',[id,sport,v.name]);
  await cashMove(c,id,'club_foundation',-RULES[sport].cost,'found:'+cl.id);
  const names=new Set<string>(),squad=[...RULES[sport].positions.map(pos=>createAthlete(sport,pos)),...RESERVES[sport].map(pos=>createReserve(sport,pos))];for(const a of squad){a.name=uniqueName(names);const {rows:[p]}=await c.query('INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[cl.id,a.name,a.age,a.position,a.rating,a.potential,JSON.stringify(a.attributes),a.value.toString()]);await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3)',[p.id,cl.id,a.wage.toString()])}
  for(const kind of FACILITIES)await c.query('INSERT INTO dynasty.company_facilities(club_id,kind) VALUES($1,$2)',[cl.id,kind]);
  await rates(c,id);await c.query('UPDATE dynasty.companies SET reputation=reputation+10,fans=fans+100 WHERE id=$1',[id]);return cl;
 });res.status(201).json(result);
});
router.post('/sports/:sport/train',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({athleteId:uuid}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);await completeUpgrades(c,cl.id);
  const a=await ownedAthlete(c,cl.id,v.athleteId);await athleteNotListed(c,a.id);
  if(!(await c.query('SELECT 1 FROM dynasty.athlete_contracts WHERE athlete_id=$1 AND ended_at IS NULL AND expires_at>now()',[a.id])).rowCount)return bad('Sözleşme süresi doldu');
  if(a.injured_until&&a.injured_until.getTime()>Date.now())return bad('Sporcu sakat');
  const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');
  if((await c.query("SELECT 1 FROM dynasty.timed_training WHERE athlete_id=$1 AND status='active'",[a.id])).rowCount)return bad('Antrenman zaten sürüyor');
  const isVip=(await c.query("SELECT 1 FROM dynasty.entitlements WHERE company_id=$1 AND sku='premium' AND expires_at>now()",[id])).rowCount;const hours=isVip?3:4;
  if(a.last_trained_at&&clock.now.getTime()-a.last_trained_at.getTime()<hours*3600000)return bad('Antrenman için '+hours+' saat beklemelisin');
  const {rows:[f]}=await c.query("SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='training'",[cl.id]);
  const {rows:[coach]}=await c.query("SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='coach'",[cl.id]);
  const base=trainingGain(a.rating,a.potential,f.level,coach?.skill??0),gain=Math.min(a.potential-a.rating,base+trainingBonus(pickPersonality(a),base));if(gain<=0)return bad('Sporcu potansiyel sınırında');
  const cost=50000n+BigInt(a.rating)*1000n;
  const {rows:[session]}=await c.query('INSERT INTO dynasty.training_sessions(athlete_id,club_id,cost,gain) VALUES($1,$2,$3,$4) RETURNING id',[a.id,cl.id,cost.toString(),gain]);
  await cashMove(c,id,'training',-cost,'train:'+session.id);
  const attrs=Object.fromEntries(Object.entries(a.attributes as Record<string,number>).map(([k,val])=>[k,Math.min(100,val+gain)]));
  await c.query('UPDATE dynasty.athletes SET rating=rating+$2,attributes=$3,value=value+$4,last_trained_at=$5 WHERE id=$1',[a.id,gain,JSON.stringify(attrs),(BigInt(gain)*100000n).toString(),clock.now]);return {gain};
 });res.json(result);
});
router.post('/sports/:sport/upgrade',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({facilityId:uuid}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);await completeUpgrades(c,cl.id);
  const {rows:[f]}=await c.query('SELECT * FROM dynasty.company_facilities WHERE id=$1 AND club_id=$2 FOR UPDATE',[v.facilityId,cl.id]);if(!f)return bad('Tesis bulunamadı',404);
  if(f.level>=10)return bad('En yüksek seviyede');
  if((await c.query('SELECT 1 FROM dynasty.facility_upgrades WHERE facility_id=$1 AND completed_at IS NULL',[f.id])).rowCount)return bad('İnşaat zaten sürüyor');
  const cost=upgradeCost(f.level);
  const {rows:[u]}=await c.query("INSERT INTO dynasty.facility_upgrades(facility_id,target_level,cost,completes_at) VALUES($1,$2,$3,clock_timestamp()+$4::int*interval '1 hour') RETURNING id,completes_at",[f.id,f.level+1,cost.toString(),f.level]);
  await cashMove(c,id,'facility_upgrade',-cost,'upgrade:'+u.id);return u;
 });res.json(result);
});
router.post('/sports/:sport/hire',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({role:roles}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);
  if((await c.query('SELECT 1 FROM dynasty.employees WHERE club_id=$1 AND role=$2',[cl.id,v.role])).rowCount)return bad('Bu pozisyon dolu');
  const rule=STAFF[v.role];
  const {rows:[e]}=await c.query('INSERT INTO dynasty.employees(club_id,role,name,skill,wage_per_min) VALUES($1,$2,$3,$4,$5) RETURNING id',[cl.id,v.role,fictionalName(),randomInt(60,91),rule.wage.toString()]);
  await cashMove(c,id,'staff_hire',-rule.cost,'hire:'+e.id);await rates(c,id);return e;
 });res.json(result);
});
router.post('/sports/:sport/practice',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({opponentId:uuid.optional()}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);
  if((await c.query("SELECT 1 FROM dynasty.matches WHERE status='live' AND (home_id=$1 OR away_id=$1) UNION ALL SELECT 1 FROM dynasty.friendly_matches WHERE status='live' AND (home_id=$1 OR away_id=$1) LIMIT 1",[cl.id])).rowCount)return bad('Kulübün canlı maçı var');
  if((await c.query("SELECT 1 FROM dynasty.practice_matches WHERE club_id=$1 AND created_at>clock_timestamp()-interval '4 hours'",[cl.id])).rowCount)return bad('Yeni hazırlık maçı için 4 saat bekle');
  const roster=async(clubId:string)=>(await c.query("SELECT a.rating,a.form,a.morale,a.condition,a.attributes,a.position FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL AND ac.expires_at>clock_timestamp() WHERE a.club_id=$1 AND (a.injured_until IS NULL OR a.injured_until<=clock_timestamp())",[clubId])).rows;
  const coach=async(clubId:string)=>(await c.query("SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='coach'",[clubId])).rows[0]?.skill??0;
  const players=await roster(cl.id);if(players.length<RULES[sport].positions.length)return bad('Uygun ve sağlıklı kadro eksik');
  const strength=teamStrength(sport,players,await coach(cl.id),cl.tactic);
  let opponentName='Dynasty Akademi (AI)',opponentStrength=58,opponentTactic='balanced';
  if(v.opponentId){
   const {rows:[opponent]}=await c.query("SELECT id,name,ai_strength,tactic FROM dynasty.clubs WHERE id=$1 AND sport=$2 AND ai_strength IS NOT NULL AND id<>$3",[v.opponentId,sport,cl.id]);if(!opponent)return bad('Uygun AI rakibi bulunamadı',404);
   const p=await roster(opponent.id);opponentName=opponent.name;opponentStrength=p.length?teamStrength(sport,p,await coach(opponent.id),opponent.tactic):opponent.ai_strength;opponentTactic=opponent.tactic;
  }
  const result=simulateLeague(sport,strength,opponentStrength,cl.tactic,opponentTactic,await footballSquads(c,sport,cl.id,v.opponentId??null,cl.tactic,opponentTactic,strength,opponentStrength));
  const {rows:[match]}=await c.query('INSERT INTO dynasty.practice_matches(club_id,own_score,opponent_score,opponent_name,events) VALUES($1,$2,$3,$4,$5) RETURNING *',[cl.id,result.home,result.away,opponentName,JSON.stringify(result.events)]);
  await settleMatchDiscipline(c,'practice:'+match.id,sport,result.events,false);
  await c.query('UPDATE dynasty.athletes SET morale=greatest(0,least(100,morale+$2)),form=greatest(0,least(100,form+$3)) WHERE club_id=$1',[cl.id,result.home>result.away?3:result.home<result.away?-2:0,result.home>result.away?2:result.home<result.away?-1:0]);
  await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT DO NOTHING",['practice:'+match.id,sport,cl.name+' '+result.home+' : '+result.away+' '+opponentName,'Dostluk karşılaşması tamamlandı. Lig puanını etkilemez.']);
  return match;
 });res.json(result);
});

router.post('/market/:listing/watch',async(req,res)=>{
 const listing=uuid.parse(req.params.listing),v=z.object({watch:z.boolean()}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);
  if(v.watch)await c.query("INSERT INTO dynasty.shortlist(company_id,listing_id) SELECT $1,id FROM dynasty.transfer_listings WHERE id=$2 AND status='open' ON CONFLICT DO NOTHING",[id,listing]);
  else await c.query('DELETE FROM dynasty.shortlist WHERE company_id=$1 AND listing_id=$2',[id,listing]);
  return {ok:true};
 }));
});
router.get('/market',async(req,res)=>{
 const sport=req.query.sport?sportParam.parse(req.query.sport):null;
 const {rows}=await pool.query("SELECT l.id,l.price,l.created_at,a.id AS athlete_id,a.name,a.age,a.position,a.rating,a.potential,a.value,a.attributes,a.professionalism,a.ambition,a.temperament,a.loyalty,a.pressure,cl.name AS club_name,cl.sport,ac.wage_per_min,(co.owner_id=$1) AS own,EXISTS(SELECT 1 FROM dynasty.shortlist w JOIN dynasty.companies wc ON wc.id=w.company_id WHERE wc.owner_id=$1 AND w.listing_id=l.id) AS watched FROM dynasty.transfer_listings l JOIN dynasty.athletes a ON a.id=l.athlete_id JOIN dynasty.clubs cl ON cl.id=l.seller_club_id JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE l.status='open' AND NOT u.suspended AND ($2::text IS NULL OR cl.sport=$2) ORDER BY watched DESC,l.created_at DESC LIMIT 100",[res.locals.user.id,sport]);
 const viewer=await viewerOf(pool,res.locals.user.id);
 res.json({listings:rows.map(row=>row.own?ownView(row):scoutView(row,viewer,row.sport,'athlete_id')).map(l=>({...l,options:[60,90,120].map(days=>{
  const t=terms(BigInt(l.price),BigInt(l.wage_per_min),days);
  return {days,agent:String(t.agent),signing:String(t.signing),daily:String(t.salary*1440n),total:String(t.total)};
 })}))});
});
router.post('/sports/:sport/list',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({athleteId:uuid,price:z.string().regex(/^[1-9][0-9]{0,11}$/)}).strict().parse(req.body);
 const result=await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);const a=await ownedAthlete(c,cl.id,v.athleteId);if((await c.query("SELECT 1 FROM dynasty.player_loans WHERE athlete_id=$1 AND status IN ('open','active')",[a.id])).rowCount)return bad('Kiralık oyuncu satılamaz');
  if(!(await c.query('SELECT 1 FROM dynasty.athlete_contracts WHERE athlete_id=$1 AND ended_at IS NULL AND expires_at>now()',[a.id])).rowCount)return bad('Sözleşme süresi doldu');
  const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[cl.id]);if(n.n<=1&&sport!=='boxing')return bad('Son sporcunu satışa çıkaramazsın');
  const price=BigInt(v.price),bounds=priceBounds(BigInt(a.value));if(price<bounds.min||price>bounds.max)return bad('Fiyat piyasa değerinin %50–200 aralığında olmalı',400);
  const {rows:[existing]}=await c.query("SELECT id,price FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open'",[a.id]);if(existing)return existing;
  const {rows:[l]}=await c.query('INSERT INTO dynasty.transfer_listings(athlete_id,seller_club_id,price) VALUES($1,$2,$3) RETURNING id,price',[a.id,cl.id,price.toString()]);return l;
 });res.status(201).json(result);
});
router.post('/market/:listing/cancel',async(req,res)=>{
 const listing=uuid.parse(req.params.listing);empty.parse(req.body);
 await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);
 const result=await c.query("UPDATE dynasty.transfer_listings l SET status='cancelled',closed_at=clock_timestamp() FROM dynasty.clubs cl WHERE l.id=$1 AND l.seller_club_id=cl.id AND cl.company_id=$2 AND l.status='open' RETURNING l.id",[listing,id]);if(!result.rowCount)return bad('İlan bulunamadı veya kapalı',404);await c.query("UPDATE dynasty.transfer_offers SET status='expired',updated_at=clock_timestamp() WHERE listing_id=$1 AND status='pending'",[listing])});
 res.json({ok:true});
});
export async function executePurchase(c:Client,listing:string,buyer:string,hint:{seller:string;sport:Sport},agreedPrice?:bigint,offerId?:string,days=90){
  const {rows:[l]}=await c.query('SELECT * FROM dynasty.transfer_listings WHERE id=$1 FOR UPDATE',[listing]);if(!l)return bad('İlan bulunamadı',404);
  const target=await club(c,buyer,hint.sport as Sport);
  if(l.status==='sold'){const {rows:[t]}=await c.query('SELECT * FROM dynasty.transfers WHERE listing_id=$1 AND buyer_club_id=$2',[listing,target.id]);if(t)return t;return bad('Sporcu satıldı')}
  if(l.status!=='open')return bad('İlan kapalı');
  const {rows:[seller]}=await c.query('SELECT u.suspended FROM dynasty.companies co JOIN dynasty.users u ON u.id=co.owner_id WHERE co.id=$1',[hint.seller]);if(seller.suspended)return bad('Satıcı hesabı pasif');
  const a=await ownedAthlete(c,l.seller_club_id,l.athlete_id);if((await c.query("SELECT 1 FROM dynasty.player_loans WHERE athlete_id=$1 AND status IN ('open','active')",[a.id])).rowCount)return bad('Kiralık oyuncu satılamaz');if(!(await c.query('SELECT 1 FROM dynasty.athlete_contracts WHERE athlete_id=$1 AND ended_at IS NULL AND expires_at>now()',[a.id])).rowCount)return bad('Sözleşme süresi dolmuş');
  const {rows:[sourceCount]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[l.seller_club_id]);if(sourceCount.n<=1&&hint.sport!=='boxing')return bad('Satıcının son sporcusu');
  const {rows:[targetCount]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[target.id]);if(targetCount.n>=40)return bad('Kadro kapasitesi dolu');
  const price=agreedPrice??BigInt(l.price),fee=transferFee(price);
  const bounds=priceBounds(BigInt(a.value));if(price<bounds.min||price>bounds.max)return bad('Transfer fiyatı piyasa aralığı dışında');
  const {rows:[buyerUser]}=await c.query('SELECT u.suspended FROM dynasty.companies co JOIN dynasty.users u ON u.id=co.owner_id WHERE co.id=$1',[buyer]);if(buyerUser.suspended)return bad('Alıcı hesabı pasif');
  const {rows:[contract]}=await c.query('UPDATE dynasty.athlete_contracts SET ended_at=clock_timestamp() WHERE athlete_id=$1 AND ended_at IS NULL RETURNING wage_per_min',[a.id]);if(!contract)throw Error('missing contract');
  await cashMove(c,buyer,'transfer_purchase',-price,'purchase:'+listing);await cashMove(c,hint.seller,'transfer_sale',price-fee,'sale:'+listing);
  await c.query('UPDATE dynasty.athletes SET club_id=$2 WHERE id=$1',[a.id,target.id]);
  const pack=terms(price,BigInt(contract.wage_per_min),days);
  if(pack.agent)await cashMove(c,buyer,'agent_commission',-pack.agent,'agent:'+listing);
  if(pack.signing)await cashMove(c,buyer,'signing_bonus',-pack.signing,'signing:'+listing);
  await c.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,$3,now()+$4::int*interval '1 day')",[a.id,target.id,String(pack.salary),days]);
  await c.query("UPDATE dynasty.transfer_listings SET status='sold',closed_at=clock_timestamp() WHERE id=$1",[listing]);
  const {rows:[t]}=await c.query('INSERT INTO dynasty.transfers(listing_id,athlete_id,seller_club_id,buyer_club_id,price,fee,agent_fee,signing_bonus,term) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[listing,a.id,l.seller_club_id,target.id,price.toString(),fee.toString(),String(pack.agent),String(pack.signing),days]);
  await c.query("UPDATE dynasty.transfer_offers SET status=CASE WHEN id=$2::uuid THEN 'accepted' ELSE 'expired' END,updated_at=clock_timestamp() WHERE listing_id=$1 AND status='pending'",[listing,offerId??null]);
  await c.query("UPDATE dynasty.transfer_talks SET status='expired',updated_at=clock_timestamp() WHERE athlete_id=$1 AND status='open'",[a.id]);
  await rates(c,buyer);await rates(c,hint.seller);return t;

}
router.post('/market/:listing/buy',async(req,res)=>{
 const listing=uuid.parse(req.params.listing);
 const {days}=z.object({days:z.union([z.literal(60),z.literal(90),z.literal(120)]).default(90)}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const buyer=await company(c,res.locals.user.id);
 const {rows:[hint]}=await c.query('SELECT cl.company_id AS seller,cl.sport FROM dynasty.transfer_listings l JOIN dynasty.clubs cl ON cl.id=l.seller_club_id WHERE l.id=$1',[listing]);if(!hint)return bad('İlan bulunamadı',404);if(hint.seller===buyer)return bad('Kendi ilanını satın alamazsın');
 for(const id of [buyer,hint.seller as string].sort())await settle(c,id);
 return executePurchase(c,listing,buyer,hint,undefined,undefined,days);
 }));
});
router.get('/offers',async(_req,res)=>{
 const {rows}=await pool.query("SELECT o.*,a.name AS athlete_name,b.name AS buyer_name,s.name AS seller_name,s.sport,l.status AS listing_status,(bc.owner_id=$1) AS is_buyer FROM dynasty.transfer_offers o JOIN dynasty.transfer_listings l ON l.id=o.listing_id JOIN dynasty.athletes a ON a.id=l.athlete_id JOIN dynasty.clubs b ON b.id=o.buyer_club_id JOIN dynasty.clubs s ON s.id=l.seller_club_id JOIN dynasty.companies bc ON bc.id=b.company_id JOIN dynasty.companies sc ON sc.id=s.company_id WHERE bc.owner_id=$1 OR sc.owner_id=$1 ORDER BY o.updated_at DESC LIMIT 100",[res.locals.user.id]);res.json({offers:rows});
});
const offerPrice=z.string().regex(/^[1-9][0-9]{0,11}$/);
router.post('/market/:listing/offer',async(req,res)=>{
 const listing=uuid.parse(req.params.listing),v=z.object({price:offerPrice}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const buyer=await company(c,res.locals.user.id);
 const {rows:[hint]}=await c.query('SELECT cl.company_id AS seller,cl.sport FROM dynasty.transfer_listings l JOIN dynasty.clubs cl ON cl.id=l.seller_club_id WHERE l.id=$1',[listing]);if(!hint)return bad('İlan bulunamadı',404);if(hint.seller===buyer)return bad('Kendi ilanına teklif veremezsin');
 for(const id of [buyer,hint.seller as string].sort())await settle(c,id);
 const {rows:[l]}=await c.query("SELECT l.*,a.value FROM dynasty.transfer_listings l JOIN dynasty.athletes a ON a.id=l.athlete_id WHERE l.id=$1 AND l.status='open' FOR UPDATE OF l",[listing]);if(!l)return bad('İlan kapalı');
 const target=await club(c,buyer,hint.sport as Sport),price=BigInt(v.price),bounds=priceBounds(BigInt(l.value));
 if(price<bounds.min||price>bounds.max)return bad('Fiyat piyasa aralığı dışında',400);
 const {rows:[f]}=await c.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[buyer]);if(BigInt(f.cash)<price)return bad('Yetersiz nakit');
 if((await c.query("SELECT 1 FROM dynasty.transfer_offers WHERE listing_id=$1 AND buyer_club_id=$2 AND status='pending'",[listing,target.id])).rowCount)return bad('Bekleyen teklif var');
 const {rows:[o]}=await c.query("INSERT INTO dynasty.transfer_offers(listing_id,buyer_club_id,price,turn) VALUES($1,$2,$3,'seller') RETURNING *",[listing,target.id,v.price]);
 await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) SELECT owner_id,'offer','Yeni transfer teklifi' FROM dynasty.companies WHERE id=$1",[hint.seller]);return o;
 }));
});
router.post('/offers/:id/respond',async(req,res)=>{
 const oid=uuid.parse(req.params.id),v=z.discriminatedUnion('action',[z.object({action:z.literal('accept')}).strict(),z.object({action:z.literal('reject')}).strict(),z.object({action:z.literal('counter'),price:offerPrice}).strict()]).parse(req.body);
 res.json(await tx(async c=>{
 const actor=await company(c,res.locals.user.id);
 const {rows:[hint]}=await c.query('SELECT o.listing_id,b.company_id AS buyer,s.company_id AS seller,s.sport FROM dynasty.transfer_offers o JOIN dynasty.transfer_listings l ON l.id=o.listing_id JOIN dynasty.clubs b ON b.id=o.buyer_club_id JOIN dynasty.clubs s ON s.id=l.seller_club_id WHERE o.id=$1',[oid]);if(!hint||![hint.buyer,hint.seller].includes(actor))return bad('Teklif bulunamadı',404);
 for(const id of [hint.buyer,hint.seller].sort())await settle(c,id);
 const {rows:[o]}=await c.query('SELECT * FROM dynasty.transfer_offers WHERE id=$1 FOR UPDATE',[oid]);
 const {rows:[l]}=await c.query('SELECT l.status,a.value FROM dynasty.transfer_listings l JOIN dynasty.athletes a ON a.id=l.athlete_id WHERE l.id=$1 FOR UPDATE OF l',[hint.listing_id]);
 if(o.status!=='pending'||l.status!=='open')return bad('Teklif kapalı');
 const side=actor===hint.buyer?'buyer':'seller';if(o.turn!==side)return bad('Karşı tarafın yanıtı bekleniyor');
 if(v.action==='accept')return executePurchase(c,hint.listing_id,hint.buyer,hint,BigInt(o.price),oid);
 if(v.action==='reject'){await c.query("UPDATE dynasty.transfer_offers SET status='rejected',updated_at=clock_timestamp() WHERE id=$1",[oid]);return {ok:true}}
 const price=BigInt(v.price),bounds=priceBounds(BigInt(l.value));if(price<bounds.min||price>bounds.max)return bad('Fiyat piyasa aralığı dışında',400);
 await c.query('UPDATE dynasty.transfer_offers SET price=$2,turn=$3,updated_at=clock_timestamp() WHERE id=$1',[oid,v.price,side==='buyer'?'seller':'buyer']);
 await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) SELECT owner_id,'offer','Transfer karşı teklifi' FROM dynasty.companies WHERE id=$1",[side==='buyer'?hint.seller:hint.buyer]);return {ok:true};
 }));
});
export default router;
