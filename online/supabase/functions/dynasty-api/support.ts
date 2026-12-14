// Player support: help articles, tickets with a conversation, satisfaction rating; staff queue with
// assignment, priority, internal notes, canned replies and SLA timings. Players only ever see their own tickets.
import {Router,type Request,type Response,type NextFunction} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {GameError} from './sports.ts';
import {adminRole,can} from './admin-auth.ts';
import {audit} from './admin.ts';

export const CATEGORIES={account:'Hesap ve giriş',payment:'Satın alma ve altın',bug:'Hata bildirimi',transfer:'Transfer ve sözleşme',match:'Maç ve lig',report:'Oyuncu şikâyeti',suggestion:'Öneri',other:'Diğer'} as const;
type Category=keyof typeof CATEGORIES;
const PRIORITY_BY_CATEGORY:Partial<Record<Category,'high'|'low'>>={payment:'high',account:'high',suggestion:'low'};
export const MAX_OPEN=3;
export const FAQ:{category:Category;q:string;a:string}[]=[
 {category:'account',q:'Şifremi unuttum, ne yapmalıyım?',a:'Destek talebi aç ve hesabının e-posta adresini yaz. Güvenliğin için kimliğini doğrulayan sorular sorabiliriz; şifreni asla isteyemeyiz.'},
 {category:'payment',q:'Altın veya paket satın aldım ama gelmedi.',a:'Satın alma birkaç dakika içinde hesaba yansır. 15 dakikadan uzun sürdüyse “Satın alma ve altın” konusunda talep aç; makbuz numarasını ekle.'},
 {category:'transfer',q:'Transfer teklifim neden reddedildi?',a:'Teklif, satıcının istediği fiyatın altındaysa ya da kadron 40 sporcuyu geçiyorsa reddedilir. Transfer piyasası kapalı dönemlerde de işlem yapılamaz.'},
 {category:'match',q:'Maç sonucum yanlış görünüyor.',a:'Maçlar sunucuda simüle edilir ve kayıt altındadır. Bir hata olduğunu düşünüyorsan maçın tarihini ve rakibini yazarak talep aç; maç kaydı incelenir.'},
 {category:'report',q:'Bir oyuncuyu nasıl şikâyet ederim?',a:'Sohbette mesajın üzerindeki menüden “Şikâyet et”i kullan. Ek bilgi vermek istersen “Oyuncu şikâyeti” konusunda talep aç.'},
 {category:'bug',q:'Oyun donuyor veya kapanıyor.',a:'Uygulamayı güncelle ve yeniden başlat. Sorun sürerse ne yaptığında olduğunu ve telefon modelini yazarak hata bildirimi aç.'},
 {category:'other',q:'Destek ekibi ne zaman cevap verir?',a:'Talepler öncelik sırasına göre cevaplanır; genellikle 24 saat içinde dönüş yapılır. Cevap geldiğinde bildirim alırsın.'},
];
export const CANNED=[
 {id:'greet',title:'Karşılama',body:'Merhaba, SPORTS DYNASTY desteğine yazdığın için teşekkürler. Talebini inceliyorum.'},
 {id:'more',title:'Bilgi iste',body:'Sorunu daha iyi anlamak için ne zaman olduğunu, hangi ekranda olduğunu ve varsa ekran görüntüsünü paylaşır mısın?'},
 {id:'payment',title:'Ödeme inceleniyor',body:'Satın alma kaydını kontrol ediyorum. Makbuz numarasını paylaşırsan işlemi hızlandırabilirim.'},
 {id:'fixed',title:'Çözüldü',body:'Sorunu çözdük. Tekrar yaşarsan bu talebe yazman yeterli. İyi oyunlar!'},
 {id:'bug',title:'Hata iletildi',body:'Bildirdiğin hatayı geliştirme ekibine ilettik. Düzeltme yayınlandığında haber vereceğiz.'},
 {id:'report',title:'Şikâyet incelendi',body:'Şikâyetin incelendi ve gerekli işlem yapıldı. Gizlilik nedeniyle ayrıntı paylaşamıyoruz.'},
];
const router=Router();
const uuid=z.string().uuid(),bodyText=z.string().trim().min(1).max(2000);
const fail=(m:string,s=400):never=>{throw new GameError(s,m)};

