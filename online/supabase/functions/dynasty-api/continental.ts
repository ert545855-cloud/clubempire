// Continental Cup: once per football league season the eight best clubs of the previous season
// (topped up with the strongest AI clubs) play two groups of four, semi-finals and a final.
// Knockout games that end level go to a penalty shoot-out from the real squads.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {createHash} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove} from './sports.ts';
import {SPORTS} from './game-rules.ts';
import {simulateLeague} from './competition-rules.ts';
import {selectedStrength} from './expansion.ts';
import {footballSquads} from './match-squad.ts';
import {consumeMatchBans,settleMatchDiscipline} from './match-discipline.ts';
import {penaltyShootout} from './continuous-football.ts';
import {recordAppearances} from './lifecycle.ts';
import {grantMatchXp} from './season-pass.ts';
import {writeMatchReport} from './match-report.ts';
import type {MatchAthlete} from './football-physics.ts';

export const CUP_NAME='Kıta Kupası';
export const PRIZES={entry:1000000n,win:300000n,draw:100000n,semi:1500000n,final:2000000n,champion:5000000n};
const DAY=86400000;
/** Game money is stored in kuruş; this is the player-facing lira text. */
export const tl=(k:bigint)=>new Intl.NumberFormat('tr-TR').format(Number(k)/100)+' ₺';

/** Seeds 1..8 snake into two groups so the top two seeds never meet before the final. */
export function drawGroups<T>(seeded:T[]):{A:T[];B:T[]}{return {A:[seeded[0],seeded[3],seeded[4],seeded[7]],B:[seeded[1],seeded[2],seeded[5],seeded[6]]}}
/** Single round robin for four teams: three matchdays, two games each, everyone at home once or twice. */
export const GROUP_ROUNDS:[number,number,number][]=[[1,0,1],[1,2,3],[2,3,0],[2,1,2],[3,0,2],[3,3,1]];

export type TableRow={club_id:string;seed:number;played:number;won:number;drawn:number;lost:number;gf:number;ga:number;points:number};
type Game={home_id:string;away_id:string;home_score:number|null;away_score:number|null;status:string};
/** Group table: points, goal difference, goals, head-to-head result, then seed. */
export function groupTable(entries:{club_id:string;seed:number}[],games:Game[]):TableRow[]{
 const rows=new Map(entries.map(e=>[e.club_id,{club_id:e.club_id,seed:e.seed,played:0,won:0,drawn:0,lost:0,gf:0,ga:0,points:0}]));
 const done=games.filter(g=>g.status==='finished'&&g.home_score!=null&&g.away_score!=null);
 for(const g of done){const h=rows.get(g.home_id),a=rows.get(g.away_id);if(!h||!a)continue;const hs=g.home_score!,as=g.away_score!;
  h.played++;a.played++;h.gf+=hs;h.ga+=as;a.gf+=as;a.ga+=hs;
  if(hs>as){h.won++;a.lost++;h.points+=3}else if(hs<as){a.won++;h.lost++;a.points+=3}else{h.drawn++;a.drawn++;h.points++;a.points++}}
 const h2h=(x:string,y:string)=>{let p=0;for(const g of done){if(g.home_id===x&&g.away_id===y)p+=Math.sign(g.home_score!-g.away_score!);if(g.home_id===y&&g.away_id===x)p+=Math.sign(g.away_score!-g.home_score!)}return p};
 return [...rows.values()].sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||h2h(b.club_id,a.club_id)||a.seed-b.seed);
}
const seedOf=(id:string)=>createHash('sha256').update(id).digest().readUInt32BE(0)&0x7fffffff;

