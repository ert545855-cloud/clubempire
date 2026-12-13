import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove,rates,GameError} from './sports.ts';
import {transferFee,SPORTS,type Sport} from './game-rules.ts';

// ---- Negotiation rules (pure, tested) ---------------------------------------------------------

export const MAX_ROUNDS=3;
export const TALK_HOURS=24;
export const INSULT_COOLDOWN_DAYS=3;
export const FINAL_COOLDOWN_DAYS=1;
export const DAYS=[60,90,120] as const;
const pct=(v:bigint,p:number)=>v*BigInt(Math.round(p*1000))/1000n;
const roundTo=(v:bigint,step=10000n)=>(v+step-1n)/step*step;

export type Seller={value:bigint;rating:number;age:number;potential:number;rank:number;squad:number;daysLeft:number};
/** What a club wants for a player: key players and young talents cost more, veterans and expiring contracts less. */
export function clubAsk(p:Seller){
 let f=p.rank<=3?1.6:p.rank<=11?1.3:1.05;
 if(p.age<=21&&p.potential-p.rating>=10)f+=.2;
 if(p.age>=31)f-=.15;
 if(p.daysLeft<7)f*=.7;
 if(p.squad<=12)f+=.1; // thin squads hold on to their players
 const ask=pct(p.value,Math.min(2,Math.max(.6,f)));
 return roundTo(ask);
}
/** The seller softens a little each round. */
export const askAt=(ask:bigint,round:number)=>roundTo(pct(ask,round>=3?.94:round===2?.97:1));
export type ClubAnswer={action:'accept'}|{action:'counter';price:bigint}|{action:'reject';cooldownDays:number;reason:string};
export function clubResponse(offer:bigint,ask:bigint,round:number):ClubAnswer{
 const want=askAt(ask,round);
 if(offer>=want)return {action:'accept'};
 if(offer<pct(ask,.6))return {action:'reject',cooldownDays:INSULT_COOLDOWN_DAYS,reason:'Teklif kulübü kızdırdı; bu oyuncu için '+INSULT_COOLDOWN_DAYS+' gün görüşmeyecekler.'};
 if(round>=MAX_ROUNDS)return {action:'reject',cooldownDays:FINAL_COOLDOWN_DAYS,reason:'Üç turda anlaşılamadı; kulüp görüşmeyi bitirdi.'};
 return {action:'counter',price:askAt(ask,round+1)};
}

/** Personal terms: the player wants a raise on his wage (per minute) and the agent a share of the fee. */
export function wageDemand(rating:number,currentWage:bigint){
 const byRating=BigInt(Math.ceil(rating/5)*5);
 const raise=pct(currentWage,1.15);
 return raise>byRating?raise:byRating;
}
export const agentDemand=(fee:bigint)=>{const a=roundTo(pct(fee,.07));return a<50000n?50000n:a};
/** A long contract is worth a slightly lower wage to the player, a short one needs a little more. */
export const wageFactor=(days:number)=>days>=120?.92:days<=60?1.05:1;
/** What the player and agent need in a given round, for a given contract length; base demands are for 90 days in round 1. */
export function playerNeeds(base:{wage:bigint;agent:bigint},round:number,days:number){
 return {wage:pct(base.wage,wageFactor(days)*(round>=3?.94:round===2?.97:1)),agent:pct(base.agent,round>=3?.85:round===2?.92:1)};
}
export type PlayerAnswer={action:'accept'}|{action:'counter';wage:bigint;agent:bigint}|{action:'collapse';reason:string};
export function playerResponse(offer:{wage:bigint;days:number;agent:bigint},base:{wage:bigint;agent:bigint},round:number):PlayerAnswer{
 const need=playerNeeds(base,round,offer.days);
 if(offer.wage>=need.wage&&offer.agent>=need.agent)return {action:'accept'};
 if(round>=MAX_ROUNDS)return {action:'collapse',reason:'Oyuncu ve menajeri görüşmeden çekildi.'};
 return {action:'counter',...playerNeeds(base,round+1,offer.days)};
}

