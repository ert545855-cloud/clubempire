import test from 'node:test';
import assert from 'node:assert/strict';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {settle} from '../src/economy.js';
import {evaluateBoard,GRANT} from '../src/board.js';

test('database: met goal pays the bonus; two misses in a row call a members vote',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const ids=await tx(async c=>{
  const {rows:[u]}=await c.query("INSERT INTO dynasty.users(email,password_hash) VALUES(gen_random_uuid()::text,'test') RETURNING id");
  const {rows:[co]}=await c.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,gen_random_uuid()::text,'star') RETURNING id",[u.id]);
  await c.query("INSERT INTO dynasty.company_finances(company_id,cash,last_settled_at) VALUES($1,1000000,clock_timestamp())",[co.id]);
  await c.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'esports')",[co.id]);
  const {rows:[cl]}=await c.query("INSERT INTO dynasty.clubs(company_id,sport,name) VALUES($1,'esports',gen_random_uuid()::text) RETURNING id",[co.id]);
  const seasons=[];for(let i=0;i<3;i++){const {rows:[s]}=await c.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('esports',now()-($1::int+40)*interval '1 day',now()-($1::int+10)*interval '1 day') RETURNING id",[i*100]);seasons.push(s.id as string)}
  return {user:u.id as string,company:co.id as string,club:cl.id as string,seasons};
 });
 const run=(season:string,rank:number)=>tx(async c=>{await settle(c,ids.company);return evaluateBoard(c,season,ids.club,rank,10,()=>.5)});
 const goal=(season:string,status:string)=>pool.query("INSERT INTO dynasty.board_goals(club_id,season_id,board_target,target,status,expected_rank,peers) VALUES($1,$2,'top_half','top_half',$3,5,10)",[ids.club,season,status]);
 // Season 1: agreed and met → bonus, trust up
 await goal(ids.seasons[0],'agreed');
 const cash0=BigInt((await pool.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[ids.company])).rows[0].cash);
 const r1=await run(ids.seasons[0],3);assert.equal(r1?.met,true);assert.equal(r1?.confidence,75);
 const cash1=BigInt((await pool.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[ids.company])).rows[0].cash);
 assert.ok(cash1-cash0>=GRANT.top_half*2n-1000n,'bonus paid');
 assert.equal(await run(ids.seasons[0],3),null,'evaluated once');
 // Seasons 2 and 3: missed twice → members vote
 await goal(ids.seasons[1],'agreed');const r2=await run(ids.seasons[1],9);assert.equal(r2?.met,false);assert.equal(r2?.failures,1);assert.equal(r2?.vote,null);
 await goal(ids.seasons[2],'proposed');const r3=await run(ids.seasons[2],9);assert.equal(r3?.met,false);assert.ok(r3?.vote);
 const {rows:[club]}=await pool.query('SELECT board_failures,board_confidence FROM dynasty.clubs WHERE id=$1',[ids.club]);
 assert.equal(club.board_failures,0,'the vote resets the count');
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM dynasty.board_votes WHERE club_id=$1',[ids.club])).rows[0].n,1);
 assert.ok((await pool.query("SELECT count(*)::int AS n FROM dynasty.notifications WHERE user_id=$1 AND kind='board'",[ids.user])).rows[0].n>=3);
});
