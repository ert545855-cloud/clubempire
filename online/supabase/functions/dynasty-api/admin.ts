// Live operations centre API: dashboard metrics, CSV export, global search, user management,
// admin roles, athlete editing / bulk creation / import / archive and the development tracker.
// Every route checks the caller's server-side role; every change is written to admin_audit in the same transaction.
import {Router,type Request,type Response,type NextFunction} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {cashMove,GameError,rates} from './sports.ts';
import {SPORTS,RULES,uniqueName} from './game-rules.ts';
import {ADMIN_ROLES,ROLE_LABELS,adminRole,can,permissionsOf,type AdminRole,type Permission} from './admin-auth.ts';
import {ROADMAP} from './admin-roadmap.ts';

const router=Router();
const uuid=z.string().uuid();
const reason=z.string().trim().min(5).max(200);
const fail=(message:string,status=400):never=>{throw new GameError(status,message)};
const INTERNAL="dynasty-internal-ai-%@example.invalid";
/** Limits for a single manual grant; larger moves need several audited steps (and stand out in the log). */
export const GRANT_LIMITS={gold:5000,cash:10_000_000_00n};

router.use('/operations/admin',async(_req,res,next)=>{const role=await adminRole(res.locals.user.id);if(!role)return fail('Sistem yöneticisi yetkisi gerekli',403);res.locals.adminRole=role;next()});
const need=(perm:Permission)=>async(_req:Request,res:Response,next:NextFunction)=>{if(!await can(res.locals.user.id,perm))return fail('Bu işlem için yetkin yok',403);next()};
export const audit=(c:pg.PoolClient,uid:string,action:string,target:string,why:string,details?:object)=>c.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason,details) VALUES($1,$2,$3,$4,$5)',[uid,action,target,why.slice(0,200),details?JSON.stringify(details):null]);

router.get('/operations/admin/me',async(_req,res)=>{
 const role=res.locals.adminRole as AdminRole,{rows:[p]}=await pool.query('SELECT username FROM dynasty.user_profiles WHERE user_id=$1',[res.locals.user.id]);
 res.json({userId:res.locals.user.id,username:p?.username??null,role,roleLabel:ROLE_LABELS[role],permissions:permissionsOf(role)});
});


 // OTA release controls: server-held GitHub credential only; browser cannot specify a repo, ref, workflow or URL.
const OTA_ROOT='https://api.github.com/repos/ert545855-cloud/clubempire';
const OTA_WORKFLOW='dynasty-ota.yml';
const OTA_INPUT=z.object({operation:z.enum(['preview','promote','rollback']),reason,confirm:z.literal(true),runId:z.string().regex(/^[1-9][0-9]{0,19}$/).optional()}).strict();
const otaToken=()=>process.env.DYNASTY_GITHUB_OTA_TOKEN?.trim()||'';
async function otaGithub(path:string,body?:object){
 const token=otaToken();if(!token)return fail('OTA GitHub bağlantısı henüz yapılandırılmadı.',503);
 let response:globalThis.Response;try{response=await fetch(OTA_ROOT+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});}catch{return fail('GitHub yayın servisine ulaşılamadı.',502)}
 if(!response.ok)return fail('GitHub yayın işlemi başarısız ('+response.status+').',502);
 return response.status===204?null:await response.json();
}
type OtaRun={id:number;display_title:string;status:string;conclusion:string|null;created_at:string;head_sha:string;head_branch:string;event:string;path?:string};
const otaOperation=(run:OtaRun)=>/^OTA (preview|promote|rollback)$/.exec(run.display_title||'')?.[1]||'';
async function otaRuns():Promise<OtaRun[]>{const d=await otaGithub('/actions/workflows/'+OTA_WORKFLOW+'/runs?per_page=30&branch=main');return (d?.workflow_runs||[]).filter((r:OtaRun)=>r.head_branch==='main'&&r.event==='workflow_dispatch'&&otaOperation(r))}
router.get('/operations/admin/updates',need('team.manage'),async(_req,res)=>{
 if(!otaToken())return res.json({configured:false,runs:[]});
 const runs=await otaRuns();return res.json({configured:true,runs:runs.map(r=>({id:r.id,operation:otaOperation(r),status:r.status,conclusion:r.conclusion,createdAt:r.created_at,sha:r.head_sha,url:'https://github.com/ert545855-cloud/clubempire/actions/runs/'+r.id}))});
});
router.post('/operations/admin/updates',need('team.manage'),async(req,res)=>{
 const v=OTA_INPUT.parse(req.body);if((v.operation==='preview')!==(!v.runId))return fail('Geçersiz referans yayın işi.');
 const runs=await otaRuns();if(runs.some(r=>r.status!=='completed'))return fail('Başka bir OTA yayını devam ediyor.',409);
 if(v.runId){
  const run:OtaRun=await otaGithub('/actions/runs/'+v.runId);
  const expected=v.operation==='promote'?'preview':'promote';
  if(run.head_branch!=='main'||run.event!=='workflow_dispatch'||run.path?.split('@')[0]!=='.github/workflows/'+OTA_WORKFLOW||run.status!=='completed'||run.conclusion!=='success'||otaOperation(run)!==expected)return fail('Başarılı ve uygun OTA işi seçilmeli.');
 }
 const uid=res.locals.user.id;
 await tx(c=>audit(c,uid,'ota_request','ota:'+v.operation,v.reason,{runId:v.runId??null}));
 await otaGithub('/actions/workflows/'+OTA_WORKFLOW+'/dispatches',{ref:'main',inputs:{operation:v.operation,source_run:v.runId??'',note:v.reason}});
 return res.status(202).json({accepted:true,operation:v.operation});
});