/** AI buyer answering a human seller's counter-offer to its bid. */
export function aiBuyerResponse(counter:bigint,bid:bigint,value:bigint,round:number):ClubAnswer{
 const limit=[pct(bid,1.25),pct(value,1.6)].reduce((a,b)=>a<b?a:b);
 if(counter<=limit)return {action:'accept'};
 if(round>=MAX_ROUNDS||counter>pct(bid,1.6))return {action:'reject',cooldownDays:0,reason:'Alıcı kulüp bu rakamı karşılamadı ve teklifini geri çekti.'};
 return {action:'counter',price:roundTo((bid+counter)/2n)};
}

// ---- Server -----------------------------------------------------------------------------------

const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const money=z.string().regex(/^[1-9][0-9]{0,11}$/);
type Talk={id:string;athlete_id:string;buyer_club_id:string;seller_club_id:string;stage:'club'|'player';status:string;turn:'buyer'|'seller'|'player';round:number;fee:string;ask:string|null;
 wage:string|null;days:number|null;agent_fee:string|null;wage_ask:string|null;agent_ask:string|null;history:{at:string;by:string;text:string}[];incoming:boolean};
const note=(by:string,text:string)=>({at:new Date().toISOString(),by,text});
const tl=(v:bigint)=>new Intl.NumberFormat('tr-TR').format(Number(v)/100)+' ₺';

async function notify(c:pg.PoolClient,clubId:string,body:string){
 await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) SELECT co.owner_id,'offer',$2 FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=$1 AND cl.ai_strength IS NULL",[clubId,body]);
}
/** Everything a seller needs to price the player; null when the player is no longer at that club or cannot move. */
export async function sellerView(c:pg.PoolClient,athleteId:string,sellerClub:string){
 const {rows:[a]}=await c.query(`SELECT a.id,a.name,a.rating,a.age,a.potential,a.value,a.club_id,ac.wage_per_min,extract(epoch FROM ac.expires_at-now())/86400 AS days_left
  FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL AND ac.expires_at>now() WHERE a.id=$1 AND a.club_id=$2 FOR UPDATE OF a`,[athleteId,sellerClub]);
 if(!a)return null;
 if((await c.query("SELECT 1 FROM dynasty.player_loans WHERE athlete_id=$1 AND status IN ('open','active')",[athleteId])).rowCount)return null;
 const {rows:squad}=await c.query('SELECT id FROM dynasty.athletes WHERE club_id=$1 ORDER BY rating DESC,id',[sellerClub]);
 const rank=squad.findIndex(r=>r.id===athleteId)+1;
 return {...a,rank,squad:squad.length,value:BigInt(a.value),wage:BigInt(a.wage_per_min),daysLeft:Number(a.days_left)};
}
async function lockTalk(c:pg.PoolClient,id:string){
 const {rows:[hint]}=await c.query('SELECT b.company_id AS bc,s.company_id AS sc FROM dynasty.transfer_talks t JOIN dynasty.clubs b ON b.id=t.buyer_club_id JOIN dynasty.clubs s ON s.id=t.seller_club_id WHERE t.id=$1',[id]);
 if(!hint)fail('Görüşme bulunamadı',404);
 for(const co of [...new Set([hint.bc,hint.sc])].sort())await settle(c,co);
 const {rows:[t]}=await c.query(`SELECT t.*,b.company_id AS buyer_company,s.company_id AS seller_company,b.ai_strength IS NOT NULL AS buyer_ai,s.ai_strength IS NOT NULL AS seller_ai,s.sport
  FROM dynasty.transfer_talks t JOIN dynasty.clubs b ON b.id=t.buyer_club_id JOIN dynasty.clubs s ON s.id=t.seller_club_id WHERE t.id=$1 FOR UPDATE OF t`,[id]);
 return t as Talk&{buyer_company:string;seller_company:string;buyer_ai:boolean;seller_ai:boolean;sport:Sport};
}
async function close(c:pg.PoolClient,t:Talk,status:string,by:string,text:string,cooldownDays=0){
 await c.query("UPDATE dynasty.transfer_talks SET status=$2,history=history||$3::jsonb,updated_at=clock_timestamp() WHERE id=$1",[t.id,status,JSON.stringify([note(by,text)])]);
 if(cooldownDays>0)await c.query("INSERT INTO dynasty.transfer_cooldowns(buyer_club_id,athlete_id,until) VALUES($1,$2,clock_timestamp()+$3::int*interval '1 day') ON CONFLICT(buyer_club_id,athlete_id) DO UPDATE SET until=excluded.until",[t.buyer_club_id,t.athlete_id,cooldownDays]);
}
const COLUMNS=new Set(['fee','ask','round','turn','stage','wage','days','agent_fee','wage_ask','agent_ask']);
async function update(c:pg.PoolClient,id:string,set:Record<string,unknown>,by:string,text:string){
 const keys=Object.keys(set);if(keys.some(k=>!COLUMNS.has(k)))throw Error('unknown talk column');
 const parts=[...keys.map((k,i)=>k+'=$'+(i+2)),'history=history||$'+(keys.length+2)+'::jsonb','updated_at=clock_timestamp()'];
 await c.query(`UPDATE dynasty.transfer_talks SET ${parts.join(',')} WHERE id=$1`,[id,...keys.map(k=>set[k]),JSON.stringify([note(by,text)])]);
}

