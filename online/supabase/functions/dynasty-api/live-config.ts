// Live game settings without an APK: maintenance mode, registrations, transfer market, packs, shop,
// daily rewards, minimum app version and feature flags. Versions move draft → testing (admins only)
// → live; any earlier version can be republished. The gate below enforces the live settings on the server.
import {Router,type Request,type Response,type NextFunction} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {authenticate} from './auth.ts';
import {GameError} from './sports.ts';
import {adminRole,can,type Permission} from './admin-auth.ts';
import {audit} from './admin.ts';

const flag=z.object({enabled:z.boolean(),audience:z.enum(['all','admins','percent']).default('all'),percent:z.number().int().min(0).max(100).default(100),note:z.string().max(200).default('')}).strict();
const version=z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/,'Sürüm 1.2.3 biçiminde olmalı');
export const configSchema=z.object({
 maintenance:z.object({enabled:z.boolean(),message:z.string().trim().max(300)}).strict(),
 registrations:z.object({open:z.boolean()}).strict(),
 transfers:z.object({open:z.boolean()}).strict(),
 packs:z.object({open:z.boolean()}).strict(),
 shop:z.object({open:z.boolean()}).strict(),
 dailyRewards:z.object({enabled:z.boolean()}).strict(),
 app:z.object({minVersion:version,latestVersion:version,forceUpdate:z.boolean(),message:z.string().trim().max(300),storeUrl:z.string().url().max(300).or(z.literal(''))}).strict(),
 features:z.record(z.string().regex(/^[a-z][a-zA-Z0-9]{1,39}$/),flag).refine(f=>Object.keys(f).length<=40,'En fazla 40 özellik anahtarı'),
}).strict();
export type LiveConfig=z.infer<typeof configSchema>;
export const DEFAULT_CONFIG:LiveConfig={maintenance:{enabled:false,message:'Oyun kısa bir bakımda. Birazdan geri döneceğiz.'},registrations:{open:true},transfers:{open:true},packs:{open:true},shop:{open:true},dailyRewards:{enabled:true},
 app:{minVersion:'0.0.0',latestVersion:'0.0.0',forceUpdate:false,message:'Yeni sürüm hazır. Devam etmek için uygulamayı güncelle.',storeUrl:''},features:{}};

