// Weekly challenges: five per company each week (Monday 00:00 Istanbul), measured from real game records.
// Rewards are gold, recorded in reward_claims so they also count toward the season pass.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {createHash} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,GameError} from './sports.ts';

export type Ctx={company:string;user:string;start:string;end:string;football:boolean};
export type Challenge={code:string;title:string;description:string;target:number;gold:number;football?:boolean;progress:(c:pg.PoolClient,x:Ctx)=>Promise<number>};
const one=async(c:pg.PoolClient,sql:string,args:unknown[])=>Number((await c.query(sql,args)).rows[0]?.n??0);
// Finished official games of my clubs this week, from my side: gf/ga.
const OFFICIAL=`WITH mine AS (SELECT id FROM dynasty.clubs WHERE company_id=$1),
 g AS (SELECT home_id,away_id,home_score,away_score FROM dynasty.matches WHERE status='finished' AND finished_at>=$2 AND finished_at<$3
  UNION ALL SELECT home_id,away_id,home_score,away_score FROM dynasty.continental_games WHERE status='finished' AND finished_at>=$2 AND finished_at<$3),
 s AS (SELECT CASE WHEN g.home_id IN (SELECT id FROM mine) THEN home_score ELSE away_score END AS gf,CASE WHEN g.home_id IN (SELECT id FROM mine) THEN away_score ELSE home_score END AS ga,
  CASE WHEN g.home_id IN (SELECT id FROM mine) THEN g.away_id ELSE g.home_id END AS opp,CASE WHEN g.home_id IN (SELECT id FROM mine) THEN g.home_id ELSE g.away_id END AS own
  FROM g WHERE g.home_id IN (SELECT id FROM mine) OR g.away_id IN (SELECT id FROM mine))`;
export const CHALLENGES:Challenge[]=[
 {code:'league_wins',title:'Galibiyet serisi',description:'Bu hafta 3 resmî maç kazan.',target:3,gold:20,progress:(c,x)=>one(c,OFFICIAL+' SELECT count(*) FILTER(WHERE gf>ga)::int AS n FROM s',[x.company,x.start,x.end])},
 {code:'goals',title:'Gol yağmuru',description:'Resmî futbol maçlarında 8 gol at.',target:8,gold:15,football:true,progress:(c,x)=>one(c,OFFICIAL+' SELECT coalesce(sum(gf),0)::int AS n FROM s JOIN dynasty.clubs cl ON cl.id=s.own AND cl.sport=\'football\'',[x.company,x.start,x.end])},
 {code:'clean_sheet',title:'Kale kilit',description:'Gol yemeden bir resmî maç kazan.',target:1,gold:15,football:true,progress:(c,x)=>one(c,OFFICIAL+' SELECT count(*) FILTER(WHERE gf>ga AND ga=0)::int AS n FROM s',[x.company,x.start,x.end])},
 {code:'big_win',title:'Farklı galibiyet',description:'Bir resmî maçı en az 3 farkla kazan.',target:1,gold:20,football:true,progress:(c,x)=>one(c,OFFICIAL+' SELECT count(*) FILTER(WHERE gf-ga>=3)::int AS n FROM s',[x.company,x.start,x.end])},
 {code:'derby_win',title:'Derbinin galibi',description:'Rekabet ateşi 60\'ı geçmiş bir rakibi resmî maçta yen.',target:1,gold:25,football:true,progress:(c,x)=>one(c,OFFICIAL+' SELECT count(*)::int AS n FROM s JOIN dynasty.rivalries r ON r.club_a=least(s.own,s.opp) AND r.club_b=greatest(s.own,s.opp) AND r.heat>=60 WHERE gf>ga',[x.company,x.start,x.end])},
 {code:'friendlies',title:'Hazırlık maçları',description:'2 dostluk maçı oyna.',target:2,gold:10,progress:(c,x)=>one(c,"SELECT count(*)::int AS n FROM dynasty.friendly_matches f JOIN dynasty.clubs cl ON cl.id IN (f.home_id,f.away_id) AND cl.company_id=$1 WHERE f.status='finished' AND f.finished_at>=$2 AND f.finished_at<$3",[x.company,x.start,x.end])},
 {code:'training',title:'Antrenman haftası',description:'5 antrenman yaptır.',target:5,gold:10,progress:(c,x)=>one(c,"SELECT ((SELECT count(*) FROM dynasty.training_sessions t JOIN dynasty.clubs cl ON cl.id=t.club_id WHERE cl.company_id=$1 AND t.created_at>=$2 AND t.created_at<$3)+(SELECT count(*) FROM dynasty.timed_training WHERE company_id=$1 AND started_at>=$2 AND started_at<$3))::int AS n",[x.company,x.start,x.end])},
 {code:'signing',title:'Yeni yüz',description:'Bir oyuncuyu transfer et.',target:1,gold:15,progress:(c,x)=>one(c,'SELECT count(*)::int AS n FROM dynasty.transfers t JOIN dynasty.clubs cl ON cl.id=t.buyer_club_id WHERE cl.company_id=$1 AND t.created_at>=$2 AND t.created_at<$3',[x.company,x.start,x.end])},
 {code:'facility',title:'İnşaat bitti',description:'Bir tesis yatırımını tamamla.',target:1,gold:15,progress:(c,x)=>one(c,'SELECT count(*)::int AS n FROM dynasty.facility_upgrades u JOIN dynasty.company_facilities f ON f.id=u.facility_id JOIN dynasty.clubs cl ON cl.id=f.club_id WHERE cl.company_id=$1 AND u.completed_at>=$2 AND u.completed_at<$3',[x.company,x.start,x.end])},
 {code:'post',title:'Taraftarla buluş',description:'Toplulukta bir paylaşım yap.',target:1,gold:5,progress:(c,x)=>one(c,"SELECT count(*)::int AS n FROM dynasty.community_entries WHERE author_id=$1 AND kind='post' AND deleted_at IS NULL AND created_at>=$2 AND created_at<$3",[x.user,x.start,x.end])},
];
export const WEEKLY_COUNT=5,ALL_BONUS=50;