/** Moves the player, pays the fee (seller gets it minus the 5% federation cut), the agent, and writes the new contract. */
export async function completeTalk(c:pg.PoolClient,t:Talk&{buyer_company:string;seller_company:string;sport:Sport},terms:{wage:bigint;days:number;agent:bigint}){
 const a=await sellerView(c,t.athlete_id,t.seller_club_id);
 if(!a){await close(c,t,'expired','system','Oyuncu artık transfer edilemiyor.');return fail('Oyuncu artık transfer edilemiyor')}
 const {rows:[cap]}=await c.query("SELECT (SELECT count(*) FROM dynasty.athletes WHERE club_id=$1)+(SELECT count(*) FROM dynasty.player_loans WHERE lender_id=$1 AND status='active') AS n",[t.buyer_club_id]);
 if(Number(cap.n)>=40)fail('Kadro kapasitesi dolu');
 const fee=BigInt(t.fee),cut=transferFee(fee);
 await cashMove(c,t.buyer_company,'transfer_purchase',-fee,'talk-purchase:'+t.id);
 await cashMove(c,t.seller_company,'transfer_sale',fee-cut,'talk-sale:'+t.id);
 if(terms.agent>0n)await cashMove(c,t.buyer_company,'agent_commission',-terms.agent,'talk-agent:'+t.id);
 await c.query('UPDATE dynasty.athlete_contracts SET ended_at=clock_timestamp() WHERE athlete_id=$1 AND ended_at IS NULL',[t.athlete_id]);
 await c.query('UPDATE dynasty.athletes SET club_id=$2 WHERE id=$1',[t.athlete_id,t.buyer_club_id]);
 await c.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,$3,now()+$4::int*interval '1 day')",[t.athlete_id,t.buyer_club_id,terms.wage.toString(),terms.days]);
 await c.query('INSERT INTO dynasty.transfers(talk_id,athlete_id,seller_club_id,buyer_club_id,price,fee,agent_fee,signing_bonus,term) VALUES($1,$2,$3,$4,$5,$6,$7,0,$8)',[t.id,t.athlete_id,t.seller_club_id,t.buyer_club_id,fee.toString(),cut.toString(),terms.agent.toString(),terms.days]);
 // The player is gone: close his listing, its offers and every other talk about him.
 await c.query("UPDATE dynasty.transfer_listings SET status='cancelled',closed_at=clock_timestamp() WHERE athlete_id=$1 AND status='open'",[t.athlete_id]);
 await c.query("UPDATE dynasty.transfer_offers o SET status='expired',updated_at=clock_timestamp() FROM dynasty.transfer_listings l WHERE l.id=o.listing_id AND l.athlete_id=$1 AND o.status='pending'",[t.athlete_id]);
 await c.query("UPDATE dynasty.transfer_talks SET status='expired',updated_at=clock_timestamp() WHERE athlete_id=$1 AND status='open' AND id<>$2",[t.athlete_id,t.id]);
 await c.query("UPDATE dynasty.transfer_talks SET status='completed',stage='player',wage=$2,days=$3,agent_fee=$4,history=history||$5::jsonb,updated_at=clock_timestamp() WHERE id=$1",[t.id,terms.wage.toString(),terms.days,terms.agent.toString(),JSON.stringify([note('system',a.name+' transferi tamamlandı · '+tl(fee))])]);
 await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) SELECT $1,'transfer',$2,$3,b.name||' · '||s.name||' kulübünden '||$4 FROM dynasty.clubs b,dynasty.clubs s WHERE b.id=$5 AND s.id=$6 ON CONFLICT DO NOTHING",['talk:'+t.id,t.sport,a.name+' yeni kulübünde',tl(fee),t.buyer_club_id,t.seller_club_id]);
 await rates(c,t.buyer_company);await rates(c,t.seller_company);
 await notify(c,t.buyer_club_id,a.name+' transferi tamamlandı');await notify(c,t.seller_club_id,a.name+' satıldı · '+tl(fee-cut));
}
/** After the clubs agree: AI buyers sign at once, human buyers move on to personal terms. */
async function clubsAgreed(c:pg.PoolClient,t:Awaited<ReturnType<typeof lockTalk>>,fee:bigint,by:string,text:string){
 const a=await sellerView(c,t.athlete_id,t.seller_club_id);
 if(!a){await close(c,t,'expired','system','Oyuncu artık transfer edilemiyor.');return {status:'expired'}}
 if(t.buyer_ai){
  await update(c,t.id,{fee:fee.toString()},by,text);
  await completeTalk(c,{...t,fee:fee.toString()},{wage:a.wage,days:90,agent:0n});
  return {status:'completed'};
 }
 const wageAsk=wageDemand(a.rating,a.wage),agentAsk=agentDemand(fee);
 await update(c,t.id,{fee:fee.toString(),stage:'player',turn:'player',round:1,wage_ask:wageAsk.toString(),agent_ask:agentAsk.toString()},by,text+' Şimdi oyuncuyla kişisel şartlar konuşulacak.');
 await notify(c,t.buyer_club_id,a.name+' için kulüpler anlaştı; kişisel şartları konuş');
 return {status:'open',stage:'player'};
}
/** An AI seller answers at once. */
async function aiSellerAnswer(c:pg.PoolClient,t:Awaited<ReturnType<typeof lockTalk>>,offer:bigint,round:number){
 const a=await sellerView(c,t.athlete_id,t.seller_club_id);
 if(!a){await close(c,t,'expired','system','Oyuncu artık transfer edilemiyor.');return {status:'expired'}}
 if(a.squad<=10){await close(c,t,'rejected','seller','Kulüp kadrosu çok dar; oyuncu satılık değil.');return {status:'rejected'}}
 const ask=BigInt(t.ask??clubAsk(a).toString()),r=clubResponse(offer,ask,round);
 if(r.action==='accept')return clubsAgreed(c,t,offer,'seller','Kulüp '+tl(offer)+' teklifini kabul etti.');
 if(r.action==='counter'){await update(c,t.id,{fee:offer.toString(),round,turn:'buyer',ask:ask.toString()},'seller','Kulüp '+tl(offer)+' teklifini yeterli bulmadı, '+tl(r.price)+' istiyor.');return {status:'open',counter:r.price.toString()}}
 await update(c,t.id,{fee:offer.toString(),round},'buyer',tl(offer)+' teklif edildi.');
 await close(c,t,'rejected','seller',r.reason,r.cooldownDays);
 return {status:'rejected',reason:r.reason};
}

