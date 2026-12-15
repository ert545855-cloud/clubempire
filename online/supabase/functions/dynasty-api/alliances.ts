// Alliances: companies team up; every weekly challenge a member completes counts toward a shared goal.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {randomBytes} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';
import {currentWeek,giveGold} from './challenges.ts';

export const CREATE_COST=1000000n;
/** Shared weekly goal: completed challenges of all members. Each member claims each tier once per week. */
export const TIERS=[{tier:1,need:10,gold:20},{tier:2,need:25,gold:40},{tier:3,need:40,gold:80}];
export const CLAIM_AFTER_HOURS=24;
const fail=(m:string,s=409):never=>{throw new GameError(s,m)};
const code=()=>randomBytes(5).toString('hex').toUpperCase();

async function mine(c:pg.PoolClient,companyId:string,lock=false){
 const {rows:[m]}=await c.query('SELECT m.*,a.name,a.tag FROM dynasty.alliance_members m JOIN dynasty.alliances a ON a.id=m.alliance_id WHERE m.company_id=$1'+(lock?' FOR UPDATE OF m':''),[companyId]);
 return m as {company_id:string;alliance_id:string;role:'leader'|'officer'|'member';joined_at:Date;name:string;tag:string}|undefined;
}
const log=(c:pg.PoolClient,alliance:string,body:string)=>c.query('INSERT INTO dynasty.alliance_log(alliance_id,body) VALUES($1,$2)',[alliance,body]);
const companyName=async(c:pg.PoolClient,id:string)=>(await c.query('SELECT name FROM dynasty.companies WHERE id=$1',[id])).rows[0]?.name??'Bir şirket';

/** Weekly challenges completed by the alliance's current members this week. */
export async function weeklyDone(c:pg.PoolClient,allianceId:string,week:string){
 const {rows}=await c.query("SELECT m.company_id,count(r.code) FILTER(WHERE r.code LIKE 'weekly:%' AND r.code<>'weekly:all')::int AS done FROM dynasty.alliance_members m LEFT JOIN dynasty.reward_claims r ON r.company_id=m.company_id AND r.period=$2 WHERE m.alliance_id=$1 GROUP BY m.company_id",[allianceId,week]);
 return {total:rows.reduce((n,r)=>n+r.done,0),by:Object.fromEntries(rows.map(r=>[r.company_id,r.done]))as Record<string,number>};
}
async function view(c:pg.PoolClient,companyId:string){
 const w=await currentWeek(c),m=await mine(c,companyId);
 const {rows:list}=await c.query(`SELECT a.id,a.name,a.tag,a.description,a.open,a.member_limit,count(m.company_id)::int AS members,
   (SELECT count(*)::int FROM dynasty.reward_claims r JOIN dynasty.alliance_members x ON x.company_id=r.company_id WHERE x.alliance_id=a.id AND r.period=$1 AND r.code LIKE 'weekly:%' AND r.code<>'weekly:all') AS weekly
  FROM dynasty.alliances a JOIN dynasty.alliance_members m ON m.alliance_id=a.id GROUP BY a.id ORDER BY weekly DESC,members DESC,a.created_at LIMIT 30`,[w.key]);
 if(!m)return {week:{key:w.key,endsAt:w.ends},mine:null,list,createCost:CREATE_COST.toString(),tiers:TIERS};
 const {rows:[a]}=await c.query('SELECT id,name,tag,description,open,member_limit,created_at,CASE WHEN $2 IN (\'leader\',\'officer\') THEN invite_code END AS invite_code FROM dynasty.alliances WHERE id=$1',[m.alliance_id,m.role]);
 const done=await weeklyDone(c,m.alliance_id,w.key);
 const {rows:members}=await c.query(`SELECT m.company_id,m.role,m.joined_at,co.name AS company,co.level,p.username,(SELECT cl.name FROM dynasty.clubs cl WHERE cl.company_id=co.id ORDER BY cl.sport='football' DESC LIMIT 1) AS club
  FROM dynasty.alliance_members m JOIN dynasty.companies co ON co.id=m.company_id LEFT JOIN dynasty.user_profiles p ON p.user_id=co.owner_id WHERE m.alliance_id=$1 ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END,m.joined_at`,[m.alliance_id]);
 const {rows:claims}=await c.query("SELECT code FROM dynasty.reward_claims WHERE company_id=$1 AND period=$2 AND code LIKE 'alliance:%'",[companyId,w.key]);
 const canClaim=m.joined_at.getTime()<=Date.now()-CLAIM_AFTER_HOURS*3600000;
 const {rows:feed}=await c.query('SELECT body,created_at FROM dynasty.alliance_log WHERE alliance_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20',[m.alliance_id]);
 return {week:{key:w.key,endsAt:w.ends},list,createCost:CREATE_COST.toString(),tiers:TIERS,
  mine:{...a,role:m.role,members:members.map(x=>({...x,weekly:done.by[x.company_id]??0,me:x.company_id===companyId})),weekly:done.total,canClaimFrom:new Date(m.joined_at.getTime()+CLAIM_AFTER_HOURS*3600000),
   tiers:TIERS.map(t=>({...t,ready:done.total>=t.need&&canClaim,claimed:claims.some(x=>x.code==='alliance:'+t.tier)})),feed}};
}

