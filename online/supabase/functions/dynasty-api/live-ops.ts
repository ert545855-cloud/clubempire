// Live operations for the admin panel: announcements, moderation centre, economy centre and events.
// Every write is permission-checked on the server and written to admin_audit with a reason.
import {Router,type Request,type Response,type NextFunction} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {GameError} from './sports.ts';
import {can,type Permission} from './admin-auth.ts';
import {audit} from './admin.ts';
import {eventInput} from './events.ts';
import {communityChanged} from './community-events.ts';

const fail=(m:string,s=409):never=>{throw new GameError(s,m)};
const need=(perm:Permission)=>async(_req:Request,res:Response,next:NextFunction)=>{if(!await can(res.locals.user.id,perm))return fail('Bu işlem için yetkin yok',403);next()};
const reason=z.string().trim().min(5).max(200);
const router=Router();
export const NOTIFY_COOLDOWN_MIN=60;

// ---------- announcements (players) ----------
router.get('/announcements',async(_req,res)=>{
 const {rows}=await pool.query(`SELECT a.id,a.title,a.body,a.kind,a.pinned,a.starts_at,a.ends_at FROM dynasty.announcements a
  WHERE a.cancelled_at IS NULL AND a.starts_at<=now() AND a.ends_at>now() AND (a.pinned OR NOT EXISTS(SELECT 1 FROM dynasty.announcement_reads r WHERE r.announcement_id=a.id AND r.user_id=$1))
  ORDER BY a.pinned DESC,a.starts_at DESC LIMIT 5`,[res.locals.user.id]);
 res.json({announcements:rows});
});
router.post('/announcements/:id/read',async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id);z.object({}).strict().parse(req.body??{});
 await pool.query('INSERT INTO dynasty.announcement_reads(announcement_id,user_id) SELECT id,$2 FROM dynasty.announcements WHERE id=$1 ON CONFLICT DO NOTHING',[id,res.locals.user.id]);
 res.json({ok:true});
});

// ---------- announcements (panel) ----------
const A='/operations/admin';
router.get(A+'/announcements',need('view'),async(_req,res)=>{
 const {rows}=await pool.query(`SELECT a.*,p.username AS author,(SELECT count(*)::int FROM dynasty.announcement_reads r WHERE r.announcement_id=a.id) AS reads,
  CASE WHEN a.cancelled_at IS NOT NULL THEN 'cancelled' WHEN a.ends_at<=now() THEN 'ended' WHEN a.starts_at>now() THEN 'scheduled' ELSE 'live' END AS status
  FROM dynasty.announcements a LEFT JOIN dynasty.user_profiles p ON p.user_id=a.created_by ORDER BY a.created_at DESC LIMIT 50`);
 res.json({announcements:rows,notifyCooldownMinutes:NOTIFY_COOLDOWN_MIN});
});
const announcementInput=z.object({title:z.string().trim().min(3).max(80),body:z.string().trim().min(3).max(1000),kind:z.enum(['info','event','update','maintenance']).default('info'),
 pinned:z.boolean().default(false),notify:z.boolean().default(false),startsAt:z.string().datetime().optional(),endsAt:z.string().datetime(),reason}).strict()
 .refine(v=>Date.parse(v.endsAt)>Math.max(Date.now(),v.startsAt?Date.parse(v.startsAt):0),'Bitiş zamanı gelecekte ve başlangıçtan sonra olmalı')
 .refine(v=>Date.parse(v.endsAt)-(v.startsAt?Date.parse(v.startsAt):Date.now())<=60*86400000,'Duyuru en fazla 60 gün yayında kalabilir');
