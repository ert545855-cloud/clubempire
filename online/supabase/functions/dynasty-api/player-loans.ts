import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove,rates,GameError} from './sports.ts';
import {SPORTS,type Sport} from './game-rules.ts';
const router=Router(),uuid=z.string().uuid(),empty=z.object({}).strict(),sport=z.enum(SPORTS);
const fail=(msg:string,status=409):never=>{throw new GameError(status,msg)};
router.get('/player-loans',async(req,res)=>{
 const v=z.object({sport:sport.optional()}).parse(req.query);
 res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);
 const {rows}=await c.query("SELECT l.id,l.athlete_id,l.lender_id,l.borrower_id,l.fee,l.days,l.status,l.ends_at,a.name,a.rating,a.position,a.value,src.sport,src.name AS lender_name,dst.name AS borrower_name,(src.company_id=$1) AS own,(dst.company_id=$1) AS borrowed FROM dynasty.player_loans l JOIN dynasty.athletes a ON a.id=l.athlete_id JOIN dynasty.clubs src ON src.id=l.lender_id JOIN dynasty.companies sc ON sc.id=src.company_id JOIN dynasty.users su ON su.id=sc.owner_id LEFT JOIN dynasty.clubs dst ON dst.id=l.borrower_id WHERE (src.company_id=$1 OR dst.company_id=$1 OR (l.status='open' AND NOT su.suspended AND a.club_id=src.id)) AND ($2::text IS NULL OR src.sport=$2) ORDER BY l.created_at DESC LIMIT 100",[id,v.sport??null]);
 return {loans:rows}}))
});
router.post('/player-loans/create',async(req,res)=>{const v=z.object({sport,athleteId:uuid,days:z.union([z.literal(7),z.literal(14),z.literal(30)]),fee:z.string().regex(/^[1-9][0-9]{0,10}$/)}).strict().parse(req.body);
 res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,v.sport);
 const {rows:[a]}=await c.query("SELECT a.id,a.value,ac.expires_at FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.id=$1 AND a.club_id=$2 AND ac.expires_at>clock_timestamp()+($3::int+1)*interval '1 day' FOR UPDATE OF a",[v.athleteId,cl.id,v.days]);if(!a)fail('Sporcu veya yeterli sözleşme süresi yok');
 const fee=BigInt(v.fee),value=BigInt(a.value);if(fee<value/100n||fee>value*30n/100n)fail('Kira bedeli piyasa değerinin %1–30 aralığında olmalı',400);
 if((await c.query("SELECT 1 FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open'",[a.id])).rowCount)fail('Önce satış ilanını kapat');
 const {rows:[old]}=await c.query("SELECT * FROM dynasty.player_loans WHERE athlete_id=$1 AND status IN ('open','active')",[a.id]);if(old){if(old.status==='open'&&old.lender_id===cl.id&&old.days===v.days&&BigInt(old.fee)===fee)return old;fail('Mevcut kiralama kaydı var')}
 const {rows:[l]}=await c.query('INSERT INTO dynasty.player_loans(athlete_id,lender_id,fee,days) VALUES($1,$2,$3,$4) RETURNING *',[a.id,cl.id,v.fee,v.days]);return l}))
});
router.post('/player-loans/:id/cancel',async(req,res)=>{const key=uuid.parse(req.params.id);empty.parse(req.body);res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);const {rows:[l]}=await c.query("SELECT l.* FROM dynasty.player_loans l JOIN dynasty.clubs cl ON cl.id=l.lender_id WHERE l.id=$1 AND cl.company_id=$2 FOR UPDATE OF l",[key,id]);if(!l)fail('İlan yok',404);if(l.status==='cancelled')return {ok:true};if(l.status!=='open')fail('Aktif kiralama iptal edilemez');await c.query("UPDATE dynasty.player_loans SET status='cancelled' WHERE id=$1",[key]);return {ok:true}}))});
router.post('/player-loans/:id/accept',async(req,res)=>{const key=uuid.parse(req.params.id);empty.parse(req.body);res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id);const {rows:[hint]}=await c.query('SELECT src.company_id,src.sport FROM dynasty.player_loans l JOIN dynasty.clubs src ON src.id=l.lender_id WHERE l.id=$1',[key]);if(!hint)fail('İlan yok',404);if(hint.company_id===id)fail('Kendi sporcunu kiralayamazsın');
 for(const co of [id,hint.company_id as string].sort())await settle(c,co);
 const target=await club(c,id,hint.sport as Sport);const {rows:[l]}=await c.query('SELECT * FROM dynasty.player_loans WHERE id=$1 FOR UPDATE',[key]);if(l.status==='active'&&l.borrower_id===target.id)return l;if(l.status!=='open')fail('İlan kapalı');
 const {rows:[owner]}=await c.query('SELECT u.suspended FROM dynasty.companies co JOIN dynasty.users u ON u.id=co.owner_id WHERE co.id=$1',[hint.company_id]);if(owner.suspended)fail('Kulüp pasif');
 const {rows:[a]}=await c.query("SELECT a.id,a.name,ac.id AS contract_id FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.id=$1 AND a.club_id=$2 AND ac.expires_at>clock_timestamp()+($3::int+1)*interval '1 day' FOR UPDATE OF a,ac",[l.athlete_id,l.lender_id,l.days]);if(!a)fail('Sporcu artık uygun değil');
 if((await c.query("SELECT 1 FROM dynasty.matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[]))",[[l.lender_id,target.id]])).rowCount)fail('Canlı maç sırasında kiralama yapılamaz');
 const {rows:[n]}=await c.query("SELECT (SELECT count(*) FROM dynasty.athletes WHERE club_id=$1)+(SELECT count(*) FROM dynasty.player_loans WHERE lender_id=$1 AND status='active') AS n",( [target.id]));if(Number(n.n)>=40)fail('Kadro dolu');
 const {rows:[src]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[l.lender_id]);if(src.n<=1)fail('Son sporcu kiralanamaz');
 if((await c.query("SELECT 1 FROM dynasty.transfer_listings WHERE athlete_id=$1 AND status='open'",[a.id])).rowCount)fail('Satış ilanı açık');
 const fee=BigInt(l.fee);await cashMove(c,id,'loan_fee',-fee,'loan-in:'+key);await cashMove(c,hint.company_id,'loan_income',fee,'loan-out:'+key);
 await c.query("UPDATE dynasty.player_loans SET status='active',borrower_id=$2,ends_at=clock_timestamp()+days*interval '1 day' WHERE id=$1",[key,target.id]);
 await c.query('UPDATE dynasty.athletes SET club_id=$2 WHERE id=$1',[a.id,target.id]);await c.query('UPDATE dynasty.athlete_contracts SET club_id=$2 WHERE id=$1',[a.contract_id,target.id]);await rates(c,id);await rates(c,hint.company_id);
 await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'transfer',$2,$3,$4) ON CONFLICT DO NOTHING",['player-loan:'+key,hint.sport,a.name+' kiralandı',target.name+' · '+l.days+' günlük kiralık sözleşme']);return (await c.query('SELECT * FROM dynasty.player_loans WHERE id=$1',[key])).rows[0]
 }))});
