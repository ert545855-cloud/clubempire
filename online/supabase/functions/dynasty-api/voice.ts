import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {AccessToken,RoomServiceClient,TrackSource} from 'npm:livekit-server-sdk@2.20.1';
import {pool,tx} from './db.ts';
import {GameError} from './sports.ts';
const router=Router(),code=z.string().regex(/^(general|football|basketball|esports|boxing|market|(?:group|match)-[0-9a-f-]{36})$/),uid=z.string().uuid();
const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const admin=(id:string)=>(Deno.env.get('DYNASTY_ADMIN_IDS')??'').split(',').map(x=>x.trim()).includes(id);
type VoiceConfig={url:string;key:string;secret:string};
async function config():Promise<VoiceConfig|null>{
 const {rows}=await pool.query("SELECT name,decrypted_secret FROM vault.decrypted_secrets WHERE name IN ('dynasty_livekit_url','dynasty_livekit_api_key','dynasty_livekit_api_secret')");
 const v=Object.fromEntries(rows.map(r=>[r.name,r.decrypted_secret]));
 const url=v.dynasty_livekit_url??Deno.env.get('LIVEKIT_URL'),key=v.dynasty_livekit_api_key??Deno.env.get('LIVEKIT_API_KEY'),secret=v.dynasty_livekit_api_secret??Deno.env.get('LIVEKIT_API_SECRET');
 if(!url||!key||!secret||!/^wss:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(url))return null;
 if(rows.length!==3&&Deno.env.get('LIVEKIT_ENABLED')!=='true')return null;
 return {url,key,secret};
}
export async function voiceConfigured(){return !!await config()}
function client(c:VoiceConfig){return new RoomServiceClient(c.url.replace(/^wss:/,'https:'),c.key,c.secret)}
async function service(){const c=await config();if(!c)return fail('Ses sunucusu henüz etkin değil',503);return client(c)}
const roomName=(code:string)=>'dynasty-'+code;
router.get('/voice/status',async(_req,res)=>{const c=await config();if(!c){res.json({enabled:false,connected:false});return}try{await client(c).listRooms();res.json({enabled:true,connected:true})}catch{res.json({enabled:false,connected:false,error:'Ses sağlayıcısına ulaşılamadı'})}});
router.post('/voice/:room/join',async(req,res)=>{
 const room=code.parse(req.params.room),user=res.locals.user.id;z.object({}).strict().parse(req.body);
 const cfg=await config();if(!cfg)return fail('Ses sunucusu henüz etkin değil',503);
 const {rows:[profile]}=await pool.query("SELECT p.username FROM dynasty.user_profiles p JOIN dynasty.users u ON u.id=p.user_id WHERE p.user_id=$1 AND NOT u.suspended AND NOT EXISTS(SELECT 1 FROM dynasty.voice_bans b WHERE b.user_id=$1) AND EXISTS(SELECT 1 FROM dynasty.community_rooms WHERE code=$2) AND ($2 NOT LIKE 'group-%' OR EXISTS(SELECT 1 FROM dynasty.group_members WHERE code=$2 AND user_id=$1))",[user,room]);if(!profile)return fail('Ses odasına erişim yok',403);
 const svc=client(cfg),name=roomName(room);
 await svc.createRoom({name,maxParticipants:16,emptyTimeout:120});
 const participants=await svc.listParticipants(name);
 const ids=participants.map(p=>p.identity).filter(x=>/^[0-9a-f-]{36}$/.test(x));
 if(ids.length&&(await pool.query("SELECT 1 FROM dynasty.blocks WHERE (blocker_id=$1 AND blocked_id=ANY($2::uuid[])) OR (blocked_id=$1 AND blocker_id=ANY($2::uuid[])) LIMIT 1",[user,ids])).rowCount)return fail('Odaya erişim engellendi',403);
 const token=new AccessToken(cfg.key,cfg.secret,{identity:user,name:profile.username,ttl:'60s'});
 token.addGrant({roomJoin:true,room:name,canPublish:true,canPublishSources:[TrackSource.MICROPHONE],canPublishData:false,canSubscribe:true,canUpdateOwnMetadata:false});
 res.json({url:cfg.url,token:await token.toJwt()});
});
router.post('/voice/:room/report',async(req,res)=>{
 const room=code.parse(req.params.room),v=z.object({userId:uid,reason:z.string().trim().min(3).max(200)}).strict().parse(req.body),user=res.locals.user.id;
 if(v.userId===user)return fail('Geçersiz bildirim',400);
 const participants=await (await service()).listParticipants(roomName(room));if(!participants.some(x=>x.identity===user)||!participants.some(x=>x.identity===v.userId))return fail('Oda katılımı gerekli',403);
 await tx(async c=>{await c.query('SELECT id FROM dynasty.users WHERE id=$1 FOR UPDATE',[user]);const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM dynasty.voice_reports WHERE reporter_id=$1 AND created_at>now()-interval '1 hour'",[user]);if(n.n>=5)return fail('Rapor sınırı',429);await c.query('INSERT INTO dynasty.voice_reports(room_code,reporter_id,reported_id,reason) VALUES($1,$2,$3,$4)',[room,user,v.userId,v.reason])});res.json({ok:true});
});
router.get('/voice/moderation',async(_req,res)=>{if(!admin(res.locals.user.id))return fail('Yetki yok',403);const {rows}=await pool.query('SELECT r.id,r.room_code,r.reason,r.reported_id,p.username FROM dynasty.voice_reports r LEFT JOIN dynasty.user_profiles p ON p.user_id=r.reported_id WHERE r.resolved_at IS NULL ORDER BY r.id LIMIT 100');res.json({reports:rows})});
router.post('/voice/moderation/:id',async(req,res)=>{const actor=res.locals.user.id;if(!admin(actor))return fail('Yetki yok',403);
 const id=z.string().regex(/^[1-9][0-9]{0,17}$/).parse(req.params.id),v=z.object({ban:z.boolean(),reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);
 const target=await tx(async c=>{const {rows:[r]}=await c.query('SELECT * FROM dynasty.voice_reports WHERE id=$1 AND resolved_at IS NULL FOR UPDATE',[id]);if(!r)return fail('Rapor yok',404);if(v.ban&&admin(r.reported_id))return fail('Yönetici hesabı değiştirilemez',403);
 if(v.ban)await c.query('INSERT INTO dynasty.voice_bans(user_id,reason) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason',[r.reported_id,v.reason]);
 await c.query('UPDATE dynasty.voice_reports SET resolved_at=now() WHERE id=$1',[id]);await c.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason) VALUES($1,$2,$3,$4)',[actor,v.ban?'voice_ban':'voice_dismiss',r.reported_id,v.reason]);return r.reported_id});
 let disconnectFailed=false;if(v.ban&&await voiceConfigured()){try{const svc=await service();for(const room of await svc.listRooms()){if(!room.name.startsWith('dynasty-'))continue;const participants=await svc.listParticipants(room.name);if(participants.some(p=>p.identity===target))await svc.removeParticipant(room.name,target)}}catch{disconnectFailed=true}}res.json({ok:true,disconnectFailed});
});
// Independent reconciliation; does not block economy or match workers when the provider is unavailable.
export async function reconcileVoice(){
 if(!await voiceConfigured())return;
 const svc=await service();for(const room of await svc.listRooms()){
 if(!room.name.startsWith('dynasty-'))continue;
 const participants=await svc.listParticipants(room.name);const ids=participants.map(p=>p.identity).filter(x=>z.string().uuid().safeParse(x).success);if(!ids.length)continue;
 const {rows:invalid}=await pool.query("SELECT u.id FROM dynasty.users u WHERE u.id=ANY($1::uuid[]) AND (u.suspended OR EXISTS(SELECT 1 FROM dynasty.voice_bans b WHERE b.user_id=u.id))",[ids]);
 const {rows:blocks}=await pool.query('SELECT blocker_id,blocked_id FROM dynasty.blocks WHERE blocker_id=ANY($1::uuid[]) AND blocked_id=ANY($1::uuid[])',[ids]);
 const remove=new Set<string>(invalid.map(x=>x.id));for(const b of blocks)remove.add(b.blocked_id);
 for(const id of remove)await svc.removeParticipant(room.name,id);
 }
}
export default router;