router.post(A+'/announcements',need('content.publish'),async(req,res)=>{
 const v=announcementInput.parse(req.body),uid=res.locals.user.id;
 const out=await tx(async c=>{
  if(v.notify){await c.query("SELECT pg_advisory_xact_lock(hashtext('announcement-notify'))");
   if((await c.query("SELECT 1 FROM dynasty.announcements WHERE notified AND created_at>now()-$1::int*interval '1 minute'",[NOTIFY_COOLDOWN_MIN])).rowCount)fail('Herkese bildirim saatte en fazla bir kez gönderilebilir');}
  const {rows:[a]}=await c.query('INSERT INTO dynasty.announcements(title,body,kind,pinned,notified,starts_at,ends_at,created_by) VALUES($1,$2,$3,$4,$5,coalesce($6::timestamptz,now()),$7,$8) RETURNING id,starts_at',[v.title,v.body,v.kind,v.pinned,v.notify,v.startsAt??null,v.endsAt,uid]);
  let sent=0;
  if(v.notify){const r=await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) SELECT u.id,'announcement',$1 FROM dynasty.users u JOIN dynasty.companies co ON co.owner_id=u.id WHERE NOT u.suspended",['📣 '+v.title+' · '+v.body.slice(0,180)]);sent=r.rowCount??0}
  await audit(c,uid,'announcement_create',a.id,v.reason,{title:v.title,kind:v.kind,pinned:v.pinned,notified:sent});
  return {id:a.id,notified:sent};
 });
 res.status(201).json(out);
});
router.post(A+'/announcements/:id/cancel',need('content.publish'),async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),v=z.object({reason}).strict().parse(req.body);
 await tx(async c=>{if(!(await c.query('UPDATE dynasty.announcements SET cancelled_at=now() WHERE id=$1 AND cancelled_at IS NULL',[id])).rowCount)fail('Duyuru bulunamadı',404);await audit(c,res.locals.user.id,'announcement_cancel',id,v.reason)});
 res.json({ok:true});
});