const router=Router();
const start=z.object({athleteId:z.string().uuid(),fee:money}).strict();
router.post('/transfer-talks',async(req,res)=>{
 const v=start.parse(req.body);
 res.json(await tx(async c=>{
  const buyerCo=await company(c,res.locals.user.id);
  const {rows:[hint]}=await c.query('SELECT a.club_id,cl.company_id,cl.sport,cl.ai_strength FROM dynasty.athletes a JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE a.id=$1',[v.athleteId]);
  if(!hint)fail('Oyuncu bir kulüpte değil',404);
  if(hint.company_id===buyerCo)fail('Kendi oyuncuna teklif veremezsin',400);
  for(const co of [...new Set([buyerCo,hint.company_id])].sort())await settle(c,co);
  const buyer=await club(c,buyerCo,hint.sport as Sport);
  const a=await sellerView(c,v.athleteId,hint.club_id);
  if(!a)fail('Oyuncu şu an transfer edilemiyor (sözleşmesi bitmiş ya da kiralık)');
  if((await c.query('SELECT 1 FROM dynasty.transfer_cooldowns WHERE buyer_club_id=$1 AND athlete_id=$2 AND until>clock_timestamp()',[buyer.id,v.athleteId])).rowCount)fail('Bu kulüp seninle bu oyuncu için şimdilik görüşmüyor');
  if((await c.query("SELECT 1 FROM dynasty.transfer_talks WHERE buyer_club_id=$1 AND athlete_id=$2 AND status='open'",[buyer.id,v.athleteId])).rowCount)fail('Bu oyuncu için açık bir görüşmen var');
  const fee=BigInt(v.fee),value=a!.value;
  if(fee<pct(value,.3)||fee>pct(value,2))fail('Teklif piyasa değerinin %30–200 aralığında olmalı',400);
  const {rows:[f]}=await c.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[buyerCo]);if(BigInt(f.cash)<fee)fail('Yetersiz nakit');
  const ask=hint.ai_strength!==null?clubAsk(a!):null;
  const {rows:[t]}=await c.query(`INSERT INTO dynasty.transfer_talks(athlete_id,buyer_club_id,seller_club_id,fee,ask,turn,history) VALUES($1,$2,$3,$4,$5,'seller',$6) RETURNING id`,
   [v.athleteId,buyer.id,hint.club_id,fee.toString(),ask?.toString()??null,JSON.stringify([note('buyer',buyer.name+' '+a!.name+' için '+tl(fee)+' teklif etti.')])]);
  const talk=await lockTalk(c,t.id);
  if(talk.seller_ai)return {id:t.id,...await aiSellerAnswer(c,talk,fee,1)};
  await notify(c,hint.club_id,a!.name+' için '+tl(fee)+' transfer teklifi geldi');
  return {id:t.id,status:'open',waiting:'seller'};
 }));
});
const clubMove=z.discriminatedUnion('action',[z.object({action:z.literal('offer'),fee:money}).strict(),z.object({action:z.literal('accept')}).strict(),z.object({action:z.literal('reject')}).strict(),z.object({action:z.literal('counter'),fee:money}).strict(),z.object({action:z.literal('withdraw')}).strict()]);
router.post('/transfer-talks/:id/club',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),v=clubMove.parse(req.body);
 res.json(await tx(async c=>{
  const me=await company(c,res.locals.user.id),t=await lockTalk(c,id);
  const side=me===t.buyer_company?'buyer':me===t.seller_company?'seller':null;
  if(!side)fail('Görüşme bulunamadı',404);
  if(t.status!=='open')fail('Görüşme kapandı');
  if(v.action==='withdraw'){if(side!=='buyer')fail('Sadece alıcı geri çekebilir',400);await close(c,t,'withdrawn','buyer','Alıcı teklifini geri çekti.');return {status:'withdrawn'}}
  if(t.stage!=='club')fail('Kulüpler zaten anlaştı');
  if(t.turn!==side)fail('Karşı tarafın yanıtı bekleniyor');
  const a=await sellerView(c,t.athlete_id,t.seller_club_id);if(!a){await close(c,t,'expired','system','Oyuncu artık transfer edilemiyor.');return {status:'expired'}}
  if(side==='buyer'){
   if(v.action==='accept'){if(!t.ask)fail('Kabul edilecek bir istek yok',400);return clubsAgreed(c,t,BigInt(t.ask!),'buyer','Alıcı '+tl(BigInt(t.ask!))+' isteğini kabul etti.')}
   if(v.action!=='offer')fail('Geçersiz hamle',400);
   const fee=BigInt((v as {fee:string}).fee);
   if(fee<=BigInt(t.fee))fail('Yeni teklif öncekinden yüksek olmalı',400);
   if(fee>pct(a!.value,2))fail('Teklif piyasa değerinin iki katını geçemez',400);
   const round=t.round+1;if(round>MAX_ROUNDS)fail('Tur hakkı doldu');
   if(t.seller_ai)return aiSellerAnswer(c,t,fee,round);
   await update(c,t.id,{fee:fee.toString(),round,turn:'seller'},'buyer','Alıcı teklifini '+tl(fee)+' yaptı.');
   await notify(c,t.seller_club_id,a!.name+' için yeni teklif: '+tl(fee));
   return {status:'open',waiting:'seller'};
  }
  // Seller side (a human club answering a human or AI buyer)
  if(v.action==='accept')return clubsAgreed(c,t,BigInt(t.fee),'seller','Satıcı '+tl(BigInt(t.fee))+' teklifini kabul etti.');
  if(v.action==='reject'){await close(c,t,'rejected','seller','Satıcı teklifi reddetti.');await notify(c,t.buyer_club_id,a!.name+' için teklifin reddedildi');return {status:'rejected'}}
  if(v.action!=='counter')fail('Geçersiz hamle',400);
  const ask=BigInt((v as {fee:string}).fee);
  if(ask<=BigInt(t.fee))fail('Karşı teklif mevcut tekliften yüksek olmalı',400);
  if(ask>pct(a!.value,2))fail('İstek piyasa değerinin iki katını geçemez',400);
  if(t.buyer_ai){
   const r=aiBuyerResponse(ask,BigInt(t.fee),a!.value,t.round);
   if(r.action==='accept')return clubsAgreed(c,t,ask,'buyer','Alıcı kulüp '+tl(ask)+' isteğini kabul etti.');
   if(r.action==='counter'){await update(c,t.id,{fee:r.price.toString(),ask:ask.toString(),round:t.round+1,turn:'seller'},'buyer','Alıcı kulüp '+tl(ask)+' yerine '+tl(r.price)+' öneriyor.');return {status:'open',counter:r.price.toString()}}
   await close(c,t,'rejected','buyer',r.reason);return {status:'rejected',reason:r.reason};
  }
  if(t.round>=MAX_ROUNDS){await close(c,t,'rejected','seller','Üç turda anlaşılamadı.');return {status:'rejected'}}
  await update(c,t.id,{ask:ask.toString(),turn:'buyer'},'seller','Satıcı '+tl(ask)+' istiyor.');
  await notify(c,t.buyer_club_id,a!.name+' için karşı teklif: '+tl(ask));
  return {status:'open',waiting:'buyer'};
 }));
});
const termsMove=z.object({wage:money,days:z.union([z.literal(60),z.literal(90),z.literal(120)]),agentFee:z.string().regex(/^[0-9]{1,12}$/)}).strict();
router.post('/transfer-talks/:id/terms',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),v=termsMove.parse(req.body);
 res.json(await tx(async c=>{
  const me=await company(c,res.locals.user.id),t=await lockTalk(c,id);
  if(me!==t.buyer_company)fail('Görüşme bulunamadı',404);
  if(t.status!=='open'||t.stage!=='player')fail('Kişisel şart görüşmesi açık değil');
  const offer={wage:BigInt(v.wage),days:v.days,agent:BigInt(v.agentFee)};
  const r=playerResponse(offer,{wage:BigInt(t.wage_ask!),agent:BigInt(t.agent_ask!)},t.round);
  const say='Teklif: dakikada '+tl(offer.wage)+', '+offer.days+' gün, menajere '+tl(offer.agent)+'.';
  if(r.action==='accept'){await update(c,t.id,{},'buyer',say);await completeTalk(c,t,offer);return {status:'completed'}}
  if(r.action==='counter'){await update(c,t.id,{round:t.round+1,wage:offer.wage.toString(),days:offer.days,agent_fee:offer.agent.toString()},'buyer',say+' Oyuncu bu süre için dakikada '+tl(r.wage)+', menajer '+tl(r.agent)+' istiyor.');return {status:'open',wage:r.wage.toString(),agent:r.agent.toString()}}
  await update(c,t.id,{},'buyer',say);await close(c,t,'collapsed','player',r.reason,FINAL_COOLDOWN_DAYS);
  return {status:'collapsed',reason:r.reason};
 }));
});
router.get('/transfer-talks',async(req,res)=>{
 const sport=req.query.sport?z.enum(SPORTS).parse(req.query.sport):null;
 const {rows}=await pool.query(`SELECT t.id,t.stage,t.status,t.turn,t.round,t.fee,t.ask,t.wage,t.days,t.agent_fee,t.wage_ask,t.agent_ask,t.history,t.created_at,t.updated_at,t.expires_at,t.incoming,
  a.id AS athlete_id,a.name AS athlete_name,a.position,a.age,a.rating,a.value,b.name AS buyer_name,s.name AS seller_name,s.sport,(bc.owner_id=$1) AS is_buyer,ac.wage_per_min AS current_wage
  FROM dynasty.transfer_talks t JOIN dynasty.athletes a ON a.id=t.athlete_id JOIN dynasty.clubs b ON b.id=t.buyer_club_id JOIN dynasty.clubs s ON s.id=t.seller_club_id
  JOIN dynasty.companies bc ON bc.id=b.company_id JOIN dynasty.companies sc ON sc.id=s.company_id
  LEFT JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL
  WHERE (bc.owner_id=$1 OR sc.owner_id=$1) AND ($2::text IS NULL OR s.sport=$2) ORDER BY (t.status='open') DESC,t.updated_at DESC LIMIT 60`,[res.locals.user.id,sport]);
 res.json({talks:rows.map(r=>({...r,needs:r.stage==='player'&&r.status==='open'&&r.is_buyer?DAYS.map(days=>{const n=playerNeeds({wage:BigInt(r.wage_ask),agent:BigInt(r.agent_ask)},r.round,days);return {days,wage:n.wage.toString(),agent:n.agent.toString()}}):null,wage_ask:undefined,agent_ask:undefined,my_turn:r.status==='open'&&((r.is_buyer&&(r.turn==='buyer'||r.turn==='player'))||(!r.is_buyer&&r.turn==='seller'))}))});
});

