import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';

const sectors=['restaurant','hotel','factory','media'] as const;
type Sector=typeof sectors[number];
const catalog={
 restaurant:{name:'Tribün Mutfak',price:8000000,revenue:210,costs:90},
 hotel:{name:'Marina Otel',price:24000000,revenue:540,costs:220},
 factory:{name:'Forma Tekstil',price:40000000,revenue:950,costs:390},
 media:{name:'Arena Medya',price:65000000,revenue:1270,costs:420},
};
export function quote(sector:Sector,level:number,invested=0){
 const a=catalog[sector],factor=[0,1,1.7,2.6][level];
 if(factor===undefined)throw new Error('invalid business level');
 const revenue=Math.round(a.revenue*factor),costs=Math.round(a.costs*factor);
 const nextPrice=Math.round(a.price*[1,.65,.95,0][level]);
 const nextFactor=[1,1.7,2.6,2.6][level];
 const nextNet=Math.round(a.revenue*nextFactor)-Math.round(a.costs*nextFactor);
 return {sector,name:a.name,level,invested,nextPrice,revenue,costs,daily:(revenue-costs)*1440,nextDaily:nextNet*1440,sale:Math.floor(invested*7/10)};
}
const router=Router();
router.get('/investments',async(_req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),f=await settle(c,id);
 const {rows}=await c.query('SELECT sector,level,invested FROM dynasty.businesses WHERE company_id=$1',[id]);
 const assets=sectors.map(sector=>{
  const row=rows.find(r=>r.sector===sector);
  return quote(sector,row?.level??0,Number(row?.invested??0));
 });
 return {cash:f.cash,assets};
})));
router.post('/investments/order',async(req,res)=>{
 const v=z.object({sector:z.enum(sectors),action:z.enum(['buy','upgrade','sell']),requestId:z.string().uuid(),level:z.number().int().min(0).max(3),price:z.number().int().positive()}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);
  await settle(c,id);
  const key=['business',v.action,v.sector,v.level,v.price].join(':');
  const {rows:[old]}=await c.query('SELECT kind,result FROM dynasty.bank_operations WHERE company_id=$1 AND request_id=$2',[id,v.requestId]);
  if(old){
   if(old.kind!==key)throw new GameError(409,'İşlem anahtarı kullanıldı');
   return old.result;
  }
  const {rows:[row]}=await c.query('SELECT * FROM dynasty.businesses WHERE company_id=$1 AND sector=$2 FOR UPDATE',[id,v.sector]);
  const current=quote(v.sector,row?.level??0,Number(row?.invested??0)),sale=v.action==='sell';
  if(v.level!==current.level||(!row)!==(v.action==='buy')||(!sale&&current.level===3)||
     v.price!==(sale?current.sale:current.nextPrice))throw new GameError(409,'İşletme değişti. Listeyi yenile.');
  const next=quote(v.sector,sale?0:v.level+1,sale?0:current.invested+v.price);
  await cashMove(c,id,'business_'+v.action,BigInt(sale?v.price:-v.price),'business:'+v.requestId);
  if(sale)await c.query('DELETE FROM dynasty.businesses WHERE company_id=$1 AND sector=$2',[id,v.sector]);
  else await c.query(`INSERT INTO dynasty.businesses(company_id,sector,level,invested,revenue,costs) VALUES($1,$2,$3,$4,$5,$6)
   ON CONFLICT(company_id,sector) DO UPDATE SET level=excluded.level,invested=excluded.invested,revenue=excluded.revenue,costs=excluded.costs`,
   [id,v.sector,next.level,next.invested,next.revenue,next.costs]);
  const {rows:[f]}=await c.query('UPDATE dynasty.company_finances SET income_per_min=income_per_min+$2,expense_per_min=expense_per_min+$3 WHERE company_id=$1 RETURNING cash',
   [id,next.revenue-Number(row?.revenue??0),next.costs-Number(row?.costs??0)]);
  const result={cash:String(f.cash),asset:next};
  await c.query('INSERT INTO dynasty.bank_operations(company_id,request_id,kind,result) VALUES($1,$2,$3,$4)',[id,v.requestId,key,JSON.stringify(result)]);
  return result;
 }));
});
export default router;
