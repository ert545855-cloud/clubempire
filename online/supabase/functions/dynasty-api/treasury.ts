import type pg from 'npm:pg@8.16.3';

type Loan={created_at:Date;due_at:Date;principal:string;interest:string;remaining:string;installments:number};
export function schedule(l:Loan){
 const total=BigInt(l.principal)+BigInt(l.interest),paid=total-BigInt(l.remaining);
 const from=l.created_at.getTime(),span=l.due_at.getTime()-from;
 return Array.from({length:l.installments},(_,i)=>{
  const target=total*BigInt(i+1)/BigInt(l.installments);
  const prior=total*BigInt(i)/BigInt(l.installments);
  const amount=target-prior;
  const open=target<=paid?0n:paid<=prior?amount:target-paid;
  return {date:new Date(from+Math.round(span*(i+1)/l.installments)),amount:String(amount),open:String(open)};
 });
}
export function due(l:Loan,now:Date){
 return schedule(l).filter(r=>r.date<=now).reduce((sum,r)=>sum+BigInt(r.open),0n);
}

export function creditProfile(good:number,late:number){
 const score=Math.min(950,Math.max(300,650+good*35-late*90));
 const maxPrincipal=score>=850?'50000000':score>=750?'35000000':score>=600?'25000000':'10000000';
 return {score,maxPrincipal};
}
export async function profile(c:pg.PoolClient,id:string){
 const {rows:[r]}=await c.query(`
 SELECT count(*) FILTER (WHERE paid_at >= created_at + interval '7 days' AND NOT late AND paid_at<=due_at+interval '1 hour')::int good,
 count(*) FILTER (WHERE late OR coalesce(paid_at,now())>due_at+interval '1 hour')::int late
 FROM dynasty.bank_loans WHERE company_id=$1`,[id]);
 return creditProfile(r.good,r.late);
}

// Group posted cash movements in Istanbul time, including financing and transfers.
export async function timeline(c:pg.PoolClient,id:string){
 const {rows}=await c.query(`
 WITH bounds AS (SELECT date_trunc('hour',clock_timestamp() AT TIME ZONE 'Europe/Istanbul') AS h),
 buckets AS (
 SELECT 'hour' AS unit,h-n*interval '1 hour' AS t,interval '1 hour' AS span FROM bounds,generate_series(0,23) n
 UNION ALL
 SELECT 'day',date_trunc('day',h)-n*interval '1 day',interval '1 day' FROM bounds,generate_series(0,29) n)
 SELECT b.unit,to_char(b.t,CASE WHEN b.unit='hour' THEN 'DD.MM HH24:MI' ELSE 'DD.MM' END) label,
 coalesce(sum(l.amount) FILTER(WHERE l.amount>0),0)::text incoming,
 coalesce(-sum(l.amount) FILTER(WHERE l.amount<0),0)::text outgoing
 FROM buckets b LEFT JOIN dynasty.financial_ledger l ON l.company_id=$1
 AND l.created_at >= (b.t AT TIME ZONE 'Europe/Istanbul')
 AND l.created_at < ((b.t+b.span) AT TIME ZONE 'Europe/Istanbul')
 GROUP BY b.unit,b.t ORDER BY b.t`,[id]);
 return {hours:rows.filter(r=>r.unit==='hour'),days:rows.filter(r=>r.unit==='day')};
}

export async function recordPayment(c:pg.PoolClient,l:Loan&{id:string;company_id:string},n:bigint,now:Date){
 const remaining=BigInt(l.remaining)-n;
 const next=schedule({...l,remaining:String(remaining)}).find(x=>x.open!=='0')?.date??null;
 const overdue=due(l,new Date(now.getTime()-3600000))>0n;
 await c.query(`UPDATE dynasty.bank_loans SET remaining=$2,paid_at=CASE WHEN $2::bigint=0 THEN clock_timestamp() ELSE NULL END,
 next_collection=$3,late=late OR $4 WHERE id=$1`,[l.id,String(remaining),next,overdue]);
 await c.query('UPDATE dynasty.company_finances SET debt=debt-$2 WHERE company_id=$1',[l.company_id,String(n)]);
 return {remaining:String(remaining)};
}

// Mark yesterday's holdings at yesterday's close. Include realized trades and fees.
export function dailyReturn(shares:number,price:number,previous:number,trades:{side:string;shares:number;price:string;fee:string}[]){
 let opening=shares,flow=0n;
 for(const t of trades){
  const delta=t.side==='buy'?t.shares:-t.shares;
  opening-=delta;
  flow-=BigInt(delta)*BigInt(t.price)+BigInt(t.fee);
 }
 return String(BigInt(shares)*BigInt(price)-BigInt(opening)*BigInt(previous)+flow);
}
