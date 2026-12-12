import {Buffer} from 'node:buffer';
import express,{Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {company,GameError} from './sports.ts';
import {communityChanged} from './community-events.ts';
const router=Router(),id=z.string().regex(/^[1-9][0-9]{0,17}$/),mime=z.enum(['image/jpeg','image/png','video/mp4']);
const admin=(uid:string)=>(process.env.DYNASTY_ADMIN_IDS??'').split(',').map(x=>x.trim()).includes(uid);
const fail=(m:string,s=409):never=>{throw new GameError(s,m)};
const max=4*1024*1024;
function valid(b:Buffer,m:string){if(m==='image/jpeg')return b.length>4&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217;if(m==='image/png')return b.length>24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));return b.length>16&&b.subarray(4,8).toString('ascii')==='ftyp'}
router.post('/media/posts',express.json({type:'application/vnd.dynasty.media+json',limit:'6mb'}),async(req,res)=>{
 const v=z.object({mime,caption:z.string().trim().max(280).refine(x=>!/(https?:\/\/|www\.)/i.test(x)),base64:z.string().min(4).max(5592408).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(req.body);
 const data=Buffer.from(v.base64,'base64');if(data.length>max||!valid(data,v.mime))return fail('Desteklenmeyen veya büyük dosya',400);
 const uid=res.locals.user.id;
 const result=await tx(async c=>{await company(c,uid);await c.query('SELECT id FROM dynasty.users WHERE id=$1 FOR UPDATE',[uid]);const {rows:[n]}=await c.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE m.created_at>now()-interval '24 hours')::int AS recent FROM dynasty.post_media m JOIN dynasty.community_entries e ON e.id=m.entry_id WHERE e.author_id=$1",[uid]);if(n.total>=50||n.recent>=5)return fail('Medya yükleme kotası dolu',429);
 const {rows:[p]}=await c.query("INSERT INTO dynasty.community_entries(author_id,kind,body,hidden_at) VALUES($1,'post',$2,now()) RETURNING id",[uid,v.caption||'Medya paylaşımı']);await c.query('INSERT INTO dynasty.post_media(entry_id,mime,bytes) VALUES($1,$2,$3)',[p.id,v.mime,data]);return p});
 res.status(201).json({...result,status:'pending'});
});
router.get('/media/mine',async(_req,res)=>{const {rows}=await pool.query('SELECT m.entry_id,m.mime,m.status,m.created_at,e.body FROM dynasty.post_media m JOIN dynasty.community_entries e ON e.id=m.entry_id WHERE e.author_id=$1 AND e.deleted_at IS NULL ORDER BY m.entry_id DESC LIMIT 30',[res.locals.user.id]);res.json({items:rows})});
router.get('/media/:id/file',async(req,res)=>{
 const entry=id.parse(req.params.id),uid=res.locals.user.id;
 const {rows:[m]}=await pool.query("SELECT m.mime,m.bytes,m.status,e.author_id,e.hidden_at,e.deleted_at,u.suspended,EXISTS(SELECT 1 FROM dynasty.blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=e.author_id) OR (b.blocked_id=$2 AND b.blocker_id=e.author_id)) AS blocked FROM dynasty.post_media m JOIN dynasty.community_entries e ON e.id=m.entry_id JOIN dynasty.users u ON u.id=e.author_id WHERE m.entry_id=$1",[entry,uid]);
 if(!m||m.deleted_at||(!admin(uid)&&m.author_id!==uid&&(m.status!=='approved'||m.hidden_at||m.suspended||m.blocked)))return fail('Medya bulunamadı',404);
 const bytes=m.bytes as Buffer;res.set({'Content-Type':m.mime,'Cache-Control':'private, no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'});
 const range=req.headers.range;
 if(range){const match=/^bytes=(\d+)-(\d*)$/.exec(range);if(!match){res.set('Content-Range','bytes */'+bytes.length);res.sendStatus(416);return}const start=Number(match[1]),end=match[2]?Math.min(Number(match[2]),bytes.length-1):bytes.length-1;if(start>=bytes.length||end<start){res.set('Content-Range','bytes */'+bytes.length);res.sendStatus(416);return}res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+bytes.length).send(bytes.subarray(start,end+1));return}res.send(bytes);
});
router.get('/media/moderation',async(_req,res)=>{if(!admin(res.locals.user.id))return fail('Yetki yok',403);const {rows}=await pool.query("SELECT m.entry_id,m.mime,e.body,p.username FROM dynasty.post_media m JOIN dynasty.community_entries e ON e.id=m.entry_id JOIN dynasty.user_profiles p ON p.user_id=e.author_id WHERE m.status='pending' AND e.deleted_at IS NULL ORDER BY m.entry_id LIMIT 50");res.json({items:rows})});
router.post('/media/moderation/:id',async(req,res)=>{const uid=res.locals.user.id;if(!admin(uid))return fail('Yetki yok',403);const entry=id.parse(req.params.id),v=z.object({approve:z.boolean(),reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);await tx(async c=>{const q=await c.query("UPDATE dynasty.post_media SET status=$2 WHERE entry_id=$1 AND status='pending' RETURNING entry_id",[entry,v.approve?'approved':'rejected']);if(!q.rowCount)return fail('Medya bulunamadı',404);if(v.approve)await c.query('UPDATE dynasty.community_entries SET hidden_at=NULL WHERE id=$1 AND deleted_at IS NULL',[entry]);await c.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason) VALUES($1,$2,$3,$4)',[uid,v.approve?'media_approve':'media_reject',entry,v.reason])});communityChanged('feed');res.json({ok:true})});
export default router;
