import test from 'node:test';
import assert from 'node:assert/strict';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {RULES} from '../src/game-rules.js';
import {recoverCondition,topUpClub} from '../src/squad-depth.js';

test('database: old clubs get reserves once; condition recovers with time',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const {company,club}=await tx(async c=>{
  const {rows:[u]}=await c.query("INSERT INTO dynasty.users(email,password_hash) VALUES(gen_random_uuid()::text,'test') RETURNING id");
  const {rows:[co]}=await c.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,gen_random_uuid()::text,'star') RETURNING id",[u.id]);
  await c.query("INSERT INTO dynasty.company_finances(company_id,cash,last_settled_at) VALUES($1,100000000,clock_timestamp())",[co.id]);
  await c.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
  const {rows:[cl]}=await c.query("INSERT INTO dynasty.clubs(company_id,sport,name) VALUES($1,'football',gen_random_uuid()::text) RETURNING id",[co.id]);
  for(const [i,pos] of RULES.football.positions.entries()){
   const {rows:[a]}=await c.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value,condition) VALUES($1,$2,24,$3,60,70,'{}',6000000,40) RETURNING id",[cl.id,'Oyuncu '+i,pos]);
   await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,60)',[a.id,cl.id]);
  }
  return {company:co.id as string,club:cl.id as string};
 });
 const before=await pool.query('SELECT expense_per_min FROM dynasty.company_finances WHERE company_id=$1',[company]);
 assert.equal(await topUpClub(club,company),9);
 assert.equal(await topUpClub(club,company),0,'only once');
 const {rows:squad}=await pool.query('SELECT a.position,a.name FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.club_id=$1',[club]);
 assert.equal(squad.length,20);
 assert.equal(squad.filter(a=>a.position==='GK').length,2);
 assert.equal(new Set(squad.map(a=>a.name)).size,20);
 const after=await pool.query('SELECT expense_per_min FROM dynasty.company_finances WHERE company_id=$1',[company]);
 assert.ok(BigInt(after.rows[0].expense_per_min)>BigInt(before.rows[0].expense_per_min),'reserve wages are charged');
 // Two hours since the last recovery: about 12 points with a level 1 medical centre
 await pool.query("UPDATE dynasty.condition_recovery SET recovered_at=clock_timestamp()-interval '2 hours' WHERE id=1");
 await pool.query("UPDATE dynasty.athletes SET condition=40 WHERE club_id=$1",[club]);
 assert.ok(await recoverCondition()>0);
 const {rows:[r]}=await pool.query('SELECT min(condition)::int AS lo,max(condition)::int AS hi FROM dynasty.athletes WHERE club_id=$1',[club]);
 assert.ok(r.lo>=51&&r.hi<=53,JSON.stringify(r));
 assert.equal(await recoverCondition(),0,'no second step within ten minutes');
});
