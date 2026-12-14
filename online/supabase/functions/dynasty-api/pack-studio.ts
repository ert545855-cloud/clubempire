// Pack studio: card packs are rows in dynasty.pack_offers, editable from the admin panel
// (price, guaranteed rating range, timed sale, availability window, per-player daily limit).
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {can} from './admin-auth.ts';
import {audit} from './admin.ts';
import {GameError} from './sports.ts';

export const TIERS=['standard','epic','mythic','legendary'] as const;
export type Tier=typeof TIERS[number];
export const TIER_STARS:Record<Tier,number>={standard:2,epic:3,mythic:4,legendary:5};
export const PACK_KEY=/^[a-z][a-z0-9_]{2,31}$/;
const fail=(message:string,status=409):never=>{throw new GameError(status,message)};

export type OfferRow={key:string;name:string;tier:Tier;min_rating:number;max_rating:number;cost:string|bigint;sale_pct:number;sale_ends_at:Date|null;starts_at:Date|null;ends_at:Date|null;daily_limit:number|null;active:boolean;featured:boolean;sort_order:number;description:string;updated_at?:Date};

/** Pure pricing/availability rules shared by the shop, the purchase route and the panel. */
export function offerState(o:OfferRow,now=new Date()){
 const list=BigInt(o.cost);
 const onSale=o.sale_pct>0&&(!o.sale_ends_at||o.sale_ends_at>now);
 const price=onSale?list*BigInt(100-o.sale_pct)/100n:list;
 const started=!o.starts_at||o.starts_at<=now,ended=!!o.ends_at&&o.ends_at<=now;
 const status=!o.active?'inactive':ended?'ended':!started?'scheduled':'live';
 return {list,price,onSale,status:status as 'inactive'|'ended'|'scheduled'|'live',visible:status==='live'};
}

/** What the game shows: chance of every rating is equal inside the range. */
export function odds(o:Pick<OfferRow,'min_rating'|'max_rating'>){const n=o.max_rating-o.min_rating+1;return {min:o.min_rating,max:o.max_rating,each:Math.round(10000/n)/100}}

export function playerOffer(o:OfferRow,boughtToday:number,now=new Date()){
 const s=offerState(o,now);
 return {key:o.key,name:o.name,tier:o.tier,stars:TIER_STARS[o.tier],min:o.min_rating,max:o.max_rating,cost:s.price.toString(),listCost:s.list.toString(),salePct:s.onSale?o.sale_pct:0,saleEndsAt:s.onSale?o.sale_ends_at:null,endsAt:o.ends_at,dailyLimit:o.daily_limit,boughtToday,featured:o.featured,description:o.description,odds:odds(o)};
}

const DAY_START="date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";
export async function boughtToday(c:pg.PoolClient|pg.Pool,companyId:string){
 const {rows}=await c.query(`SELECT split_part(sku,':',2) AS key,count(*)::int AS n FROM dynasty.market_orders WHERE company_id=$1 AND sku LIKE 'pack:%' AND created_at>=${DAY_START} GROUP BY 1`,[companyId]);
 return new Map<string,number>(rows.map(r=>[r.key,r.n]));
}
export async function visibleOffers(c:pg.PoolClient,companyId:string){
 const {rows}=await c.query<OfferRow>('SELECT * FROM dynasty.pack_offers ORDER BY featured DESC,sort_order,key');
 const counts=await boughtToday(c,companyId),now=new Date();
 return rows.filter(o=>offerState(o,now).visible).map(o=>playerOffer(o,counts.get(o.key)??0,now));
}
/** Locks the buyer for the duration of the purchase and enforces availability and the daily limit. */
export async function offerForPurchase(c:pg.PoolClient,companyId:string,key:string){
 if(!PACK_KEY.test(key))return fail('Paket bulunamadı',404);
 const {rows:[o]}=await c.query<OfferRow>('SELECT * FROM dynasty.pack_offers WHERE key=$1',[key]);
 if(!o)return fail('Paket bulunamadı',404);
 const s=offerState(o);
 if(s.status==='scheduled')return fail('Bu paket henüz satışta değil');
 if(!s.visible)return fail('Bu paket artık satışta değil',410);
 if(o.daily_limit){
  await c.query("SELECT pg_advisory_xact_lock(hashtext('pack-limit:'||$1::text))",[companyId]);
  const n=(await boughtToday(c,companyId)).get(key)??0;
  if(n>=o.daily_limit)return fail(`Bu paketten bugün en fazla ${o.daily_limit} tane açabilirsin. Yarın yeniden dene.`,429);
 }
 return {offer:o,price:s.price,stars:TIER_STARS[o.tier]};
}

