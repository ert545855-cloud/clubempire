import {Router,type Request,type Response} from 'npm:express@5.1.0';
import {randomUUID,createSign,X509Certificate,createPrivateKey,createPublicKey} from 'node:crypto';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {can} from './admin-auth.ts';
import {audit} from './admin.ts';
import {GameError} from './sports.ts';
const router=Router();
const RUNTIME=/^dynasty-[a-f0-9]{32,128}$/;
const ASSET_ROOT='https://qeprqyhtxumrmemnwmct.supabase.co/storage/v1/object/public/dynasty-ota-assets/';
const fail=(message:string,status=400):never=>{throw new GameError(status,message)};
const asset=z.object({hash:z.string().regex(/^[A-Za-z0-9_-]{43}$/),key:z.string().regex(/^[a-f0-9]{32,64}$/),contentType:z.string().regex(/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i),fileExtension:z.string().regex(/^\.[a-z0-9]{1,12}$/).optional(),url:z.string().max(300)}).strict().refine(a=>a.url.startsWith(ASSET_ROOT)&&/^[a-f0-9]{64}\.[a-z0-9]{1,12}$/.test(a.url.slice(ASSET_ROOT.length)),'Invalid asset URL');
const payload=z.object({launchAsset:asset,assets:z.array(asset).max(6000)}).strict().refine(p=>{const all=[p.launchAsset,...p.assets],keys=new Map<string,string>();return all.every(a=>{const hex=Buffer.from(a.hash,'base64url').toString('hex');if(a.url.slice(ASSET_ROOT.length).split('.')[0]!==hex)return false;const previous=keys.get(a.key);if(previous&&previous!==a.hash)return false;keys.set(a.key,a.hash);return true})},'Invalid asset hashes or duplicate keys');
const input=z.object({operation:z.enum(['preview','promote','rollback','embedded']),runtimeVersion:z.string().regex(RUNTIME),candidateId:z.string().uuid().nullable(),reason:z.string().trim().min(5).max(200),confirm:z.literal(true)}).strict();
export function signBody(body:string,key:string){return createSign('RSA-SHA256').update(body,'utf8').end().sign(key,'base64')}
export function multipart(kind:'manifest'|'directive',body:string,signature:string,boundary:string){return '--'+boundary+'\r\nContent-Disposition: form-data; name="'+kind+'"\r\nContent-Type: application/json; charset=utf-8\r\nexpo-signature: sig=:'+signature+':, keyid="dynasty-v1", alg="rsa-v1_5-sha256"\r\n\r\n'+body+'\r\n--'+boundary+'--\r\n'}
function protocol(res:Response){res.set({'expo-protocol-version':'1','expo-sfv-version':'0','Cache-Control':'private, max-age=0, no-store','Vary':'expo-platform, expo-runtime-version, expo-current-update-id, expo-embedded-update-id, Accept'})}
export async function manifest(req:Request,res:Response){
 protocol(res);const channel=req.params.channel,platform=req.get('expo-platform'),runtime=req.get('expo-runtime-version');
 if((channel!=='preview'&&channel!=='production')||platform!=='android'||!runtime||!RUNTIME.test(runtime))return res.status(404).end();
 if(req.get('expo-protocol-version')!=='1')return res.status(406).end();
 if(!req.accepts('multipart/mixed'))return res.status(406).end();
 const {rows:[r]}=await pool.query('SELECT id,kind,body,signature FROM dynasty.ota_releases WHERE channel=$1 AND platform=$2 AND runtime_version=$3 ORDER BY seq DESC LIMIT 1',[channel,platform,runtime]);
 if(!r||(r.kind==='manifest'&&req.get('expo-current-update-id')===r.id)||(r.kind==='directive'&&req.get('expo-current-update-id')&&req.get('expo-current-update-id')===req.get('expo-embedded-update-id')))return res.status(204).end();
 const boundary='dynasty-'+randomUUID();return res.status(200).set('Content-Type','multipart/mixed; boundary='+boundary).send(multipart(r.kind,r.body,r.signature,boundary));
}
async function allowed(req:Request,res:Response,next:import('npm:express@5.1.0').NextFunction){if(!await can(res.locals.user.id,'team.manage'))return fail('Güncelleme yayınlama yetkisi gerekli.',403);next()}
router.get('/operations/admin/updates',allowed,async(_req,res)=>{
 const [identity,candidates,channels,history]=await Promise.all([
 pool.query('SELECT 1 FROM dynasty.ota_identity WHERE id=1'),
 pool.query('SELECT id,runtime_version,commit_sha,note,created_at FROM dynasty.ota_candidates ORDER BY created_at DESC LIMIT 100'),
 pool.query('SELECT DISTINCT ON(channel,runtime_version) id,candidate_id,channel,runtime_version,operation,created_at FROM dynasty.ota_releases ORDER BY channel,runtime_version,seq DESC'),
 pool.query('SELECT id,candidate_id,channel,runtime_version,operation,note,created_at FROM dynasty.ota_releases ORDER BY seq DESC LIMIT 100')]);
 res.json({configured:!!identity.rowCount&&!!Deno.env.get('DYNASTY_OTA_SIGNING_KEY_B64'),candidates:candidates.rows,channels:channels.rows,history:history.rows});
});
router.post('/operations/admin/updates',allowed,async(req,res)=>{
 const v=input.parse(req.body),uid=res.locals.user.id,channel=v.operation==='preview'?'preview':'production';
 if((v.operation==='embedded')!==(v.candidateId===null))return fail('Geçersiz paket seçimi.');
 const result=await tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(78124041)');
  const {rows:[identity]}=await c.query('SELECT certificate FROM dynasty.ota_identity WHERE id=1');if(!identity)return fail('İmzalama sistemi henüz hazır değil.',503);
  const {rows:[current]}=await c.query('SELECT candidate_id,created_at,kind FROM dynasty.ota_releases WHERE channel=$1 AND runtime_version=$2 ORDER BY seq DESC LIMIT 1',[channel,v.runtimeVersion]);
  if(current&&current.candidate_id===v.candidateId)return fail('Bu sürüm zaten bu kanalda.',409);
  let p:z.infer<typeof payload>|null=null;
  if(v.candidateId){
   const {rows:[candidate]}=await c.query('SELECT payload FROM dynasty.ota_candidates WHERE id=$1 AND runtime_version=$2 AND platform=$3',[v.candidateId,v.runtimeVersion,'android']);if(!candidate)return fail('Uyumlu ve hazır paket bulunamadı.',404);
   p=payload.parse(candidate.payload);
   if(v.operation==='promote'){const {rows:[test]}=await c.query("SELECT candidate_id FROM dynasty.ota_releases WHERE channel='preview' AND runtime_version=$1 ORDER BY seq DESC LIMIT 1",[v.runtimeVersion]);if(test?.candidate_id!==v.candidateId)return fail('Önce aynı paketi test kanalında doğrula.',409)}
   if(v.operation==='rollback'){const prior=await c.query("SELECT 1 FROM dynasty.ota_releases WHERE channel='production' AND runtime_version=$1 AND candidate_id=$2",[v.runtimeVersion,v.candidateId]);if(!prior.rowCount)return fail('Daha önce canlıya çıkmış uyumlu paket seç.',409)}
  }else if(!current||current.kind!=='manifest')return fail('Geri alınacak canlı paket yok.',409);
  const secret=Deno.env.get('DYNASTY_OTA_SIGNING_KEY_B64');if(!secret)return fail('İmzalama anahtarı kullanılamıyor.',503);
  const key=Buffer.from(secret,'base64').toString('utf8'),cert=new X509Certificate(identity.certificate);
  if(Date.parse(cert.validTo)<=Date.now()||!createPublicKey(createPrivateKey(key)).export({type:'spki',format:'der'}).equals(cert.publicKey.export({type:'spki',format:'der'})))return fail('İmzalama kimliği uyuşmuyor.',503);
  const id=randomUUID(),createdAt=new Date(Math.max(Date.now(),current?new Date(current.created_at).getTime()+1:0)).toISOString();
  const kind=p?'manifest':'directive';
  const body=JSON.stringify(p?{id,createdAt,runtimeVersion:v.runtimeVersion,launchAsset:p.launchAsset,assets:p.assets,metadata:{},extra:{expoClient:{name:'SPORTS DYNASTY',slug:'sports-dynasty',version:'0.10.15'}}}:{type:'rollBackToEmbedded',parameters:{commitTime:createdAt}});
  const signature=signBody(body,key);
  await c.query('INSERT INTO dynasty.ota_releases(id,candidate_id,channel,runtime_version,platform,operation,kind,body,signature,note,published_by,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[id,v.candidateId,channel,v.runtimeVersion,'android',v.operation,kind,body,signature,v.reason,uid,createdAt]);
  await audit(c,uid,'ota_'+v.operation,'ota:'+channel,v.reason,{id,candidateId:v.candidateId,runtimeVersion:v.runtimeVersion});
  return {id,channel,createdAt};
 });res.status(201).json(result);
});
export default router;
