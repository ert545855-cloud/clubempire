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
 const a=accrual(f.last_settled_at.getTime(),clock.now.getTime(),BigInt(f.income_per_min),BigInt(f.expense_per_min));
 if(a.minutes===0n)return f;
 const end=new Date(a.endMs), start=f.last_settled_at, key=end.toISOString();
 let balance=BigInt(f.cash)+a.income;
 await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after,period_start,period_end) VALUES($1,$2,'operating_income',$3,$4,$5,$6)",[id,'income:'+key,a.income.toString(),balance.toString(),start,end]);
 balance-=a.expense;
 await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after,period_start,period_end) VALUES($1,$2,'operating_expense',$3,$4,$5,$6)",[id,'expense:'+key,(-a.expense).toString(),balance.toString(),start,end]);
 const {rows:[updated]}=await c.query('UPDATE dynasty.company_finances SET cash=$2,last_settled_at=$3 WHERE company_id=$1 RETURNING *',[id,balance.toString(),end]);
 return updated;
}
