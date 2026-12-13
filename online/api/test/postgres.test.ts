import test from 'node:test';
import assert from 'node:assert/strict';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {settle} from '../src/economy.js';
test('database: row lock prevents double settlement; ledger immutable',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 // CI explicitly provides an isolated disposable database.
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const id=await tx(async c=>{const {rows:[u]}=await c.query("INSERT INTO dynasty.users(email,password_hash) VALUES(gen_random_uuid()::text,'test') RETURNING id");const {rows:[co]}=await c.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,gen_random_uuid()::text,'star') RETURNING id",[u.id]);await c.query("INSERT INTO dynasty.company_finances(company_id,cash,last_settled_at) VALUES($1,100000,clock_timestamp()-interval '8 hours')",[co.id]);return co.id});
 try{
 const [a,b]=await Promise.all([tx(c=>settle(c,id)),tx(c=>settle(c,id))]);assert.equal(a.cash,'244000');assert.equal(b.cash,a.cash);
 const {rows:[l]}=await pool.query('SELECT count(*)::int AS n FROM dynasty.financial_ledger WHERE company_id=$1',[id]);assert.equal(l.n,2);
 await pool.query(`INSERT INTO dynasty.estates(company_id,district,land_price,building,build_cost,hourly_rent,started_at,ready_at)
  VALUES ($1,'park',6000000,'homes',12000000,15000,now()-interval '5 hours 1 minute',now()-interval '3 hours 1 minute')`,[id]);
 const [first,second]=await Promise.all([tx(c=>settle(c,id)),tx(c=>settle(c,id))]);
 assert.equal(first.cash,'289000');assert.equal(first.cash,second.cash);
 const {rows:rent}=await pool.query("SELECT amount FROM dynasty.financial_ledger WHERE company_id=$1 AND kind='estate_rent'",[id]);
 assert.deepEqual(rent,[{amount:'45000'}]);
 await assert.rejects(pool.query('DELETE FROM dynasty.financial_ledger WHERE company_id=$1',[id]),/append-only/);
 }finally{await pool.end()}
});
