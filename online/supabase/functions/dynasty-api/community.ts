import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {GameError} from './sports.ts';
import {communityChanged} from './community-events.ts';
import {badges} from './achievements.ts';
const router=Router(),uuid=z.string().uuid(),id=z.string().regex(/^[1-9][0-9]{0,18}$/).refine(x=>BigInt(x)<=9223372036854775807n);
const room=z.string().regex(/^(general|football|basketball|esports|boxing|market|(?:group|match)-[0-9a-f-]{36})$/);
const empty=z.object({}).strict();
const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const text=z.string().trim().min(1).max(500).refine(v=>!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v),'Geçersiz karakter').refine(v=>!/(https?:\/\/|www\.)/i.test(v),'Bağlantı paylaşımı kapalı');
const visibility=(author:string,viewer='$1')=>`NOT EXISTS(SELECT 1 FROM dynasty.blocks b WHERE (b.blocker_id=${viewer} AND b.blocked_id=${author}) OR (b.blocked_id=${viewer} AND b.blocker_id=${author}))`;
const visible=(e:string)=>`${e}.deleted_at IS NULL AND ${e}.hidden_at IS NULL AND ${visibility(e+'.author_id')} AND EXISTS(SELECT 1 FROM dynasty.users u WHERE u.id=${e}.author_id AND NOT u.suspended)`;
const details=`e.id,e.kind,e.body,e.post_type,co.verified,(SELECT to_jsonb(lo)-'company_id' FROM dynasty.cosmetic_loadouts lo WHERE lo.company_id=co.id) AS cosmetics,(SELECT sku FROM dynasty.entitlements en WHERE en.company_id=co.id AND en.sku IN ('season_badge','season_silver','season_gold','season_platinum','season_champion') AND en.expires_at>now() ORDER BY array_position(ARRAY['season_champion','season_platinum','season_gold','season_silver','season_badge'],en.sku) LIMIT 1) AS season_title,EXISTS(SELECT 1 FROM dynasty.entitlements en WHERE en.company_id=co.id AND en.sku='premium' AND en.expires_at>now()) AS premium,EXISTS(SELECT 1 FROM dynasty.entitlements en WHERE en.company_id=co.id AND en.sku='gold_frame') AS gold_frame,(SELECT mime FROM dynasty.post_media pm WHERE pm.entry_id=e.id AND pm.status='approved') AS media_mime,EXISTS(SELECT 1 FROM dynasty.polls pp WHERE pp.entry_id=e.id) AS has_poll,e.created_at,e.author_id,e.parent_id,e.room_code,p.username,co.name AS company_name,co.level,co.logo,(e.author_id=$1) AS own,
 EXISTS(SELECT 1 FROM dynasty.community_follows f WHERE f.follower_id=$1 AND f.followed_id=e.author_id) AS following,
 EXISTS(SELECT 1 FROM dynasty.community_likes l WHERE l.entry_id=e.id AND l.user_id=$1) AS liked,
 EXISTS(SELECT 1 FROM dynasty.community_reposts r WHERE r.entry_id=e.id AND r.user_id=$1) AS reposted,
 (SELECT count(*)::int FROM dynasty.community_likes l JOIN dynasty.users u ON u.id=l.user_id AND NOT u.suspended WHERE l.entry_id=e.id AND ${visibility('l.user_id')}) AS likes,
 (SELECT count(*)::int FROM dynasty.community_reposts r JOIN dynasty.users u ON u.id=r.user_id AND NOT u.suspended WHERE r.entry_id=e.id AND ${visibility('r.user_id')}) AS reposts,
 (SELECT count(*)::int FROM dynasty.community_entries c WHERE c.parent_id=e.id AND c.kind='reply' AND ${visible('c')}) AS replies`;
