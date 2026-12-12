import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {GameError} from './sports.ts';
import {communityChanged} from './community-events.ts';
import type pg from 'npm:pg@8.16.3';
const router=Router(),uuid=z.string().uuid(),empty=z.object({}).strict();
const fail=(m:string,status=409):never=>{throw new GameError(status,m)};
async function pair(c:pg.PoolClient,a:string,b:string){
 if(a===b)return fail('Kendi hesabınla işlem yapılamaz',400);
 const ids=[a,b].sort();const {rows}=await c.query('SELECT id,suspended FROM dynasty.users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids]);if(rows.length!==2||rows.some(x=>x.suspended))return fail('Kullanıcı bulunamadı',404);
}
async function unblocked(c:pg.PoolClient,a:string,b:string){if((await c.query('SELECT 1 FROM dynasty.blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)',[a,b])).rowCount)return fail('Bu kullanıcıyla iletişim kurulamaz',403)}
router.get('/social/people',async(_req,res)=>{
 const uid=res.locals.user.id;const {rows}=await pool.query("SELECT p.user_id,p.username,p.country,c.name AS company_name,c.level,COALESCE(f.status,'none') AS friendship,CASE WHEN f.requester_id=$1 THEN 'outgoing' WHEN f.recipient_id=$1 THEN 'incoming' ELSE NULL END AS direction FROM dynasty.user_profiles p JOIN dynasty.users u ON u.id=p.user_id JOIN dynasty.companies c ON c.owner_id=p.user_id LEFT JOIN dynasty.friendships f ON (f.requester_id=$1 AND f.recipient_id=p.user_id) OR (f.recipient_id=$1 AND f.requester_id=p.user_id) WHERE p.user_id<>$1 AND NOT u.suspended AND NOT EXISTS(SELECT 1 FROM dynasty.blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocked_id=$1 AND b.blocker_id=p.user_id)) ORDER BY (f.status='accepted') DESC NULLS LAST,c.level DESC,p.username LIMIT 100",[uid]);res.json({people:rows});
});
router.post('/social/:id/friend',async(req,res)=>{
 const other=uuid.parse(req.params.id),uid=res.locals.user.id;empty.parse(req.body);
 await tx(async c=>{await pair(c,uid,other);await unblocked(c,uid,other);const {rows:[f]}=await c.query('SELECT * FROM dynasty.friendships WHERE (requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1)',[uid,other]);
 if(f?.status==='accepted'||f?.status==='pending')return;
 if(f?.status==='declined')return fail('Daha önce reddedilen istek tekrar gönderilemez');
 await c.query('INSERT INTO dynasty.friendships(requester_id,recipient_id) VALUES($1,$2)',[uid,other]);await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'friend','Yeni arkadaşlık isteği')",[other])});res.json({ok:true});
});
router.post('/social/:id/friend/respond',async(req,res)=>{
 const other=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({accept:z.boolean()}).strict().parse(req.body);
 await tx(async c=>{await pair(c,uid,other);await unblocked(c,uid,other);const q=await c.query("UPDATE dynasty.friendships SET status=$3 WHERE requester_id=$1 AND recipient_id=$2 AND status='pending'",[other,uid,v.accept?'accepted':'declined']);if(!q.rowCount)return fail('Bekleyen istek yok',404)});res.json({ok:true});
});
router.post('/social/:id/block',async(req,res)=>{
 const other=uuid.parse(req.params.id),uid=res.locals.user.id;empty.parse(req.body);
 await tx(async c=>{await pair(c,uid,other);await c.query('INSERT INTO dynasty.blocks(blocker_id,blocked_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[uid,other]);await c.query('DELETE FROM dynasty.friendships WHERE (requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1)',[uid,other]);await c.query('DELETE FROM dynasty.community_follows WHERE (follower_id=$1 AND followed_id=$2) OR (follower_id=$2 AND followed_id=$1)',[uid,other])});communityChanged('profile');res.json({ok:true});
});
router.get('/social/:id/messages',async(req,res)=>{
 const other=uuid.parse(req.params.id),uid=res.locals.user.id;
 res.json(await tx(async c=>{await pair(c,uid,other);await unblocked(c,uid,other);const {rows}=await c.query('SELECT id,sender_id=$1 AS own,body,created_at FROM dynasty.messages WHERE (sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1) ORDER BY id DESC LIMIT 50',[uid,other]);return {messages:rows.reverse()}}));
});
router.post('/social/:id/messages',async(req,res)=>{
 const other=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({body:z.string().trim().min(1).max(500)}).strict().parse(req.body);
 res.json(await tx(async c=>{await pair(c,uid,other);await unblocked(c,uid,other);
 if(!(await c.query("SELECT 1 FROM dynasty.friendships WHERE status='accepted' AND ((requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1))",[uid,other])).rowCount)return fail('Mesaj göndermek için arkadaş olmalısınız',403);
 const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM dynasty.messages WHERE sender_id=$1 AND created_at>clock_timestamp()-interval '1 minute'",[uid]);if(n.n>=10)return fail('Çok hızlı mesaj gönderiyorsun',429);
 if(/https?:\/\/|www\./i.test(v.body))return fail('Sohbette bağlantı paylaşımı kapalı',400);
 const {rows:[m]}=await c.query('INSERT INTO dynasty.messages(sender_id,recipient_id,body) VALUES($1,$2,$3) RETURNING id,created_at',[uid,other,v.body]);await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'message','Yeni özel mesaj')",[other]);return m}));
});
router.post('/social/messages/:id/report',async(req,res)=>{
 const mid=z.string().regex(/^[1-9][0-9]{0,18}$/).parse(req.params.id),uid=res.locals.user.id,v=z.object({reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);
 const q=await pool.query('INSERT INTO dynasty.message_reports(reporter_id,message_id,reason) SELECT $1,id,$3 FROM dynasty.messages WHERE id=$2 AND recipient_id=$1 ON CONFLICT DO NOTHING RETURNING message_id',[uid,mid,v.reason]);if(!q.rowCount)return fail('Mesaj bulunamadı veya zaten raporlandı',404);res.json({ok:true});
});
router.get('/notifications',async(_req,res)=>{const {rows}=await pool.query('SELECT * FROM dynasty.notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 100',[res.locals.user.id]);res.json({notifications:rows})});
router.post('/notifications/read',async(req,res)=>{empty.parse(req.body);await pool.query('UPDATE dynasty.notifications SET read_at=clock_timestamp() WHERE user_id=$1 AND read_at IS NULL',[res.locals.user.id]);res.json({ok:true})});
export default router;