export async function returnPlayerLoans(){
 const {rows}=await pool.query("SELECT l.id,s.company_id AS source,b.company_id AS target FROM dynasty.player_loans l JOIN dynasty.clubs s ON s.id=l.lender_id JOIN dynasty.clubs b ON b.id=l.borrower_id WHERE l.status='active' AND l.ends_at<=clock_timestamp() ORDER BY l.ends_at LIMIT 30");
 for(const hint of rows)await tx(async c=>{for(const id of [hint.source,hint.target].sort())await settle(c,id);const {rows:[l]}=await c.query("SELECT * FROM dynasty.player_loans WHERE id=$1 AND status='active' AND ends_at<=clock_timestamp() FOR UPDATE",[hint.id]);if(!l)return;
 const {rows:[a]}=await c.query('SELECT id,name FROM dynasty.athletes WHERE id=$1 AND club_id=$2 FOR UPDATE',[l.athlete_id,l.borrower_id]);if(!a)throw Error('Loan athlete ownership invariant failed');
 await c.query("UPDATE dynasty.player_loans SET status='returned' WHERE id=$1",[l.id]);await c.query('UPDATE dynasty.athletes SET club_id=$2 WHERE id=$1',[a.id,l.lender_id]);await c.query('UPDATE dynasty.athlete_contracts SET club_id=$2 WHERE athlete_id=$1 AND ended_at IS NULL',[a.id,l.lender_id]);await rates(c,hint.source);await rates(c,hint.target);
 await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) SELECT $1,'transfer',sport,$2,name||' · Kiralama sona erdi' FROM dynasty.clubs WHERE id=$3 ON CONFLICT DO NOTHING",['loan-return:'+l.id,a.name+' kulübüne döndü',l.lender_id]);
 });
 await pool.query("UPDATE dynasty.player_loans l SET status='cancelled' WHERE status='open' AND NOT EXISTS(SELECT 1 FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.id=l.athlete_id AND a.club_id=l.lender_id AND ac.expires_at>clock_timestamp()+(l.days+1)*interval '1 day')");
}
export default router;