const joins='JOIN dynasty.user_profiles p ON p.user_id=e.author_id JOIN dynasty.companies co ON co.owner_id=e.author_id';
async function actor(c:pg.PoolClient,uid:string){
 const {rows:[u]}=await c.query('SELECT u.id,u.suspended FROM dynasty.users u JOIN dynasty.user_profiles p ON p.user_id=u.id JOIN dynasty.companies co ON co.owner_id=u.id WHERE u.id=$1 FOR UPDATE OF u',[uid]);
 if(!u||u.suspended)return fail('Önce şirketini kur veya hesabını kontrol et',403);
}
async function limit(c:pg.PoolClient,uid:string,kind:string){
 const n=kind==='chat'?12:kind==='reply'?8:4;
 const {rows:[x]}=await c.query("SELECT count(*)::int AS n FROM dynasty.community_entries WHERE author_id=$1 AND kind=$2 AND created_at>clock_timestamp()-interval '1 minute'",[uid,kind]);if(x.n>=n)return fail('Çok hızlı paylaşım yapıyorsun',429);
}
async function target(c:pg.PoolClient,uid:string,entry:string,kind?:string){
 const {rows:[e]}=await c.query(`SELECT e.* FROM dynasty.community_entries e WHERE e.id=$2 AND ${visible('e')} AND ($3::text IS NULL OR e.kind=$3) AND (e.parent_id IS NULL OR EXISTS(SELECT 1 FROM dynasty.community_entries par WHERE par.id=e.parent_id AND ${visible('par')})) FOR UPDATE`,[uid,entry,kind??null]);if(!e)return fail('İçerik bulunamadı',404);return e;
}
const cursor=z.string().regex(/^[1-9][0-9]{0,18}$/).refine(x=>BigInt(x)<=9223372036854775807n).optional();
const pageQuery=z.object({before:cursor}).strict();
router.get('/community/rooms',async(_req,res)=>{const {rows}=await pool.query('SELECT * FROM dynasty.community_rooms ORDER BY sort_order');res.json({rooms:rows})});
router.get('/community/rooms/:room/messages',async(req,res)=>{
 const code=room.parse(req.params.room),v=pageQuery.parse(req.query),uid=res.locals.user.id;
 const {rows}=await pool.query(`SELECT e.id,e.body,e.created_at,e.author_id,p.username,co.name AS company_name,co.logo,co.level,(e.author_id=$1) AS own FROM dynasty.community_entries e ${joins} WHERE e.kind='chat' AND e.room_code=$2 AND ${visible('e')} AND ($3::bigint IS NULL OR e.id<$3) ORDER BY e.id DESC LIMIT 50`,[uid,code,v.before??null]);
 res.json({messages:rows.reverse(),next:rows.length===50?rows[0].id:null});
});
router.post('/community/rooms/:room/messages',async(req,res)=>{
 const code=room.parse(req.params.room),v=z.object({body:text}).strict().parse(req.body),uid=res.locals.user.id;
 const result=await tx(async c=>{await actor(c,uid);if(code.startsWith('group-')&&!(await c.query('SELECT 1 FROM dynasty.group_members WHERE code=$1 AND user_id=$2',[code,uid])).rowCount)return fail('Önce topluluğa katıl',403);await limit(c,uid,'chat');
 const {rows:[e]}=await c.query("INSERT INTO dynasty.community_entries(author_id,kind,room_code,body) VALUES($1,'chat',$2,$3) RETURNING id",[uid,code,v.body]);return e});
 communityChanged('room',code);res.status(201).json(result);
});
router.get('/community/feed',async(req,res)=>{
 const uid=res.locals.user.id,v=z.object({mode:z.enum(['latest','following','popular']).default('latest'),q:z.string().trim().max(80).optional(),before:cursor,author:uuid.optional()}).strict().parse(req.query);
 // Popular view is bounded to seven days; latest/following use stable descending ID cursors.
 const sort=v.mode==='popular'?'(SELECT count(*) FROM dynasty.community_likes l WHERE l.entry_id=e.id) + (SELECT count(*) FROM dynasty.community_reposts r WHERE r.entry_id=e.id) DESC,e.id DESC':'e.id DESC';
 const {rows}=await pool.query(`SELECT ${details} FROM dynasty.community_entries e ${joins} WHERE e.kind='post' AND ${visible('e')}
 AND ($2::text<>'following' OR e.author_id=$1 OR EXISTS(SELECT 1 FROM dynasty.community_follows f WHERE f.follower_id=$1 AND f.followed_id=e.author_id) OR EXISTS(SELECT 1 FROM dynasty.community_reposts r JOIN dynasty.community_follows f ON f.followed_id=r.user_id AND f.follower_id=$1 JOIN dynasty.users u ON u.id=r.user_id AND NOT u.suspended WHERE r.entry_id=e.id AND ${visibility('r.user_id')}))
 AND ($2::text<>'popular' OR e.created_at>clock_timestamp()-interval '7 days')
 AND ($3::text IS NULL OR strpos(lower(e.body),lower($3))>0 OR strpos(lower(p.username),lower($3))>0 OR strpos(lower(co.name),lower($3))>0)
 AND ($4::bigint IS NULL OR e.id<$4) AND ($5::uuid IS NULL OR e.author_id=$5)
 ORDER BY ${sort} LIMIT 40`,[uid,v.mode,v.q||null,v.mode==='popular'?null:v.before??null,v.author??null]);
 res.json({posts:rows,next:v.mode!=='popular'&&rows.length===40?rows[rows.length-1].id:null});
});
router.get('/community/trends',async(_req,res)=>{
 const uid=res.locals.user.id;
 const {rows}=await pool.query(`SELECT lower(tag[1]) AS tag,count(DISTINCT e.id)::int AS posts FROM dynasty.community_entries e CROSS JOIN LATERAL regexp_matches(e.body,'#([[:alnum:]_]{2,40})','g') AS tag WHERE e.kind='post' AND e.created_at>clock_timestamp()-interval '7 days' AND ${visible('e')} GROUP BY lower(tag[1]) ORDER BY posts DESC,lower(tag[1]) LIMIT 10`,[uid]);
 res.json({trends:rows});
});
router.post('/community/posts',async(req,res)=>{
 const uid=res.locals.user.id,v=z.object({body:text.refine(x=>x.length<=280,'Gönderi 280 karakteri geçemez')}).strict().parse(req.body);
 const result=await tx(async c=>{await actor(c,uid);await limit(c,uid,'post');const {rows:[e]}=await c.query("INSERT INTO dynasty.community_entries(author_id,kind,body) VALUES($1,'post',$2) RETURNING id",[uid,v.body]);return e});communityChanged('feed');res.status(201).json(result);
});
router.get('/community/posts/:id/replies',async(req,res)=>{
 const uid=res.locals.user.id,entry=id.parse(req.params.id),v=pageQuery.parse(req.query);
 const result=await tx(async c=>{await target(c,uid,entry,'post');const {rows}=await c.query(`SELECT ${details} FROM dynasty.community_entries e ${joins} WHERE e.kind='reply' AND e.parent_id=$2 AND ${visible('e')} AND ($3::bigint IS NULL OR e.id<$3) ORDER BY e.id DESC LIMIT 50`,[uid,entry,v.before??null]);return {replies:rows,next:rows.length===50?rows[rows.length-1].id:null}});res.json(result);
});
router.post('/community/posts/:id/replies',async(req,res)=>{
 const uid=res.locals.user.id,entry=id.parse(req.params.id),v=z.object({body:text}).strict().parse(req.body);
 const result=await tx(async c=>{await actor(c,uid);await limit(c,uid,'reply');const p=await target(c,uid,entry,'post');
 const {rows:[e]}=await c.query("INSERT INTO dynasty.community_entries(author_id,kind,parent_id,body) VALUES($1,'reply',$2,$3) RETURNING id",[uid,entry,v.body]);
 if(p.author_id!==uid)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'community','Gönderine yeni yorum geldi')",[p.author_id]);return e});communityChanged('feed');res.status(201).json(result);
});
router.post('/community/posts/:id/:action',async(req,res,next)=>{
 if(!['like','repost'].includes(String(req.params.action))){next();return}
 const uid=res.locals.user.id,entry=id.parse(req.params.id),action=z.enum(['like','repost']).parse(req.params.action),v=z.object({enabled:z.boolean()}).strict().parse(req.body);
 const table=action==='like'?'community_likes':'community_reposts';
 await tx(async c=>{await actor(c,uid);await target(c,uid,entry,'post');
 if(v.enabled)await c.query(`INSERT INTO dynasty.${table}(entry_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,[entry,uid]);
 else await c.query(`DELETE FROM dynasty.${table} WHERE entry_id=$1 AND user_id=$2`,[entry,uid])});
 communityChanged('feed');res.json({ok:true});
});
router.get('/community/profiles/:id',async(req,res)=>{
 const uid=res.locals.user.id,other=uuid.parse(req.params.id);
 const {rows:[p]}=await pool.query(`SELECT p.user_id,p.username,p.country,c.name AS company_name,c.level,c.logo,c.verified,(SELECT to_jsonb(lo)-'company_id' FROM dynasty.cosmetic_loadouts lo WHERE lo.company_id=c.id) AS cosmetics,(SELECT sku FROM dynasty.entitlements en WHERE en.company_id=c.id AND en.sku IN ('season_badge','season_silver','season_gold','season_platinum','season_champion') AND en.expires_at>now() ORDER BY array_position(ARRAY['season_champion','season_platinum','season_gold','season_silver','season_badge'],en.sku) LIMIT 1) AS season_title,EXISTS(SELECT 1 FROM dynasty.entitlements en WHERE en.company_id=c.id AND en.sku='premium' AND en.expires_at>now()) AS premium,EXISTS(SELECT 1 FROM dynasty.entitlements en WHERE en.company_id=c.id AND en.sku='gold_frame') AS gold_frame,(p.user_id=$1) AS own,
 EXISTS(SELECT 1 FROM dynasty.community_follows f WHERE f.follower_id=$1 AND f.followed_id=p.user_id) AS following,
 (SELECT count(*)::int FROM dynasty.community_follows f JOIN dynasty.users u ON u.id=f.follower_id AND NOT u.suspended WHERE f.followed_id=p.user_id AND ${visibility('f.follower_id')}) AS followers,
 (SELECT count(*)::int FROM dynasty.community_follows f JOIN dynasty.users u ON u.id=f.followed_id AND NOT u.suspended WHERE f.follower_id=p.user_id AND ${visibility('f.followed_id')}) AS following_count,
 (SELECT coalesce(json_agg(json_build_object('id',cl.id,'name',cl.name,'sport',cl.sport,'division',cl.division,'crest',cl.crest) ORDER BY cl.sport),'[]'::json) FROM dynasty.clubs cl WHERE cl.company_id=c.id) AS clubs,
 (SELECT CASE WHEN f.status='accepted' THEN 'friends' WHEN f.status='pending' AND f.requester_id=$1 THEN 'sent' WHEN f.status='pending' THEN 'received' WHEN f.status='declined' THEN 'declined' END FROM dynasty.friendships f WHERE (f.requester_id=$1 AND f.recipient_id=p.user_id) OR (f.requester_id=p.user_id AND f.recipient_id=$1) LIMIT 1) AS friendship,
 u.created_at AS joined_at
 FROM dynasty.user_profiles p JOIN dynasty.companies c ON c.owner_id=p.user_id JOIN dynasty.users u ON u.id=p.user_id WHERE p.user_id=$2 AND NOT u.suspended AND ${visibility('p.user_id')}`,[uid,other]);
 if(!p)return fail('Profil bulunamadı',404);const {rows:[co]}=await pool.query('SELECT id FROM dynasty.companies WHERE owner_id=$1',[p.user_id]);res.json({...p,badges:co?await badges(pool,co.id,8):null});
});
router.post('/community/profiles/:id/follow',async(req,res)=>{
 const uid=res.locals.user.id,other=uuid.parse(req.params.id),v=z.object({enabled:z.boolean()}).strict().parse(req.body);
 if(uid===other)return fail('Kendini takip edemezsin',400);
 await tx(async c=>{const {rows}=await c.query('SELECT id,suspended FROM dynasty.users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[uid,other].sort()]);if(rows.length!==2||rows.some(x=>x.suspended))return fail('Kullanıcı bulunamadı',404);
 const q=await c.query(`SELECT p.user_id FROM dynasty.user_profiles p WHERE p.user_id=$2 AND ${visibility('p.user_id')}`,[uid,other]);if(!q.rowCount)return fail('Profil bulunamadı',404);
 if(v.enabled){const x=await c.query('INSERT INTO dynasty.community_follows(follower_id,followed_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING follower_id',[uid,other]);if(x.rowCount)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'community','Yeni takipçin var')",[other])}
 else await c.query('DELETE FROM dynasty.community_follows WHERE follower_id=$1 AND followed_id=$2',[uid,other])});
 communityChanged('profile');res.json({ok:true});
});
router.post('/community/entries/:id/delete',async(req,res)=>{
 const uid=res.locals.user.id,entry=id.parse(req.params.id);empty.parse(req.body);
 const result=await pool.query('UPDATE dynasty.community_entries SET deleted_at=clock_timestamp() WHERE id=$1 AND author_id=$2 AND deleted_at IS NULL RETURNING kind,room_code',[entry,uid]);
 if(!result.rowCount)return fail('İçerik bulunamadı',404);const e=result.rows[0];communityChanged(e.kind==='chat'?'room':'feed',e.room_code);res.json({ok:true});
});
router.post('/community/entries/:id/report',async(req,res)=>{
 const uid=res.locals.user.id,entry=id.parse(req.params.id),v=z.object({reason:z.enum(['spam','abuse','threat','other'])}).strict().parse(req.body);
 await tx(async c=>{const e=await target(c,uid,entry);if(e.author_id===uid)return fail('Kendi içeriğini bildiremezsin',400);
 await c.query('INSERT INTO dynasty.community_reports(entry_id,reporter_id,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[entry,uid,v.reason])});res.json({ok:true});
});
function moderator(uid:string){return (process.env.COMMUNITY_MODERATOR_IDS??'').split(',').map(x=>x.trim()).includes(uid)}
router.get('/community/moderation',async(_req,res)=>{
 if(!moderator(res.locals.user.id))return fail('Yetki yok',403);
 const {rows}=await pool.query("SELECT r.entry_id,r.reason,r.created_at,e.body,e.kind,e.author_id,p.username FROM dynasty.community_reports r JOIN dynasty.community_entries e ON e.id=r.entry_id JOIN dynasty.user_profiles p ON p.user_id=e.author_id WHERE r.status='pending' ORDER BY r.created_at LIMIT 100");res.json({reports:rows});
});
router.post('/community/moderation/:id',async(req,res)=>{
 const uid=res.locals.user.id;if(!moderator(uid))return fail('Yetki yok',403);
 const entry=id.parse(req.params.id),v=z.object({action:z.enum(['hide','dismiss'])}).strict().parse(req.body);
 const result=await tx(async c=>{const {rows:[e]}=await c.query('SELECT kind,room_code FROM dynasty.community_entries WHERE id=$1 FOR UPDATE',[entry]);if(!e)return fail('İçerik bulunamadı',404);
 const q=await c.query("UPDATE dynasty.community_reports SET status=$2 WHERE entry_id=$1 AND status='pending'",[entry,v.action==='hide'?'resolved':'dismissed']);if(!q.rowCount)return fail('Bekleyen rapor yok',404);
 if(v.action==='hide')await c.query('UPDATE dynasty.community_entries SET hidden_at=clock_timestamp() WHERE id=$1',[entry]);
 await c.query('INSERT INTO dynasty.community_moderation_log(moderator_id,entry_id,action) VALUES($1,$2,$3)',[uid,entry,v.action]);return e});
 communityChanged(result.kind==='chat'?'room':'feed',result.room_code);res.json({ok:true});
});
export default router;