// ---------- moderation centre ----------
router.get(A+'/moderation',need('view'),async(_req,res)=>{
 const {rows:community}=await pool.query(`SELECT r.entry_id,count(*)::int AS reports,string_agg(DISTINCT r.reason,' · ') AS reasons,min(r.created_at) AS first_at,e.body,e.kind,e.room_code,e.author_id,p.username
  FROM dynasty.community_reports r JOIN dynasty.community_entries e ON e.id=r.entry_id LEFT JOIN dynasty.user_profiles p ON p.user_id=e.author_id WHERE r.status='pending' GROUP BY r.entry_id,e.id,p.username ORDER BY count(*) DESC,min(r.created_at) LIMIT 100`);
 const {rows:news}=await pool.query(`SELECT r.comment_id,count(*)::int AS reports,string_agg(DISTINCT r.reason,' · ') AS reasons,min(r.created_at) AS first_at,c.body,c.author_id,p.username
  FROM dynasty.news_comment_reports r JOIN dynasty.news_comments c ON c.id=r.comment_id LEFT JOIN dynasty.user_profiles p ON p.user_id=c.author_id WHERE r.resolved_at IS NULL GROUP BY r.comment_id,c.id,p.username ORDER BY count(*) DESC,min(r.created_at) LIMIT 100`);
 const {rows:alliances}=await pool.query(`SELECT a.id,a.name,a.tag,a.description,a.open,a.created_at,count(m.company_id)::int AS members,(SELECT co.name FROM dynasty.alliance_members l JOIN dynasty.companies co ON co.id=l.company_id WHERE l.alliance_id=a.id AND l.role='leader') AS leader
  FROM dynasty.alliances a LEFT JOIN dynasty.alliance_members m ON m.alliance_id=a.id GROUP BY a.id ORDER BY a.created_at DESC LIMIT 200`);
 const {rows:log}=await pool.query(`SELECT a.action,a.target,a.reason,a.created_at,p.username FROM dynasty.admin_audit a LEFT JOIN dynasty.user_profiles p ON p.user_id=a.admin_id WHERE a.action LIKE 'moderation_%' ORDER BY a.created_at DESC LIMIT 30`);
 res.json({community,news,alliances,log});
});
router.post(A+'/moderation/community/:id',need('community.moderate'),async(req,res)=>{
 const entry=z.coerce.number().int().positive().parse(req.params.id),v=z.object({action:z.enum(['hide','dismiss']),reason}).strict().parse(req.body),uid=res.locals.user.id;
 const e=await tx(async c=>{
  const {rows:[e]}=await c.query('SELECT kind,room_code FROM dynasty.community_entries WHERE id=$1 FOR UPDATE',[entry]);if(!e)fail('İçerik bulunamadı',404);
  if(!(await c.query("UPDATE dynasty.community_reports SET status=$2 WHERE entry_id=$1 AND status='pending'",[entry,v.action==='hide'?'resolved':'dismissed'])).rowCount)fail('Bekleyen şikâyet yok',404);
  if(v.action==='hide')await c.query('UPDATE dynasty.community_entries SET hidden_at=clock_timestamp() WHERE id=$1',[entry]);
  await c.query('INSERT INTO dynasty.community_moderation_log(moderator_id,entry_id,action) VALUES($1,$2,$3)',[uid,entry,v.action]);
  await audit(c,uid,'moderation_'+v.action,'community:'+entry,v.reason);return e;
 });
 communityChanged(e.kind==='chat'?'room':'feed',e.room_code);res.json({ok:true});
});
router.post(A+'/moderation/news/:id',need('community.moderate'),async(req,res)=>{
 const id=z.coerce.number().int().positive().parse(req.params.id),v=z.object({action:z.enum(['hide','dismiss']),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  if(!(await c.query('UPDATE dynasty.news_comment_reports SET resolved_at=now() WHERE comment_id=$1 AND resolved_at IS NULL',[id])).rowCount)fail('Bekleyen şikâyet yok',404);
  if(v.action==='hide')await c.query('UPDATE dynasty.news_comments SET hidden=true WHERE id=$1',[id]);
  await audit(c,uid,'moderation_'+v.action,'news_comment:'+id,v.reason);
 });
 res.json({ok:true});
});
router.post(A+'/moderation/alliances/:id',need('community.moderate'),async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),uid=res.locals.user.id;
 const v=z.discriminatedUnion('action',[
  z.object({action:z.literal('rename'),name:z.string().trim().min(3).max(32),tag:z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,4}$/),reason}).strict(),
  z.object({action:z.literal('clear_description'),reason}).strict(),
  z.object({action:z.literal('disband'),reason}).strict()]).parse(req.body);
 await tx(async c=>{
  const {rows:[a]}=await c.query('SELECT * FROM dynasty.alliances WHERE id=$1 FOR UPDATE',[id]);if(!a)fail('İttifak bulunamadı',404);
  const {rows:members}=await c.query('SELECT co.owner_id FROM dynasty.alliance_members m JOIN dynasty.companies co ON co.id=m.company_id WHERE m.alliance_id=$1',[id]);
  const tell=(body:string)=>Promise.all(members.map(m=>c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'alliance',$2)",[m.owner_id,body])));
  if(v.action==='rename'){
   if((await c.query('SELECT 1 FROM dynasty.alliances WHERE id<>$1 AND (lower(name)=lower($2) OR tag=$3)',[id,v.name,v.tag])).rowCount)fail('Bu isim ya da kısaltma kullanılıyor');
   await c.query('UPDATE dynasty.alliances SET name=$2,tag=$3 WHERE id=$1',[id,v.name,v.tag]);
   await c.query('INSERT INTO dynasty.alliance_log(alliance_id,body) VALUES($1,$2)',[id,'Yönetim ittifakın adını "'+v.name+'" ['+v.tag+'] olarak değiştirdi.']);
   await tell('İttifakının adı topluluk kuralları nedeniyle "'+v.name+'" olarak değiştirildi.');
  }else if(v.action==='clear_description'){
   await c.query("UPDATE dynasty.alliances SET description='' WHERE id=$1",[id]);
   await c.query('INSERT INTO dynasty.alliance_log(alliance_id,body) VALUES($1,$2)',[id,'Yönetim ittifak tanıtımını kaldırdı.']);
  }else{
   await tell('"'+a.name+'" ittifakı topluluk kuralları nedeniyle yönetim tarafından dağıtıldı.');
   await c.query('DELETE FROM dynasty.alliances WHERE id=$1',[id]);
  }
  await audit(c,uid,'moderation_alliance_'+v.action,'alliance:'+id,v.reason,{before:{name:a.name,tag:a.tag},after:v.action==='rename'?{name:v.name,tag:v.tag}:undefined});
 });
 res.json({ok:true});
});