/** Five challenges for this company and week, stable for the whole week. */
export function pickChallenges(companyId:string,week:string,football:boolean){
 const pool=CHALLENGES.filter(x=>football||!x.football);
 return pool.map(x=>({x,k:createHash('sha256').update(companyId+':'+week+':'+x.code).digest().readUInt32BE(0)})).sort((a,b)=>a.k-b.k).slice(0,WEEKLY_COUNT).map(v=>v.x);
}
export async function currentWeek(c:pg.PoolClient){
 const {rows:[w]}=await c.query("SELECT to_char(date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul'),'YYYY-MM-DD') AS key,(date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul') AS start,((date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul')+interval '7 days') AT TIME ZONE 'Europe/Istanbul') AS ends");
 return w as {key:string;start:Date;ends:Date};
}
export async function weeklyState(c:pg.PoolClient,companyId:string,userId:string){
 const w=await currentWeek(c);
 const football=!!(await c.query("SELECT 1 FROM dynasty.clubs WHERE company_id=$1 AND sport='football'",[companyId])).rowCount;
 const ctx={company:companyId,user:userId,start:w.start.toISOString(),end:w.ends.toISOString(),football};
 const {rows:claims}=await c.query("SELECT code FROM dynasty.reward_claims WHERE company_id=$1 AND period=$2 AND code LIKE 'weekly:%'",[companyId,w.key]);
 const claimed=new Set(claims.map(r=>r.code));
 const list=[];for(const ch of pickChallenges(companyId,w.key,football)){const p=await ch.progress(c,ctx);list.push({code:ch.code,title:ch.title,description:ch.description,target:ch.target,gold:ch.gold,progress:Math.min(p,ch.target),done:p>=ch.target,claimed:claimed.has('weekly:'+ch.code)})}
 return {week:{key:w.key,endsAt:w.ends},challenges:list,bonus:{gold:ALL_BONUS,ready:list.every(x=>x.claimed),claimed:claimed.has('weekly:all')}};
}
async function giveGold(c:pg.PoolClient,companyId:string,code:string,period:string,gold:number){
 const {rowCount}=await c.query('INSERT INTO dynasty.reward_claims(company_id,code,period,gold) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[companyId,code,period,gold]);
 if(!rowCount)throw new GameError(409,'Bu ödülü zaten aldın');
 await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[companyId,gold]);
}
export {giveGold};

const router=Router();
router.get('/challenges',async(_req,res)=>{res.json(await tx(async c=>weeklyState(c,await company(c,res.locals.user.id),res.locals.user.id)))});
router.post('/challenges/:code/claim',async(req,res)=>{
 const code=z.string().regex(/^[a-z_]{2,24}$/).parse(req.params.code);z.object({}).strict().parse(req.body??{});
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const s=await weeklyState(c,id,res.locals.user.id);
  if(code==='all'){if(!s.bonus.ready)throw new GameError(409,'Önce bu haftanın beş görevini tamamla');await giveGold(c,id,'weekly:all',s.week.key,ALL_BONUS);return {gold:ALL_BONUS}}
  const ch=s.challenges.find(x=>x.code===code);if(!ch)throw new GameError(404,'Bu hafta böyle bir görev yok');
  if(!ch.done)throw new GameError(409,'Görev henüz tamamlanmadı');
  await giveGold(c,id,'weekly:'+code,s.week.key,ch.gold);return {gold:ch.gold};
 }));
});
export default router;
