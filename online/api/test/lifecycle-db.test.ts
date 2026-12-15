import test from 'node:test';import assert from 'node:assert/strict';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {lifecycleTick,recordAppearances,seasonEpoch} from '../src/lifecycle.js';
import {simulateContinuousFootball} from '../src/continuous-football.js';
import {footballSquad} from '../src/match-squad.js';

test('database: appearances build career stats; a season boundary ages, retires, crowns legends and refills',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const tag=Math.random().toString(36).slice(2,8);
 const mk=async(n:string,ai:boolean)=>{const {rows:[u]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",[n+tag+'@example.test']);
  const {rows:[co]}=await pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u.id,n+' '+tag]);
  await pool.query('INSERT INTO dynasty.company_finances(company_id,cash) VALUES($1,1000000000)',[co.id]);await pool.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
  const {rows:[cl]}=await pool.query("INSERT INTO dynasty.clubs(company_id,sport,name,ai_strength) VALUES($1,'football',$2,$3) RETURNING id",[co.id,n+' FK '+tag,ai?60:null]);
  const pos=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW','CM','ST'],ids:string[]=[];
  for(let i=0;i<pos.length;i++){const {rows:[a]}=await pool.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,70,78,'{\"pace\":70,\"passing\":70,\"shooting\":70}',5000000) RETURNING id",[cl.id,n+' Oyuncu '+i,i===9?35:i===10?20:26,pos[i]]);
   await pool.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,10,now()+interval '60 days')",[a.id,cl.id]);ids.push(a.id)}
  return {user:u.id,club:cl.id,ids}};
 const home=await mk('Efsane',false),away=await mk('Rakip',true);
 // One real match between the two squads builds career stats for both clubs, once.
 const events=await tx(async c=>{const squads=[await footballSquad(c,home.club,'balanced',70,true),await footballSquad(c,away.club,'balanced',60,true)] as const;
  return simulateContinuousFootball(70,60,777,[squads[0],squads[1]],[],3).events});
 await tx(c=>recordAppearances(c,'test:'+tag,home.club,away.club,events));
 assert.equal(await tx(c=>recordAppearances(c,'test:'+tag,home.club,away.club,events)),0,'a match is counted once');
 const {rows:[st]}=await pool.query('SELECT count(*)::int AS n,sum(apps)::int AS apps FROM dynasty.athlete_club_stats WHERE club_id=$1',[home.club]);assert.ok(st.n>=11&&st.apps===st.n);
 // The 35-year-old striker announced retirement last season and is a club legend by numbers.
 const veteran=home.ids[9],young=home.ids[10],aiVeteran=away.ids[9];
 await pool.query('UPDATE dynasty.athletes SET retiring=true WHERE id=ANY($1::uuid[])',[[veteran,aiVeteran]]);
 await pool.query('INSERT INTO dynasty.athlete_club_stats(athlete_id,club_id,apps,goals,rating_sum) VALUES($1,$2,40,31,290) ON CONFLICT(athlete_id,club_id) DO UPDATE SET apps=40,goals=31,rating_sum=290',[veteran,home.club]);
 await pool.query("INSERT INTO dynasty.transfer_listings(athlete_id,club_id,price,status) SELECT $1,$2,1000000,'open' WHERE EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dynasty' AND table_name='transfer_listings' AND column_name='price')",[veteran,home.club]).catch(()=>{});
 const scope=[...home.ids,...away.ids],future=(seasonEpoch()+50)*30*86400000+1000;
 const r=await lifecycleTick(future,scope);assert.ok(r&&r.retired===2&&r.aged>=24,JSON.stringify(r));
 assert.equal(await lifecycleTick(future,scope),null,'a season boundary runs once');
 const {rows:[v]}=await pool.query('SELECT club_id,free_agent_sport,retired_at,retired_from FROM dynasty.athletes WHERE id=$1',[veteran]);
 assert.equal(v.club_id,null);assert.ok(v.retired_at);assert.equal(v.retired_from,home.club);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM dynasty.athlete_contracts WHERE athlete_id=$1 AND ended_at IS NULL',[veteran])).rows[0].n,0,'contract ended');
 const {rows:[legend]}=await pool.query('SELECT title,apps,goals FROM dynasty.club_legends WHERE club_id=$1 AND athlete_id=$2',[home.club,veteran]);assert.equal(legend.title,'Gol makinesi');assert.equal(legend.goals,31);
 assert.ok((await pool.query("SELECT 1 FROM dynasty.sports_news WHERE event_key=$1",['legend:'+veteran])).rowCount,'legend news');
 assert.ok((await pool.query("SELECT body FROM dynasty.notifications WHERE user_id=$1 AND kind='squad'",[home.user])).rows.some(n=>/efsaneleri/.test(n.body)));
 const {rows:[y]}=await pool.query('SELECT age,rating,potential FROM dynasty.athletes WHERE id=$1',[young]);assert.equal(y.age,21);assert.ok(y.rating>70,'a 20-year-old with potential grows');
 // The AI club gets a youngster in the same position; the human club does not get a free player.
 const count=async(club:string)=>(await pool.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1 AND retired_at IS NULL',[club])).rows[0].n;
 assert.equal(await count(away.club),13,'AI squad refilled');assert.equal(await count(home.club),12,'human squad loses the retiree');
 const {rows:[regen]}=await pool.query("SELECT age,position FROM dynasty.athletes WHERE club_id=$1 AND id<>ALL($2::uuid[])",[away.club,away.ids]);assert.ok(regen.age<=20&&regen.position==='ST');
});

test('database: every athlete has a personality; new rows get one and hot-heads lose more morale after a defeat',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 await migrate();
 const {rows:[n]}=await pool.query('SELECT count(*)::int AS bad FROM dynasty.athletes WHERE professionalism NOT BETWEEN 1 AND 20 OR pressure NOT BETWEEN 1 AND 20');assert.equal(n.bad,0);
 const {rows:[u]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",['pers'+Math.random().toString(36).slice(2,8)+'@example.test']);
 const {rows:[co]}=await pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u.id,'Pers '+u.id.slice(0,6)]);
 await pool.query('INSERT INTO dynasty.company_finances(company_id,cash) VALUES($1,1000000)',[co.id]);await pool.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
 const {rows:[cl]}=await pool.query("INSERT INTO dynasty.clubs(company_id,sport,name) VALUES($1,'football',$2) RETURNING id",[co.id,'Pers FK '+u.id.slice(0,6)]);
 const {rows:[hot]}=await pool.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value,morale,temperament,pressure) VALUES($1,'Asabi Oyuncu',25,'ST',70,75,'{}',1,60,1,10) RETURNING id,professionalism",[cl.id]);
 const {rows:[calm]}=await pool.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value,morale,temperament,pressure) VALUES($1,'Sakin Oyuncu',25,'ST',70,75,'{}',1,60,20,10) RETURNING id",[cl.id]);
 assert.ok(hot.professionalism>=1&&hot.professionalism<=20,'new rows get a personality from the default');
 const {MORALE_SQL}=await import('../src/personality.js');
 await pool.query('UPDATE dynasty.athletes SET morale=greatest(0,least(100,morale+'+MORALE_SQL('$2::int','$3::int')+')) WHERE club_id=$1',[cl.id,-3,-4]);
 const m=Object.fromEntries((await pool.query('SELECT id,morale FROM dynasty.athletes WHERE club_id=$1',[cl.id])).rows.map(r=>[r.id,r.morale]));
 assert.ok(m[hot.id]<m[calm.id],JSON.stringify(m));
});
