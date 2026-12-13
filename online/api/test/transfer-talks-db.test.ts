import test from 'node:test';
import assert from 'node:assert/strict';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {aiTransferBids,expireTalks} from '../src/transfer-talks.js';

async function makeClub(ai:boolean,players:number){
 return tx(async c=>{
  const {rows:[u]}=await c.query("INSERT INTO dynasty.users(email,password_hash,suspended) VALUES(gen_random_uuid()::text,'test',$1) RETURNING id",[ai]);
  const {rows:[co]}=await c.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,gen_random_uuid()::text,'star') RETURNING id",[u.id]);
  await c.query("INSERT INTO dynasty.company_finances(company_id,cash,last_settled_at) VALUES($1,1000000000000,clock_timestamp())",[co.id]);
  await c.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
  const {rows:[cl]}=await c.query("INSERT INTO dynasty.clubs(company_id,sport,name,ai_strength) VALUES($1,'football',gen_random_uuid()::text,$2) RETURNING id",[co.id,ai?60:null]);
  for(let i=0;i<players;i++){
   const {rows:[a]}=await c.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,24,'CM',$3,75,'{}',$4) RETURNING id",[cl.id,'P'+i,50+i,(50+i)*100000]);
   await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,60)',[a.id,cl.id]);
  }
  return {club:cl.id as string,owner:u.id as string};
 });
}
test('database: AI clubs bid for strong players at most every 12 hours; unanswered talks expire',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 await makeClub(true,12);
 const human=await makeClub(false,14);
 await aiTransferBids(500,1,()=>.5);
 const {rows:bids}=await pool.query('SELECT t.*,a.rating FROM dynasty.transfer_talks t JOIN dynasty.athletes a ON a.id=t.athlete_id WHERE t.seller_club_id=$1',[human.club]);
 assert.equal(bids.length,1);assert.equal(bids[0].incoming,true);assert.equal(bids[0].turn,'seller');assert.ok(bids[0].rating>=55);
 assert.ok((await pool.query("SELECT 1 FROM dynasty.notifications WHERE user_id=$1 AND kind='offer'",[human.owner])).rowCount);
 await aiTransferBids(500,1,()=>.5);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM dynasty.transfer_talks WHERE seller_club_id=$1',[human.club])).rows[0].n,1,'one bid at a time');
 await pool.query("UPDATE dynasty.transfer_talks SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[bids[0].id]);
 assert.ok(await expireTalks()>=1);
 assert.equal((await pool.query('SELECT status FROM dynasty.transfer_talks WHERE id=$1',[bids[0].id])).rows[0].status,'expired');
});