// ---------- economy centre ----------
router.get(A+'/economy',need('view'),async(req,res)=>{
 const days=z.coerce.number().int().refine(d=>[1,7,30,90].includes(d)).default(7).parse(req.query.days);
 const since=`now()-${days}*interval '1 day'`;
 const {rows:[totals]}=await pool.query(`SELECT count(*)::int AS companies,coalesce(sum(cash),0)::text AS cash,coalesce(sum(gold),0)::text AS gold,coalesce(sum(debt),0)::text AS debt,
  (SELECT coalesce(sum(amount),0)::text FROM dynasty.financial_ledger WHERE created_at>=${since}) AS net_flow FROM dynasty.company_finances`);
 const {rows:flows}=await pool.query(`SELECT kind,coalesce(sum(amount) FILTER(WHERE amount>0),0)::text AS inflow,coalesce(-sum(amount) FILTER(WHERE amount<0),0)::text AS outflow,count(*)::int AS moves
  FROM dynasty.financial_ledger WHERE created_at>=${since} GROUP BY kind ORDER BY abs(sum(amount)) DESC LIMIT 40`);
 const {rows:daily}=await pool.query(`SELECT to_char(date_trunc('day',created_at),'YYYY-MM-DD') AS day,coalesce(sum(amount) FILTER(WHERE amount>0),0)::text AS inflow,coalesce(-sum(amount) FILTER(WHERE amount<0),0)::text AS outflow
  FROM dynasty.financial_ledger WHERE created_at>=${since} GROUP BY 1 ORDER BY 1`);
 const {rows:gold}=await pool.query(`SELECT split_part(code,':',1) AS source,sum(gold)::int AS gold,count(*)::int AS claims FROM dynasty.reward_claims WHERE claimed_at>=${since} GROUP BY 1 ORDER BY 2 DESC`);
 const {rows:richest}=await pool.query(`SELECT co.id,co.name,p.username,f.cash::text,f.gold,f.debt::text FROM dynasty.company_finances f JOIN dynasty.companies co ON co.id=f.company_id LEFT JOIN dynasty.user_profiles p ON p.user_id=co.owner_id ORDER BY f.cash DESC LIMIT 10`);
 const {rows:[live]}=await pool.query(`SELECT (SELECT count(*)::int FROM dynasty.alliances) AS alliances,(SELECT count(*)::int FROM dynasty.alliance_members) AS alliance_members,
  (SELECT count(*)::int FROM dynasty.pass_claims WHERE claimed_at>=${since} AND track='free') AS pass_free,(SELECT count(*)::int FROM dynasty.pass_claims WHERE claimed_at>=${since} AND track='premium') AS pass_premium,
  (SELECT count(*)::int FROM dynasty.entitlements WHERE sku='season_pass' AND expires_at>now()) AS pass_active,(SELECT count(*)::int FROM dynasty.event_claims WHERE claimed_at>=${since}) AS event_claims`);
 const {rows:events}=await pool.query(`SELECT e.id,e.metric,e.title,e.description,e.starts_at,e.ends_at,e.auto,e.cancelled_at,e.tiers,(SELECT count(*)::int FROM dynasty.event_claims x WHERE x.event_id=e.id) AS claims,(SELECT count(DISTINCT company_id)::int FROM dynasty.event_claims x WHERE x.event_id=e.id) AS players
  FROM dynasty.game_events e WHERE e.ends_at>now()-interval '30 days' ORDER BY e.starts_at DESC LIMIT 40`);
 res.json({days,totals,flows,daily,gold,richest,live,events,generatedAt:new Date()});
});
router.post(A+'/events',need('content.publish'),async(req,res)=>{
 const {reason:why,...rest}=z.object({reason}).passthrough().parse(req.body);const v=eventInput.parse(rest),uid=res.locals.user.id;
 const id=await tx(async c=>{const {rows:[e]}=await c.query('INSERT INTO dynasty.game_events(metric,title,description,starts_at,ends_at,tiers,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[v.metric,v.title,v.description,v.startsAt,v.endsAt,JSON.stringify(v.tiers),uid]);
  await audit(c,uid,'event_create',e.id,why,{metric:v.metric,title:v.title,tiers:v.tiers});return e.id});
 res.status(201).json({id});
});
router.post(A+'/events/:id/cancel',need('content.publish'),async(req,res)=>{
 const id=z.string().uuid().parse(req.params.id),v=z.object({reason}).strict().parse(req.body);
 await tx(async c=>{if(!(await c.query('UPDATE dynasty.game_events SET cancelled_at=now() WHERE id=$1 AND cancelled_at IS NULL AND NOT auto',[id])).rowCount)fail('Etkinlik bulunamadı ya da otomatik etkinlik',404);await audit(c,res.locals.user.id,'event_cancel',id,v.reason)});
 res.json({ok:true});
});
export {router as liveOpsRouter};
export default router;