// ---------------- admin ----------------
const router=Router();
async function viewer(_req:import('express').Request,res:import('express').Response,next:import('express').NextFunction){if(!await can(res.locals.user.id,'view'))return fail('Yetki gerekli',403);next()}
async function editor(_req:import('express').Request,res:import('express').Response,next:import('express').NextFunction){if(!await can(res.locals.user.id,'config.edit'))return fail('Paket düzenleme yetkin yok.',403);next()}
const date=z.union([z.string().datetime({offset:true}),z.null()]).transform(v=>v===null?null:new Date(v));
const fields=z.object({
 name:z.string().trim().min(2).max(40),
 tier:z.enum(TIERS),
 minRating:z.number().int().min(40).max(99),
 maxRating:z.number().int().min(40).max(99),
 cost:z.union([z.string().regex(/^\d{5,12}$/),z.number().int()]).transform(v=>BigInt(v)).refine(v=>v>=10000n&&v<=100000000000n,'Fiyat 100 ₺ ile 1 milyar ₺ arasında olmalı'),
 salePct:z.number().int().min(0).max(90),
 saleEndsAt:date,
 startsAt:date,
 endsAt:date,
 dailyLimit:z.number().int().min(1).max(100).nullable(),
 active:z.boolean(),
 featured:z.boolean(),
 sortOrder:z.number().int().min(-1000).max(1000),
 description:z.string().trim().max(160),
}).strict();
const reason=z.string().trim().min(5,'Değişiklik nedeni en az 5 karakter olmalı').max(200);
function check(v:z.infer<typeof fields>){
 if(v.minRating>v.maxRating)return fail('En düşük güç en yüksek güçten büyük olamaz',400);
 if(v.startsAt&&v.endsAt&&v.endsAt<=v.startsAt)return fail('Bitiş, başlangıçtan sonra olmalı',400);
 if(v.salePct>0&&!v.saleEndsAt)return fail('İndirim için bitiş zamanı seç; süresiz indirim fiyatı kalıcı değiştirir, bunun yerine fiyatı düzenle.',400);
 if(v.saleEndsAt&&v.salePct===0)v.saleEndsAt=null;
 return v;
}
const row=(v:z.infer<typeof fields>)=>[v.name,v.tier,v.minRating,v.maxRating,v.cost.toString(),v.salePct,v.saleEndsAt,v.startsAt,v.endsAt,v.dailyLimit,v.active,v.featured,v.sortOrder,v.description];
const plain=(o:OfferRow)=>({...o,cost:String(o.cost)});

