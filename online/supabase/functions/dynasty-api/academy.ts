import {randomInt} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,completeUpgrades,rates,GameError} from './sports.ts';
import {createAthlete,uniqueName,RULES} from './game-rules.ts';
const DAY=86400000,SEASON=30*DAY;
export function seasonStart(now:number){return Math.floor(now/SEASON)*SEASON}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export function intakeCount(level:number){return 3+Number(level>=4)+Number(level>=8)}
export function potentialRange(potential:number,rating:number,scout:number){
 const radius=Math.max(2,Math.round(14-clamp(scout,0,100)*.12));
 return {min:Math.max(rating,potential-radius),max:Math.min(100,potential+radius)};
}
export function youthProgress(initial:number,potential:number,entryAge:number,created:number,now:number,level:number){
 const weeks=Math.max(0,Math.min(12,Math.floor((now-created)/(7*DAY)))),gain=1+Number(level>=6);
 const history=Array.from({length:weeks+1},(_,week)=>({week,rating:Math.min(potential,initial+week*gain)}));
 return {rating:history[history.length-1].rating,age:Math.min(18,entryAge+Math.max(0,Math.floor((now-created)/SEASON))),history};
}
export function makeProspect(level:number,position:string,names:Set<string>){
 const a=createAthlete('football',position),rating=clamp(randomInt(35,49)+level,35,65),potential=clamp(rating+randomInt(15,31)+level*2,rating,98);
 return {name:uniqueName(names),age:randomInt(15,18),position,rating,potential,attributes:Object.fromEntries(Object.entries(a.attributes).map(([k,v])=>[k,clamp(v-a.rating+rating,20,95)]))};
}
// Existing academy facility is the source of quality; scouting assignments remain separate.
export async function ensureIntake(c:pg.PoolClient,clubId:string){
 const {rows:[cl]}=await c.query("SELECT id FROM dynasty.clubs WHERE id=$1 AND sport='football' AND ai_strength IS NULL FOR UPDATE",[clubId]);if(!cl)return;
 const {rows:[f]}=await c.query("SELECT coalesce((SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='academy'),1) AS level,clock_timestamp() AS now",[clubId]);
 const start=new Date(seasonStart(f.now.getTime()));
 const claim=await c.query('INSERT INTO dynasty.academy_intakes(club_id,season_start,facility_level) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING club_id',[clubId,start,f.level]);if(!claim.rowCount)return;
 const {rows:n}=await c.query("SELECT name FROM dynasty.athletes WHERE club_id=$1 UNION SELECT name FROM dynasty.academy_prospects WHERE club_id=$1",[clubId]);const names=new Set<string>(n.map(x=>x.name));
 const positions=[...new Set(RULES.football.positions)];
 for(let i=0;i<intakeCount(f.level);i++){
 const a=makeProspect(f.level,positions.splice(randomInt(positions.length),1)[0],names);
 await c.query('INSERT INTO dynasty.academy_prospects(club_id,season_start,name,age,position,initial_rating,potential,attributes) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[clubId,start,a.name,a.age,a.position,a.rating,a.potential,JSON.stringify(a.attributes)]);
 }
}
export async function processAcademies(){
 const {rows}=await pool.query("SELECT cl.id FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id JOIN dynasty.users u ON u.id=co.owner_id WHERE cl.sport='football' AND cl.ai_strength IS NULL AND NOT u.suspended AND NOT EXISTS(SELECT 1 FROM dynasty.academy_intakes i WHERE i.club_id=cl.id AND i.season_start=to_timestamp(floor(extract(epoch FROM clock_timestamp())/2592000)*2592000)) ORDER BY cl.id LIMIT 8");
 for(const cl of rows)await tx(c=>ensureIntake(c,cl.id));
}
const router=Router(),fail=(msg:string,status=409):never=>{throw new GameError(status,msg)};
async function context(c:pg.PoolClient,user:string){const id=await company(c,user);await settle(c,id);const cl=await club(c,id,'football');await completeUpgrades(c,cl.id);await ensureIntake(c,cl.id);return {id,cl}}
function view(a:any,now:number,scout:number){
 const p=youthProgress(a.initial_rating,a.potential,a.age,a.created_at.getTime(),now,a.facility_level);
 return {id:a.id,name:a.name,position:a.position,age:p.age,rating:p.rating,potential:potentialRange(a.potential,p.rating,scout),history:p.history,seasonStart:a.season_start,status:a.status,athleteId:a.athlete_id??null,value:(BigInt(p.rating)*100000n).toString(),wage:(BigInt(Math.ceil(p.rating/5))*5n).toString()};
}
router.get('/academy/football',async(_req,res)=>res.json(await tx(async c=>{
 const {cl}=await context(c,res.locals.user.id);
 const {rows:[info]}=await c.query("SELECT clock_timestamp() AS now,coalesce((SELECT skill FROM dynasty.employees WHERE club_id=$1 AND role='scout'),0) AS scout,coalesce((SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='academy'),1) AS level",[cl.id]);
 const {rows}=await c.query("SELECT p.*,i.facility_level FROM dynasty.academy_prospects p JOIN dynasty.academy_intakes i USING(club_id,season_start) WHERE p.club_id=$1 AND p.status='academy' ORDER BY p.created_at,p.id",[cl.id]);
 return {level:info.level,scout:info.scout,nextIntake:new Date(seasonStart(info.now.getTime())+SEASON),prospects:rows.map(a=>view(a,info.now.getTime(),info.scout))};
})));
router.post('/academy/football/:id/action',async(req,res)=>{
 const key=z.string().uuid().parse(req.params.id),v=z.object({action:z.enum(['promote','release','list'])}).strict().parse(req.body);
 res.json(await tx(async c=>{
 const {id,cl}=await context(c,res.locals.user.id);
 const {rows:[a]}=await c.query("SELECT p.*,i.facility_level,clock_timestamp() AS now FROM dynasty.academy_prospects p JOIN dynasty.academy_intakes i USING(club_id,season_start) WHERE p.id=$1 AND p.club_id=$2 FOR UPDATE OF p",[key,cl.id]);if(!a)return fail('Genç oyuncu bulunamadı',404);
 if(a.status!=='academy')return fail('Bu oyuncunun akademi işlemi tamamlandı');
 if(v.action==='release'){await c.query("UPDATE dynasty.academy_prospects SET status='released',resolved_at=clock_timestamp() WHERE id=$1",[key]);return {ok:true,status:'released'}}
 const {rows:[n]}=await c.query("SELECT ((SELECT count(*) FROM dynasty.athletes WHERE club_id=$1)+(SELECT count(*) FROM dynasty.player_loans WHERE lender_id=$1 AND status='active'))::int AS n",[cl.id]);if(n.n>=40)return fail('A takım kadrosu dolu');
 const p=youthProgress(a.initial_rating,a.potential,a.age,a.created_at.getTime(),a.now.getTime(),a.facility_level),value=BigInt(p.rating)*100000n,wage=BigInt(Math.ceil(p.rating/5))*5n;
 const {rows:names}=await c.query('SELECT name FROM dynasty.athletes WHERE club_id=$1',[cl.id]),taken=new Set<string>(names.map(x=>x.name)),name=taken.has(a.name)?uniqueName(taken):a.name;
 const attrs=Object.fromEntries(Object.entries(a.attributes as Record<string,number>).map(([k,n])=>[k,clamp(n+p.rating-a.initial_rating,1,100)]));
 const {rows:[player]}=await c.query('INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[cl.id,name,p.age,a.position,p.rating,a.potential,JSON.stringify(attrs),value.toString()]);
 await c.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,$3,clock_timestamp()+interval '90 days')",[player.id,cl.id,wage.toString()]);
 let listingId:string|null=null;
 if(v.action==='list'){const {rows:[l]}=await c.query('INSERT INTO dynasty.transfer_listings(athlete_id,seller_club_id,price) VALUES($1,$2,$3) RETURNING id',[player.id,cl.id,value.toString()]);listingId=l.id}
 const status=v.action==='list'?'listed':'promoted';
 await c.query('UPDATE dynasty.academy_prospects SET status=$2,athlete_id=$3,resolved_at=clock_timestamp() WHERE id=$1',[key,status,player.id]);await rates(c,id);
 return {ok:true,status,athleteId:player.id,listingId};
 }));
});
export default router;
