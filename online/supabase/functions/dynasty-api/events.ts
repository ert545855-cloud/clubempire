// Event centre: time-limited events measured with the same real-record metrics as weekly challenges.
// An automatic three-day event is always running; admins can schedule extra ones.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';
import {CHALLENGES} from './challenges.ts';
import {grantXp} from './season-pass.ts';
import {hasAdminRole} from './admin-auth.ts';

export type Tier={need:number;gold:number;cash:string;xp:number};
const EVENT_MS=3*86400000;
/** Rotation of automatic events: metric, title, text and three reward tiers. */
export const AUTO:{metric:string;title:string;description:string;tiers:Tier[]}[]=[
 {metric:'goals',title:'Gol Festivali',description:'Üç gün boyunca resmî maçlarda attığın her gol sayılır.',tiers:[{need:4,gold:10,cash:'250000',xp:15},{need:10,gold:20,cash:'500000',xp:30},{need:18,gold:35,cash:'1000000',xp:50}]},
 {metric:'league_wins',title:'Zafer Haftası',description:'Resmî maçlarda kazandığın her maç sayılır.',tiers:[{need:2,gold:10,cash:'250000',xp:15},{need:4,gold:20,cash:'500000',xp:30},{need:6,gold:35,cash:'1000000',xp:50}]},
 {metric:'training',title:'Kamp Dönemi',description:'Yaptırdığın her antrenman sayılır.',tiers:[{need:4,gold:8,cash:'200000',xp:12},{need:8,gold:16,cash:'400000',xp:25},{need:14,gold:28,cash:'750000',xp:40}]},
 {metric:'friendlies',title:'Dostluk Kupası',description:'Oynadığın her dostluk maçı sayılır.',tiers:[{need:2,gold:8,cash:'200000',xp:12},{need:4,gold:16,cash:'400000',xp:25},{need:7,gold:28,cash:'750000',xp:40}]},
 {metric:'clean_sheet',title:'Duvar Örüyoruz',description:'Gol yemeden kazandığın her resmî maç sayılır.',tiers:[{need:1,gold:10,cash:'250000',xp:15},{need:2,gold:20,cash:'500000',xp:30},{need:4,gold:35,cash:'1000000',xp:50}]},
];
export const METRICS=CHALLENGES.map(c=>c.code);

/** Keeps exactly one automatic event per three-day slot (worker job, idempotent). */
export async function ensureAutoEvent(now=Date.now()){
 const slot=Math.floor(now/EVENT_MS),start=slot*EVENT_MS,e=AUTO[slot%AUTO.length];
 const {rowCount}=await pool.query("INSERT INTO dynasty.game_events(metric,title,description,starts_at,ends_at,tiers,auto) VALUES($1,$2,$3,to_timestamp($4/1000.0),to_timestamp($5/1000.0),$6,true) ON CONFLICT DO NOTHING",[e.metric,e.title,e.description,start,start+EVENT_MS,JSON.stringify(e.tiers)]);
 return rowCount??0;
}
async function progress(c:pg.PoolClient,ev:{metric:string;starts_at:Date;ends_at:Date},companyId:string,userId:string){
 const m=CHALLENGES.find(x=>x.code===ev.metric);if(!m)return 0;
 const football=!!(await c.query("SELECT 1 FROM dynasty.clubs WHERE company_id=$1 AND sport='football'",[companyId])).rowCount;
 return m.progress(c,{company:companyId,user:userId,start:ev.starts_at.toISOString(),end:ev.ends_at.toISOString(),football});
}
async function list(c:pg.PoolClient,companyId:string,userId:string){
 const {rows}=await c.query("SELECT id,metric,title,description,starts_at,ends_at,tiers,auto FROM dynasty.game_events WHERE cancelled_at IS NULL AND ends_at>now()-interval '2 days' AND starts_at<now()+interval '7 days' ORDER BY starts_at LIMIT 12");
 const {rows:claims}=await c.query('SELECT event_id,tier FROM dynasty.event_claims WHERE company_id=$1 AND event_id=ANY($2::uuid[])',[companyId,rows.map(r=>r.id)]);
 const now=Date.now(),out=[];
 for(const ev of rows){const started=ev.starts_at.getTime()<=now,ended=ev.ends_at.getTime()<=now;
  const p=started?await progress(c,ev,companyId,userId):0;
  out.push({...ev,status:ended?'ended':started?'live':'upcoming',progress:p,claimableUntil:new Date(ev.ends_at.getTime()+2*86400000),
   tiers:(ev.tiers as Tier[]).map((t,i)=>({...t,tier:i+1,done:p>=t.need,claimed:claims.some(x=>x.event_id===ev.id&&x.tier===i+1)}))})}
 return {events:out};
}

