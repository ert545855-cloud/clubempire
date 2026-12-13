import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';

// ---- Achievements -----------------------------------------------------------------------------

export type Metric='clubs'|'wins'|'goals'|'streak'|'titles'|'top2'|'board_met'|'bought'|'sold'|'big_buy'|'talks_done'|'max_squad'|'max_rating'|'young_star'|'max_facility'|'cash'|'cards'|'legendary'|'followers'|'posts'|'friendlies'|'login_streak';
export type Achievement={code:string;title:string;description:string;icon:string;tier:'bronze'|'silver'|'gold';metric:Metric;target:number;gold:number};
export const ACHIEVEMENTS:Achievement[]=[
 {code:'first_club',title:'İlk adım',description:'İlk kulübünü kur.',icon:'🏟️',tier:'bronze',metric:'clubs',target:1,gold:10},
 {code:'two_sports',title:'Çok branşlı',description:'İki farklı branşta kulüp sahibi ol.',icon:'🧩',tier:'silver',metric:'clubs',target:2,gold:25},
 {code:'holding',title:'Spor imparatorluğu',description:'Dört branşın hepsinde kulübün olsun.',icon:'👑',tier:'gold',metric:'clubs',target:4,gold:100},
 {code:'first_win',title:'İlk galibiyet',description:'İlk lig maçını kazan.',icon:'✅',tier:'bronze',metric:'wins',target:1,gold:10},
 {code:'wins_10',title:'Kazanma alışkanlığı',description:'10 lig maçı kazan.',icon:'🔟',tier:'silver',metric:'wins',target:10,gold:30},
 {code:'wins_50',title:'Galibiyet makinesi',description:'50 lig maçı kazan.',icon:'⚙️',tier:'gold',metric:'wins',target:50,gold:100},
 {code:'goals_100',title:'Gol yağmuru',description:'Futbol liginde toplam 100 gol at.',icon:'⚽',tier:'silver',metric:'goals',target:100,gold:40},
 {code:'streak_5',title:'Seri başladı',description:'Üst üste 5 lig maçı kazan.',icon:'🔥',tier:'silver',metric:'streak',target:5,gold:30},
 {code:'streak_10',title:'Durdurulamaz',description:'Üst üste 10 lig maçı kazan.',icon:'☄️',tier:'gold',metric:'streak',target:10,gold:100},
 {code:'champion',title:'Şampiyon',description:'Bir lig sezonunu birinci bitir.',icon:'🏆',tier:'gold',metric:'titles',target:1,gold:150},
 {code:'podium',title:'Yükselişte',description:'Bir sezonu ilk iki sırada bitir.',icon:'📈',tier:'silver',metric:'top2',target:1,gold:50},
 {code:'board_trust',title:'Yönetimin gözdesi',description:'Bir sezon hedefini tuttur.',icon:'🤝',tier:'bronze',metric:'board_met',target:1,gold:25},
 {code:'first_signing',title:'İlk imza',description:'İlk transferini yap.',icon:'✍️',tier:'bronze',metric:'bought',target:1,gold:15},
 {code:'first_sale',title:'Satıcı',description:'Bir oyuncunu başka kulübe sat.',icon:'💼',tier:'bronze',metric:'sold',target:1,gold:15},
 {code:'big_signing',title:'Bomba transfer',description:'Tek oyuncuya 100.000 ₺ ve üzeri bonservis öde.',icon:'💣',tier:'gold',metric:'big_buy',target:10000000,gold:60},
 {code:'negotiator',title:'Pazarlık ustası',description:'Görüşmeyle 5 transfer tamamla.',icon:'🗣️',tier:'silver',metric:'talks_done',target:5,gold:50},
 {code:'deep_squad',title:'Geniş kadro',description:'Bir kulübünde 25 oyuncu olsun.',icon:'👥',tier:'bronze',metric:'max_squad',target:25,gold:20},
 {code:'star_player',title:'Yıldız',description:'Kadronda 85 ve üzeri güçte bir oyuncu olsun.',icon:'⭐',tier:'silver',metric:'max_rating',target:85,gold:40},
 {code:'wonderkid',title:'Altyapıdan yıldız',description:'19 yaş ve altında, 65+ güçte bir oyuncun olsun.',icon:'🌱',tier:'silver',metric:'young_star',target:1,gold:40},
 {code:'facility_5',title:'Modern tesis',description:'Bir tesisi 5. seviyeye çıkar.',icon:'🏗️',tier:'silver',metric:'max_facility',target:5,gold:40},
 {code:'millionaire',title:'Milyoner',description:'Kasanda 1.000.000 ₺ olsun.',icon:'💰',tier:'gold',metric:'cash',target:100000000,gold:75},
 {code:'collector',title:'Kart koleksiyoncusu',description:'Epik ve üstü 10 oyuncu kartın olsun.',icon:'🃏',tier:'silver',metric:'cards',target:10,gold:40},
 {code:'legend',title:'Efsane kart',description:'Efsanevi bir oyuncu kartı edin.',icon:'💎',tier:'gold',metric:'legendary',target:1,gold:60},
 {code:'influencer',title:'Takip edilen',description:'10 takipçiye ulaş.',icon:'📣',tier:'bronze',metric:'followers',target:10,gold:20},
 {code:'first_post',title:'Sesini duyur',description:'Toplulukta ilk paylaşımını yap.',icon:'📝',tier:'bronze',metric:'posts',target:1,gold:5},
 {code:'friendly_5',title:'Dostluk turnuvası',description:'5 dostluk maçı oyna.',icon:'🤜',tier:'bronze',metric:'friendlies',target:5,gold:20},
 {code:'loyal_7',title:'Sadık başkan',description:'7 gün üst üste giriş ödülünü al.',icon:'📅',tier:'silver',metric:'login_streak',target:7,gold:30},
];

