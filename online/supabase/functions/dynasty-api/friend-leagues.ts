import {randomBytes,randomInt} from 'node:crypto';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {club,company,GameError} from './sports.ts';
import {roundRobin} from './ai-league.ts';
import {selectedStrength} from './expansion.ts';
import {footballSquads} from './match-squad.ts';
import {simulateLeague} from './competition-rules.ts';
type Team={id:string;name:string;club_id:string|null;ai_strength:number|null};
type Result={home_id:string;away_id:string;home_score:number|null;away_score:number|null};
export function privateRounds(ids:string[]){
 if(ids.length<4||ids.length>20||new Set(ids).size!==ids.length)throw Error('Geçersiz takım sayısı');
 const padded:(string|null)[]=[...ids];if(padded.length%2)padded.push(null);
 return roundRobin(padded).map(round=>round.filter((p):p is [string,string]=>p[0]!==null&&p[1]!==null));
}
export function privateStandings(teams:Team[],games:Result[]){
 const rows=teams.map(t=>({...t,played:0,won:0,drawn:0,lost:0,gf:0,ga:0,points:0}));
 const map=new Map(rows.map(t=>[t.id,t]));
 for(const g of games){if(g.home_score===null||g.away_score===null)continue;const h=map.get(g.home_id),a=map.get(g.away_id);if(!h||!a)continue;
 const apply=(t:typeof h,x:number,y:number)=>{t.played++;t.gf+=x;t.ga+=y;if(x>y){t.won++;t.points+=3}else if(x===y){t.drawn++;t.points++}else t.lost++};apply(h,g.home_score,g.away_score);apply(a,g.away_score,g.home_score)}
 return rows.sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.id.localeCompare(b.id));
}
const botNames=['Kuzey Mızrakları','Gökova Yıldızları','Doruk Muhafızları','Aytaşı FK','Kızıl Vadi','Yelkovan SK','Zümrüt Kale','Gümüş Poyraz','Kardelen United','Ufuk Kartalları','Kıvılcım FK','Altın Hisar','Mavi Çınar','Kuzey Işıkları','Kumru Athletic','Mercan Ovası','Kara Turna','Ayaz City','Yankı Spor','Duru Zirve'];
const router=Router(),uuid=z.string().uuid(),empty=z.object({}).strict(),fail=(msg:string,status=409):never=>{throw new GameError(status,msg)};
async function myClub(c:pg.PoolClient,user:string){return club(c,await company(c,user),'football')}
async function getLeague(c:pg.PoolClient,id:string,clubId:string,owner=false){
 const {rows:[l]}=await c.query('SELECT l.* FROM dynasty.friend_leagues l WHERE l.id=$1 AND EXISTS(SELECT 1 FROM dynasty.friend_league_teams t WHERE t.league_id=l.id AND t.club_id=$2) FOR UPDATE OF l',[id,clubId]);
 if(!l)return fail('Özel lig bulunamadı',404);if(owner&&l.owner_club_id!==clubId)return fail('Yalnızca lig sahibi bu işlemi yapabilir',403);return l;
}
async function detail(c:pg.PoolClient,l:any,clubId:string){
 const {rows:teams}=await c.query('SELECT id,club_id,name,ai_strength FROM dynasty.friend_league_teams WHERE league_id=$1 ORDER BY id',[l.id]);
 const {rows:games}=await c.query('SELECT id,round,home_id,away_id,scheduled_at,finished_at,home_score,away_score FROM dynasty.friend_league_games WHERE league_id=$1 ORDER BY round,scheduled_at,id',[l.id]);
 const {rows:[champ]}=await c.query('SELECT team_id,club_id,awarded_at FROM dynasty.friend_league_badges WHERE league_id=$1',[l.id]);
 return {id:l.id,name:l.name,capacity:l.capacity,inviteCode:l.invite_code,status:l.status,owner:l.owner_club_id===clubId,ownerClubId:l.owner_club_id,teams,standings:privateStandings(teams,games),fixtures:games,champion:champ??null};
}
async function membershipLimit(c:pg.PoolClient,clubId:string){
 await c.query('SELECT id FROM dynasty.clubs WHERE id=$1 FOR UPDATE',[clubId]);
 const {rows:[r]}=await c.query("SELECT count(*)::int AS n FROM dynasty.friend_league_teams t JOIN dynasty.friend_leagues l ON l.id=t.league_id WHERE t.club_id=$1 AND l.status<>'finished'",[clubId]);if(r.n>=5)fail('En fazla 5 aktif özel lige katılabilirsin');
}
router.get('/friend-leagues',async(_req,res)=>res.json(await tx(async c=>{
 const cl=await myClub(c,res.locals.user.id);
 const {rows:leagues}=await c.query("SELECT l.id,l.name,l.capacity,l.status,(l.owner_club_id=$1) AS owner,(SELECT count(*)::int FROM dynasty.friend_league_teams t WHERE t.league_id=l.id) AS members FROM dynasty.friend_leagues l JOIN dynasty.friend_league_teams m ON m.league_id=l.id WHERE m.club_id=$1 ORDER BY l.created_at DESC LIMIT 50",[cl.id]);
 const {rows:badges}=await c.query('SELECT l.id,l.name,b.awarded_at FROM dynasty.friend_league_badges b JOIN dynasty.friend_leagues l ON l.id=b.league_id WHERE b.club_id=$1 ORDER BY b.awarded_at DESC LIMIT 50',[cl.id]);return {leagues,badges};
})));
router.post('/friend-leagues',async(req,res)=>{
 const v=z.object({name:z.string().trim().min(3).max(40),capacity:z.number().int().min(4).max(20)}).strict().parse(req.body);
 res.json(await tx(async c=>{const cl=await myClub(c,res.locals.user.id);await membershipLimit(c,cl.id);
 const {rows:[l]}=await c.query('INSERT INTO dynasty.friend_leagues(owner_club_id,name,capacity,invite_code) VALUES($1,$2,$3,$4) RETURNING *',[cl.id,v.name,v.capacity,randomBytes(6).toString('hex').toUpperCase()]);
 await c.query('INSERT INTO dynasty.friend_league_teams(league_id,club_id,name) VALUES($1,$2,$3)',[l.id,cl.id,cl.name]);return detail(c,l,cl.id)}));
});
router.post('/friend-leagues/join',async(req,res)=>{
 const v=z.object({code:z.string().trim().toUpperCase().regex(/^[A-F0-9]{12}$/)}).strict().parse(req.body);
 res.json(await tx(async c=>{const cl=await myClub(c,res.locals.user.id);await c.query('SELECT id FROM dynasty.clubs WHERE id=$1 FOR UPDATE',[cl.id]);
 const {rows:[l]}=await c.query('SELECT * FROM dynasty.friend_leagues WHERE invite_code=$1 FOR UPDATE',[v.code]);if(!l)return fail('Davet kodu bulunamadı',404);
 if((await c.query('SELECT 1 FROM dynasty.friend_league_teams WHERE league_id=$1 AND club_id=$2',[l.id,cl.id])).rowCount)return detail(c,l,cl.id);
 if(l.status!=='open')return fail('Lig başladı');await membershipLimit(c,cl.id);
 const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.friend_league_teams WHERE league_id=$1',[l.id]);if(n.n>=l.capacity)return fail('Lig dolu');
 await c.query('INSERT INTO dynasty.friend_league_teams(league_id,club_id,name) VALUES($1,$2,$3)',[l.id,cl.id,cl.name]);return detail(c,l,cl.id)}));
});
router.get('/friend-leagues/:id',async(req,res)=>{const id=uuid.parse(req.params.id);res.json(await tx(async c=>{const cl=await myClub(c,res.locals.user.id);return detail(c,await getLeague(c,id,cl.id),cl.id)}))});
router.post('/friend-leagues/:id/remove',async(req,res)=>{
 const id=uuid.parse(req.params.id),v=z.object({teamId:uuid}).strict().parse(req.body);
 res.json(await tx(async c=>{const cl=await myClub(c,res.locals.user.id),l=await getLeague(c,id,cl.id,true);if(l.status!=='open')return fail('Lig başladıktan sonra takım çıkarılamaz');
 const r=await c.query('DELETE FROM dynasty.friend_league_teams WHERE league_id=$1 AND id=$2 AND club_id<>$3 RETURNING id',[id,v.teamId,cl.id]);if(!r.rowCount)return fail('Takım çıkarılamadı');return detail(c,l,cl.id)}));
});
router.post('/friend-leagues/:id/start',async(req,res)=>{
 const id=uuid.parse(req.params.id);empty.parse(req.body);
 res.json(await tx(async c=>{const cl=await myClub(c,res.locals.user.id),l=await getLeague(c,id,cl.id,true);if(l.status!=='open')return detail(c,l,cl.id);
 const {rows:members}=await c.query('SELECT id FROM dynasty.friend_league_teams WHERE league_id=$1 ORDER BY id',[id]);const ids:string[]=members.map(t=>t.id);
 for(let i=ids.length;i<l.capacity;i++){const {rows:[t]}=await c.query('INSERT INTO dynasty.friend_league_teams(league_id,name,ai_strength) VALUES($1,$2,$3) RETURNING id',[id,botNames[i- members.length]+' (AI)',randomInt(48,68)]);ids.push(t.id)}
 const rounds=privateRounds(ids);
 for(let i=0;i<rounds.length;i++)for(const [h,a] of rounds[i])await c.query("INSERT INTO dynasty.friend_league_games(league_id,round,home_id,away_id,scheduled_at) VALUES($1,$2,$3,$4,clock_timestamp()+($2::int*15)*interval '1 minute')",[id,i+1,h,a]);
 await c.query("UPDATE dynasty.friend_leagues SET status='running',started_at=clock_timestamp() WHERE id=$1",[id]);return detail(c,{...l,status:'running'},cl.id)}));
});
// These are isolated exhibition competitions: no main-league points, cash, injuries or bans are mutated.
export async function processFriendLeagues(limit=2){
 const {rows:due}=await pool.query("SELECT g.id,g.league_id FROM dynasty.friend_league_games g JOIN dynasty.friend_leagues l ON l.id=g.league_id WHERE l.status='running' AND g.finished_at IS NULL AND g.scheduled_at<=clock_timestamp() ORDER BY g.scheduled_at,g.id LIMIT $1",[limit]);
 for(const hint of due)await tx(async c=>{
 const {rows:[l]}=await c.query("SELECT * FROM dynasty.friend_leagues WHERE id=$1 AND status='running' FOR UPDATE",[hint.league_id]);if(!l)return;
 const {rows:[g]}=await c.query('SELECT * FROM dynasty.friend_league_games WHERE id=$1 AND finished_at IS NULL AND scheduled_at<=clock_timestamp() FOR UPDATE',[hint.id]);if(!g)return;
 const {rows:teams}=await c.query('SELECT t.*,cl.tactic FROM dynasty.friend_league_teams t LEFT JOIN dynasty.clubs cl ON cl.id=t.club_id WHERE t.id=ANY($1::uuid[])',[[g.home_id,g.away_id]]);
 const h=teams.find(t=>t.id===g.home_id),a=teams.find(t=>t.id===g.away_id);if(!h||!a)throw Error('Özel lig kadrosu eksik');
 const ht=h.tactic??'balanced',at=a.tactic??'balanced',hs=h.club_id?await selectedStrength(c,h.club_id,'football',ht,false):h.ai_strength,as=a.club_id?await selectedStrength(c,a.club_id,'football',at,false):a.ai_strength;
 const squads=await footballSquads(c,'football',h.club_id,a.club_id,ht,at,hs,as,false),result=simulateLeague('football',hs,as,ht,at,squads);
 await c.query('UPDATE dynasty.friend_league_games SET home_score=$2,away_score=$3,finished_at=clock_timestamp() WHERE id=$1',[g.id,result.home,result.away]);
 if(!(await c.query('SELECT 1 FROM dynasty.friend_league_games WHERE league_id=$1 AND finished_at IS NULL LIMIT 1',[l.id])).rowCount){
 const {rows:members}=await c.query('SELECT id,name,club_id,ai_strength FROM dynasty.friend_league_teams WHERE league_id=$1',[l.id]),{rows:games}=await c.query('SELECT home_id,away_id,home_score,away_score FROM dynasty.friend_league_games WHERE league_id=$1',[l.id]);const winner=privateStandings(members,games)[0];
 await c.query('INSERT INTO dynasty.friend_league_badges(league_id,team_id,club_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[l.id,winner.id,winner.club_id]);await c.query("UPDATE dynasty.friend_leagues SET status='finished',finished_at=clock_timestamp() WHERE id=$1",[l.id]);
 }
 });
}
export default router;