// ---------- Dashboard ----------
const range=z.object({from:z.string().date().optional(),to:z.string().date().optional()}).strict();
function window(q:unknown){const v=range.parse(q),to=v.to?new Date(v.to+'T23:59:59.999Z'):new Date(),from=v.from?new Date(v.from+'T00:00:00Z'):new Date(to.getTime()-29*864e5);if(from>to||to.getTime()-from.getTime()>366*864e5)fail('Tarih aralığı en fazla bir yıl olabilir');return {from,to}}
async function dashboard(from:Date,to:Date){
 const p=[from.toISOString(),to.toISOString()];
 const {rows:[m]}=await pool.query(`SELECT
  (SELECT count(*)::int FROM dynasty.users WHERE email NOT LIKE '${INTERNAL}') AS users_total,
  (SELECT count(*)::int FROM dynasty.users WHERE email NOT LIKE '${INTERNAL}' AND created_at BETWEEN $1 AND $2) AS users_new,
  (SELECT count(*)::int FROM dynasty.users WHERE suspended) AS users_suspended,
  (SELECT count(*)::int FROM dynasty.users WHERE last_seen_at>now()-interval '5 minutes' AND email NOT LIKE '${INTERNAL}') AS online,
  (SELECT count(DISTINCT user_id)::int FROM dynasty.user_activity WHERE day=current_date) AS dau,
  (SELECT count(DISTINCT user_id)::int FROM dynasty.user_activity WHERE day>current_date-7) AS wau,
  (SELECT count(DISTINCT user_id)::int FROM dynasty.user_activity WHERE day>current_date-30) AS mau,
  (SELECT count(*)::int FROM dynasty.users u WHERE email NOT LIKE '${INTERNAL}' AND created_at<now()-interval '14 days' AND (last_seen_at IS NULL OR last_seen_at<now()-interval '14 days')) AS churned,
  (SELECT count(*)::int FROM dynasty.users u WHERE email NOT LIKE '${INTERNAL}' AND created_at<now()-interval '14 days') AS churn_base,
  (SELECT count(*)::int FROM dynasty.clubs WHERE ai_strength IS NULL) AS clubs_active,
  (SELECT count(*)::int FROM dynasty.clubs WHERE ai_strength IS NOT NULL) AS clubs_ai,
  (SELECT count(*)::int FROM dynasty.athletes WHERE retired_at IS NULL) AS athletes,
  (SELECT count(*)::int FROM dynasty.athletes WHERE club_id IS NULL AND free_agent_sport IS NOT NULL AND retired_at IS NULL) AS free_agents,
  (SELECT count(*)::int FROM dynasty.matches WHERE status='live') AS matches_live,
  (SELECT count(*)::int FROM dynasty.matches WHERE status='finished' AND scheduled_at BETWEEN $1 AND $2) AS matches_finished,
  (SELECT count(*)::int FROM dynasty.transfers WHERE created_at BETWEEN $1 AND $2) AS transfers,
  (SELECT coalesce(sum(price),0)::text FROM dynasty.transfers WHERE created_at BETWEEN $1 AND $2) AS transfer_volume,
  (SELECT count(*)::int FROM dynasty.market_orders WHERE created_at BETWEEN $1 AND $2) AS packs_opened,
  (SELECT count(*)::int FROM dynasty.shop_orders WHERE created_at BETWEEN $1 AND $2) AS shop_orders,
  (SELECT coalesce(sum(dynasty.projected_cash(f,now())),0)::text FROM dynasty.company_finances f) AS cash_total,
  (SELECT coalesce(sum(gold),0)::text FROM dynasty.company_finances) AS gold_total,
  (SELECT coalesce(sum(debt),0)::text FROM dynasty.company_finances) AS debt_total,
  (SELECT count(*)::int FROM dynasty.community_reports WHERE status='pending')+(SELECT count(*)::int FROM dynasty.voice_reports WHERE resolved_at IS NULL) AS reports_pending,
  (SELECT count(*)::int FROM dynasty.portrait_jobs WHERE status IN ('pending','running')) AS portrait_queue,
  (SELECT count(*)::int FROM dynasty.portrait_jobs WHERE status='failed') AS portrait_failed,
  (SELECT count(*)::int FROM dynasty.league_sanctions WHERE status='pending') AS sanctions_pending,
  (SELECT count(*)::int FROM dynasty.user_flags) AS flagged`,p);
 const {rows:bySport}=await pool.query("SELECT sport,count(*) FILTER(WHERE ai_strength IS NULL)::int AS players,count(*) FILTER(WHERE ai_strength IS NOT NULL)::int AS ai FROM dynasty.clubs GROUP BY sport ORDER BY sport");
 const {rows:daily}=await pool.query(`SELECT d::date::text AS day,
  (SELECT count(*)::int FROM dynasty.users u WHERE u.created_at>=d AND u.created_at<d+interval '1 day' AND u.email NOT LIKE '${INTERNAL}') AS signups,
  (SELECT count(*)::int FROM dynasty.user_activity a WHERE a.day=d::date) AS active,
  (SELECT count(*)::int FROM dynasty.transfers t WHERE t.created_at>=d AND t.created_at<d+interval '1 day') AS transfers,
  (SELECT count(*)::int FROM dynasty.matches x WHERE x.status='finished' AND x.scheduled_at>=d AND x.scheduled_at<d+interval '1 day') AS matches
  FROM generate_series(date_trunc('day',$1::timestamptz),date_trunc('day',$2::timestamptz),interval '1 day') d ORDER BY d`,p);
 // worker_state exists only on the Supabase deployment (worker-setup.sql).
 const worker=(await pool.query("SELECT last_started_at,last_error,lease_until FROM dynasty.worker_state WHERE id=1").catch(()=>({rows:[]}))).rows[0]??null;
 return {from:from.toISOString(),to:to.toISOString(),metrics:m,bySport,daily,worker,generatedAt:new Date().toISOString()};
}
router.get('/operations/admin/dashboard',async(req,res)=>{const {from,to}=window(req.query);res.json(await dashboard(from,to))});
export const csvCell=(v:unknown)=>{const s=v===null||v===undefined?'':String(v);return /^[=+\-@\t\r]/.test(s)?"'"+s:/[",\n;]/.test(s)?'"'+s.replaceAll('"','""')+'"':s};
router.get('/operations/admin/dashboard.csv',need('export'),async(req,res)=>{
 const {from,to}=window(req.query),d=await dashboard(from,to);
 const lines=[['Gösterge','Değer'],...Object.entries(d.metrics),[],['Gün','Yeni kayıt','Aktif oyuncu','Transfer','Biten maç'],...d.daily.map(r=>[r.day,r.signups,r.active,r.transfers,r.matches])];
 await tx(c=>audit(c,res.locals.user.id,'report_export','dashboard','Kontrol merkezi raporu dışa aktarıldı',{from:d.from,to:d.to}));
 res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="sports-dynasty-${d.from.slice(0,10)}-${d.to.slice(0,10)}.csv"`);
 res.send('\ufeff'+lines.map(l=>l.map(csvCell).join(';')).join('\r\n'));
});

// ---------- Global search ----------
router.get('/operations/admin/search',async(req,res)=>{
 const q=z.object({q:z.string().trim().min(2).max(60)}).strict().parse(req.query).q;
 const [users,clubs,athletes]=await Promise.all([
  pool.query(`SELECT u.id,p.username,co.name AS company,u.suspended FROM dynasty.users u LEFT JOIN dynasty.user_profiles p ON p.user_id=u.id LEFT JOIN dynasty.companies co ON co.owner_id=u.id WHERE u.email NOT LIKE '${INTERNAL}' AND (p.username ILIKE '%'||$1||'%' OR co.name ILIKE '%'||$1||'%' OR u.id::text=$1) ORDER BY p.username LIMIT 8`,[q]),
  pool.query("SELECT cl.id,cl.name,cl.sport,cl.ai_strength IS NOT NULL AS ai FROM dynasty.clubs cl WHERE cl.name ILIKE '%'||$1||'%' ORDER BY (cl.ai_strength IS NULL) DESC,cl.name LIMIT 8",[q]),
  pool.query("SELECT a.id,a.name,a.rating,a.position,coalesce(cl.sport,a.free_agent_sport) AS sport,cl.name AS club FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE a.name ILIKE '%'||$1||'%' AND a.retired_at IS NULL ORDER BY a.rating DESC LIMIT 8",[q]),
 ]);
 res.json({users:users.rows,clubs:clubs.rows,athletes:athletes.rows});
});

// ---------- Users ----------
router.get('/operations/admin/users',async(req,res)=>{
 const v=z.object({q:z.string().trim().max(60).optional(),status:z.enum(['all','online','suspended','flagged','new']).default('all'),page:z.coerce.number().int().min(0).max(500).default(0)}).strict().parse(req.query);
 const {rows}=await pool.query(`SELECT u.id,p.username,p.country,co.name AS company,co.verified,u.created_at,u.last_seen_at,u.suspended,u.suspended_until,
  u.last_seen_at>now()-interval '5 minutes' AS online,f.gold::text,dynasty.projected_cash(f,now())::text AS cash,(SELECT count(*)::int FROM dynasty.clubs cl WHERE cl.company_id=co.id) AS clubs,
  (uf.user_id IS NOT NULL) AS flagged,r.role AS admin_role
  FROM dynasty.users u LEFT JOIN dynasty.user_profiles p ON p.user_id=u.id LEFT JOIN dynasty.companies co ON co.owner_id=u.id LEFT JOIN dynasty.company_finances f ON f.company_id=co.id
  LEFT JOIN dynasty.user_flags uf ON uf.user_id=u.id LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id
  WHERE u.email NOT LIKE '${INTERNAL}' AND ($1::text IS NULL OR p.username ILIKE '%'||$1||'%' OR co.name ILIKE '%'||$1||'%')
   AND CASE $2 WHEN 'online' THEN u.last_seen_at>now()-interval '5 minutes' WHEN 'suspended' THEN u.suspended WHEN 'flagged' THEN uf.user_id IS NOT NULL WHEN 'new' THEN u.created_at>now()-interval '7 days' ELSE true END
  ORDER BY u.created_at DESC LIMIT 50 OFFSET $3`,[v.q||null,v.status,v.page*50]);
 res.json({users:rows,page:v.page,hasMore:rows.length===50});
});
router.get('/operations/admin/users/:id',async(req,res)=>{
 const id=uuid.parse(req.params.id);
 const {rows:[u]}=await pool.query(`SELECT u.id,u.created_at,u.last_seen_at,u.suspended,u.suspended_until,u.last_seen_at>now()-interval '5 minutes' AS online,p.username,p.ceo_name,p.country,p.ceo_level,
  co.id AS company_id,co.name AS company,co.level,co.reputation,co.fans::text,co.verified,f.gold::text,dynasty.projected_cash(f,now())::text AS cash,f.debt::text,
  uf.note AS flag_note,uf.created_at AS flagged_at,r.role AS admin_role,(SELECT count(DISTINCT day)::int FROM dynasty.user_activity a WHERE a.user_id=u.id AND a.day>current_date-30) AS active_days
  FROM dynasty.users u LEFT JOIN dynasty.user_profiles p ON p.user_id=u.id LEFT JOIN dynasty.companies co ON co.owner_id=u.id LEFT JOIN dynasty.company_finances f ON f.company_id=co.id
  LEFT JOIN dynasty.user_flags uf ON uf.user_id=u.id LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id WHERE u.id=$1 AND u.email NOT LIKE '${INTERNAL}'`,[id]);
 if(!u)return fail('Kullanıcı bulunamadı',404);
 const co=u.company_id;
 const [clubs,purchases,transfers,achievements,ledger,log]=await Promise.all([
  pool.query('SELECT cl.id,cl.name,cl.sport,cl.division,(SELECT count(*)::int FROM dynasty.athletes a WHERE a.club_id=cl.id) AS squad FROM dynasty.clubs cl WHERE cl.company_id=$1 ORDER BY cl.sport',[co]),
  pool.query("SELECT sku,gold,created_at FROM dynasty.shop_orders WHERE company_id=$1 UNION ALL SELECT sku,NULL,created_at FROM dynasty.market_orders WHERE company_id=$1 ORDER BY created_at DESC LIMIT 30",[co]),
  pool.query("SELECT t.created_at,t.price::text,a.name AS athlete,s.name AS seller,b.name AS buyer,(b.company_id=$1) AS bought FROM dynasty.transfers t JOIN dynasty.athletes a ON a.id=t.athlete_id JOIN dynasty.clubs s ON s.id=t.seller_club_id JOIN dynasty.clubs b ON b.id=t.buyer_club_id WHERE s.company_id=$1 OR b.company_id=$1 ORDER BY t.created_at DESC LIMIT 30",[co]),
  pool.query('SELECT code,unlocked_at FROM dynasty.achievements WHERE company_id=$1 ORDER BY unlocked_at DESC',[co]).catch(()=>({rows:[]})),
  pool.query('SELECT kind,amount::text,balance_after::text,created_at FROM dynasty.financial_ledger WHERE company_id=$1 ORDER BY id DESC LIMIT 30',[co]),
  pool.query('SELECT a.action,a.reason,a.details,a.created_at,p.username AS admin FROM dynasty.admin_audit a LEFT JOIN dynasty.user_profiles p ON p.user_id=a.admin_id WHERE a.target=$1 ORDER BY a.id DESC LIMIT 50',[id]),
 ]);
 res.json({user:u,clubs:clubs.rows,purchases:purchases.rows,transfers:transfers.rows,achievements:achievements.rows,ledger:ledger.rows,log:log.rows});
});
async function guardTarget(c:pg.PoolClient,actor:string,id:string){
 if(id===actor)fail('Kendi hesabında bu işlemi yapamazsın',403);
 const {rows:[t]}=await c.query(`SELECT u.id,r.role,EXISTS(SELECT 1 FROM dynasty.ops_admins o WHERE o.user_id=u.id) AS legacy FROM dynasty.users u LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id WHERE u.id=$1 AND u.email NOT LIKE '${INTERNAL}' FOR UPDATE OF u`,[id]);
 if(!t)fail('Kullanıcı bulunamadı',404);
 if(t.role||t.legacy)fail('Yönetici hesapları buradan değiştirilemez; önce yetkisini kaldır',403);
}
router.post('/operations/admin/users/:id/suspend',need('users.moderate'),async(req,res)=>{
 const id=uuid.parse(req.params.id),v=z.object({days:z.number().int().min(1).max(365).nullable(),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{await guardTarget(c,uid,id);await c.query("UPDATE dynasty.users SET suspended=true,suspended_until=CASE WHEN $2::int IS NULL THEN NULL ELSE now()+make_interval(days=>$2::int) END WHERE id=$1",[id,v.days]);await c.query('DELETE FROM dynasty.sessions WHERE user_id=$1',[id]);await audit(c,uid,'user_suspend',id,v.reason,{days:v.days})});
 res.json({ok:true});
});
router.post('/operations/admin/users/:id/unsuspend',need('users.moderate'),async(req,res)=>{
 const id=uuid.parse(req.params.id),v=z.object({reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{await guardTarget(c,uid,id);const r=await c.query('UPDATE dynasty.users SET suspended=false,suspended_until=NULL WHERE id=$1 AND suspended',[id]);if(!r.rowCount)fail('Hesap zaten aktif');await audit(c,uid,'user_unsuspend',id,v.reason)});
 res.json({ok:true});
});
router.post('/operations/admin/users/:id/flag',need('users.moderate'),async(req,res)=>{
 const id=uuid.parse(req.params.id),v=z.object({flagged:z.boolean(),note:z.string().trim().min(3).max(500),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{await guardTarget(c,uid,id);if(v.flagged)await c.query('INSERT INTO dynasty.user_flags(user_id,note,flagged_by) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET note=EXCLUDED.note,flagged_by=EXCLUDED.flagged_by,created_at=now()',[id,v.note,uid]);else await c.query('DELETE FROM dynasty.user_flags WHERE user_id=$1',[id]);await audit(c,uid,v.flagged?'user_flag':'user_unflag',id,v.reason,{note:v.note})});
 res.json({ok:true});
});
router.post('/operations/admin/users/:id/notify',need('users.notify'),async(req,res)=>{
 const id=uuid.parse(req.params.id),v=z.object({body:z.string().trim().min(3).max(500),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  const {rows:[u]}=await c.query(`SELECT id FROM dynasty.users WHERE id=$1 AND email NOT LIKE '${INTERNAL}'`,[id]);if(!u)fail('Kullanıcı bulunamadı',404);
  // Same message to the same player within ten minutes is a duplicate.
  if((await c.query("SELECT 1 FROM dynasty.notifications WHERE user_id=$1 AND kind='admin' AND body=$2 AND created_at>now()-interval '10 minutes'",[id,v.body])).rowCount)fail('Bu mesaj az önce gönderildi',409);
  await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'admin',$2)",[id,v.body]);await audit(c,uid,'user_notify',id,v.reason,{body:v.body});
 });
 res.status(201).json({ok:true});
});
router.post('/operations/admin/users/:id/reward',need('economy.grant'),async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({requestId:uuid,gold:z.number().int().min(0).max(GRANT_LIMITS.gold).default(0),cash:z.string().regex(/^\d{1,13}$/).default('0'),reason}).strict().parse(req.body);
 const cash=BigInt(v.cash);if(cash>GRANT_LIMITS.cash)fail('Tek seferde en fazla 10.000.000 ₺ verilebilir');if(!v.gold&&!cash)fail('Altın veya para miktarı gir');
 const out=await tx(async c=>{
  await guardTarget(c,uid,id);
  const {rows:[co]}=await c.query('SELECT id FROM dynasty.companies WHERE owner_id=$1',[id]);if(!co)fail('Oyuncunun şirketi yok',404);
  if((await c.query("SELECT 1 FROM dynasty.admin_audit WHERE action='user_reward' AND details->>'requestId'=$1",[v.requestId])).rowCount)fail('Bu ödül zaten verildi',409);
  await settle(c,co.id);
  if(v.gold)await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[co.id,v.gold]);
  if(cash)await cashMove(c,co.id,'admin_grant',cash,'admin-grant:'+v.requestId);
  await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'reward',$2)",[id,'Yönetimden ödül: '+[v.gold?v.gold+' altın':'',cash?new Intl.NumberFormat('tr-TR').format(Number(cash/100n))+' ₺':''].filter(Boolean).join(' + ')]);
  await audit(c,uid,'user_reward',id,v.reason,{requestId:v.requestId,gold:v.gold,cash:v.cash});
  const {rows:[f]}=await c.query('SELECT gold::text,dynasty.projected_cash(f,now())::text AS cash FROM dynasty.company_finances f WHERE company_id=$1',[co.id]);return f;
 });
 res.json({ok:true,balance:out});
});

// ---------- Admin team ----------
router.get('/operations/admin/team',async(_req,res)=>{
 const {rows}=await pool.query("SELECT u.id,p.username,coalesce(r.role,'founder') AS role,r.created_at,gp.username AS granted_by,u.last_seen_at FROM dynasty.users u LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id LEFT JOIN dynasty.user_profiles p ON p.user_id=u.id LEFT JOIN dynasty.user_profiles gp ON gp.user_id=r.granted_by WHERE r.user_id IS NOT NULL OR EXISTS(SELECT 1 FROM dynasty.ops_admins o WHERE o.user_id=u.id) ORDER BY array_position($1::text[],coalesce(r.role,'founder')),p.username",[ADMIN_ROLES]);
 res.json({members:rows,roles:ADMIN_ROLES.map(r=>({role:r,label:ROLE_LABELS[r],permissions:permissionsOf(r)}))});
});
router.post('/operations/admin/team',need('team.manage'),async(req,res)=>{
 const uid=res.locals.user.id,me=res.locals.adminRole as AdminRole,v=z.object({username:z.string().trim().min(3).max(32),role:z.enum(ADMIN_ROLES).nullable(),reason}).strict().parse(req.body);
 await tx(async c=>{
  const {rows:[t]}=await c.query(`SELECT u.id,r.role,EXISTS(SELECT 1 FROM dynasty.ops_admins o WHERE o.user_id=u.id) AS legacy FROM dynasty.user_profiles p JOIN dynasty.users u ON u.id=p.user_id LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id WHERE lower(p.username)=lower($1) AND NOT u.suspended FOR UPDATE OF u`,[v.username]);
  if(!t)fail('Kullanıcı bulunamadı',404);if(t.id===uid)fail('Kendi yetkini değiştiremezsin',403);
  const current=(t.role??(t.legacy?'founder':null)) as AdminRole|null;
  if(me!=='founder'&&(v.role==='founder'||current==='founder'||v.role==='super_admin'||current==='super_admin'))fail('Kurucu ve süper yönetici yetkilerini yalnız kurucu değiştirebilir',403);
  if(current==='founder'&&v.role!=='founder'){const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM dynasty.users u LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id WHERE (r.role='founder' OR (r.user_id IS NULL AND EXISTS(SELECT 1 FROM dynasty.ops_admins o WHERE o.user_id=u.id))) AND NOT u.suspended");if(n.n<=1)fail('Son kurucunun yetkisi kaldırılamaz',409)}
  if(v.role===null){await c.query('DELETE FROM dynasty.admin_roles WHERE user_id=$1',[t.id]);await c.query('DELETE FROM dynasty.ops_admins WHERE user_id=$1',[t.id])}
  else await c.query('INSERT INTO dynasty.admin_roles(user_id,role,granted_by) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,updated_at=now()',[t.id,v.role,uid]);
  await c.query('DELETE FROM dynasty.sessions WHERE user_id=$1',[t.id]);// the member signs in again with the new rights
  await audit(c,uid,v.role?'admin_role_set':'admin_role_remove',t.id,v.reason,{from:current,to:v.role});
 });
 res.json({ok:true});
});

// ---------- Audit ----------
router.get('/operations/admin/audit',async(req,res)=>{
 const v=z.object({q:z.string().trim().max(60).optional(),page:z.coerce.number().int().min(0).max(1000).default(0)}).strict().parse(req.query);
 const {rows}=await pool.query("SELECT a.id,a.action,a.target,a.reason,a.details,a.created_at,p.username AS admin FROM dynasty.admin_audit a LEFT JOIN dynasty.user_profiles p ON p.user_id=a.admin_id WHERE ($1::text IS NULL OR a.action ILIKE '%'||$1||'%' OR a.reason ILIKE '%'||$1||'%' OR a.target=$1 OR p.username ILIKE '%'||$1||'%') ORDER BY a.id DESC LIMIT 50 OFFSET $2",[v.q||null,v.page*50]);
 res.json({rows,page:v.page,hasMore:rows.length===50});
});

// ---------- Athletes ----------
const rarityOf=(r:number)=>r>=95?'legendary':r>=85?'mythic':r>=75?'epic':'standard';
const athleteInput=z.object({sport:z.enum(SPORTS),name:z.string().trim().min(3).max(64),age:z.number().int().min(16).max(50),position:z.string().max(12),rating:z.number().int().min(1).max(100),potential:z.number().int().min(1).max(100),attributes:z.record(z.string(),z.number().int().min(1).max(100))});
function checkAthlete(v:z.infer<typeof athleteInput>){const rule=RULES[v.sport];if(!(rule.positions as readonly string[]).includes(v.position))fail(v.name+': mevki branşa uygun değil');if(v.potential<v.rating)fail(v.name+': potansiyel genel güçten düşük olamaz');if(Object.keys(v.attributes).length!==rule.stats.length||!rule.stats.every(k=>Object.hasOwn(v.attributes,k)))fail(v.name+': özellikler branşa uygun değil')}
/** Balanced attributes around the rating, spread so the athlete has a strength and a weakness. */
export function balancedAttributes(sport:keyof typeof RULES,rating:number,seed=Math.random()){const stats=RULES[sport].stats;return Object.fromEntries(stats.map((k,i)=>{const wave=Math.round(Math.sin((i+1)*(seed*7+1))*9);return [k,Math.max(1,Math.min(100,rating+wave))]}))}
/** Bulk create / CSV import: free agents only, at most 50 per request, one audit entry. */
router.post('/operations/admin/athletes/bulk',need('athletes.write'),async(req,res)=>{
 const uid=res.locals.user.id,v=z.object({requestId:uuid,reason,mode:z.enum(['generate','import']),
  generate:z.object({sport:z.enum(SPORTS),count:z.number().int().min(1).max(50),minRating:z.number().int().min(30).max(99),maxRating:z.number().int().min(30).max(99),minAge:z.number().int().min(16).max(40).default(17),maxAge:z.number().int().min(16).max(40).default(32)}).optional(),
  rows:z.array(athleteInput).min(1).max(50).optional()}).strict().parse(req.body);
 let list:z.infer<typeof athleteInput>[];
 if(v.mode==='generate'){const g=v.generate??fail('Üretim ayarları eksik');if(g.minRating>g.maxRating||g.minAge>g.maxAge)fail('Alt sınır üst sınırdan büyük olamaz');const taken=new Set<string>(),pos=RULES[g.sport].positions;
  list=Array.from({length:g.count},(_,i)=>{const rating=g.minRating+Math.floor(Math.random()*(g.maxRating-g.minRating+1));return {sport:g.sport,name:uniqueName(taken),age:g.minAge+Math.floor(Math.random()*(g.maxAge-g.minAge+1)),position:pos[i%pos.length],rating,potential:Math.min(100,rating+Math.floor(Math.random()*12)),attributes:balancedAttributes(g.sport,rating)}})}
 else list=v.rows??fail('İçe aktarılacak satır yok');
 list.forEach(checkAthlete);
 const created=await tx(async c=>{
  if((await c.query("SELECT 1 FROM dynasty.admin_audit WHERE action='athlete_bulk' AND details->>'requestId'=$1",[v.requestId])).rowCount)fail('Bu toplu işlem zaten kaydedildi',409);
  const ids:string[]=[];
  for(const a of list){const {rows:[r]}=await c.query("INSERT INTO dynasty.athletes(club_id,free_agent_sport,name,age,position,rating,potential,attributes,value,card_rarity) VALUES(NULL,$1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",[a.sport,a.name,a.age,a.position,a.rating,a.potential,JSON.stringify(a.attributes),String(a.rating*100000),rarityOf(a.rating)]);
   await c.query('INSERT INTO dynasty.portrait_jobs(athlete_id,face_seed) VALUES($1::uuid,($1::uuid)::text) ON CONFLICT DO NOTHING',[r.id]);ids.push(r.id)}
  await audit(c,uid,'athlete_bulk','free_agents',v.reason,{requestId:v.requestId,mode:v.mode,count:ids.length,ids});
  return ids;
 });
 res.status(201).json({created:created.length,ids:created});
});
router.get('/operations/admin/athletes/:id',async(req,res)=>{
 const id=uuid.parse(req.params.id);
 const {rows:[a]}=await pool.query("SELECT a.id,a.name,a.age,a.position,a.rating,a.potential,a.attributes,a.card_rarity,a.value::text,a.club_id,a.retired_at,coalesce(cl.sport,a.free_agent_sport) AS sport,cl.name AS club,cl.ai_strength IS NOT NULL AS ai_club,j.status AS portrait_status,(SELECT id FROM dynasty.transfer_listings l WHERE l.athlete_id=a.id AND l.status='open' LIMIT 1) AS listing_id FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id LEFT JOIN dynasty.portrait_jobs j ON j.athlete_id=a.id WHERE a.id=$1",[id]);
 if(!a)return fail('Sporcu bulunamadı',404);
 const {rows:log}=await pool.query('SELECT a.action,a.reason,a.created_at,p.username AS admin FROM dynasty.admin_audit a LEFT JOIN dynasty.user_profiles p ON p.user_id=a.admin_id WHERE a.target=$1 ORDER BY a.id DESC LIMIT 30',[id]);
 res.json({athlete:a,log});
});
router.post('/operations/admin/athletes/:id',need('athletes.write'),async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=athleteInput.omit({sport:true}).extend({reason}).strict().parse(req.body);
 const a=await tx(async c=>{
  const {rows:[cur]}=await c.query('SELECT a.*,coalesce(cl.sport,a.free_agent_sport) AS sport,cl.company_id,cl.ai_strength FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE a.id=$1',[id]);if(!cur)fail('Sporcu bulunamadı',404);
  if(cur.retired_at)fail('Arşivdeki sporcu düzenlenemez');
  checkAthlete({...v,sport:cur.sport});
  if(cur.company_id&&cur.ai_strength===null){await settle(c,cur.company_id)}
  const {rows:[row]}=await c.query('UPDATE dynasty.athletes SET name=$2,age=$3,position=$4,rating=$5,potential=$6,attributes=$7,card_rarity=$8 WHERE id=$1 RETURNING id,name,age,position,rating,potential,attributes,card_rarity',[id,v.name,v.age,v.position,v.rating,v.potential,JSON.stringify(v.attributes),rarityOf(v.rating)]);
  if(cur.company_id&&cur.ai_strength===null)await rates(c,cur.company_id);
  await audit(c,uid,'athlete_edit',id,v.reason,{before:{name:cur.name,age:cur.age,position:cur.position,rating:cur.rating,potential:cur.potential},after:{name:v.name,age:v.age,position:v.position,rating:v.rating,potential:v.potential}});
  return row;
 });
 res.json({athlete:a});
});
router.post('/operations/admin/athletes/:id/move',need('athletes.write'),async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({clubId:uuid.nullable(),reason}).strict().parse(req.body);
 await tx(async c=>{
  const {rows:[a]}=await c.query('SELECT a.id,a.name,a.club_id,a.retired_at,coalesce(cl.sport,a.free_agent_sport) AS sport,cl.company_id,cl.ai_strength,a.rating FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE a.id=$1',[id]);if(!a)fail('Sporcu bulunamadı',404);
  if(a.retired_at)fail('Arşivdeki sporcu taşınamaz');
  // Players' own squads are never changed from the panel: only free agents and AI-club athletes move.
  if(a.club_id&&a.ai_strength===null)fail('Oyuncu kulübündeki sporcu panelden taşınamaz; transfer piyasası kullanılmalı',409);
  if(a.club_id&&(await c.query("SELECT 1 FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open'",[id])).rowCount)fail('Sporcu transfer listesinde',409);
  if(v.clubId){const {rows:[cl]}=await c.query('SELECT id,company_id,sport,ai_strength FROM dynasty.clubs WHERE id=$1',[v.clubId]);if(!cl||cl.sport!==a.sport)fail('Aynı branşta kulüp seçilmeli',404);
   if(cl.ai_strength===null)await settle(c,cl.company_id);
   const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM (SELECT 1 FROM dynasty.athletes WHERE club_id=$1 FOR UPDATE) x',[v.clubId]);if(n.n>=40)fail('Kadro kapasitesi dolu');
   await c.query('DELETE FROM dynasty.athlete_contracts WHERE athlete_id=$1',[id]);
   await c.query('UPDATE dynasty.athletes SET club_id=$2,free_agent_sport=NULL WHERE id=$1',[id,v.clubId]);
   if(cl.ai_strength===null){await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3)',[id,v.clubId,String(Math.ceil(a.rating/5)*5)]);await rates(c,cl.company_id)}}
  else{await c.query('DELETE FROM dynasty.athlete_contracts WHERE athlete_id=$1',[id]);await c.query('UPDATE dynasty.athletes SET club_id=NULL,free_agent_sport=$2 WHERE id=$1',[id,a.sport])}
  await audit(c,uid,'athlete_move',id,v.reason,{from:a.club_id,to:v.clubId});
 });
 res.json({ok:true});
});
router.post('/operations/admin/athletes/:id/archive',need('athletes.write'),async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({reason}).strict().parse(req.body);
 await tx(async c=>{
  const {rows:[a]}=await c.query('SELECT a.club_id,a.retired_at,cl.ai_strength FROM dynasty.athletes a LEFT JOIN dynasty.clubs cl ON cl.id=a.club_id WHERE a.id=$1 FOR UPDATE OF a',[id]);if(!a)fail('Sporcu bulunamadı',404);
  if(a.retired_at)fail('Sporcu zaten arşivde');
  if(a.club_id&&a.ai_strength===null)fail('Oyuncu kulübündeki sporcu arşivlenemez',409);
  if(a.club_id)fail('Önce sporcuyu serbest oyuncu havuzuna taşı',409);
  await c.query('UPDATE dynasty.athletes SET free_agent_sport=NULL,retired_at=now() WHERE id=$1',[id]);
  await audit(c,uid,'athlete_archive',id,v.reason);
 });
 res.json({ok:true});
});

// ---------- Development tracker ----------
router.get('/operations/admin/roadmap',(_req,res)=>{res.json({phases:ROADMAP})});

/** Worker job: lift timed suspensions whose end has passed. */
export async function liftSuspensions(){await pool.query('UPDATE dynasty.users SET suspended=false,suspended_until=NULL WHERE suspended AND suspended_until IS NOT NULL AND suspended_until<now()')}
export default router;