// ---------- player ----------
router.get('/support/faq',(_req,res)=>{res.json({categories:CATEGORIES,faq:FAQ,maxOpen:MAX_OPEN})});
router.get('/support/tickets',async(_req,res)=>{
 const {rows}=await pool.query("SELECT id,category,subject,status,priority,player_unread,rating,created_at,updated_at,(SELECT body FROM dynasty.support_messages m WHERE m.ticket_id=t.id AND NOT m.internal ORDER BY id DESC LIMIT 1) AS last_message FROM dynasty.support_tickets t WHERE user_id=$1 ORDER BY (status IN ('open','waiting_player')) DESC,updated_at DESC LIMIT 50",[res.locals.user.id]);
 res.json({tickets:rows,unread:rows.filter(r=>r.player_unread).length});
});
router.post('/support/tickets',async(req,res)=>{
 const uid=res.locals.user.id,v=z.object({category:z.enum(Object.keys(CATEGORIES) as [Category,...Category[]]),subject:z.string().trim().min(3).max(120),body:bodyText.refine(b=>b.length>=10,'En az 10 karakter yaz'),context:z.object({appVersion:z.string().max(20).optional(),page:z.string().max(60).optional(),platform:z.string().max(20).optional()}).strict().default({})}).strict().parse(req.body);
 const id=await tx(async c=>{
  await c.query('SELECT 1 FROM dynasty.users WHERE id=$1 FOR UPDATE',[uid]);
  const {rows:[n]}=await c.query("SELECT count(*)::int AS open,count(*) FILTER(WHERE created_at>now()-interval '1 hour')::int AS recent FROM dynasty.support_tickets WHERE user_id=$1 AND (status IN ('open','waiting_player') OR created_at>now()-interval '1 hour')",[uid]);
  if(n.open>=MAX_OPEN)fail('Aynı anda en fazla '+MAX_OPEN+' açık talebin olabilir. Mevcut taleplerine yazabilirsin.',409);
  if(n.recent>=5)fail('Çok sık talep açtın; biraz sonra tekrar dene.',429);
  const {rows:[t]}=await c.query('INSERT INTO dynasty.support_tickets(user_id,category,subject,priority,context) VALUES($1,$2,$3,$4,$5) RETURNING id',[uid,v.category,v.subject,PRIORITY_BY_CATEGORY[v.category]??'normal',JSON.stringify(v.context)]);
  await c.query('INSERT INTO dynasty.support_messages(ticket_id,author_id,staff,body) VALUES($1,$2,false,$3)',[t.id,uid,v.body]);
  return t.id as string;
 });
 res.status(201).json({id});
});
async function ownTicket(c:pg.PoolClient|pg.Pool,uid:string,id:string,lock=false){const {rows:[t]}=await c.query('SELECT * FROM dynasty.support_tickets WHERE id=$1 AND user_id=$2'+(lock?' FOR UPDATE':''),[id,uid]);if(!t)fail('Talep bulunamadı',404);return t}
router.get('/support/tickets/:id',async(req,res)=>{
 const uid=res.locals.user.id,id=uuid.parse(req.params.id);
 const t=await ownTicket(pool,uid,id);
 const {rows:messages}=await pool.query("SELECT m.id,m.staff,m.body,m.created_at,CASE WHEN m.staff THEN 'Destek ekibi' ELSE p.username END AS author FROM dynasty.support_messages m LEFT JOIN dynasty.user_profiles p ON p.user_id=m.author_id WHERE m.ticket_id=$1 AND NOT m.internal ORDER BY m.id",[id]);
 if(t.player_unread)await pool.query('UPDATE dynasty.support_tickets SET player_unread=false WHERE id=$1',[id]);
 res.json({ticket:{id:t.id,category:t.category,subject:t.subject,status:t.status,priority:t.priority,rating:t.rating,created_at:t.created_at,updated_at:t.updated_at},messages});
});
router.post('/support/tickets/:id/messages',async(req,res)=>{
 const uid=res.locals.user.id,id=uuid.parse(req.params.id),v=z.object({body:bodyText}).strict().parse(req.body);
 await tx(async c=>{
  const t=await ownTicket(c,uid,id,true);if(t.status==='closed')fail('Bu talep kapatıldı; yeni talep açabilirsin.',409);
  const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM dynasty.support_messages WHERE ticket_id=$1 AND author_id=$2 AND created_at>now()-interval '10 minutes'",[id,uid]);if(n.n>=8)fail('Çok hızlı mesaj gönderiyorsun; biraz bekle.',429);
  await c.query('INSERT INTO dynasty.support_messages(ticket_id,author_id,staff,body) VALUES($1,$2,false,$3)',[id,uid,v.body]);
  // A player's reply reopens a resolved ticket and puts it back in the staff queue.
  await c.query("UPDATE dynasty.support_tickets SET status='open',staff_unread=true,resolved_at=NULL,updated_at=now() WHERE id=$1",[id]);
 });
 res.status(201).json({ok:true});
});
router.post('/support/tickets/:id/close',async(req,res)=>{
 const uid=res.locals.user.id,id=uuid.parse(req.params.id);
 await tx(async c=>{const t=await ownTicket(c,uid,id,true);if(t.status==='closed')fail('Talep zaten kapalı',409);await c.query("UPDATE dynasty.support_tickets SET status='closed',resolved_at=coalesce(resolved_at,now()),updated_at=now() WHERE id=$1",[id])});
 res.json({ok:true});
});
router.post('/support/tickets/:id/rate',async(req,res)=>{
 const uid=res.locals.user.id,id=uuid.parse(req.params.id),v=z.object({rating:z.number().int().min(1).max(5)}).strict().parse(req.body);
 await tx(async c=>{const t=await ownTicket(c,uid,id,true);if(!['resolved','closed'].includes(t.status))fail('Talep çözüldükten sonra puan verebilirsin',409);await c.query('UPDATE dynasty.support_tickets SET rating=$2 WHERE id=$1',[id,v.rating])});
 res.json({ok:true});
});