/** Longest run of wins at the end of a result list (oldest first). */
export function currentStreak(results:number[]){let n=0;for(let i=results.length-1;i>=0&&results[i]>0;i--)n++;return n}
/** Best run of wins anywhere in a result list. */
export function bestStreak(results:number[]){let best=0,run=0;for(const d of results){run=d>0?run+1:0;best=Math.max(best,run)}return best}

export async function metrics(c:pg.PoolClient,companyId:string,userId:string):Promise<Record<Metric,number>>{
 const {rows:[m]}=await c.query(`WITH my AS (SELECT id,sport FROM dynasty.clubs WHERE company_id=$1),
  lm AS (SELECT m.finished_at,CASE WHEN m.home_id IN (SELECT id FROM my) THEN m.home_id ELSE m.away_id END AS club,
         CASE WHEN m.home_id IN (SELECT id FROM my) THEN m.home_score-m.away_score ELSE m.away_score-m.home_score END AS d,
         CASE WHEN m.home_id IN (SELECT id FROM my) THEN m.home_score ELSE m.away_score END AS gf
         FROM dynasty.matches m WHERE m.status='finished' AND (m.home_id IN (SELECT id FROM my) OR m.away_id IN (SELECT id FROM my)))
  SELECT (SELECT count(*) FROM my)::int AS clubs,
   (SELECT count(*) FROM lm WHERE d>0)::int AS wins,
   (SELECT coalesce(sum(gf),0) FROM lm WHERE club IN (SELECT id FROM my WHERE sport='football'))::int AS goals,
   (SELECT coalesce(json_agg(json_build_object('club',club,'d',d) ORDER BY finished_at),'[]') FROM lm) AS results,
   (SELECT count(*) FROM dynasty.season_rewards r WHERE r.club_id IN (SELECT id FROM my) AND r.rank=1 AND r.amount>0)::int AS titles,
   (SELECT count(*) FROM dynasty.season_rewards r WHERE r.club_id IN (SELECT id FROM my) AND r.rank<=2 AND r.amount>0)::int AS top2,
   (SELECT count(*) FROM dynasty.board_goals g WHERE g.club_id IN (SELECT id FROM my) AND g.status='met')::int AS board_met,
   (SELECT count(*) FROM dynasty.transfers t WHERE t.buyer_club_id IN (SELECT id FROM my))::int AS bought,
   (SELECT count(*) FROM dynasty.transfers t WHERE t.seller_club_id IN (SELECT id FROM my))::int AS sold,
   (SELECT coalesce(max(t.price),0) FROM dynasty.transfers t WHERE t.buyer_club_id IN (SELECT id FROM my))::bigint AS big_buy,
   (SELECT count(*) FROM dynasty.transfer_talks t WHERE t.buyer_club_id IN (SELECT id FROM my) AND t.status='completed')::int AS talks_done,
   (SELECT coalesce(max(n),0) FROM (SELECT count(*) AS n FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my) GROUP BY club_id) x)::int AS max_squad,
   (SELECT coalesce(max(rating),0) FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my))::int AS max_rating,
   (SELECT count(*) FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my) AND age<=19 AND rating>=65)::int AS young_star,
   (SELECT coalesce(max(level),0) FROM dynasty.company_facilities WHERE club_id IN (SELECT id FROM my))::int AS max_facility,
   (SELECT cash FROM dynasty.company_finances WHERE company_id=$1)::bigint AS cash,
   (SELECT count(*) FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my) AND card_rarity<>'standard')::int AS cards,
   (SELECT count(*) FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my) AND card_rarity='legendary')::int AS legendary,
   (SELECT count(*) FROM dynasty.community_follows WHERE followed_id=$2)::int AS followers,
   (SELECT count(*) FROM dynasty.community_entries WHERE author_id=$2 AND kind='post' AND deleted_at IS NULL)::int AS posts,
   (SELECT count(*) FROM dynasty.friendly_matches f WHERE f.status='finished' AND (f.home_id IN (SELECT id FROM my) OR f.away_id IN (SELECT id FROM my)))::int AS friendlies,
   (SELECT coalesce(max(best_streak),0) FROM dynasty.daily_logins WHERE company_id=$1)::int AS login_streak`,[companyId,userId]);
 const byClub=new Map<string,number[]>();for(const r of m.results as {club:string;d:number}[]){const l=byClub.get(r.club)??[];l.push(r.d);byClub.set(r.club,l)}
 const streak=Math.max(0,...[...byClub.values()].map(bestStreak));
 const {results:_r,...rest}=m;
 return {...Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,Number(v)])),streak} as Record<Metric,number>;
}
/** Unlocks every achievement whose target is reached, pays its gold once and tells the owner. */
export async function checkAchievements(c:pg.PoolClient,companyId:string,userId:string){
 const m=await metrics(c,companyId,userId),fresh:Achievement[]=[];
 for(const a of ACHIEVEMENTS){
  if(m[a.metric]<a.target)continue;
  const {rowCount}=await c.query('INSERT INTO dynasty.achievements(company_id,code,gold) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[companyId,a.code,a.gold]);
  if(rowCount)fresh.push(a);
 }
 if(fresh.length){
  const gold=fresh.reduce((n,a)=>n+a.gold,0);
  await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[companyId,gold]);
  for(const a of fresh)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'achievement',$2)",[userId,a.icon+' Başarım açıldı: '+a.title+' · +'+a.gold+' altın']);
 }
 await c.query('INSERT INTO dynasty.achievement_checks(company_id,checked_at) VALUES($1,clock_timestamp()) ON CONFLICT(company_id) DO UPDATE SET checked_at=excluded.checked_at',[companyId]);
 return {metrics:m,fresh};
}
/** Badges for a profile: unlocked achievements, rarest first. */
export async function badges(c:pg.Pool|pg.PoolClient,companyId:string,limit=8){
 const {rows}=await c.query('SELECT code,unlocked_at FROM dynasty.achievements WHERE company_id=$1 ORDER BY unlocked_at DESC',[companyId]);
 const rank={gold:0,silver:1,bronze:2};
 const list=rows.map(r=>({...ACHIEVEMENTS.find(a=>a.code===r.code)!,unlocked_at:r.unlocked_at})).filter(a=>a.code);
 return {count:list.length,total:ACHIEVEMENTS.length,top:list.sort((a,b)=>rank[a.tier]-rank[b.tier]).slice(0,limit).map(({code,title,icon,tier})=>({code,title,icon,tier}))};
}
/** Worker: keep achievements current for companies that have not opened the screen lately. */
export async function checkAchievementBatch(limit=10){
 const {rows}=await pool.query(`SELECT co.id,co.owner_id FROM dynasty.companies co JOIN dynasty.users u ON u.id=co.owner_id AND NOT u.suspended
  LEFT JOIN dynasty.achievement_checks ch ON ch.company_id=co.id WHERE ch.checked_at IS NULL OR ch.checked_at<clock_timestamp()-interval '15 minutes' ORDER BY ch.checked_at NULLS FIRST LIMIT $1`,[limit]);
 for(const r of rows)await tx(async c=>{await checkAchievements(c,r.id,r.owner_id)});
 return rows.length;
}

