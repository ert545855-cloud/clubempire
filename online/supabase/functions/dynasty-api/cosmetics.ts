import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {company,GameError} from './sports.ts';
import {ACHIEVEMENTS} from './achievements.ts';

// Appearance items bought with gold (earned from achievements, daily rewards and missions).
// Real money is not involved. Achievement titles are free once the achievement is unlocked.
export type Slot='frame'|'name_color'|'bubble'|'banner';
export type Item={sku:string;slot:Slot;name:string;price:number;requires?:string};
export const COSMETICS:Item[]=[
 {sku:'frame_silver',slot:'frame',name:'Gümüş çerçeve',price:30},
 {sku:'gold_frame',slot:'frame',name:'Altın çerçeve',price:50},
 {sku:'frame_emerald',slot:'frame',name:'Zümrüt çerçeve',price:40},
 {sku:'frame_ruby',slot:'frame',name:'Yakut çerçeve',price:40},
 {sku:'frame_neon',slot:'frame',name:'Neon çerçeve',price:60},
 {sku:'frame_champion',slot:'frame',name:'Şampiyon çerçevesi',price:0,requires:'champion'},
 {sku:'name_gold',slot:'name_color',name:'Altın isim',price:25},
 {sku:'name_ice',slot:'name_color',name:'Buz mavisi isim',price:25},
 {sku:'name_emerald',slot:'name_color',name:'Zümrüt isim',price:25},
 {sku:'name_fire',slot:'name_color',name:'Ateş rengi isim',price:35},
 {sku:'bubble_gold',slot:'bubble',name:'Altın sohbet balonu',price:30},
 {sku:'bubble_emerald',slot:'bubble',name:'Zümrüt sohbet balonu',price:30},
 {sku:'bubble_crimson',slot:'bubble',name:'Bordo sohbet balonu',price:30},
 {sku:'bubble_midnight',slot:'bubble',name:'Gece mavisi balon',price:40},
 {sku:'banner_stadium',slot:'banner',name:'Stadyum ışıkları',price:40},
 {sku:'banner_night',slot:'banner',name:'Gece maçı',price:40},
 {sku:'banner_sunrise',slot:'banner',name:'Gün doğumu',price:40},
 {sku:'banner_marble',slot:'banner',name:'Mermer salon',price:60},
 {sku:'banner_trophy',slot:'banner',name:'Kupa gecesi',price:0,requires:'podium'},
];
export const SLOTS:Slot[]=['frame','name_color','bubble','banner'];

async function owned(c:pg.PoolClient,companyId:string){
 const {rows}=await c.query('SELECT sku FROM dynasty.entitlements WHERE company_id=$1 AND (expires_at IS NULL OR expires_at>now())',[companyId]);
 const {rows:ach}=await c.query('SELECT code FROM dynasty.achievements WHERE company_id=$1',[companyId]);
 const skus=new Set(rows.map(r=>r.sku as string)),codes=new Set(ach.map(r=>r.code as string));
 for(const i of COSMETICS)if(i.requires&&codes.has(i.requires))skus.add(i.sku);
 return {skus,codes};
}
const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const router=Router();
router.get('/cosmetics',async(_req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),{skus,codes}=await owned(c,id);
 const {rows:[lo]}=await c.query('SELECT frame,name_color,bubble,banner,title,title_label,title_tier FROM dynasty.cosmetic_loadouts WHERE company_id=$1',[id]);
 const {rows:[f]}=await c.query('SELECT gold FROM dynasty.company_finances WHERE company_id=$1',[id]);
 return {gold:Number(f.gold),equipped:lo??{frame:null,name_color:null,bubble:null,banner:null,title:null},
  items:COSMETICS.map(i=>({...i,owned:skus.has(i.sku),requires_title:i.requires?ACHIEVEMENTS.find(a=>a.code===i.requires)?.title??null:null})),
  titles:ACHIEVEMENTS.filter(a=>codes.has(a.code)).map(a=>({code:a.code,title:a.title,icon:a.icon,tier:a.tier}))};
})));
router.post('/cosmetics/:sku/buy',async(req,res)=>{
 z.object({}).strict().parse(req.body);
 const item=COSMETICS.find(i=>i.sku===req.params.sku);if(!item)return fail('Ürün bulunamadı',404);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);
  if(item.requires)return fail('Bu ürün satılmıyor; ilgili başarımı açınca kendiliğinden gelir');
  const {skus}=await owned(c,id);if(skus.has(item.sku))return fail('Bu ürün zaten sende');
  const q=await c.query('UPDATE dynasty.company_finances SET gold=gold-$2 WHERE company_id=$1 AND gold>=$2 RETURNING gold',[id,item.price]);
  if(!q.rowCount)return fail('Yeterli altının yok');
  await c.query("INSERT INTO dynasty.shop_orders(company_id,sku,gold) VALUES($1,$2,$3)",[id,item.sku,item.price]);
  await c.query('INSERT INTO dynasty.entitlements(company_id,sku,expires_at) VALUES($1,$2,NULL) ON CONFLICT(company_id,sku) DO UPDATE SET expires_at=NULL',[id,item.sku]);
  await c.query(`INSERT INTO dynasty.cosmetic_loadouts(company_id,${item.slot}) VALUES($1,$2) ON CONFLICT(company_id) DO UPDATE SET ${item.slot}=excluded.${item.slot}`,[id,item.sku]);
  return {ok:true,gold:Number(q.rows[0].gold),equipped:item.sku};
 }));
});
router.post('/cosmetics/equip',async(req,res)=>{
 const v=z.object({slot:z.enum(['frame','name_color','bubble','banner','title']),value:z.string().max(40).nullable()}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),{skus,codes}=await owned(c,id);
  if(v.value!==null){
   if(v.slot==='title'){if(!codes.has(v.value))return fail('Bu unvanın başarımını henüz açmadın',400)}
   else{const item=COSMETICS.find(i=>i.sku===v.value&&i.slot===v.slot);if(!item)return fail('Bu ürün bu yuvaya takılamaz',400);if(!skus.has(item.sku))return fail('Önce ürünü almalısın',400)}
  }
  if(v.slot==='title'){const a=v.value?ACHIEVEMENTS.find(x=>x.code===v.value):null;
   await c.query('INSERT INTO dynasty.cosmetic_loadouts(company_id,title,title_label,title_tier) VALUES($1,$2,$3,$4) ON CONFLICT(company_id) DO UPDATE SET title=excluded.title,title_label=excluded.title_label,title_tier=excluded.title_tier',[id,v.value,a?a.icon+' '+a.title:null,a?.tier??null])}
  else await c.query(`INSERT INTO dynasty.cosmetic_loadouts(company_id,${v.slot}) VALUES($1,$2) ON CONFLICT(company_id) DO UPDATE SET ${v.slot}=excluded.${v.slot}`,[id,v.value]);
  const {rows:[lo]}=await c.query('SELECT frame,name_color,bubble,banner,title,title_label,title_tier FROM dynasty.cosmetic_loadouts WHERE company_id=$1',[id]);
  return {equipped:lo};
 }));
});
export default router;