// ---------- staff ----------
router.use('/operations/admin/support',async(_req,res,next)=>{if(!await adminRole(res.locals.user.id))return fail('Sistem yöneticisi yetkisi gerekli',403);next()});
const staff=async(_req:Request,res:Response,next:NextFunction)=>{if(!await can(res.locals.user.id,'support.handle'))return fail('Destek talebi yanıtlama yetkin yok',403);next()};
router.get('/operations/admin/support',async(req,res)=>{
 const v=z.object({status:z.enum(['active','open','waiting_player','resolved','closed','all']).default('active'),category:z.enum(Object.keys(CATEGORIES) as [Category,...Category[]]).optional(),mine:z.enum(['1']).optional(),q:z.string().trim().max(60).optional(),page:z.coerce.number().int().min(0).max(200).default(0)}).strict().parse(req.query);
 const {rows}=await pool.query(`SELECT t.id,t.category,t.subject,t.status,t.priority,t.staff_unread,t.rating,t.created_at,t.updated_at,t.first_response_at,p.username,ap.username AS assignee,t.assignee_id,
  (SELECT count(*)::int FROM dynasty.support_messages m WHERE m.ticket_id=t.id) AS messages
  FROM dynasty.support_tickets t LEFT JOIN dynasty.user_profiles p ON p.user_id=t.user_id LEFT JOIN dynasty.user_profiles ap ON ap.user_id=t.assignee_id
  WHERE CASE $1 WHEN 'active' THEN t.status IN ('open','waiting_player') WHEN 'all' THEN true ELSE t.status=$1 END AND ($2::text IS NULL OR t.category=$2) AND ($3::uuid IS NULL OR t.assignee_id=$3)
   AND ($4::text IS NULL OR t.subject ILIKE '%'||$4||'%' OR p.username ILIKE '%'||$4||'%')
  ORDER BY (t.status='open') DESC,array_position(ARRAY['urgent','high','normal','low'],t.priority),t.updated_at LIMIT 50 OFFSET $5`,[v.status,v.category??null,v.mine?res.locals.user.id:null,v.q||null,v.page*50]);
 const {rows:[stats]}=await pool.query(`SELECT count(*) FILTER(WHERE status='open')::int AS open,count(*) FILTER(WHERE status='waiting_player')::int AS waiting,count(*) FILTER(WHERE status='open' AND priority IN ('high','urgent'))::int AS urgent,
  count(*) FILTER(WHERE status='open' AND assignee_id IS NULL)::int AS unassigned,round(avg(rating) FILTER(WHERE rating IS NOT NULL AND updated_at>now()-interval '30 days'),2)::text AS rating,
  round(extract(epoch FROM percentile_cont(.5) WITHIN GROUP (ORDER BY first_response_at-created_at) FILTER(WHERE first_response_at>now()-interval '30 days'))/60)::int AS median_first_response_min FROM dynasty.support_tickets`);
 res.json({tickets:rows,stats,categories:CATEGORIES,canned:CANNED,hasMore:rows.length===50});
});
router.get('/operations/admin/support/:id',async(req,res)=>{
 const id=uuid.parse(req.params.id);
 const {rows:[t]}=await pool.query(`SELECT t.*,p.username,co.name AS company,co.id AS company_id,u.created_at AS player_since,u.suspended,ap.username AS assignee,dynasty.projected_cash(f,now())::text AS cash,f.gold::text
  FROM dynasty.support_tickets t JOIN dynasty.users u ON u.id=t.user_id LEFT JOIN dynasty.user_profiles p ON p.user_id=t.user_id LEFT JOIN dynasty.companies co ON co.owner_id=t.user_id LEFT JOIN dynasty.company_finances f ON f.company_id=co.id LEFT JOIN dynasty.user_profiles ap ON ap.user_id=t.assignee_id WHERE t.id=$1`,[id]);
 if(!t)return fail('Talep bulunamadı',404);
 const [messages,orders,others]=await Promise.all([
  pool.query("SELECT m.id,m.staff,m.internal,m.body,m.created_at,p.username AS author FROM dynasty.support_messages m LEFT JOIN dynasty.user_profiles p ON p.user_id=m.author_id WHERE m.ticket_id=$1 ORDER BY m.id",[id]),
  pool.query("SELECT sku,gold,created_at FROM dynasty.shop_orders WHERE company_id=$1 UNION ALL SELECT sku,NULL,created_at FROM dynasty.market_orders WHERE company_id=$1 ORDER BY created_at DESC LIMIT 8",[t.company_id]),
  pool.query("SELECT id,subject,status,created_at FROM dynasty.support_tickets WHERE user_id=$1 AND id<>$2 ORDER BY created_at DESC LIMIT 8",[t.user_id,id]),
 ]);
 if(t.staff_unread)await pool.query('UPDATE dynasty.support_tickets SET staff_unread=false WHERE id=$1',[id]);
 res.json({ticket:t,messages:messages.rows,orders:orders.rows,otherTickets:others.rows,canned:CANNED,categories:CATEGORIES});
});
router.post('/operations/admin/support/:id/reply',staff,async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({body:bodyText,internal:z.boolean().default(false),status:z.enum(['open','waiting_player','resolved','closed']).optional()}).strict().parse(req.body);
 await tx(async c=>{
  const {rows:[t]}=await c.query('SELECT id,user_id,status,first_response_at,assignee_id FROM dynasty.support_tickets WHERE id=$1 FOR UPDATE',[id]);if(!t)fail('Talep bulunamadı',404);
  await c.query('INSERT INTO dynasty.support_messages(ticket_id,author_id,staff,internal,body) VALUES($1,$2,true,$3,$4)',[id,uid,v.internal,v.body]);
  if(v.internal){await c.query('UPDATE dynasty.support_tickets SET updated_at=now() WHERE id=$1',[id]);return}
  const next=v.status??'waiting_player';
  await c.query(`UPDATE dynasty.support_tickets SET status=$2,player_unread=true,updated_at=now(),first_response_at=coalesce(first_response_at,now()),assignee_id=coalesce(assignee_id,$3),
   resolved_at=CASE WHEN $2 IN ('resolved','closed') THEN coalesce(resolved_at,now()) ELSE NULL END WHERE id=$1`,[id,next,uid]);
  await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'support',$2)",[t.user_id,next==='resolved'?'Destek talebin çözüldü. Görüşünü puanlayabilirsin.':'Destek ekibi talebine cevap verdi.']);
  if(next!==t.status)await audit(c,uid,'support_status',id,'Cevapla birlikte durum: '+next,{from:t.status,to:next});
 });
 res.status(201).json({ok:true});
});
router.post('/operations/admin/support/:id/update',staff,async(req,res)=>{
 const id=uuid.parse(req.params.id),uid=res.locals.user.id,v=z.object({status:z.enum(['open','waiting_player','resolved','closed']).optional(),priority:z.enum(['low','normal','high','urgent']).optional(),assignee:z.union([z.literal('me'),uuid,z.null()]).optional(),reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);
 await tx(async c=>{
  const {rows:[t]}=await c.query('SELECT id,status,priority,assignee_id FROM dynasty.support_tickets WHERE id=$1 FOR UPDATE',[id]);if(!t)fail('Talep bulunamadı',404);
  let assignee=t.assignee_id;
  if(v.assignee!==undefined){assignee=v.assignee==='me'?uid:v.assignee;if(assignee&&!await can(assignee,'support.handle'))fail('Seçilen kişinin destek yetkisi yok')}
  const status=v.status??t.status,priority=v.priority??t.priority;
  await c.query("UPDATE dynasty.support_tickets SET status=$2,priority=$3,assignee_id=$4,updated_at=now(),resolved_at=CASE WHEN $2 IN ('resolved','closed') THEN coalesce(resolved_at,now()) ELSE NULL END WHERE id=$1",[id,status,priority,assignee]);
  await audit(c,uid,'support_update',id,v.reason,{status:[t.status,status],priority:[t.priority,priority],assignee:[t.assignee_id,assignee]});
 });
 res.json({ok:true});
});
export default router;