export const cmpVersion=(a:string,b:string)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if((x[i]??0)!==(y[i]??0))return (x[i]??0)<(y[i]??0)?-1:1}return 0};
/** Stable 0-99 bucket per user and feature for gradual rollouts. */
export function bucket(userId:string,feature:string){let h=2166136261;for(const ch of userId+':'+feature){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return h%100}
export function flagsFor(cfg:LiveConfig,userId:string|null,isAdmin:boolean){return Object.fromEntries(Object.entries(cfg.features).map(([k,f])=>[k,f.enabled&&(f.audience==='all'||(f.audience==='admins'&&isAdmin)||(f.audience==='percent'&&(isAdmin||(!!userId&&bucket(userId,k)<f.percent))))]))}

// ---------- cache: one read per instance every 10 seconds ----------
let cache:{at:number;live:LiveConfig;testing:LiveConfig|null}|null=null;
export const invalidateConfig=()=>{cache=null};
async function load(){
 if(cache&&Date.now()-cache.at<10_000)return cache;
 const {rows}=await pool.query("SELECT status,config FROM dynasty.live_config_versions WHERE status IN ('live','testing')").catch(()=>({rows:[] as {status:string;config:unknown}[]}));
 const parse=(c:unknown)=>{const r=configSchema.safeParse(c);return r.success?r.data:null};
 cache={at:Date.now(),live:parse(rows.find(r=>r.status==='live')?.config)??DEFAULT_CONFIG,testing:parse(rows.find(r=>r.status==='testing')?.config)};
 return cache;
}
/** Admins see the version under test; everyone else sees the live version. */
export async function configFor(isAdmin:boolean){const c=await load();return isAdmin&&c.testing?c.testing:c.live}

// ---------- gate ----------
export const BLOCKS:{key:'transfers'|'packs'|'shop';test:RegExp;message:string}[]=[
 {key:'transfers',test:/^\/(market\/[^/]+\/(buy|offer)|offers\/[^/]+\/respond|transfer-talks(\/.*)?|sports\/[^/]+\/list|free-agents\/[^/]+\/sign|player-loans\/(create|[^/]+\/accept))$/,message:'Transfer piyasası şu an kapalı.'},
 {key:'packs',test:/^\/card-market\/(packs\/[^/]+|daily)$/,message:'Paket satışları şu an kapalı.'},
 {key:'shop',test:/^\/(shop\/[^/]+\/buy|cosmetics\/[^/]+\/buy|card-market\/(vip|goods\/[^/]+))$/,message:'Mağaza şu an kapalı.'},
];
const OPEN_DURING_MAINTENANCE=/^\/(auth\/(login|logout)|config|operations\/admin(\/.*)?)$/;
const deny=(res:Response,status:number,code:string,error:string)=>res.status(status).json({error,code});
/** Mounted on /api/v1 before every route. Reads the session only when a rule needs to know who is asking. */
export async function liveGate(req:Request,res:Response,next:NextFunction){
 try{
  const c=await load(),path=req.path,write=req.method==='POST';
  const needsUser=c.testing!==null||c.live.maintenance.enabled;
  let admin=false;
  if(needsUser&&req.headers.authorization){const u=await authenticate(req.headers.authorization).catch(()=>null);if(u)admin=(await adminRole(u.id))!==null}
  const cfg=admin&&c.testing?c.testing:c.live;
  res.locals.liveConfig=cfg;
  if(cfg.maintenance.enabled&&!admin&&!OPEN_DURING_MAINTENANCE.test(path))return deny(res,503,'maintenance',cfg.maintenance.message||'Oyun bakımda.');
  const appVersion=String(req.headers['x-app-version']??'');
  // Old builds send no version header; they cannot be forced and are let through.
  if(cfg.app.forceUpdate&&/^\d+\.\d+\.\d+$/.test(appVersion)&&cmpVersion(appVersion,cfg.app.minVersion)<0&&path!=='/config'&&!admin)return deny(res,426,'update_required',cfg.app.message||'Uygulamayı güncelle.');
  if(write&&path==='/auth/register'&&!cfg.registrations.open)return deny(res,403,'registrations_closed','Yeni kayıtlar şu an kapalı.');
  if(write&&path==='/daily-reward/claim'&&!cfg.dailyRewards.enabled)return deny(res,403,'daily_rewards_off','Günlük ödüller şu an kapalı.');
  if(write)for(const b of BLOCKS)if(!cfg[b.key].open&&b.test.test(path))return deny(res,403,b.key+'_closed',b.message);
  next();
 }catch(e){next(e)}
}
/** Public, session optional: what the client needs to know about the current settings. */
export async function publicConfig(req:Request,res:Response){
 const u=req.headers.authorization?await authenticate(req.headers.authorization).catch(()=>null):null;
 const admin=!!u&&(await adminRole(u.id))!==null,cfg=await configFor(admin);
 res.json({maintenance:cfg.maintenance,registrations:cfg.registrations,transfers:cfg.transfers,packs:cfg.packs,shop:cfg.shop,dailyRewards:cfg.dailyRewards,app:cfg.app,features:flagsFor(cfg,u?.id??null,admin),admin,testing:admin&&(await load()).testing!==null});
}

// ---------- admin routes ----------
const router=Router();
const reason=z.string().trim().min(5).max(200);
const fail=(m:string,s=400):never=>{throw new GameError(s,m)};
const need=(perm:Permission)=>async(_req:Request,res:Response,next:NextFunction)=>{if(!await can(res.locals.user.id,perm))return fail('Bu işlem için yetkin yok',403);next()};
router.use('/operations/admin/live-config',async(_req,res,next)=>{if(!await adminRole(res.locals.user.id))return fail('Sistem yöneticisi yetkisi gerekli',403);next()});
const cols="v.id,v.status,v.config,v.note,v.created_at,v.published_at,cp.username AS created_by,pp.username AS published_by";
const from="FROM dynasty.live_config_versions v LEFT JOIN dynasty.user_profiles cp ON cp.user_id=v.created_by LEFT JOIN dynasty.user_profiles pp ON pp.user_id=v.published_by";
router.get('/operations/admin/live-config',async(_req,res)=>{
 const {rows}=await pool.query(`SELECT ${cols} ${from} ORDER BY v.id DESC LIMIT 30`);
 res.json({live:rows.find(r=>r.status==='live')??{id:null,status:'live',config:DEFAULT_CONFIG,note:'Varsayılan ayarlar',created_at:null},testing:rows.find(r=>r.status==='testing')??null,draft:rows.find(r=>r.status==='draft')??null,history:rows.filter(r=>r.status==='archived'||r.status==='live'),defaults:DEFAULT_CONFIG});
});
router.post('/operations/admin/live-config/draft',need('config.edit'),async(req,res)=>{
 const v=z.object({config:configSchema,note:z.string().trim().min(3).max(200)}).strict().parse(req.body),uid=res.locals.user.id;
 if(cmpVersion(v.config.app.minVersion,v.config.app.latestVersion)>0)fail('Minimum sürüm en son sürümden büyük olamaz');
 const row=await tx(async c=>{
  const {rows:[d]}=await c.query("SELECT id FROM dynasty.live_config_versions WHERE status='draft' FOR UPDATE");
  const r=d?await c.query('UPDATE dynasty.live_config_versions SET config=$2,note=$3,created_by=$4,created_at=now() WHERE id=$1 RETURNING id',[d.id,JSON.stringify(v.config),v.note,uid])
   :await c.query("INSERT INTO dynasty.live_config_versions(status,config,note,created_by) VALUES('draft',$1,$2,$3) RETURNING id",[JSON.stringify(v.config),v.note,uid]);
  await audit(c,uid,'config_draft','live-config',v.note,{version:r.rows[0].id});return r.rows[0];
 });
 res.json({ok:true,id:row.id});
});
router.post('/operations/admin/live-config/discard',need('config.edit'),async(req,res)=>{
 const v=z.object({stage:z.enum(['draft','testing']),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{const r=await c.query("UPDATE dynasty.live_config_versions SET status='archived' WHERE status=$1 RETURNING id",[v.stage]);if(!r.rowCount)fail('Kaldırılacak sürüm yok',404);await audit(c,uid,'config_discard','live-config',v.reason,{stage:v.stage,version:r.rows[0].id})});
 invalidateConfig();res.json({ok:true});
});
router.post('/operations/admin/live-config/test',need('config.publish'),async(req,res)=>{
 const v=z.object({reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  await c.query("LOCK TABLE dynasty.live_config_versions IN SHARE ROW EXCLUSIVE MODE");
  const {rows:[d]}=await c.query("SELECT id FROM dynasty.live_config_versions WHERE status='draft'");if(!d)fail('Teste alınacak taslak yok',404);
  await c.query("UPDATE dynasty.live_config_versions SET status='archived' WHERE status='testing'");
  await c.query("UPDATE dynasty.live_config_versions SET status='testing',published_at=now(),published_by=$2 WHERE id=$1",[d.id,uid]);
  await audit(c,uid,'config_test','live-config',v.reason,{version:d.id});
 });
 invalidateConfig();res.json({ok:true});
});
router.post('/operations/admin/live-config/publish',need('config.publish'),async(req,res)=>{
 const v=z.object({reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  await c.query("LOCK TABLE dynasty.live_config_versions IN SHARE ROW EXCLUSIVE MODE");
  const {rows:[t]}=await c.query("SELECT id FROM dynasty.live_config_versions WHERE status='testing'");if(!t)fail('Önce taslağı teste al; canlıya yalnız test edilen sürüm çıkar',409);
  await c.query("UPDATE dynasty.live_config_versions SET status='archived' WHERE status='live'");
  await c.query("UPDATE dynasty.live_config_versions SET status='live',published_at=now(),published_by=$2 WHERE id=$1",[t.id,uid]);
  await audit(c,uid,'config_publish','live-config',v.reason,{version:t.id});
 });
 invalidateConfig();res.json({ok:true});
});
/** Republish any earlier version, or flip maintenance at once (the emergency brake skips the test stage). */
router.post('/operations/admin/live-config/rollback',need('config.publish'),async(req,res)=>{
 const v=z.object({versionId:z.coerce.number().int().positive(),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  await c.query("LOCK TABLE dynasty.live_config_versions IN SHARE ROW EXCLUSIVE MODE");
  const {rows:[o]}=await c.query("SELECT config FROM dynasty.live_config_versions WHERE id=$1 AND status IN ('archived','live')",[v.versionId]);if(!o)fail('Sürüm bulunamadı',404);
  const cfg=configSchema.safeParse(o.config);if(!cfg.success)fail('Bu sürüm artık geçerli değil');
  await c.query("UPDATE dynasty.live_config_versions SET status='archived' WHERE status='live'");
  const {rows:[n]}=await c.query("INSERT INTO dynasty.live_config_versions(status,config,note,created_by,published_at,published_by) VALUES('live',$1,$2,$3,now(),$3) RETURNING id",[JSON.stringify(cfg.data),'Geri alma: #'+v.versionId,uid]);
  await audit(c,uid,'config_rollback','live-config',v.reason,{from:v.versionId,version:n.id});
 });
 invalidateConfig();res.json({ok:true});
});
router.post('/operations/admin/live-config/maintenance',need('config.publish'),async(req,res)=>{
 const v=z.object({enabled:z.boolean(),message:z.string().trim().max(300).optional(),reason}).strict().parse(req.body),uid=res.locals.user.id;
 await tx(async c=>{
  await c.query("LOCK TABLE dynasty.live_config_versions IN SHARE ROW EXCLUSIVE MODE");
  const {rows:[l]}=await c.query("SELECT config FROM dynasty.live_config_versions WHERE status='live'");
  const base=configSchema.safeParse(l?.config).data??DEFAULT_CONFIG;
  const cfg={...base,maintenance:{enabled:v.enabled,message:v.message||base.maintenance.message}};
  await c.query("UPDATE dynasty.live_config_versions SET status='archived' WHERE status='live'");
  const {rows:[n]}=await c.query("INSERT INTO dynasty.live_config_versions(status,config,note,created_by,published_at,published_by) VALUES('live',$1,$2,$3,now(),$3) RETURNING id",[JSON.stringify(cfg),v.enabled?'Acil bakım modu açıldı':'Bakım modu kapatıldı',uid]);
  await audit(c,uid,v.enabled?'maintenance_on':'maintenance_off','live-config',v.reason,{version:n.id});
 });
 invalidateConfig();res.json({ok:true});
});
export default router;