/** Creates this season's edition once there is a finished previous season to qualify from. */
/** `only` pins the season and the season it qualifies from (tests share one database). */
export async function ensureContinental(now=Date.now(),only?:{season:string;previous:string}){
 return tx(async c=>{
  const {rows:[season]}=await c.query("SELECT s.* FROM dynasty.seasons s WHERE s.sport='football' AND s.starts_at<=to_timestamp($1/1000.0) AND s.ends_at>to_timestamp($1/1000.0)+interval '16 days' AND NOT EXISTS(SELECT 1 FROM dynasty.continental_editions e WHERE e.season_id=s.id) AND ($2::uuid IS NULL OR s.id=$2) ORDER BY s.starts_at DESC LIMIT 1 FOR UPDATE",[now,only?.season??null]);
  if(!season)return null;
  const {rows:[prev]}=await c.query("SELECT s.id FROM dynasty.seasons s WHERE s.sport='football' AND s.ends_at<=$1 AND EXISTS(SELECT 1 FROM dynasty.season_rewards r WHERE r.season_id=s.id) AND ($2::uuid IS NULL OR s.id=$2) ORDER BY s.ends_at DESC LIMIT 1",[season.starts_at,only?.previous??null]);
  if(!prev)return null;
  const {rows:qualified}=await c.query(`SELECT r.club_id,e.division,r.rank FROM dynasty.season_rewards r JOIN dynasty.competition_entries e ON e.season_id=r.season_id AND e.club_id=r.club_id
   JOIN dynasty.clubs cl ON cl.id=r.club_id JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id
   WHERE r.season_id=$1 AND cl.sport='football' AND (cl.ai_strength IS NOT NULL OR NOT u.suspended) ORDER BY e.division,r.rank,r.club_id LIMIT 8`,[prev.id]);
  const picked=qualified.map(q=>({club_id:q.club_id as string,label:q.division+'. Lig '+q.rank+'.'}));
  if(picked.length<8){const {rows:ai}=await c.query("SELECT id FROM dynasty.clubs WHERE sport='football' AND ai_strength IS NOT NULL AND id<>ALL($1::uuid[]) ORDER BY ai_strength DESC,id LIMIT $2",[picked.map(p=>p.club_id),8-picked.length]);
   for(const a of ai)picked.push({club_id:a.id,label:'Davetli'})}
  if(picked.length<8)return null;
  const {rows:[n]}=await c.query("SELECT count(*)::int+1 AS n FROM dynasty.continental_editions WHERE sport='football'");
  const {rows:[ed]}=await c.query("INSERT INTO dynasty.continental_editions(sport,season_id,number) VALUES('football',$1,$2) RETURNING id,number",[season.id,n.n]);
  const groups=drawGroups(picked.map((p,i)=>({...p,seed:i+1})));
  for(const [grp,list] of Object.entries(groups))for(const e of list)await c.query('INSERT INTO dynasty.continental_entries(edition_id,club_id,grp,seed,qualified_as) VALUES($1,$2,$3,$4,$5)',[ed.id,e.club_id,grp,e.seed,e.label]);
  // Matchdays three days apart at 18:00 UTC, starting tomorrow.
  const base=Math.floor(now/DAY)*DAY+DAY+18*3600000;
  for(const [grp,list] of Object.entries(groups))for(const [md,h,a] of GROUP_ROUNDS){const slot=(grp==='A'?0:2)+(GROUP_ROUNDS.filter(r=>r[0]===md).findIndex(r=>r[1]===h&&r[2]===a))+1;
   await c.query("INSERT INTO dynasty.continental_games(edition_id,stage,grp,matchday,slot,home_id,away_id,scheduled_at) VALUES($1,'group',$2,$3,$4,$5,$6,to_timestamp($7/1000.0))",[ed.id,grp,md,slot,list[h].club_id,list[a].club_id,base+(md-1)*3*DAY])}
  const {rows:owners}=await c.query('SELECT cl.id,cl.company_id,co.owner_id,ce.grp FROM dynasty.continental_entries ce JOIN dynasty.clubs cl ON cl.id=ce.club_id JOIN dynasty.companies co ON co.id=cl.company_id WHERE ce.edition_id=$1 AND cl.ai_strength IS NULL',[ed.id]);
  for(const o of owners){await settle(c,o.company_id);await cashMove(c,o.company_id,'continental_prize',PRIZES.entry,'continental:'+ed.id+':'+o.id+':entry');
   await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'season',$2)",[o.owner_id,CUP_NAME+' '+ed.number+'. turnuvaya katılmaya hak kazandın! Grup '+o.grp+'. Katılım primi '+tl(PRIZES.entry)+' hesabına yattı.'])}
  await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'cup','football',$2,$3) ON CONFLICT DO NOTHING",['continental:draw:'+ed.id,CUP_NAME+' '+ed.number+' kuraları çekildi','Geçen sezonun en iyi 8 kulübü iki grupta mücadele edecek. İlk maçlar yarın.']);
  return ed.id as string;
 });
}