// ---- Worker -----------------------------------------------------------------------------------

/** Closes talks nobody answered within a day. */
export async function expireTalks(){
 const {rows}=await pool.query("UPDATE dynasty.transfer_talks SET status='expired',history=history||$1::jsonb,updated_at=clock_timestamp() WHERE status='open' AND expires_at<=clock_timestamp() RETURNING buyer_club_id,seller_club_id,athlete_id",[JSON.stringify([note('system','Süre doldu; görüşme kapandı.')])]);
 return rows.length;
}
/**
 * AI clubs scout human clubs and bid for their strong players: at most one open bid per club,
 * not more often than every 12 hours, and only when the AI club can pay.
 */
export async function aiTransferBids(limit=5,chance=.25,random:()=>number=Math.random){
 const {rows:targets}=await pool.query(`SELECT cl.id FROM dynasty.clubs cl WHERE cl.sport='football' AND cl.ai_strength IS NULL
  AND NOT EXISTS(SELECT 1 FROM dynasty.transfer_talks t WHERE t.seller_club_id=cl.id AND t.incoming AND (t.status='open' OR t.created_at>clock_timestamp()-interval '12 hours'))
  AND (SELECT count(*) FROM dynasty.athletes WHERE club_id=cl.id)>12 ORDER BY random() LIMIT $1`,[limit]);
 let made=0;
 for(const {id} of targets){
  if(random()>chance)continue;
  made+=await tx(async c=>{
   const {rows:[p]}=await c.query(`SELECT a.id,a.name,a.value,a.rating FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL AND ac.expires_at>now()+interval '2 days'
    WHERE a.club_id=$1 AND a.rating>=55 AND NOT EXISTS(SELECT 1 FROM dynasty.player_loans l WHERE l.athlete_id=a.id AND l.status IN ('open','active'))
    ORDER BY a.rating DESC,a.id LIMIT 3`,[id]);
   if(!p)return 0;
   const bid=roundTo(pct(BigInt(p.value),.85+random()*.3));
   const {rows:[buyer]}=await c.query(`SELECT cl.id,cl.name FROM dynasty.clubs cl JOIN dynasty.company_finances f ON f.company_id=cl.company_id
    WHERE cl.sport='football' AND cl.ai_strength IS NOT NULL AND f.cash>$1 AND (SELECT count(*) FROM dynasty.athletes WHERE club_id=cl.id)<30 ORDER BY random() LIMIT 1`,[(bid*2n).toString()]);
   if(!buyer)return 0;
   const {rowCount}=await c.query(`INSERT INTO dynasty.transfer_talks(athlete_id,buyer_club_id,seller_club_id,fee,turn,incoming,history) VALUES($1,$2,$3,$4,'seller',true,$5) ON CONFLICT DO NOTHING`,
    [p.id,buyer.id,id,bid.toString(),JSON.stringify([note('buyer',buyer.name+' '+p.name+' için '+tl(bid)+' teklif etti.')])]);
   if(rowCount)await notify(c,id,buyer.name+', '+p.name+' için '+tl(bid)+' teklif etti');
   return rowCount?1:0;
  });
 }
 return made;
}
export default router;
