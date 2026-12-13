import {distress,forecast} from './fiscal.ts';
import {schedule,profile,recordPayment,due,timeline,dailyReturn} from './treasury.ts';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove,GameError,rates} from './sports.ts';
import {SPORTS} from './game-rules.ts';
const router=Router(),uid=z.string().uuid(),empty=z.object({}).strict(),sport=z.enum(SPORTS),amount=z.string().regex(/^[1-9][0-9]{0,10}$/),symbols=['ARENA','MEDIA','TECH','SPORT'] as const;
const fail=(s:string,status=409):never=>{throw new GameError(status,s)};
const DAY=86400000;
export function stockPrice(symbol:string,day:number){const i=symbols.indexOf(symbol as typeof symbols[number]);if(i<0)throw Error('unknown stock');const base=[12500,9500,17500,11000][i];const change=Math.round(Math.sin(day*.21+i*2)*1300+Math.cos(day*.071+i)*700);return base+change}
async function clock(c:pg.PoolClient){return (await c.query('SELECT clock_timestamp() AS now')).rows[0].now as Date}
async function bankOp(c:pg.PoolClient,id:string,key:string,kind:string,fn:()=>Promise<object>){const {rows:[old]}=await c.query('SELECT kind,result FROM dynasty.bank_operations WHERE company_id=$1 AND request_id=$2',[id,key]);if(old){if(old.kind!==kind)fail('İşlem anahtarı kullanıldı');return old.result}const result=await fn();await c.query('INSERT INTO dynasty.bank_operations(company_id,request_id,kind,result) VALUES($1,$2,$3,$4)',[id,key,kind,JSON.stringify(result)]);return result}
router.get('/bank',async(_q,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),f=await settle(c,id);
 const {rows}=await c.query('SELECT * FROM dynasty.bank_loans WHERE company_id=$1 ORDER BY (paid_at IS NULL) DESC,created_at DESC LIMIT 20',[id]);
 const {rows:[rent]}=await c.query('SELECT coalesce(sum(hourly_rent),0) AS hourly FROM dynasty.estates WHERE company_id=$1 AND ready_at<=clock_timestamp()',[id]);
 const now=(await clock(c)).getTime(),projection=forecast(f,now,rent.hourly);
 const {rows:charges}=await c.query("SELECT kind,amount,created_at FROM dynasty.financial_ledger WHERE company_id=$1 AND kind IN ('operating_tax','inflation_cost','rescue_grant') ORDER BY id DESC LIMIT 10",[id]);
 return {fiscal:{...projection,...distress(f,rows.find(l=>!l.paid_at),now),charges},cash:f.cash,debt:f.debt,loans:rows.map(l=>({...l,schedule:schedule(l)})),
  ...await profile(c,id),interestPercent:5,termDays:30,flow:await timeline(c,id),
  dailyNet:projection.net};
})));
router.post('/bank/restructure',async(req,res)=>{
 const v=z.object({requestId:uid,loanId:uid,remaining:amount}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),f=await settle(c,id);
  return bankOp(c,id,v.requestId,'extend:'+v.loanId+':'+v.remaining,async()=>{
   const {rows:[loan]}=await c.query('SELECT * FROM dynasty.bank_loans WHERE id=$1 AND company_id=$2 AND paid_at IS NULL FOR UPDATE',[v.loanId,id]);
   const offer=distress(f,loan,(await clock(c)).getTime()).restructure;
   if(!offer||offer.remaining!==v.remaining)return fail('Yapılandırma koşulları değişti. Finans merkezini yenile.');
   const {rows:[next]}=await c.query(`UPDATE dynasty.bank_loans SET installments=1,
    restructured_at=statement_timestamp(),late=true,interest=interest+$2,remaining=remaining+$2,
    due_at=statement_timestamp()+interval '336 hours',next_collection=statement_timestamp()+interval '336 hours'
    WHERE id=$1 RETURNING remaining,due_at`,[v.loanId,offer.fee]);
   await c.query('UPDATE dynasty.company_finances SET debt=debt+$2 WHERE company_id=$1',[id,offer.fee]);
   return next;
  });
 }));
});
router.post('/bank/rescue',async(req,res)=>{
 const v=z.object({requestId:uid}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),f=await settle(c,id);
  return bankOp(c,id,v.requestId,'rescue',async()=>{
   const now=await clock(c);
   if(!distress(f,undefined,now.getTime()).rescue)return fail('Destek için kasa negatif olmalı ve son destekten 30 gün geçmeli.');
   const grant=-BigInt(f.cash);
   await cashMove(c,id,'rescue_grant',grant,'rescue:'+v.requestId);
   await c.query('UPDATE dynasty.company_finances SET recovery_at=$2 WHERE company_id=$1',[id,now]);
   await c.query('UPDATE dynasty.companies SET reputation=greatest(0,reputation-50) WHERE id=$1',[id]);
   return {grant:String(grant),at:now};
  });
 }));
});
router.post('/bank/borrow',async(req,res)=>{
 const v=z.object({requestId:uid,amount,installments:z.union([z.literal(1),z.literal(3)]).default(1)}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),f=await settle(c,id);
  return bankOp(c,id,v.requestId,'borrow',async()=>{
   const p=BigInt(v.amount),credit=await profile(c,id);
   if(p<1000000n||p>BigInt(credit.maxPrincipal))fail('En az 10.000 ₺ ve kredi limitin içinde bir tutar seç');
   if(BigInt(f.debt)>0n||(await c.query('SELECT 1 FROM dynasty.bank_loans WHERE company_id=$1 AND paid_at IS NULL',[id])).rowCount)fail('Önce mevcut borcu kapat');
   const interest=p*(v.installments===3?6n:5n)/100n,total=p+interest;
   const {rows:[l]}=await c.query(`INSERT INTO dynasty.bank_loans(company_id,principal,remaining,interest,due_at,installments,next_collection)
    VALUES($1,$2,$3,$4,now()+interval '720 hours',$5,now()+CASE WHEN $5::smallint=3 THEN interval '240 hours' ELSE interval '720 hours' END) RETURNING id`,
    [id,String(p),String(total),String(interest),v.installments]);
   await cashMove(c,id,'bank_credit',p,'bank-credit:'+l.id);
   await c.query('UPDATE dynasty.company_finances SET debt=debt+$2 WHERE company_id=$1',[id,String(total)]);
   return {id:l.id,remaining:String(total)};
  });
 }));
});
router.post('/bank/repay',async(req,res)=>{
 const v=z.object({requestId:uid,amount}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  return bankOp(c,id,v.requestId,'repay',async()=>{
   const {rows:[l]}=await c.query('SELECT * FROM dynasty.bank_loans WHERE company_id=$1 AND paid_at IS NULL FOR UPDATE',[id]);
   if(!l)fail('Aktif kredi yok',404);
   const n=BigInt(v.amount);
   if(n>BigInt(l.remaining))fail('Tutar borcu aşıyor');
   await cashMove(c,id,'bank_repayment',-n,'bank-repay:'+v.requestId);
   return recordPayment(c,l,n,await clock(c));
  });
 }));
});
export async function collectBankLoans(){
 const {rows}=await pool.query(`SELECT l.company_id FROM dynasty.bank_loans l
 JOIN dynasty.company_finances f ON f.company_id=l.company_id
 WHERE l.paid_at IS NULL AND l.next_collection<=clock_timestamp()
 ORDER BY (f.cash>0) DESC,l.next_collection LIMIT 30`);
 for(const row of rows)await tx(async c=>{
  const f=await settle(c,row.company_id);
  const {rows:[l]}=await c.query('SELECT * FROM dynasty.bank_loans WHERE company_id=$1 AND paid_at IS NULL AND next_collection<=clock_timestamp() FOR UPDATE',[row.company_id]);
  if(!l)return;
  const now=await clock(c),cash=BigInt(f.cash),required=due(l,now);
  if(cash<=0n){
   await c.query("UPDATE dynasty.bank_loans SET next_collection=clock_timestamp()+interval '15 minutes' WHERE id=$1",[l.id]);
   return;
  }
  const n=cash<required?cash:required;
  if(n<=0n)return;
  await cashMove(c,row.company_id,'bank_auto_collection',-n,'bank-auto:'+l.id+':'+l.remaining);
  await recordPayment(c,l,n,now);
 });
}
router.get('/exchange',async(_q,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),f=await settle(c,id),day=Math.floor((await clock(c)).getTime()/DAY);
 const {rows:positions}=await c.query('SELECT symbol,shares FROM dynasty.stock_positions WHERE company_id=$1',[id]);
 const {rows:trades}=await c.query('SELECT * FROM dynasty.stock_trades WHERE company_id=$1 ORDER BY created_at DESC LIMIT 30',[id]);
 const {rows:today}=await c.query('SELECT symbol,side,shares,price,fee FROM dynasty.stock_trades WHERE company_id=$1 AND created_at >= $2',[id,new Date(day*DAY)]);
 const quotes=symbols.map(symbol=>{
  const price=stockPrice(symbol,day),shares=positions.find(p=>p.symbol===symbol)?.shares??0;
  const history=Array.from({length:14},(_,i)=>stockPrice(symbol,day-13+i));
  return {symbol,price,shares,history,daily:dailyReturn(shares,price,history[12],today.filter(t=>t.symbol===symbol))};
 });
 return {cash:f.cash,quotes,trades,feePercent:1};
})));
router.post('/exchange/trade',async(req,res)=>{const v=z.object({requestId:uid,symbol:z.enum(symbols),side:z.enum(['buy','sell']),shares:z.number().int().min(1).max(10000)}).strict().parse(req.body);res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);return bankOp(c,id,v.requestId,'stock:'+v.symbol+':'+v.side,async()=>{const day=Math.floor((await clock(c)).getTime()/DAY),price=BigInt(stockPrice(v.symbol,day)),gross=price*BigInt(v.shares),fee=(gross+99n)/100n;const {rows:[p]}=await c.query('INSERT INTO dynasty.stock_positions(company_id,symbol,shares) VALUES($1,$2,0) ON CONFLICT(company_id,symbol) DO UPDATE SET symbol=excluded.symbol RETURNING shares',[id,v.symbol]);const next=p.shares+(v.side==='buy'?v.shares:-v.shares);if(next<0||next>100000)fail('Yetersiz hisse veya portföy sınırı');await cashMove(c,id,'stock_'+v.side,v.side==='buy'?-(gross+fee):gross-fee,'stock:'+v.requestId);await c.query('UPDATE dynasty.stock_positions SET shares=$3 WHERE company_id=$1 AND symbol=$2',[id,v.symbol,next]);const {rows:[trade]}=await c.query('INSERT INTO dynasty.stock_trades(company_id,symbol,side,shares,price,fee) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,v.symbol,v.side,v.shares,price.toString(),fee.toString()]);return {id:trade.id,shares:next,price:price.toString(),fee:fee.toString()}})}))});
router.get('/federations/:sport',async(req,res)=>{const sp=sport.parse(req.params.sport);res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);const {rows:[own]}=await c.query('SELECT id FROM dynasty.clubs WHERE company_id=$1 AND sport=$2',[id,sp]);const {rows:federations}=await c.query("SELECT f.id,f.name,f.founder_club_id,count(m.club_id)::int AS members,coalesce(sum(co.reputation),0)::text AS reputation FROM dynasty.federations f JOIN dynasty.federation_members m ON m.federation_id=f.id JOIN dynasty.clubs cl ON cl.id=m.club_id JOIN dynasty.companies co ON co.id=cl.company_id WHERE f.sport=$1 GROUP BY f.id ORDER BY sum(co.reputation) DESC,f.id LIMIT 100",[sp]);const {rows:[membership]}=own?await c.query('SELECT federation_id FROM dynasty.federation_members WHERE club_id=$1',[own.id]):{rows:[]};return {federations,ownClub:own?.id??null,membership:membership?.federation_id??null}}))});
router.get('/federation/:id',async(req,res)=>{const id=uid.parse(req.params.id);const {rows:[federation]}=await pool.query('SELECT id,name,sport,founder_club_id FROM dynasty.federations WHERE id=$1',[id]);if(!federation)fail('Federasyon yok',404);const {rows:members}=await pool.query("SELECT cl.id,cl.name,cl.division,co.reputation,co.fans,p.country FROM dynasty.federation_members m JOIN dynasty.clubs cl ON cl.id=m.club_id JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.user_profiles p ON p.user_id=co.owner_id WHERE m.federation_id=$1 ORDER BY co.reputation DESC,cl.id",[id]);res.json({federation,members})});
router.post('/federations/:sport/create',async(req,res)=>{const sp=sport.parse(req.params.sport),v=z.object({name:z.string().trim().min(3).max(48)}).strict().parse(req.body);res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sp);if((await c.query('SELECT 1 FROM dynasty.federation_members WHERE club_id=$1',[cl.id])).rowCount)fail('Zaten federasyon üyesisin');const {rows:[f]}=await c.query('INSERT INTO dynasty.federations(name,sport,founder_club_id) VALUES($1,$2,$3) RETURNING id',[v.name,sp,cl.id]);await cashMove(c,id,'federation_foundation',-5000000n,'federation:'+f.id);await c.query('INSERT INTO dynasty.federation_members(federation_id,club_id) VALUES($1,$2)',[f.id,cl.id]);return f}))});
router.post('/federation/:id/join',async(req,res)=>{const id=uid.parse(req.params.id);empty.parse(req.body);res.json(await tx(async c=>{const co=await company(c,res.locals.user.id);await settle(c,co);const {rows:[f]}=await c.query('SELECT * FROM dynasty.federations WHERE id=$1 FOR UPDATE',[id]);if(!f)fail('Federasyon yok',404);const cl=await club(c,co,f.sport);const {rows:[m]}=await c.query('SELECT federation_id FROM dynasty.federation_members WHERE club_id=$1',[cl.id]);if(m?.federation_id===id)return {ok:true};if(m)fail('Önce mevcut federasyondan ayrıl');const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.federation_members WHERE federation_id=$1',[id]);if(n.n>=32)fail('Federasyon dolu');await c.query('INSERT INTO dynasty.federation_members(federation_id,club_id) VALUES($1,$2)',[id,cl.id]);return {ok:true}}))});
router.post('/federation/:id/leave',async(req,res)=>{const id=uid.parse(req.params.id);empty.parse(req.body);res.json(await tx(async c=>{const co=await company(c,res.locals.user.id);await settle(c,co);const {rows:[f]}=await c.query('SELECT * FROM dynasty.federations WHERE id=$1 FOR UPDATE',[id]);if(!f)fail('Federasyon yok',404);const cl=await club(c,co,f.sport);if(!(await c.query('DELETE FROM dynasty.federation_members WHERE federation_id=$1 AND club_id=$2 RETURNING club_id',[id,cl.id])).rowCount)fail('Üye değilsin');if(f.founder_club_id===cl.id){const {rows:[next]}=await c.query('SELECT club_id FROM dynasty.federation_members WHERE federation_id=$1 ORDER BY joined_at,club_id LIMIT 1',[id]);if(next)await c.query('UPDATE dynasty.federations SET founder_club_id=$2 WHERE id=$1',[id,next.club_id]);else await c.query('DELETE FROM dynasty.federations WHERE id=$1',[id])}return {ok:true}}))});
export default router;