async function pay(c:pg.PoolClient,clubId:string,amount:bigint,key:string){
 const {rows:[cl]}=await c.query('SELECT company_id,ai_strength FROM dynasty.clubs WHERE id=$1',[clubId]);
 if(!cl||cl.ai_strength!==null||amount<=0n)return;await settle(c,cl.company_id);await cashMove(c,cl.company_id,'continental_prize',amount,key);
}
async function notifyClubs(c:pg.PoolClient,ids:string[],body:(id:string)=>string){
 const {rows}=await c.query('SELECT cl.id,co.owner_id FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=ANY($1::uuid[]) AND cl.ai_strength IS NULL',[ids]);
 for(const r of rows)await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'season',$2)",[r.owner_id,body(r.id)]);
}

/** Plays due games (worker job) and moves the tournament forward. */
export async function processContinental(limit=4){
 const {rows:due}=await pool.query("SELECT id,edition_id FROM dynasty.continental_games WHERE status='scheduled' AND scheduled_at<=clock_timestamp() ORDER BY scheduled_at,slot LIMIT $1",[limit]);
 let played=0;
 for(const hint of due)await tx(async c=>{
  const {rows:[ed]}=await c.query('SELECT * FROM dynasty.continental_editions WHERE id=$1 FOR UPDATE',[hint.edition_id]);
  const {rows:[g]}=await c.query("SELECT * FROM dynasty.continental_games WHERE id=$1 AND status='scheduled' FOR UPDATE",[hint.id]);if(!g||!ed)return;
  const {rows:clubs}=await c.query('SELECT * FROM dynasty.clubs WHERE id=ANY($1::uuid[])',[[g.home_id,g.away_id]]);const h=clubs.find(x=>x.id===g.home_id),a=clubs.find(x=>x.id===g.away_id);
  if(!h||!a)return;
  for(const id of [h.company_id,a.company_id].sort())await settle(c,id);
  if((await c.query("SELECT 1 FROM dynasty.matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) UNION ALL SELECT 1 FROM dynasty.friendly_matches WHERE status='live' AND (home_id=ANY($1::uuid[]) OR away_id=ANY($1::uuid[])) LIMIT 1",[[h.id,a.id]])).rowCount)return;
  const hs=await selectedStrength(c,h.id,'football',h.tactic,true),as=await selectedStrength(c,a.id,'football',a.tactic,true);
  const squads=await footballSquads(c,'football',h.id,a.id,h.tactic,a.tactic,hs,as,true);
  const result=simulateLeague('football',hs,as,h.tactic,a.tactic,squads);
  await consumeMatchBans(c,'football',[h.id,a.id]);await settleMatchDiscipline(c,'continental:'+g.id,'football',result.events as any,true);
  await recordAppearances(c,'continental:'+g.id,h.id,a.id,result.events as any);
  let winner:string|null=result.home>result.away?h.id:result.home<result.away?a.id:null,shootout=null;
  if(!winner&&g.stage!=='group'){
   const takers=(squads??[]).map(s=>s.starters.filter((x:MatchAthlete)=>x.position!=='GK')) as [MatchAthlete[],MatchAthlete[]];
   const keepers=(squads??[]).map(s=>s.starters.find((x:MatchAthlete)=>x.position==='GK')??null) as [MatchAthlete|null,MatchAthlete|null];
   const weather=(result.events.at(-1) as any)?.weather?.code??0;
   const so=penaltyShootout(seedOf(g.id),takers.length===2?takers:[[],[]],keepers.length===2?keepers:[null,null],weather);
   shootout={home:so.home,away:so.away,kicks:so.kicks};winner=so.winner===0?h.id:a.id;
  }
  await c.query("UPDATE dynasty.continental_games SET status='finished',started_at=clock_timestamp(),finished_at=clock_timestamp(),home_score=$2,away_score=$3,events=$4,shootout=$5,winner_id=$6 WHERE id=$1",[g.id,result.home,result.away,JSON.stringify(result.events),shootout?JSON.stringify(shootout):null,winner]);
  await grantMatchXp(c,'continental',g.id,h.id,a.id,result.home,result.away);
  const stage=g.stage==='group'?'Grup '+g.grp+' · '+g.matchday+'. hafta':g.stage==='semi'?'Yarı final':'Final';
  const report=writeMatchReport(result.events as any,[h.name,a.name],[result.home,result.away],{id:g.id,competition:'continental',stage});
  const pens=shootout?'\n\nPenaltı atışlarında '+(winner===h.id?h.name:a.name)+' '+Math.max(shootout.home,shootout.away)+'-'+Math.min(shootout.home,shootout.away)+' kazandı ve tur atladı.':'';
  await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'cup','football',$2,$3) ON CONFLICT DO NOTHING",['continental:'+g.id,CUP_NAME+' · '+(shootout?(winner===h.id?h.name:a.name)+' penaltılarla tur atladı':report.title),report.body+pens]);
  if(g.stage==='group'){
   if(winner)await pay(c,winner,PRIZES.win,'continental:'+g.id+':win');else{await pay(c,h.id,PRIZES.draw,'continental:'+g.id+':draw:h');await pay(c,a.id,PRIZES.draw,'continental:'+g.id+':draw:a')}
   const {rows:games}=await c.query("SELECT home_id,away_id,home_score,away_score,status,grp FROM dynasty.continental_games WHERE edition_id=$1 AND stage='group'",[ed.id]);
   if(games.every(x=>x.status==='finished')){
    const {rows:entries}=await c.query('SELECT club_id,seed,grp FROM dynasty.continental_entries WHERE edition_id=$1',[ed.id]);
    const A=groupTable(entries.filter(e=>e.grp==='A'),games.filter(x=>x.grp==='A')),B=groupTable(entries.filter(e=>e.grp==='B'),games.filter(x=>x.grp==='B'));
    const {rows:[first]}=await c.query("SELECT min(scheduled_at) AS t FROM dynasty.continental_games WHERE edition_id=$1",[ed.id]);
    const at=Math.max(Date.now()+3600000,first.t.getTime()+10*DAY);
    for(const [slot,home,away] of [[1,A[0],B[1]],[2,B[0],A[1]]] as const)await c.query("INSERT INTO dynasty.continental_games(edition_id,stage,matchday,slot,home_id,away_id,scheduled_at) VALUES($1,'semi',4,$2,$3,$4,to_timestamp($5/1000.0)) ON CONFLICT DO NOTHING",[ed.id,slot,home.club_id,away.club_id,at]);
    await c.query("UPDATE dynasty.continental_editions SET status='knockout' WHERE id=$1",[ed.id]);
    const through=[A[0],A[1],B[0],B[1]].map(r=>r.club_id),out=[A[2],A[3],B[2],B[3]].map(r=>r.club_id);
    for(const id of through)await pay(c,id,PRIZES.semi,'continental:'+ed.id+':'+id+':semi');
    await notifyClubs(c,through,()=>CUP_NAME+': yarı finale kaldın! '+tl(PRIZES.semi)+' tur primi yattı.');
    await notifyClubs(c,out,()=>CUP_NAME+': grupta elendin. Gelecek sezon yeniden dene.');
   }
  }else if(g.stage==='semi'){
   const {rows:semis}=await c.query("SELECT slot,winner_id,status FROM dynasty.continental_games WHERE edition_id=$1 AND stage='semi' ORDER BY slot",[ed.id]);
   if(semis.length===2&&semis.every(x=>x.status==='finished')){
    const {rows:entries}=await c.query('SELECT club_id,seed FROM dynasty.continental_entries WHERE edition_id=$1 AND club_id=ANY($2::uuid[]) ORDER BY seed',[ed.id,semis.map(x=>x.winner_id)]);
    const at=Math.max(Date.now()+3600000,new Date(g.scheduled_at).getTime()+4*DAY);
    await c.query("INSERT INTO dynasty.continental_games(edition_id,stage,matchday,slot,home_id,away_id,scheduled_at) VALUES($1,'final',5,1,$2,$3,to_timestamp($4/1000.0)) ON CONFLICT DO NOTHING",[ed.id,entries[0].club_id,entries[1].club_id,at]);
    for(const e of entries)await pay(c,e.club_id,PRIZES.final,'continental:'+ed.id+':'+e.club_id+':final');
    await notifyClubs(c,entries.map(e=>e.club_id),()=>CUP_NAME+': finaldesin! '+tl(PRIZES.final)+' finalist primi yattı.');
   }
  }else{
   const loser=winner===h.id?a.id:h.id,champ=winner===h.id?h:a;
   await pay(c,winner!,PRIZES.champion,'continental:'+ed.id+':champion');
   await c.query("UPDATE dynasty.continental_editions SET status='finished',champion_id=$2,finished_at=clock_timestamp() WHERE id=$1",[ed.id,winner]);
   await c.query('UPDATE dynasty.companies SET reputation=least(100,reputation+5) WHERE id=$1 AND EXISTS(SELECT 1 FROM dynasty.clubs WHERE id=$2 AND ai_strength IS NULL)',[champ.company_id,champ.id]);
   await c.query('UPDATE dynasty.athletes SET morale=least(100,morale+12) WHERE club_id=$1',[winner]);
   await notifyClubs(c,[winner!],()=>CUP_NAME+' ŞAMPİYONU SENSİN! '+tl(PRIZES.champion)+' ödül, itibar +5.');
   await notifyClubs(c,[loser],()=>CUP_NAME+' finalini kaybettin. Yine de büyük bir sezondu.');
   await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'cup','football',$2,$3) ON CONFLICT DO NOTHING",['continental:champion:'+ed.id,champ.name+' '+CUP_NAME+' şampiyonu!',ed.number+'. turnuvanın finalinde '+result.home+'-'+result.away+(shootout?' (pen. '+shootout.home+'-'+shootout.away+')':'')+'.']);
  }
  played++;
 });
 return played;
}

