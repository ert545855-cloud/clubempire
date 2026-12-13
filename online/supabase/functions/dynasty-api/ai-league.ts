import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
const names=["Atlas FK","Mavi Yıldız SK","Kuzey Rüzgarı","Anka United","Kıyı Spor","Çınar FK","Demir Kartallar","Altınova SK","Gölkent United","Fırtına FK","Kristal Spor","Zirve Athletic","Marmara Rovers","Akdeniz Lions","Güneş SK","Vadi FK","Okyanus City","Sancak United","Gümüş Yıldız","Bozkır Athletic"];
const DAY=86400000;
// Suspended internal service identities cannot authenticate or appear in human social/world lists.
export async function seedAi(c:pg.PoolClient){
 for(let i=0;i<names.length;i++){
 const email='dynasty-internal-ai-'+(i+1)+'@example.invalid';
 const {rows:[u]}=await c.query("INSERT INTO dynasty.users(email,password_hash,suspended) VALUES($1,'disabled-ai-identity',true) ON CONFLICT(email) DO UPDATE SET suspended=true RETURNING id",[email]);
 const {rows:[co]}=await c.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'shield') ON CONFLICT(owner_id) DO UPDATE SET owner_id=excluded.owner_id RETURNING id",[u.id,names[i]+' [AI Holding]']);
 await c.query('INSERT INTO dynasty.company_finances(company_id,cash,income_per_min,expense_per_min) VALUES($1,0,0,0) ON CONFLICT DO NOTHING',[co.id]);
 await c.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football') ON CONFLICT DO NOTHING",[co.id]);
 await c.query("INSERT INTO dynasty.clubs(company_id,sport,name,division,ai_strength,tactic) VALUES($1,'football',$2,5,$3,$4) ON CONFLICT(company_id,sport) DO NOTHING",[co.id,names[i]+' [AI]',48+(i*7)%19,['balanced','attack','defense'][i%3]]);
 }
}
export function roundRobin<T>(teams:T[]):[T,T][][]{
 const a=[...teams],rounds:[T,T][][]=[];if(a.length<2||a.length%2!==0)throw Error('Even team count required');
 for(let r=0;r<a.length-1;r++){const pairs:[T,T][]=[];for(let i=0;i<a.length/2;i++)pairs.push([a[i],a[a.length-1-i]]);rounds.push(pairs);a.splice(1,0,a.pop()!)}return rounds;
}
// Schedule first free hourly slot; never collide with either club.
export async function schedulePair(c:pg.PoolClient,seasonId:string,home:string,away:string,now:Date,end:Date){
 const pair=[home,away].sort();
 if((await c.query('SELECT 1 FROM dynasty.matches WHERE season_id=$1 AND ((home_id=$2 AND away_id=$3) OR (home_id=$3 AND away_id=$2))',[seasonId,...pair])).rowCount)return;
 const {rows:[slot]}=await c.query("SELECT t AS at FROM generate_series(date_trunc('hour',$3::timestamptz)+interval '1 hour',$4::timestamptz-interval '10 minutes',interval '1 hour') t WHERE NOT EXISTS(SELECT 1 FROM dynasty.matches m WHERE m.season_id=$1 AND (m.home_id=ANY($2::uuid[]) OR m.away_id=ANY($2::uuid[])) AND abs(extract(epoch FROM(m.scheduled_at-t)))<3500) ORDER BY t LIMIT 1",[seasonId,pair,now,end]);
 if(!slot)throw Error('No free fixture slot');
 await c.query('INSERT INTO dynasty.matches(season_id,home_id,away_id,scheduled_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[seasonId,...pair,slot.at]);
}
export async function ensureAiLeague(){
 // Seed only projects explicitly provisioned with bots, leaving isolated integration tests unchanged.
 if(!(await pool.query('SELECT 1 FROM dynasty.clubs WHERE ai_strength IS NOT NULL LIMIT 1')).rowCount)return;
 // A partial bot set (a test fixture, a half-finished setup) must not stop the rest of the worker.
 if((await pool.query("SELECT count(*)::int AS n FROM dynasty.clubs WHERE sport='football' AND ai_strength IS NOT NULL")).rows[0].n<20)return;
 await tx(async c=>{
 const {rows:[clock]}=await c.query('SELECT clock_timestamp() AS now');
 const start=new Date(Math.floor(clock.now.getTime()/(30*DAY))*30*DAY),end=new Date(start.getTime()+30*DAY);
 if(end.getTime()-clock.now.getTime()<3*DAY)return;
 const {rows:[s]}=await c.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('football',$1,$2) ON CONFLICT(sport,starts_at) DO UPDATE SET sport=excluded.sport RETURNING id",[start,end]);
 if(!(await c.query('INSERT INTO dynasty.ai_league_seed(season_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING season_id',[s.id])).rowCount)return;
 const {rows:bots}=await c.query("SELECT id FROM dynasty.clubs WHERE sport='football' AND ai_strength IS NOT NULL ORDER BY name LIMIT 20");
 if(bots.length!==20)throw Error('20 bot clubs required');
 for(const b of bots)await c.query('INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,5) ON CONFLICT DO NOTHING',[s.id,b.id]);
 // Existing real entrants may already have fixtures; find safe slots for every missing pair.
 for(const round of roundRobin(bots.map(b=>b.id as string)))for(const [h,a] of round)await schedulePair(c,s.id,h,a,clock.now,end);
 const {rows:humans}=await c.query('SELECT e.club_id FROM dynasty.competition_entries e JOIN dynasty.clubs cl ON cl.id=e.club_id WHERE e.season_id=$1 AND e.division=5 AND cl.ai_strength IS NULL',[s.id]);
 for(const h of humans)for(const b of bots)await schedulePair(c,s.id,h.club_id,b.id,clock.now,end);
 });
}