const router=Router(),empty=z.object({}).strict();
const name=z.string().trim().min(3).max(32).regex(/^[\p{L}\p{N} .'-]+$/u,'İsimde yalnızca harf, rakam, boşluk ve . \' - kullanılabilir');
router.get('/alliances',async(_req,res)=>{res.json(await tx(async c=>view(c,await company(c,res.locals.user.id))))});
router.post('/alliances',async(req,res)=>{
 const v=z.object({name,tag:z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z0-9]{2,4}$/,'Kısaltma 2-4 harf veya rakam olmalı')),description:z.string().trim().max(200).default(''),open:z.boolean().default(true)}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  if(await mine(c,id))fail('Önce mevcut ittifakından ayrıl');
  if((await c.query('SELECT 1 FROM dynasty.alliances WHERE lower(name)=lower($1) OR tag=$2',[v.name,v.tag])).rowCount)fail('Bu isim ya da kısaltma kullanılıyor');
  const {rows:[a]}=await c.query('INSERT INTO dynasty.alliances(name,tag,description,open,invite_code) VALUES($1,$2,$3,$4,$5) RETURNING id',[v.name,v.tag,v.description,v.open,code()]);
  await cashMove(c,id,'alliance_create',-CREATE_COST,'alliance:'+a.id);
  await c.query("INSERT INTO dynasty.alliance_members(company_id,alliance_id,role) VALUES($1,$2,'leader')",[id,a.id]);
  await log(c,a.id,(await companyName(c,id))+' ittifakı kurdu.');
  return view(c,id);
 }));
});
router.post('/alliances/:id/join',async(req,res)=>{
 const aid=z.string().uuid().parse(req.params.id),v=z.object({code:z.string().trim().toUpperCase().max(20).optional()}).strict().parse(req.body??{});
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);
  const {rows:[a]}=await c.query('SELECT * FROM dynasty.alliances WHERE id=$1 FOR UPDATE',[aid]);if(!a)fail('İttifak bulunamadı',404);
  if(await mine(c,id))fail('Önce mevcut ittifakından ayrıl');
  if(!a.open&&v.code!==a.invite_code)fail('Bu ittifak kapalı: davet kodu gerekli',403);
  const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.alliance_members WHERE alliance_id=$1',[aid]);if(n.n>=a.member_limit)fail('İttifak dolu');
  await c.query("INSERT INTO dynasty.alliance_members(company_id,alliance_id,role) VALUES($1,$2,'member')",[id,aid]);
  await log(c,aid,(await companyName(c,id))+' ittifaka katıldı.');
  return view(c,id);
 }));
});
router.post('/alliances/leave',async(req,res)=>{
 empty.parse(req.body??{});
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),m=await mine(c,id,true);if(!m)fail('Bir ittifakta değilsin',404);
  await c.query('SELECT id FROM dynasty.alliances WHERE id=$1 FOR UPDATE',[m!.alliance_id]);
  await c.query('DELETE FROM dynasty.alliance_members WHERE company_id=$1',[id]);
  const who=await companyName(c,id);
  if(m!.role==='leader'){
   // Leadership passes to the longest-serving officer, then member; an empty alliance is dissolved.
   const {rows:[next]}=await c.query("SELECT company_id FROM dynasty.alliance_members WHERE alliance_id=$1 ORDER BY role='officer' DESC,joined_at LIMIT 1",[m!.alliance_id]);
   if(!next){await c.query('DELETE FROM dynasty.alliances WHERE id=$1',[m!.alliance_id]);return view(c,id)}
   await c.query("UPDATE dynasty.alliance_members SET role='leader' WHERE company_id=$1",[next.company_id]);
   await log(c,m!.alliance_id,who+' ayrıldı; liderlik '+(await companyName(c,next.company_id))+' şirketine geçti.');
  }else await log(c,m!.alliance_id,who+' ittifaktan ayrıldı.');
  return view(c,id);
 }));
});
router.post('/alliances/members/:company',async(req,res)=>{
 const target=z.string().uuid().parse(req.params.company),v=z.object({action:z.enum(['kick','promote','demote','lead'])}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),me=await mine(c,id,true);if(!me)fail('Bir ittifakta değilsin',404);
  const {rows:[t]}=await c.query('SELECT * FROM dynasty.alliance_members WHERE company_id=$1 AND alliance_id=$2 FOR UPDATE',[target,me!.alliance_id]);if(!t||target===id)fail('Üye bulunamadı',404);
  const rank={leader:2,officer:1,member:0} as const;
  if(v.action==='kick'){if(rank[me!.role]<=rank[t.role as keyof typeof rank])fail('Bu üyeyi çıkaramazsın',403);await c.query('DELETE FROM dynasty.alliance_members WHERE company_id=$1',[target]);await log(c,me!.alliance_id,(await companyName(c,target))+' ittifaktan çıkarıldı.')}
  else{if(me!.role!=='leader')fail('Bunu yalnızca lider yapabilir',403);
   if(v.action==='lead'){await c.query("UPDATE dynasty.alliance_members SET role='officer' WHERE company_id=$1",[id]);await c.query("UPDATE dynasty.alliance_members SET role='leader' WHERE company_id=$1",[target]);await log(c,me!.alliance_id,'Liderlik '+(await companyName(c,target))+' şirketine devredildi.')}
   else{await c.query('UPDATE dynasty.alliance_members SET role=$2 WHERE company_id=$1',[target,v.action==='promote'?'officer':'member']);await log(c,me!.alliance_id,(await companyName(c,target))+(v.action==='promote'?' yardımcı oldu.':' üye oldu.'))}}
  return view(c,id);
 }));
});
router.post('/alliances/settings',async(req,res)=>{
 const v=z.object({description:z.string().trim().max(200).optional(),open:z.boolean().optional(),newCode:z.literal(true).optional()}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),me=await mine(c,id);if(!me)fail('Bir ittifakta değilsin',404);if(me!.role==='member')fail('Ayarları lider ve yardımcılar değiştirebilir',403);
  await c.query('UPDATE dynasty.alliances SET description=coalesce($2,description),open=coalesce($3,open),invite_code=CASE WHEN $4 THEN $5 ELSE invite_code END WHERE id=$1',[me!.alliance_id,v.description??null,v.open??null,!!v.newCode,code()]);
  return view(c,id);
 }));
});
router.post('/alliances/claim/:tier',async(req,res)=>{
 const tier=z.coerce.number().int().min(1).max(TIERS.length).parse(req.params.tier);empty.parse(req.body??{});
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const me=await mine(c,id);if(!me)fail('Bir ittifakta değilsin',404);
  if(me!.joined_at.getTime()>Date.now()-CLAIM_AFTER_HOURS*3600000)fail('Yeni üyeler ortak ödülü katıldıktan '+CLAIM_AFTER_HOURS+' saat sonra alabilir');
  const w=await currentWeek(c),t=TIERS[tier-1],done=await weeklyDone(c,me!.alliance_id,w.key);
  if(done.total<t.need)fail('İttifak bu hafta '+done.total+'/'+t.need+' görevde');
  await giveGold(c,id,'alliance:'+tier,w.key,t.gold);
  return view(c,id);
 }));
});
export default router;