const router=Router(),sportParam=z.enum(SPORTS);
router.get('/continental/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),own=await club(c,id,sport).catch(()=>null);
  const prizes=Object.fromEntries(Object.entries(PRIZES).map(([k,v])=>[k,v.toString()]));
  const {rows:history}=await c.query("SELECT e.number,e.finished_at,cl.name AS champion,cl.crest FROM dynasty.continental_editions e JOIN dynasty.clubs cl ON cl.id=e.champion_id WHERE e.sport=$1 AND e.status='finished' ORDER BY e.number DESC LIMIT 6",[sport]);
  const {rows:[ed]}=await c.query("SELECT id,number,status,champion_id,created_at,season_id FROM dynasty.continental_editions WHERE sport=$1 ORDER BY created_at DESC LIMIT 1",[sport]);
  if(!ed)return {name:CUP_NAME,edition:null,prizes,history,myClub:own?.id??null};
  const {rows:entries}=await c.query('SELECT ce.club_id,ce.grp,ce.seed,ce.qualified_as,cl.name,cl.crest,cl.ai_strength IS NOT NULL AS ai FROM dynasty.continental_entries ce JOIN dynasty.clubs cl ON cl.id=ce.club_id WHERE ce.edition_id=$1 ORDER BY ce.seed',[ed.id]);
  const {rows:games}=await c.query("SELECT g.id,g.stage,g.grp,g.matchday,g.slot,g.home_id,g.away_id,g.scheduled_at,g.status,g.home_score,g.away_score,g.winner_id,g.shootout->'home' AS pen_home,g.shootout->'away' AS pen_away,h.name AS home_name,a.name AS away_name FROM dynasty.continental_games g JOIN dynasty.clubs h ON h.id=g.home_id JOIN dynasty.clubs a ON a.id=g.away_id WHERE g.edition_id=$1 ORDER BY g.matchday,g.slot",[ed.id]);
  const tables=Object.fromEntries(['A','B'].map(grp=>[grp,groupTable(entries.filter(e=>e.grp===grp),games.filter(x=>x.grp===grp)).map(r=>({...r,name:entries.find(e=>e.club_id===r.club_id)?.name}))]));
  const mine=own?entries.some(e=>e.club_id===own.id):false;
  return {name:CUP_NAME,edition:{...ed,entries,tables,games},prizes,history,myClub:own?.id??null,qualified:mine};
 }));
});
export default router;
