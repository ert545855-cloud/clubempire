import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';

const districts=['park','centre','marina'] as const;
const buildings=['homes','office','mall'] as const;
const plots={
 park:{name:'Kent Park',size:850,price:6000000,multiplier:100},
 centre:{name:'İş Merkezi',size:1400,price:14000000,multiplier:135},
 marina:{name:'Marina',size:2200,price:26000000,multiplier:180}
};
const designs={
 homes:{name:'Konut',price:12000000,hours:2,rent:15000},
 office:{name:'Ofis kulesi',price:23000000,hours:4,rent:22500},
 mall:{name:'Alışveriş merkezi',price:38000000,hours:8,rent:31000}
};
export function plan(district:typeof districts[number],type:typeof buildings[number]){
 const b=designs[type],m=plots[district].multiplier;
 return {type,name:b.name,hours:b.hours,price:b.price*(m+100)/200,rent:b.rent*m/100};
}
export function salePrice(land:number,build:number){
 return Math.floor(land*.85)+Math.floor(build*.7);
}
const router=Router();
router.get('/estates',async(_req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),f=await settle(c,id);
 const {rows}=await c.query('SELECT * FROM dynasty.estates WHERE company_id=$1',[id]);
 const {rows:[{now}]}=await c.query('SELECT clock_timestamp() AS now');
 return {cash:f.cash,now,plots:districts.map(district=>{
  const r=rows.find(x=>x.district===district);
  return {district,...plots[district],choices:buildings.map(b=>plan(district,b)),
   asset:r?{id:r.id,building:r.building,started:r.started_at,ready:r.ready_at,
     rent:Number(r.hourly_rent),earned:String(BigInt(r.paid_hours)*BigInt(r.hourly_rent)),
     sale:salePrice(Number(r.land_price),Number(r.build_cost))}:null};
 })};
})));
const order=z.object({requestId:z.string().uuid(),district:z.enum(districts),assetId:z.string().uuid().nullable(),
 action:z.enum(['buy','build','sell']),building:z.enum(buildings).nullable(),price:z.number().int().positive()}).strict();
router.post('/estates/order',async(req,res)=>{
 const v=order.parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);
  await settle(c,id);
  const key=['estate',v.action,v.district,v.assetId,v.building,v.price].join(':');
  const {rows:[old]}=await c.query('SELECT kind,result FROM dynasty.bank_operations WHERE company_id=$1 AND request_id=$2',[id,v.requestId]);
  if(old){
   if(old.kind!==key)throw new GameError(409,'İşlem anahtarı kullanıldı');
   return old.result;
  }
  const {rows:[r]}=await c.query('SELECT *,ready_at>clock_timestamp() AS building_now FROM dynasty.estates WHERE company_id=$1 AND district=$2 FOR UPDATE',[id,v.district]);
  const stale=()=>new GameError(409,'Arsa veya fiyat değişti. Listeyi yenile.');
  if((r?.id??null)!==v.assetId || (v.action==='buy')!==!r || (v.action==='build')!==!!v.building)throw stale();
  if(v.action==='buy'){
   if(v.price!==plots[v.district].price)throw stale();
   await c.query('INSERT INTO dynasty.estates(company_id,district,land_price) VALUES($1,$2,$3)',[id,v.district,v.price]);
  }else if(v.action==='build'&&v.building){
   const b=plan(v.district,v.building);
   if(r.building||b.price!==v.price)throw stale();
   await c.query(`UPDATE dynasty.estates SET building=$2,build_cost=$3,hourly_rent=$4,
    started_at=statement_timestamp(),ready_at=statement_timestamp()+$5::int*interval '1 hour' WHERE id=$1`,
    [r.id,b.type,b.price,b.rent,b.hours]);
  }else{
   if(r.building_now)throw new GameError(409,'İnşaat sürerken satış yapılamaz.');
   if(v.price!==salePrice(Number(r.land_price),Number(r.build_cost)))throw stale();
   await c.query('DELETE FROM dynasty.estates WHERE id=$1',[r.id]);
  }
  await cashMove(c,id,'estate_'+v.action,BigInt(v.action==='sell'?v.price:-v.price),'estate:'+v.requestId);
  const result={district:v.district,action:v.action,price:v.price};
  await c.query('INSERT INTO dynasty.bank_operations(company_id,request_id,kind,result) VALUES($1,$2,$3,$4)',[id,v.requestId,key,JSON.stringify(result)]);
  return result;
 }));
});
export default router;