const router=Router();
router.get('/events',async(_req,res)=>{await ensureAutoEvent();res.json(await tx(async c=>list(c,await company(c,res.locals.user.id),res.locals.user.id)))});
router.post('/events/:id/claim/:tier',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),tier=z.coerce.number().int().min(1).max(5).parse(req.params.tier);z.object({}).strict().parse(req.body??{});
 res.json(await tx(async c=>{
  const co=await company(c,res.locals.user.id);await settle(c,co);
  const {rows:[ev]}=await c.query("SELECT * FROM dynasty.game_events WHERE id=$1 AND cancelled_at IS NULL AND starts_at<=now() AND ends_at>now()-interval '2 days'",[id]);if(!ev)throw new GameError(404,'Etkinlik bulunamadı ya da ödül süresi bitti');
  const t=(ev.tiers as Tier[])[tier-1];if(!t)throw new GameError(404,'Bu basamak yok');
  if(await progress(c,ev,co,res.locals.user.id)<t.need)throw new GameError(409,'Bu basamağa henüz ulaşmadın');
  if(!(await c.query('INSERT INTO dynasty.event_claims(event_id,company_id,tier) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING tier',[id,co,tier])).rowCount)throw new GameError(409,'Bu ödülü aldın');
  if(t.gold)await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[co,t.gold]);
  if(BigInt(t.cash)>0n)await cashMove(c,co,'event_reward',BigInt(t.cash),'event:'+id+':'+tier+':'+co);
  await grantXp(c,co,'event:'+id+':'+tier,t.xp,'event');
  return list(c,co,res.locals.user.id);
 }));
});
const tierInput=z.object({need:z.number().int().min(1).max(1000),gold:z.number().int().min(0).max(200),cash:z.string().regex(/^[0-9]{1,10}$/).refine(v=>BigInt(v)<=10000000n,'En fazla 10.000.000 ₺'),xp:z.number().int().min(0).max(100)}).strict();
export const eventInput=z.object({metric:z.enum(METRICS as [string,...string[]]),title:z.string().trim().min(3).max(60),description:z.string().trim().max(300),startsAt:z.string().datetime(),endsAt:z.string().datetime(),tiers:z.array(tierInput).min(1).max(5)}).strict()
 .refine(v=>Date.parse(v.endsAt)>Date.parse(v.startsAt)&&Date.parse(v.endsAt)-Date.parse(v.startsAt)<=14*86400000,'Etkinlik en fazla 14 gün sürebilir')
 .refine(v=>v.tiers.every((t,i)=>i===0||t.need>v.tiers[i-1].need),'Basamak hedefleri artan sırada olmalı');
/** Admins schedule or cancel events (the operations panel uses these). */
router.post('/admin/events',async(req,res)=>{
 if(!await hasAdminRole(res.locals.user.id))throw new GameError(403,'Yetki yok');
 const v=eventInput.parse(req.body);
 const {rows:[e]}=await pool.query('INSERT INTO dynasty.game_events(metric,title,description,starts_at,ends_at,tiers,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[v.metric,v.title,v.description,v.startsAt,v.endsAt,JSON.stringify(v.tiers),res.locals.user.id]);
 await pool.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason) VALUES($1,$2,$3,$4)',[res.locals.user.id,'event_create',e.id,v.title]);
 res.status(201).json({id:e.id});
});
router.post('/admin/events/:id/cancel',async(req,res)=>{
 if(!await hasAdminRole(res.locals.user.id))throw new GameError(403,'Yetki yok');
 const id=z.string().uuid().parse(req.params.id),v=z.object({reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);
 const r=await pool.query('UPDATE dynasty.game_events SET cancelled_at=now() WHERE id=$1 AND cancelled_at IS NULL AND NOT auto',[id]);if(!r.rowCount)throw new GameError(404,'Etkinlik bulunamadı');
 await pool.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason) VALUES($1,$2,$3,$4)',[res.locals.user.id,'event_cancel',id,v.reason]);
 res.json({ok:true});
});
export default router;
