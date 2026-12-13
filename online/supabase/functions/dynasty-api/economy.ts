import {levies} from './fiscal.ts';
import type pg from 'npm:pg@8.16.3';
export function accrual(lastMs:number,nowMs:number,income:bigint,expense:bigint){
 const minutes=BigInt(Math.max(0,Math.floor((nowMs-lastMs)/60000)));
 return {minutes,income:minutes*income,expense:minutes*expense,endMs:lastMs+Number(minutes)*60000};
}
export async function settle(c:pg.PoolClient,id:string){
 // Serialize concurrent devices and settle only after acquiring row lock.
 const {rows:[f]}=await c.query('SELECT * FROM dynasty.company_finances WHERE company_id=$1 FOR UPDATE',[id]);
 if(!f)throw new Error('missing finances');
 const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');
 // The finance row lock also serializes orders and hourly rent credits.
 const {rows:leases}=await c.query(`SELECT id,hourly_rent,paid_hours,
   floor(extract(epoch FROM ($2::timestamptz-ready_at))/3600)::bigint AS hours
   FROM dynasty.estates WHERE company_id=$1 AND ready_at IS NOT NULL
   AND ready_at+(paid_hours+1)*interval '1 hour'<=$2::timestamptz FOR UPDATE`,[id,clock.now]);
 let rentBalance=BigInt(f.cash);
 for(const lease of leases){
  const amount=(BigInt(lease.hours)-BigInt(lease.paid_hours))*BigInt(lease.hourly_rent);
  rentBalance+=amount;
  await c.query('UPDATE dynasty.estates SET paid_hours=$2 WHERE id=$1',[lease.id,lease.hours]);
  await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after) VALUES($1,$2,'estate_rent',$3,$4)",
   [id,'rent:'+lease.id+':'+lease.hours,String(amount),String(rentBalance)]);
 }
 if(leases.length){
  f.cash=String(rentBalance);
  await c.query('UPDATE dynasty.company_finances SET cash=$2 WHERE company_id=$1',[id,f.cash]);
 }
 const a=accrual(f.last_settled_at.getTime(),clock.now.getTime(),BigInt(f.income_per_min),BigInt(f.expense_per_min));
 if(a.minutes===0n)return f;
 const end=new Date(a.endMs), start=f.last_settled_at, key=end.toISOString();
 let balance=BigInt(f.cash)+a.income;
 await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after,period_start,period_end) VALUES($1,$2,'operating_income',$3,$4,$5,$6)",[id,'income:'+key,a.income.toString(),balance.toString(),start,end]);
 balance-=a.expense;
 await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after,period_start,period_end) VALUES($1,$2,'operating_expense',$3,$4,$5,$6)",[id,'expense:'+key,(-a.expense).toString(),balance.toString(),start,end]);
 const charges=levies(f,start.getTime(),Number(a.minutes));
 for(const [kind,amount] of [['inflation_cost',charges.inflation],['operating_tax',charges.tax]] as const){
  if(amount===0n)continue;
  balance-=amount;
  await c.query('INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after,period_start,period_end) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,kind+':'+key,kind,String(-amount),String(balance),start,end]);
 }
 const {rows:[updated]}=await c.query('UPDATE dynasty.company_finances SET cash=$2,last_settled_at=$3,tax_fraction=$4 WHERE company_id=$1 RETURNING *',[id,balance.toString(),end,charges.carry]);
 return updated;
}
