import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove,rates,GameError} from './sports.ts';
import {SPORTS} from './game-rules.ts';
import {scoutView,viewerOf} from './personality.ts';
const router=Router(),empty=z.object({}).strict(),uuid=z.string().uuid(),sport=z.enum(SPORTS);
const fail=(m:string,status=409):never=>{throw new GameError(status,m)};
const admin=(id:string)=>(process.env.DYNASTY_ADMIN_IDS??'').split(',').map(x=>x.trim()).includes(id);
export async function releaseExpiredContracts(){
 const {rows}=await pool.query("SELECT DISTINCT cl.company_id FROM dynasty.athlete_contracts ac JOIN dynasty.clubs cl ON cl.id=ac.club_id WHERE ac.ended_at IS NULL AND ac.expires_at<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM dynasty.player_loans l WHERE l.athlete_id=ac.athlete_id AND l.status='active') LIMIT 20");
 for(const {company_id:id} of rows)await tx(async c=>{
 await settle(c,id);
 const {rows:expired}=await c.query("SELECT ac.id AS contract_id,a.id,cl.sport,cl.id AS club_id FROM dynasty.athlete_contracts ac JOIN dynasty.clubs cl ON cl.id=ac.club_id JOIN dynasty.athletes a ON a.id=ac.athlete_id AND a.club_id=cl.id WHERE cl.company_id=$1 AND ac.ended_at IS NULL AND ac.expires_at<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM dynasty.player_loans l WHERE l.athlete_id=ac.athlete_id AND l.status='active') FOR UPDATE OF ac,a",[id]);
 for(const a of expired){
 await c.query("UPDATE dynasty.transfer_offers SET status='expired',updated_at=now() WHERE status='pending' AND listing_id IN (SELECT id FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open')",[a.id]);
 await c.query("UPDATE dynasty.transfer_listings SET status='cancelled',closed_at=now() WHERE athlete_id=$1 AND status='open'",[a.id]);
 await c.query('UPDATE dynasty.athlete_contracts SET ended_at=clock_timestamp() WHERE id=$1',[a.contract_id]);
 await c.query('UPDATE dynasty.athletes SET club_id=NULL,free_agent_sport=$2 WHERE id=$1',[a.id,a.sport]);
 }
 if(expired.length){await rates(c,id);await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) SELECT owner_id,'contract',$2 FROM dynasty.companies WHERE id=$1",[id,expired.length+' sporcunun sözleşmesi sona erdi. Serbest oyuncu pazarına geçti.'])}
 });
}
router.get('/free-agents',async(req,res)=>{
 const v=z.object({sport:sport.optional()}).strict().parse(req.query);const {rows}=await pool.query("SELECT id,name,age,position,rating,potential,value,professionalism,ambition,temperament,loyalty,pressure,free_agent_sport AS sport,(value/5)::text AS signing_fee,(ceil(rating::numeric/5)*5)::text AS wage_per_min FROM dynasty.athletes WHERE club_id IS NULL AND ($1::text IS NULL OR free_agent_sport=$1) ORDER BY rating DESC,id LIMIT 50",[v.sport??null]);const viewer=await viewerOf(pool,res.locals.user.id);res.json({athletes:rows.map(r=>scoutView(r,viewer,r.sport))});
});
router.post('/free-agents/:id/sign',async(req,res)=>{
 const aid=uuid.parse(req.params.id);empty.parse(req.body);const uid=res.locals.user.id;
 res.json(await tx(async c=>{const id=await company(c,uid);await settle(c,id);
 const {rows:[a]}=await c.query('SELECT * FROM dynasty.athletes WHERE id=$1 AND club_id IS NULL FOR UPDATE',[aid]);if(!a)return fail('Sporcu artık serbest değil');
 const cl=await club(c,id,a.free_agent_sport);const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[cl.id]);if(n.n>=40)return fail('Kadro dolu');
 const {rows:[contract]}=await c.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3) RETURNING id",[aid,cl.id,Math.ceil(a.rating/5)*5]);
 await cashMove(c,id,'free_agent_signing',-BigInt(a.value)/5n,'free-agent:'+contract.id);
 await c.query('UPDATE dynasty.athletes SET club_id=$2,free_agent_sport=NULL WHERE id=$1',[aid,cl.id]);await rates(c,id);
 await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'transfer',$2,$3,$4) ON CONFLICT DO NOTHING",['free-agent:'+contract.id,a.free_agent_sport,a.name+' yeni kulübünde',cl.name+' ile 90 günlük serbest oyuncu sözleşmesi · İmza bedeli '+(Number(BigInt(a.value)/5n)/100).toFixed(2)+' oyun ₺']);return {ok:true};
 }));
});
const TIERS=[{tier:1,xp:20,sku:'season_badge',name:'Sezon rozeti'},{tier:2,xp:50,sku:'season_silver',name:'Gümüş sezon unvanı'},{tier:3,xp:100,sku:'season_gold',name:'Altın sezon unvanı'},{tier:4,xp:150,sku:'season_platinum',name:'Platin sezon unvanı'},{tier:5,xp:220,sku:'season_champion',name:'Şampiyon sezon unvanı'}];
async function pass(c:pg.PoolClient,id:string){
 const {rows:[x]}=await c.query("SELECT floor(extract(epoch FROM now())/2592000)::text AS period,to_timestamp((floor(extract(epoch FROM now())/2592000)+1)*2592000) AS ends_at");
 const {rows:[p]}=await c.query("SELECT coalesce(sum(gold),0)::int AS xp FROM dynasty.reward_claims WHERE company_id=$1 AND claimed_at>=to_timestamp($2::bigint*2592000)",[id,x.period]);
 const active=!!(await c.query("SELECT 1 FROM dynasty.entitlements WHERE company_id=$1 AND sku='season_pass' AND expires_at>now()",[id])).rowCount;
 const {rows:claims}=await c.query('SELECT tier FROM dynasty.season_pass_claims WHERE company_id=$1 AND period=$2',[id,x.period]);
 return {period:x.period,endsAt:x.ends_at,xp:p.xp,active,tiers:TIERS.map(t=>({...t,claimed:claims.some(y=>y.tier===t.tier)}))};
}
router.get('/season-pass',async(_req,res)=>res.json(await tx(async c=>pass(c,await company(c,res.locals.user.id)))));
router.post('/season-pass/:tier/claim',async(req,res)=>{
 empty.parse(req.body);const tier=z.coerce.number().int().min(1).max(5).parse(req.params.tier);
 res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);const p=await pass(c,id),t=p.tiers.find(x=>x.tier===tier)!;if(!p.active||p.xp<t.xp)return fail('Aktif sezon kartı veya deneyim puanı gerekli');
 if(!(await c.query('INSERT INTO dynasty.season_pass_claims(company_id,period,tier) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING tier',[id,p.period,tier])).rowCount)return fail('Ödül alındı');
 await c.query('INSERT INTO dynasty.entitlements(company_id,sku,expires_at) VALUES($1,$2,$3) ON CONFLICT(company_id,sku) DO UPDATE SET expires_at=excluded.expires_at',[id,t.sku,p.endsAt]);return {ok:true};
 }));
});
const commentId=z.string().regex(/^[1-9][0-9]{0,17}$/);
router.post('/news/comments/:id/report',async(req,res)=>{const id=commentId.parse(req.params.id),v=z.object({reason:z.string().trim().min(3).max(200)}).strict().parse(req.body),uid=res.locals.user.id;
 const q=await pool.query("INSERT INTO dynasty.news_comment_reports(comment_id,reporter_id,reason) SELECT id,$2,$3 FROM dynasty.news_comments WHERE id=$1 AND author_id<>$2 AND NOT hidden ON CONFLICT DO NOTHING RETURNING comment_id",[id,uid,v.reason]);if(!q.rowCount)return fail('Yorum yok veya bildirildi',404);res.json({ok:true});
});
router.get('/news-moderation',async(_req,res)=>{if(!admin(res.locals.user.id))return fail('Yetki yok',403);const {rows}=await pool.query("SELECT r.comment_id,r.reason,c.body,p.username FROM dynasty.news_comment_reports r JOIN dynasty.news_comments c ON c.id=r.comment_id JOIN dynasty.user_profiles p ON p.user_id=c.author_id WHERE r.resolved_at IS NULL ORDER BY r.created_at LIMIT 100");res.json({reports:rows})});
router.post('/news-moderation/:id',async(req,res)=>{if(!admin(res.locals.user.id))return fail('Yetki yok',403);const id=commentId.parse(req.params.id),v=z.object({hide:z.boolean(),reason:z.string().trim().min(3).max(200)}).strict().parse(req.body);
 await tx(async c=>{if(!(await c.query('UPDATE dynasty.news_comment_reports SET resolved_at=now() WHERE comment_id=$1 AND resolved_at IS NULL',[id])).rowCount)return fail('Rapor bulunamadı',404);if(v.hide)await c.query('UPDATE dynasty.news_comments SET hidden=true WHERE id=$1',[id]);await c.query('INSERT INTO dynasty.admin_audit(admin_id,action,target,reason) VALUES($1,$2,$3,$4)',[res.locals.user.id,v.hide?'news_hide':'news_dismiss',id,v.reason])});res.json({ok:true});
});
export default router;
