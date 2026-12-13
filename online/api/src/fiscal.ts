import {schedule} from './treasury.js';
export const DAY=86400000;
const MIN=60000,WEEK=7*DAY;
type Rates={fiscal_start:Date;income_per_min:string;expense_per_min:string;tax_fraction:number};
export const inflationAt=(epoch:number,at:number)=>Math.min(6,Math.max(0,Math.floor((at-epoch)/WEEK)));

// Bill completed minutes according to their start time. At most eight segments,
// even after years away. Fractional game cents carry into the next settlement.
export function levies(f:Rates,from:number,minutes:number){
 const epoch=f.fiscal_start.getTime(),expense=BigInt(f.expense_per_min),income=BigInt(f.income_per_min);
 let taxable=0n,inflation=0n;
 const offset=(t:number)=>Math.max(0,Math.min(minutes,Math.ceil((t-from)/MIN)));
 for(let i=0;i<=6;i++){
  const count=BigInt((i===6?minutes:offset(epoch+(i+1)*WEEK))-offset(epoch+i*WEEK));
  if(!count)continue;
  const surcharge=(expense*BigInt(i)+50n)/100n;
  inflation+=count*surcharge;
  const margin=income-expense-surcharge;
  if(margin>0n)taxable+=count*margin;
 }
 const taxUnits=taxable*8n+BigInt(f.tax_fraction);
 return {inflation,tax:taxUnits/100n,carry:Number(taxUnits%100n)};
}

type Financial=Rates&{cash:string;recovery_at:Date|null};
type Credit=Parameters<typeof schedule>[0]&{id:string;restructured_at:Date|null};
export function distress(f:Financial,loan:Credit|undefined,now:number){
 const cash=BigInt(f.cash),last=f.recovery_at?.getTime();
 const plan=loan?schedule(loan):[];
 const first=plan.find(r=>BigInt(r.open)>0n);
 const overdue=plan.filter(r=>r.date.getTime()<=now).reduce((sum,r)=>sum+BigInt(r.open),0n);
 const age=first&&overdue?now-first.date.getTime():0;
 const banUntil=last===undefined?0:last+7*DAY;
 const cooldown=last===undefined?0:last+30*DAY;
 const stage=cash<=-10000000n||age>=72*3600000?'bankrupt':
  cash<0n||age>=24*3600000?'trustee':now<banUntil?'recovery':
  overdue||cash<1000000n?'warning':'stable';
 const blocked=['trustee','bankrupt','recovery'].includes(stage);
 return {stage,blocked,overdue:String(overdue),lateHours:Math.floor(age/3600000),
  banUntil:banUntil>now?banUntil:null,cooldown:cooldown>now?cooldown:null,
  rescue:cash<0n&&now>=cooldown,
  restructure:loan&&overdue&&!loan.restructured_at?{id:loan.id,remaining:String(loan.remaining),fee:String((BigInt(loan.remaining)+49n)/50n)}:null};
}
export function forecast(f:Financial,now:number,hourlyRent:string){
 const cost=levies(f,now,1440);
 const gross=BigInt(f.income_per_min)*1440n,rent=BigInt(hourlyRent)*24n,base=BigInt(f.expense_per_min)*1440n;
 const net=gross+rent-base-cost.inflation-cost.tax;
 return {gross:String(gross),rent:String(rent),base:String(base),tax:String(cost.tax),inflation:String(cost.inflation),net:String(net),
   index:inflationAt(f.fiscal_start.getTime(),now)};
}
export const frozen=new Set(['transfer_purchase','loan_fee','free_agent_signing','academy_signing','club_foundation','business_buy','business_upgrade','estate_buy','estate_build','stock_buy','facility_upgrade','staff_hire','card_pack','media_foundation','federation_foundation']);