router.get('/operations/admin/store',viewer,async(_req,res)=>{
 const [{rows:offers},{rows:stats},{rows:dist}]=await Promise.all([
  pool.query<OfferRow>('SELECT * FROM dynasty.pack_offers ORDER BY featured DESC,sort_order,key'),
  pool.query(`SELECT split_part(sku,':',2) AS key,
    count(*) FILTER (WHERE created_at>now()-interval '24 hours')::int AS day,
    count(*)::int AS week,
    count(DISTINCT company_id)::int AS buyers,
    coalesce(sum((result->>'cost')::bigint),0)::text AS revenue,
    round(avg((result->'card'->>'rating')::numeric),1)::float AS avg_rating
   FROM dynasty.market_orders WHERE sku LIKE 'pack:%' AND created_at>now()-interval '7 days' GROUP BY 1`),
  pool.query(`SELECT split_part(sku,':',2) AS key,(result->'card'->>'rating')::int AS rating,count(*)::int AS n
   FROM dynasty.market_orders WHERE sku LIKE 'pack:%' AND created_at>now()-interval '30 days' GROUP BY 1,2 ORDER BY 1,2`)]);
 const now=new Date();
 res.json({now,offers:offers.map(o=>{const s=offerState(o,now);return {...plain(o),price:s.price.toString(),onSale:s.onSale,status:s.status,odds:odds(o),stats:stats.find(x=>x.key===o.key)??{day:0,week:0,buyers:0,revenue:'0',avg_rating:null},distribution:dist.filter(x=>x.key===o.key).map(x=>({rating:x.rating,n:x.n}))}}),tiers:TIERS});
});
router.post('/operations/admin/store/packs',editor,async(req,res)=>{
 const body=z.object({key:z.string().regex(PACK_KEY,'Anahtar küçük harf, rakam ve _ içermeli (3–32)'),reason}).passthrough().parse(req.body);
 const v=check(fields.parse(Object.fromEntries(Object.entries(req.body).filter(([k])=>k!=='key'&&k!=='reason'))));
 const uid=res.locals.user.id;
 const created=await tx(async c=>{
  const {rows:[o]}=await c.query<OfferRow>('INSERT INTO dynasty.pack_offers(key,name,tier,min_rating,max_rating,cost,sale_pct,sale_ends_at,starts_at,ends_at,daily_limit,active,featured,sort_order,description,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT(key) DO NOTHING RETURNING *',[body.key,...row(v),uid]);
  if(!o)return fail('Bu anahtarla bir paket zaten var');
  await audit(c,uid,'pack_create','pack:'+body.key,body.reason,{after:plain(o)});
  return plain(o);
 });
 res.status(201).json(created);
});
router.post('/operations/admin/store/packs/:key',editor,async(req,res)=>{
 const key=z.string().regex(PACK_KEY).parse(req.params.key),why=reason.parse(req.body?.reason);
 const v=check(fields.parse(Object.fromEntries(Object.entries(req.body).filter(([k])=>k!=='reason'))));
 const uid=res.locals.user.id;
 res.json(await tx(async c=>{
  const {rows:[before]}=await c.query<OfferRow>('SELECT * FROM dynasty.pack_offers WHERE key=$1 FOR UPDATE',[key]);
  if(!before)return fail('Paket bulunamadı',404);
  const {rows:[after]}=await c.query<OfferRow>('UPDATE dynasty.pack_offers SET name=$2,tier=$3,min_rating=$4,max_rating=$5,cost=$6,sale_pct=$7,sale_ends_at=$8,starts_at=$9,ends_at=$10,daily_limit=$11,active=$12,featured=$13,sort_order=$14,description=$15,updated_by=$16,updated_at=now() WHERE key=$1 RETURNING *',[key,...row(v),uid]);
  const changed=Object.fromEntries(Object.keys(after).filter(k=>!['updated_at','updated_by'].includes(k)&&String((before as any)[k]??'')!==String((after as any)[k]??'')).map(k=>[k,{from:(before as any)[k],to:(after as any)[k]}]));
  if(!Object.keys(changed).length)return fail('Değişiklik yok');
  await audit(c,uid,'pack_update','pack:'+key,why,{changed});
  return plain(after);
 }));
});
router.post('/operations/admin/store/packs/:key/sale',editor,async(req,res)=>{
 const key=z.string().regex(PACK_KEY).parse(req.params.key);
 const v=z.object({pct:z.number().int().min(0).max(90),hours:z.number().int().min(1).max(24*14).optional(),reason}).strict().parse(req.body);
 if(v.pct>0&&!v.hours)return fail('İndirim süresi gerekli',400);
 const uid=res.locals.user.id;
 res.json(await tx(async c=>{
  const {rows:[o]}=await c.query<OfferRow>("UPDATE dynasty.pack_offers SET sale_pct=$2,sale_ends_at=CASE WHEN $2=0 THEN NULL ELSE now()+$3::int*interval '1 hour' END,updated_by=$4,updated_at=now() WHERE key=$1 RETURNING *",[key,v.pct,v.hours??0,uid]);
  if(!o)return fail('Paket bulunamadı',404);
  await audit(c,uid,v.pct?'pack_sale_start':'pack_sale_end','pack:'+key,v.reason,{pct:v.pct,hours:v.hours??null,endsAt:o.sale_ends_at});
  return plain(o);
 }));
});
export default router;