// ---- Daily rewards ----------------------------------------------------------------------------

export const DAILY:{day:number;gold:number;cash:bigint;label:string}[]=[
 {day:1,gold:5,cash:0n,label:'5 altın'},{day:2,gold:0,cash:1000000n,label:'10.000 ₺'},{day:3,gold:10,cash:0n,label:'10 altın'},
 {day:4,gold:0,cash:2000000n,label:'20.000 ₺'},{day:5,gold:15,cash:0n,label:'15 altın'},{day:6,gold:0,cash:3000000n,label:'30.000 ₺'},
 {day:7,gold:40,cash:3000000n,label:'40 altın + 30.000 ₺'},
];
/** Next streak after a claim on `today`: yesterday continues the run, anything older starts it again. */
export function nextStreak(lastDay:string|null,today:string,streak:number){
 if(!lastDay)return 1;
 const gap=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(lastDay+'T00:00:00Z'))/86400000);
 return gap===1?streak+1:1;
}
export const cycleDay=(streak:number)=>((Math.max(1,streak)-1)%7)+1;
const TODAY="to_char(now() AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD')";

const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const router=Router();
router.get('/achievements',async(_req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id);
 const {metrics:m,fresh}=await checkAchievements(c,id,res.locals.user.id);
 const {rows}=await c.query('SELECT code,unlocked_at FROM dynasty.achievements WHERE company_id=$1',[id]);
 const got=new Map(rows.map(r=>[r.code,r.unlocked_at]));
 return {fresh:fresh.map(a=>a.code),unlocked:got.size,total:ACHIEVEMENTS.length,
  achievements:ACHIEVEMENTS.map(a=>({...a,progress:Math.min(m[a.metric],a.target),unlocked_at:got.get(a.code)??null}))};
})));
router.get('/daily-reward',async(_req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id);
 const {rows:[d]}=await c.query(`SELECT ${TODAY} AS today,l.streak,l.best_streak,to_char(l.last_day,'YYYY-MM-DD') AS last_day FROM (SELECT 1) x LEFT JOIN dynasty.daily_logins l ON l.company_id=$1`,[id]);
 const claimed=d.last_day===d.today,next=claimed?d.streak:nextStreak(d.last_day,d.today,d.streak??0);
 return {today:d.today,claimed,streak:claimed?d.streak:(next>1?next-1:0),best:d.best_streak??0,day:cycleDay(next),rewards:DAILY.map(r=>({...r,cash:r.cash.toString()}))};
})));
router.post('/daily-reward/claim',async(req,res)=>{
 z.object({}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  const {rows:[d]}=await c.query(`SELECT ${TODAY} AS today,l.streak,to_char(l.last_day,'YYYY-MM-DD') AS last_day FROM (SELECT 1) x LEFT JOIN dynasty.daily_logins l ON l.company_id=$1`,[id]);
  if(d.last_day===d.today)fail('Bugünün ödülünü aldın; yarın yeni ödül seni bekliyor');
  const streak=nextStreak(d.last_day,d.today,d.streak??0),reward=DAILY[cycleDay(streak)-1];
  const {rowCount}=await c.query("INSERT INTO dynasty.reward_claims(company_id,code,period,gold) VALUES($1,'daily_login',$2,$3) ON CONFLICT DO NOTHING",[id,d.today,reward.gold]);
  if(!rowCount)fail('Bugünün ödülünü aldın');
  await c.query(`INSERT INTO dynasty.daily_logins(company_id,streak,best_streak,last_day) VALUES($1,$2,$2,$3::date)
   ON CONFLICT(company_id) DO UPDATE SET streak=$2,best_streak=greatest(dynasty.daily_logins.best_streak,$2),last_day=$3::date`,[id,streak,d.today]);
  if(reward.gold)await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[id,reward.gold]);
  if(reward.cash>0n)await cashMove(c,id,'daily_reward',reward.cash,'daily:'+id+':'+d.today);
  const {fresh}=await checkAchievements(c,id,res.locals.user.id);
  return {streak,day:reward.day,gold:reward.gold,cash:reward.cash.toString(),label:reward.label,achievements:fresh.map(a=>({code:a.code,title:a.title,icon:a.icon,gold:a.gold}))};
 }));
});
export default router;
